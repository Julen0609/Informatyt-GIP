-- Migration SQL Complète & Sécurisée
-- Ne déclenche le calcul QUE si une intervention est assignée (intervention_id IS NOT NULL)

-- 1. COLONNE OPTIONNELLE SUR INTERVENTIONS_SUR_SITE
ALTER TABLE public.interventions_sur_site
ADD COLUMN IF NOT EXISTS date_retour_estimee TIMESTAMPTZ;

-- 2. AJOUT DES COLONNES COMMERCIALES MANQUANTES SUR CHAQUE TABLE
ALTER TABLE public.interventions_lignes_sur_site
ADD COLUMN IF NOT EXISTS remise NUMERIC(10,2) NOT NULL DEFAULT 0.00;

ALTER TABLE public.produits_intervention
ADD COLUMN IF NOT EXISTS is_offert BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS is_aligned BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.abonnements
ADD COLUMN IF NOT EXISTS is_aligned BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS remise NUMERIC(10,2) NOT NULL DEFAULT 0.00,
ADD COLUMN IF NOT EXISTS intervention_id UUID REFERENCES public.interventions_sur_site(id) ON DELETE CASCADE;

ALTER TABLE public.magic_tickets
ADD COLUMN IF NOT EXISTS is_offert BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS is_aligned BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS remise NUMERIC(10,2) NOT NULL DEFAULT 0.00,
ADD COLUMN IF NOT EXISTS is_paye BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN IF NOT EXISTS is_paid BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN IF NOT EXISTS paye BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN IF NOT EXISTS intervention_id UUID REFERENCES public.interventions_sur_site(id) ON DELETE CASCADE;


-- 2. FONCTION INTERNE DE RECALCUL D'UNE INTERVENTION (SI ET SEULEMENT SI ID NOT NULL)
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
  -- Si aucun ID d'intervention n'est fourni, ne rien faire
  IF p_intervention_id IS NULL THEN
    RETURN;
  END IF;

  -- 1. Prestations de service (interventions_lignes_sur_site)
  SELECT COALESCE(SUM(
    CASE 
      WHEN COALESCE(is_offert, false) THEN 0.00
      ELSE GREATEST(0.00, (CASE WHEN COALESCE(is_aligned, false) THEN prix_ht * 1.20 ELSE prix_ht END - COALESCE(remise, 0.00))) * quantite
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
        WHEN type_transaction = 'vente' THEN GREATEST(0.00, (CASE WHEN COALESCE(is_aligned, false) THEN prix_unitaire * 1.20 ELSE prix_unitaire END - COALESCE(remise, 0.00))) * quantite
        ELSE -GREATEST(0.00, (CASE WHEN COALESCE(is_aligned, false) THEN prix_unitaire * 1.20 ELSE prix_unitaire END - COALESCE(remise, 0.00))) * quantite
      END
    ), 0.00),
    COALESCE(SUM(prix_achat * quantite), 0.00)
  INTO v_produits_ca_ht, v_produits_achats_ht
  FROM public.produits_intervention
  WHERE intervention_sur_site_id = p_intervention_id;

  -- 3. Abonnements AntiVirus BDF (abonnements)
  SELECT COALESCE(SUM(
    CASE 
      WHEN COALESCE(is_gift, false) THEN 0.00
      ELSE GREATEST(0.00, (CASE WHEN COALESCE(is_aligned, false) THEN prix_client * 1.20 ELSE prix_client END - COALESCE(remise, 0.00)))
    END
  ), 0.00)
  INTO v_abonnements_ht
  FROM public.abonnements
  WHERE intervention_id = p_intervention_id;

  -- 4. Tickets Magic (magic_tickets)
  SELECT COALESCE(SUM(
    CASE 
      WHEN COALESCE(is_offert, false) THEN 0.00
      ELSE GREATEST(0.00, (CASE WHEN COALESCE(is_aligned, false) THEN prix * 1.20 ELSE prix END - COALESCE(remise, 0.00)))
    END
  ), 0.00)
  INTO v_tickets_ht
  FROM public.magic_tickets
  WHERE intervention_id = p_intervention_id;

  -- 5. Partenaires sous-traitants (inter_presta)
  SELECT COALESCE(SUM(cout_prestation), 0.00)
  INTO v_prestas_cout_ht
  FROM public.inter_presta
  WHERE intervention_sur_site_id = p_intervention_id;

  -- Totaux généraux
  v_total_ca := v_services_ht + v_produits_ca_ht + v_abonnements_ht + v_tickets_ht;
  v_total_charges := v_produits_achats_ht + v_prestas_cout_ht;

  -- Enregistrement sur l'intervention parente
  UPDATE public.interventions_sur_site
  SET 
    total_ca_ht = v_total_ca,
    total_charges_ht = v_total_charges,
    total_marge_ht = (v_total_ca - v_total_charges)
  WHERE id = p_intervention_id;
