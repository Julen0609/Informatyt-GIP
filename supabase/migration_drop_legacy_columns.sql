-- Migration Script: Update Trigger Functions, Backfill historical data, merge same-day interventions, and drop legacy columns

-- 0. Remplacer et corriger la fonction trigger recalculate_intervention_totals() existante
CREATE OR REPLACE FUNCTION public.recalculate_intervention_totals()
RETURNS TRIGGER AS $$
DECLARE
  v_intervention_id UUID;
  v_services_ht NUMERIC(10,2) := 0.00;
  v_produits_ca_ht NUMERIC(10,2) := 0.00;
  v_produits_achats_ht NUMERIC(10,2) := 0.00;
  v_prestas_cout_ht NUMERIC(10,2) := 0.00;
  v_total_ca NUMERIC(10,2) := 0.00;
  v_total_charges NUMERIC(10,2) := 0.00;
BEGIN
  IF (TG_OP = 'DELETE') THEN
    IF (TG_TABLE_NAME = 'interventions_lignes_sur_site') THEN
      v_intervention_id := OLD.intervention_id;
    ELSE
      v_intervention_id := OLD.intervention_sur_site_id;
    END IF;
  ELSE
    IF (TG_TABLE_NAME = 'interventions_lignes_sur_site') THEN
      v_intervention_id := NEW.intervention_id;
    ELSE
      v_intervention_id := NEW.intervention_sur_site_id;
    END IF;
  END IF;

  IF v_intervention_id IS NULL THEN
    RETURN NULL;
  END IF;

  -- 1. Sum service lines
  SELECT COALESCE(SUM(prix_ht * quantite), 0.00)
  INTO v_services_ht
  FROM public.interventions_lignes_sur_site
  WHERE intervention_id = v_intervention_id;

  -- 2. Sum products sales & purchases (using intervention_sur_site_id)
  SELECT 
    COALESCE(SUM(CASE WHEN type_transaction = 'vente' THEN (prix_unitaire * quantite) ELSE -(prix_unitaire * quantite) END), 0.00),
    COALESCE(SUM(prix_achat * quantite), 0.00)
  INTO v_produits_ca_ht, v_produits_achats_ht
  FROM public.produits_intervention
  WHERE intervention_sur_site_id = v_intervention_id;

  -- 3. Sum partner subcontractor costs
  SELECT COALESCE(SUM(cout_prestation), 0.00)
  INTO v_prestas_cout_ht
  FROM public.inter_presta
  WHERE intervention_sur_site_id = v_intervention_id;

  -- Compute totals
  v_total_ca := v_services_ht + v_produits_ca_ht;
  v_total_charges := v_produits_achats_ht + v_prestas_cout_ht;

  -- Update header intervention
  UPDATE public.interventions_sur_site
  SET 
    total_ca_ht = v_total_ca,
    total_charges_ht = v_total_charges,
    total_marge_ht = (v_total_ca - v_total_charges)
  WHERE id = v_intervention_id;

  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

-- 1. Helper function pour le recalcul individuel d'une intervention par ID
CREATE OR REPLACE FUNCTION public.recalculate_intervention_totals_by_id(p_inter_id UUID)
RETURNS VOID AS $$
DECLARE
  v_services_ht NUMERIC(10,2) := 0.00;
  v_produits_ca_ht NUMERIC(10,2) := 0.00;
  v_produits_achats_ht NUMERIC(10,2) := 0.00;
  v_prestas_cout_ht NUMERIC(10,2) := 0.00;
  v_total_ca NUMERIC(10,2) := 0.00;
  v_total_charges NUMERIC(10,2) := 0.00;
BEGIN
  IF p_inter_id IS NULL THEN RETURN; END IF;

  SELECT COALESCE(SUM(prix_ht * quantite), 0.00) INTO v_services_ht
  FROM public.interventions_lignes_sur_site WHERE intervention_id = p_inter_id;

  SELECT 
    COALESCE(SUM(CASE WHEN type_transaction = 'vente' THEN (prix_unitaire * quantite) ELSE -(prix_unitaire * quantite) END), 0.00),
    COALESCE(SUM(prix_achat * quantite), 0.00)
  INTO v_produits_ca_ht, v_produits_achats_ht
  FROM public.produits_intervention WHERE intervention_sur_site_id = p_inter_id;

  SELECT COALESCE(SUM(cout_prestation), 0.00) INTO v_prestas_cout_ht
  FROM public.inter_presta WHERE intervention_sur_site_id = p_inter_id;

  v_total_ca := v_services_ht + v_produits_ca_ht;
  v_total_charges := v_produits_achats_ht + v_prestas_cout_ht;

  UPDATE public.interventions_sur_site
  SET 
    total_ca_ht = v_total_ca,
    total_charges_ht = v_total_charges,
    total_marge_ht = (v_total_ca - v_total_charges)
  WHERE id = p_inter_id;
