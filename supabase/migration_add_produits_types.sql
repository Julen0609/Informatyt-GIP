-- 1. Create table for predefined catalog products (produits_types)
CREATE TABLE IF NOT EXISTS public.produits_types (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nom TEXT NOT NULL,
  prix_vente_ht NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  prix_achat_ht NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  is_archived BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Ensure materiel_id in interventions_sur_site is nullable for direct client interventions
ALTER TABLE public.interventions_sur_site
ALTER COLUMN materiel_id DROP NOT NULL;

-- 3. Enable RLS policy
ALTER TABLE public.produits_types ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow all for authenticated/anon users on produits_types" ON public.produits_types;
CREATE POLICY "Allow all for authenticated/anon users on produits_types"
ON public.produits_types FOR ALL USING (true) WITH CHECK (true);

-- 4. Insert initial default Produits Types if table is empty
INSERT INTO public.produits_types (nom, prix_vente_ht, prix_achat_ht)
SELECT * FROM (VALUES
  ('SSD 500GB', 45.00, 25.00),
  ('SSD 1TB', 85.00, 50.00),
  ('Chargeur PC Universal 65W', 35.00, 15.00),
  ('Barrette RAM 8GB DDR4', 30.00, 15.00),
  ('Clavier / Souris Sans Fil', 25.00, 12.00),
  ('Câble HDMI 2m', 15.00, 5.00)
) AS default_items(nom, prix_vente_ht, prix_achat_ht)
WHERE NOT EXISTS (SELECT 1 FROM public.produits_types LIMIT 1);
