-- 1. Create table for multi-service lines per intervention
CREATE TABLE IF NOT EXISTS public.interventions_lignes_sur_site (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  intervention_id UUID NOT NULL REFERENCES public.interventions_sur_site(id) ON DELETE CASCADE,
  inter_type_id UUID REFERENCES public.interventions_types_sur_site(id) ON DELETE SET NULL,
  nom_prestation TEXT NOT NULL,
  prix_ht NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  quantite NUMERIC(10,2) NOT NULL DEFAULT 1.00,
  duree_minutes INTEGER DEFAULT 0,
  is_hourly BOOLEAN DEFAULT false,
  is_temp BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Add columns to interventions_sur_site (Financial totals & direct client link)
ALTER TABLE public.interventions_sur_site
ADD COLUMN IF NOT EXISTS total_ca_ht NUMERIC(10,2) NOT NULL DEFAULT 0.00,
ADD COLUMN IF NOT EXISTS total_charges_ht NUMERIC(10,2) NOT NULL DEFAULT 0.00,
ADD COLUMN IF NOT EXISTS total_marge_ht NUMERIC(10,2) NOT NULL DEFAULT 0.00,
ADD COLUMN IF NOT EXISTS client_id UUID REFERENCES public.clients(id) ON DELETE SET NULL;

-- 3. Enable RLS and permissions
ALTER TABLE public.interventions_lignes_sur_site ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow all for authenticated/anon users on interventions_lignes_sur_site" ON public.interventions_lignes_sur_site;
CREATE POLICY "Allow all for authenticated/anon users on interventions_lignes_sur_site"
ON public.interventions_lignes_sur_site FOR ALL USING (true) WITH CHECK (true);

-- 4. Trigger function to automatically recalculate CA HT, Charges HT, and Marge HT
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

-- 5. Attach triggers to tables
DROP TRIGGER IF EXISTS trg_recalc_lines ON public.interventions_lignes_sur_site;
CREATE TRIGGER trg_recalc_lines
AFTER INSERT OR UPDATE OR DELETE ON public.interventions_lignes_sur_site
FOR EACH ROW EXECUTE FUNCTION public.recalculate_intervention_totals();

DROP TRIGGER IF EXISTS trg_recalc_produits ON public.produits_intervention;
CREATE TRIGGER trg_recalc_produits
AFTER INSERT OR UPDATE OR DELETE ON public.produits_intervention
FOR EACH ROW EXECUTE FUNCTION public.recalculate_intervention_totals();

DROP TRIGGER IF EXISTS trg_recalc_inter_presta ON public.inter_presta;
CREATE TRIGGER trg_recalc_inter_presta
AFTER INSERT OR UPDATE OR DELETE ON public.inter_presta
FOR EACH ROW EXECUTE FUNCTION public.recalculate_intervention_totals();
