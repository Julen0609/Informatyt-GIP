-- ==============================================================================
-- Migration : Colonnes Détaillées et Recalcul Direct des Interventions
-- Le prix stocké en base est directement le prix effectif (ex: 300€ si aligné, 250€ sinon)
-- 1. Prestations (ca_prestations_ht : prix_ht stocké directement, is_offert -> 0€, remise en €)
-- 2. Produits (ca_produits_ht : prix_unitaire stocké, charges_materiel_ht: prix_achat)
-- 3. Abonnements AntiVirus BDF (ca_antivirus_ht : prix_client stocké, is_gift -> 0€, remise en €)
-- 4. Magic Tickets (ca_tickets_ht : prix stocké, is_offert -> 0€, remise en €)
-- 5. Sous-traitance partenaires (charges_prestations_ht : cout_prestation)
-- ==============================================================================

-- 1. AJOUT DES COLONNES DÉTAILLÉES SUR INTERVENTIONS_SUR_SITE
ALTER TABLE public.interventions_sur_site
ADD COLUMN IF NOT EXISTS ca_prestations_ht NUMERIC(10,2) NOT NULL DEFAULT 0.00,
ADD COLUMN IF NOT EXISTS ca_produits_ht NUMERIC(10,2) NOT NULL DEFAULT 0.00,
ADD COLUMN IF NOT EXISTS ca_antivirus_ht NUMERIC(10,2) NOT NULL DEFAULT 0.00,
ADD COLUMN IF NOT EXISTS ca_tickets_ht NUMERIC(10,2) NOT NULL DEFAULT 0.00,
ADD COLUMN IF NOT EXISTS charges_materiel_ht NUMERIC(10,2) NOT NULL DEFAULT 0.00,
ADD COLUMN IF NOT EXISTS charges_prestations_ht NUMERIC(10,2) NOT NULL DEFAULT 0.00;


-- 2. FONCTION DE RECALCUL UNIFIÉE ET DIRECTE
CREATE OR REPLACE FUNCTION public.perform_single_intervention_recalc(p_intervention_id UUID)
RETURNS VOID AS $$
DECLARE
  v_services_ht NUMERIC(10,2) := 0.00;
  v_produits_ca_ht NUMERIC(10,2) := 0.00;
  v_produits_achats_ht NUMERIC(10,2) := 0.00;
  v_abonnements_ht NUMERIC(10,2) := 0.00;
  v_tickets_ht NUMERIC(10,2) := 0.00;
  v_prestas_cout_ht NUMERIC(10,2) := 0.00;
  v_total_ca NUMERIC(10,2) := 0.00;
  v_total_charges NUMERIC(10,2) := 0.00;
BEGIN
  IF p_intervention_id IS NULL THEN
    RETURN;
  END IF;

  -- 1. Prestations de service (interventions_lignes_sur_site)
  SELECT COALESCE(SUM(
    CASE 
      WHEN COALESCE(is_offert, false) THEN 0.00
      ELSE GREATEST(0.00, (prix_ht - COALESCE(remise, 0.00))) * COALESCE(quantite, 1.00)
    END
  ), 0.00)
  INTO v_services_ht
  FROM public.interventions_lignes_sur_site
  WHERE intervention_id = p_intervention_id;

  -- 2. Produits & Marchandises (produits_intervention)
  SELECT 
    COALESCE(SUM(
      CASE 
        WHEN COALESCE(is_offert, false) THEN 0.00
        WHEN type_transaction = 'vente' THEN GREATEST(0.00, (prix_unitaire - COALESCE(remise, 0.00))) * COALESCE(quantite, 1.00)
        ELSE -GREATEST(0.00, (prix_unitaire - COALESCE(remise, 0.00))) * COALESCE(quantite, 1.00)
      END
    ), 0.00),
    COALESCE(SUM(COALESCE(prix_achat, 0.00) * COALESCE(quantite, 1.00)), 0.00)
  INTO v_produits_ca_ht, v_produits_achats_ht
  FROM public.produits_intervention
  WHERE intervention_sur_site_id = p_intervention_id;

  -- 3. Abonnements AntiVirus BDF (abonnements)
  SELECT COALESCE(SUM(
    CASE 
      WHEN COALESCE(is_gift, false) THEN 0.00
      ELSE GREATEST(0.00, (prix_client - COALESCE(remise, 0.00)))
    END
  ), 0.00)
  INTO v_abonnements_ht
  FROM public.abonnements
  WHERE intervention_id = p_intervention_id;

  -- 4. Tickets Magic (magic_tickets)
  SELECT COALESCE(SUM(
    CASE 
      WHEN COALESCE(is_offert, false) THEN 0.00
      ELSE GREATEST(0.00, (prix - COALESCE(remise, 0.00)))
    END
  ), 0.00)
  INTO v_tickets_ht
  FROM public.magic_tickets
  WHERE intervention_id = p_intervention_id;

  -- 5. Partenaires sous-traitants (inter_presta)
  SELECT COALESCE(SUM(COALESCE(cout_prestation, 0.00)), 0.00)
  INTO v_prestas_cout_ht
  FROM public.inter_presta
  WHERE intervention_sur_site_id = p_intervention_id;

  -- Totaux généraux
  v_total_ca := v_services_ht + v_produits_ca_ht + v_abonnements_ht + v_tickets_ht;
  v_total_charges := v_produits_achats_ht + v_prestas_cout_ht;

  -- Enregistrement sur l'intervention parente avec TOUTES les divisions de CA
  UPDATE public.interventions_sur_site
  SET 
    total_ca_ht = v_total_ca,
    total_charges_ht = v_total_charges,
    total_marge_ht = (v_total_ca - v_total_charges),
    ca_prestations_ht = v_services_ht,
    ca_produits_ht = v_produits_ca_ht,
    ca_antivirus_ht = v_abonnements_ht,
    ca_tickets_ht = v_tickets_ht,
    charges_materiel_ht = v_produits_achats_ht,
    charges_prestations_ht = v_prestas_cout_ht
  WHERE id = p_intervention_id;
