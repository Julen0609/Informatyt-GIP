-- Migration: Add produits_intervention table
CREATE TABLE IF NOT EXISTS public.produits_intervention (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  intervention_sur_site_id UUID REFERENCES public.interventions_sur_site(id) ON DELETE CASCADE,
  nom_produit TEXT NOT NULL,
  type_transaction TEXT NOT NULL CHECK (type_transaction IN ('vente', 'reprise')),
  prix_unitaire NUMERIC NOT NULL DEFAULT 0,
  quantite NUMERIC NOT NULL DEFAULT 1,
  materiel_id UUID REFERENCES public.materiels(id) ON DELETE SET NULL,
  remise NUMERIC NOT NULL DEFAULT 0,
  prix_achat NUMERIC NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS and add public policies
ALTER TABLE public.produits_intervention ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public select on produits_intervention" ON public.produits_intervention;
CREATE POLICY "Allow public select on produits_intervention" ON public.produits_intervention FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow public insert on produits_intervention" ON public.produits_intervention;
CREATE POLICY "Allow public insert on produits_intervention" ON public.produits_intervention FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public update on produits_intervention" ON public.produits_intervention;
CREATE POLICY "Allow public update on produits_intervention" ON public.produits_intervention FOR UPDATE USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public delete on produits_intervention" ON public.produits_intervention;
CREATE POLICY "Allow public delete on produits_intervention" ON public.produits_intervention FOR DELETE USING (true);