END;
$$ LANGUAGE plpgsql;


-- 3. FONCTION DECLENCHEUR GENERAL (INSERT / UPDATE / DELETE)
CREATE OR REPLACE FUNCTION public.recalculate_intervention_totals()
RETURNS TRIGGER AS $$
DECLARE
  v_old_inter_id UUID := NULL;
  v_new_inter_id UUID := NULL;
BEGIN
  -- Extraire l'intervention_id d'AVANT modification ou suppression
  IF (TG_OP = 'DELETE' OR TG_OP = 'UPDATE') THEN
    IF (TG_TABLE_NAME = 'interventions_lignes_sur_site' OR TG_TABLE_NAME = 'abonnements' OR TG_TABLE_NAME = 'magic_tickets') THEN
      v_old_inter_id := OLD.intervention_id;
    ELSE
      v_old_inter_id := OLD.intervention_sur_site_id;
    END IF;
  END IF;

  -- Extraire l'intervention_id d'APRÈS ajout ou modification
  IF (TG_OP = 'INSERT' OR TG_OP = 'UPDATE') THEN
    IF (TG_TABLE_NAME = 'interventions_lignes_sur_site' OR TG_TABLE_NAME = 'abonnements' OR TG_TABLE_NAME = 'magic_tickets') THEN
      v_new_inter_id := NEW.intervention_id;
    ELSE
      v_new_inter_id := NEW.intervention_sur_site_id;
    END IF;
  END IF;

  -- Recalculer pour l'ancienne intervention si elle existe
  IF v_old_inter_id IS NOT NULL THEN
    PERFORM public.perform_single_intervention_recalc(v_old_inter_id);
  END IF;

  -- Recalculer pour la nouvelle intervention si elle existe (et différente)
  IF v_new_inter_id IS NOT NULL AND v_new_inter_id IS DISTINCT FROM v_old_inter_id THEN
    PERFORM public.perform_single_intervention_recalc(v_new_inter_id);
  END IF;

  RETURN NULL;
END;
$$ LANGUAGE plpgsql;


-- 4. ATTACHEMENT DES DECLENCHEURS SUR LES 5 TABLES (SEULEMENT S'ILS N'EXISTENT PAS DÉJÀ)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_recalc_lines') THEN
    CREATE TRIGGER trg_recalc_lines
    AFTER INSERT OR UPDATE OR DELETE ON public.interventions_lignes_sur_site
    FOR EACH ROW EXECUTE FUNCTION public.recalculate_intervention_totals();
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_recalc_produits') THEN
    CREATE TRIGGER trg_recalc_produits
    AFTER INSERT OR UPDATE OR DELETE ON public.produits_intervention
    FOR EACH ROW EXECUTE FUNCTION public.recalculate_intervention_totals();
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_recalc_inter_presta') THEN
    CREATE TRIGGER trg_recalc_inter_presta
    AFTER INSERT OR UPDATE OR DELETE ON public.inter_presta
    FOR EACH ROW EXECUTE FUNCTION public.recalculate_intervention_totals();
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_recalc_abonnements') THEN
    CREATE TRIGGER trg_recalc_abonnements
    AFTER INSERT OR UPDATE OR DELETE ON public.abonnements
    FOR EACH ROW EXECUTE FUNCTION public.recalculate_intervention_totals();
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_recalc_magic_tickets') THEN
    CREATE TRIGGER trg_recalc_magic_tickets
    AFTER INSERT OR UPDATE OR DELETE ON public.magic_tickets
    FOR EACH ROW EXECUTE FUNCTION public.recalculate_intervention_totals();
  END IF;
END $$;
