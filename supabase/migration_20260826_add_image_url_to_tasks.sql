-- Migration: Add image_url to catalogue_taches and intervention_taches
-- Date: 2026-08-26

ALTER TABLE public.catalogue_taches 
ADD COLUMN IF NOT EXISTS image_url TEXT NULL;

ALTER TABLE public.intervention_taches 
ADD COLUMN IF NOT EXISTS image_url TEXT NULL;