END;
$$ LANGUAGE plpgsql;


-- 3. ALIAS RPC recalculate_intervention_totals_by_id
CREATE OR REPLACE FUNCTION public.recalculate_intervention_totals_by_id(p_inter_id UUID)
RETURNS VOID AS $$
BEGIN
  PERFORM public.perform_single_intervention_recalc(p_inter_id);
END;
$$ LANGUAGE plpgsql;


-- 4. TRIGGER FUNCTION
CREATE OR REPLACE FUNCTION public.recalculate_intervention_totals()
RETURNS TRIGGER AS $$
DECLARE
  v_old_inter_id UUID := NULL;
  v_new_inter_id UUID := NULL;
BEGIN
  IF (TG_OP = 'DELETE' OR TG_OP = 'UPDATE') THEN
    IF (TG_TABLE_NAME = 'interventions_lignes_sur_site' OR TG_TABLE_NAME = 'abonnements' OR TG_TABLE_NAME = 'magic_tickets') THEN
      v_old_inter_id := OLD.intervention_id;
    ELSE
      v_old_inter_id := OLD.intervention_sur_site_id;
    END IF;
  END IF;

  IF (TG_OP = 'INSERT' OR TG_OP = 'UPDATE') THEN
    IF (TG_TABLE_NAME = 'interventions_lignes_sur_site' OR TG_TABLE_NAME = 'abonnements' OR TG_TABLE_NAME = 'magic_tickets') THEN
      v_new_inter_id := NEW.intervention_id;
    ELSE
      v_new_inter_id := NEW.intervention_sur_site_id;
    END IF;
  END IF;

  IF v_old_inter_id IS NOT NULL THEN
    PERFORM public.perform_single_intervention_recalc(v_old_inter_id);
  END IF;

  IF v_new_inter_id IS NOT NULL AND v_new_inter_id IS DISTINCT FROM v_old_inter_id THEN
    PERFORM public.perform_single_intervention_recalc(v_new_inter_id);
  END IF;

  RETURN NULL;
END;
$$ LANGUAGE plpgsql;


-- 5. RATTACHEMENT DES TRIGGERS
DROP TRIGGER IF EXISTS trg_recalc_lines ON public.interventions_lignes_sur_site;
CREATE TRIGGER trg_recalc_lines
AFTER INSERT OR UPDATE OR DELETE ON public.interventions_lignes_sur_site
FOR EACH ROW EXECUTE FUNCTION public.recalculate_intervention_totals();

DROP TRIGGER IF EXISTS trg_recalc_produits ON public.produits_intervention;
CREATE TRIGGER trg_recalc_produits
AFTER INSERT OR UPDATE OR DELETE ON public.produits_intervention
FOR EACH ROW EXECUTE FUNCTION public.recalculate_intervention_totals();

DROP TRIGGER IF EXISTS trg_recalc_abonnements ON public.abonnements;
CREATE TRIGGER trg_recalc_abonnements
AFTER INSERT OR UPDATE OR DELETE ON public.abonnements
FOR EACH ROW EXECUTE FUNCTION public.recalculate_intervention_totals();

DROP TRIGGER IF EXISTS trg_recalc_magic_tickets ON public.magic_tickets;
CREATE TRIGGER trg_recalc_magic_tickets
AFTER INSERT OR UPDATE OR DELETE ON public.magic_tickets
FOR EACH ROW EXECUTE FUNCTION public.recalculate_intervention_totals();

DROP TRIGGER IF EXISTS trg_recalc_inter_presta ON public.inter_presta;
CREATE TRIGGER trg_recalc_inter_presta
AFTER INSERT OR UPDATE OR DELETE ON public.inter_presta
FOR EACH ROW EXECUTE FUNCTION public.recalculate_intervention_totals();


-- 6. RECALCUL AUTOMATIQUE DE TOUTES LES INTERVENTIONS EXISTANTES EN BASE
DO $$
DECLARE
  rec RECORD;
BEGIN
  FOR rec IN (SELECT id FROM public.interventions_sur_site) LOOP
    PERFORM public.perform_single_intervention_recalc(rec.id);
  END LOOP;
END $$;
