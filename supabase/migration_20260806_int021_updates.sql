-- Migration for Ticket INT021
-- 1. Add is_offert and is_aligned columns to interventions_lignes_sur_site
ALTER TABLE public.interventions_lignes_sur_site
ADD COLUMN IF NOT EXISTS is_offert BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS is_aligned BOOLEAN NOT NULL DEFAULT false;

-- 2. Ensure point_de_vente_id column exists on clients and points_de_vente permissions
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' 
      AND table_name = 'clients' 
      AND column_name = 'point_de_vente_id'
  ) THEN
    ALTER TABLE public.clients ADD COLUMN point_de_vente_id UUID REFERENCES public.points_de_vente(id) ON DELETE SET NULL;
  END IF;
END $$;

ALTER TABLE public.points_de_vente ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "GIP_all_points_de_vente" ON public.points_de_vente;
CREATE POLICY "GIP_all_points_de_vente" ON public.points_de_vente FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);


-- 3. Add 'Offerte' intervention type category if it doesn't exist
INSERT INTO public.interventions_types_sur_site (nom, prix_ht, is_hourly)
SELECT 'Offerte', 0.00, false
WHERE NOT EXISTS (
  SELECT 1 FROM public.interventions_types_sur_site WHERE LOWER(nom) = 'offerte'
);

-- 4. Update recalculate_intervention_totals trigger function to account for per-line is_aligned and is_offert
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

  -- 1. Sum service lines (taking into account is_aligned +20% and is_offert = 0€)
  SELECT COALESCE(SUM(
    CASE 
      WHEN is_offert THEN 0.00
      WHEN is_aligned THEN (prix_ht * 1.20) * quantite
      ELSE prix_ht * quantite
    END
  ), 0.00)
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
