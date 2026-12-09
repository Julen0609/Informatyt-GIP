-- Migration: Add is_auto_entrepreneur column to techniciens table
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' 
      AND table_name = 'techniciens' 
      AND column_name = 'is_auto_entrepreneur'
  ) THEN
    ALTER TABLE public.techniciens ADD COLUMN is_auto_entrepreneur BOOLEAN DEFAULT false;
  END IF;
END $$;
