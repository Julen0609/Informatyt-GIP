-- Migration: Add prix_achat column to produits_intervention table for margin calculations
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' 
      AND table_name = 'produits_intervention' 
      AND column_name = 'prix_achat'
  ) THEN
    ALTER TABLE public.produits_intervention ADD COLUMN prix_achat NUMERIC DEFAULT 0;
  END IF;
END $$;
