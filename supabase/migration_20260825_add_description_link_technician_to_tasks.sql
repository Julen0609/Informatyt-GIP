-- Migration: Add description, lien, and technicien_id to tasks tables
-- Date: 2026-08-25

-- 1. Add description and lien to catalogue_taches
ALTER TABLE public.catalogue_taches 
ADD COLUMN IF NOT EXISTS description TEXT NULL,
ADD COLUMN IF NOT EXISTS lien TEXT NULL;

-- 2. Add description, lien, and technicien_id to intervention_taches
ALTER TABLE public.intervention_taches 
ADD COLUMN IF NOT EXISTS description TEXT NULL,
ADD COLUMN IF NOT EXISTS lien TEXT NULL,
ADD COLUMN IF NOT EXISTS technicien_id UUID NULL REFERENCES public.techniciens(id) ON DELETE SET NULL;

-- Create index for technicien_id if not exists
CREATE INDEX IF NOT EXISTS idx_intervention_taches_tech ON public.intervention_taches(technicien_id);