END;
$$ LANGUAGE plpgsql;

-- 2. Copier les anciens 'prix' vers 'total_ca_ht' si non renseignés
UPDATE public.interventions_sur_site
SET total_ca_ht = prix
WHERE (total_ca_ht IS NULL OR total_ca_ht = 0) AND prix IS NOT NULL AND prix > 0;

-- 3. Descendre (migrer) les anciennes prestations vers la table des sous-lignes interventions_lignes_sur_site
INSERT INTO public.interventions_lignes_sur_site (intervention_id, inter_type_id, nom_prestation, prix_ht, quantite)
SELECT 
  i.id, 
  i.inter_type_id, 
  COALESCE(t.nom, 'Prestation'), 
  COALESCE(i.prix, 0.00), 
  1.00
FROM public.interventions_sur_site i
LEFT JOIN public.interventions_types_sur_site t ON t.id = i.inter_type_id
WHERE NOT EXISTS (
  SELECT 1 FROM public.interventions_lignes_sur_site l WHERE l.intervention_id = i.id
);

-- 4. Fusionner les interventions créées le même jour pour le même client/matériel
DO $$
DECLARE
  r RECORD;
  v_primary_id UUID;
BEGIN
  FOR r IN (
    SELECT 
      COALESCE(materiel_id, client_id) AS group_target,
      DATE(COALESCE(date_du_bon, created_at)) AS inter_date,
      ARRAY_AGG(id ORDER BY created_at ASC) AS inter_ids,
      COUNT(*) AS total_count
    FROM public.interventions_sur_site
    WHERE COALESCE(materiel_id, client_id) IS NOT NULL
    GROUP BY COALESCE(materiel_id, client_id), DATE(COALESCE(date_du_bon, created_at))
    HAVING COUNT(*) > 1
  ) LOOP
    v_primary_id := r.inter_ids[1];

    -- Re-pointer les sous-lignes de prestations des doublons vers l'intervention principale
    UPDATE public.interventions_lignes_sur_site
    SET intervention_id = v_primary_id
    WHERE intervention_id = ANY(r.inter_ids[2:array_length(r.inter_ids, 1)]);

    -- Re-pointer les produits vendus/repris vers l'intervention principale
    UPDATE public.produits_intervention
    SET intervention_sur_site_id = v_primary_id
    WHERE intervention_sur_site_id = ANY(r.inter_ids[2:array_length(r.inter_ids, 1)]);

    -- Re-pointer les sous-traitances partenaires vers l'intervention principale
    UPDATE public.inter_presta
    SET intervention_sur_site_id = v_primary_id
    WHERE intervention_sur_site_id = ANY(r.inter_ids[2:array_length(r.inter_ids, 1)]);

    -- Supprimer les interventions doublons historiques
    DELETE FROM public.interventions_sur_site
    WHERE id = ANY(r.inter_ids[2:array_length(r.inter_ids, 1)]);

    -- Recalculer les totaux CA et charges sur l'intervention fusionnée
    PERFORM public.recalculate_intervention_totals_by_id(v_primary_id);
  END LOOP;
END $$;

-- 5. Exécuter le recalcul global sur toutes les interventions restantes
DO $$
DECLARE
  i RECORD;
BEGIN
  FOR i IN (SELECT id FROM public.interventions_sur_site) LOOP
    PERFORM public.recalculate_intervention_totals_by_id(i.id);
  END LOOP;
END $$;

-- 6. Supprimer définitivement les colonnes obsolètes 'prix' et 'inter_type_id'
ALTER TABLE public.interventions_sur_site
DROP COLUMN IF EXISTS prix,
DROP COLUMN IF EXISTS inter_type_id;
