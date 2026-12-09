-- Migration: Add is_trsh column to interventions_sur_site table
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' 
      AND table_name = 'interventions_sur_site' 
      AND column_name = 'is_trsh'
  ) THEN
    ALTER TABLE public.interventions_sur_site ADD COLUMN is_trsh BOOLEAN DEFAULT false;
  END IF;
END $$;
