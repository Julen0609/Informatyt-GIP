-- ==============================================================================
-- MIGRATION: HIERARCHICAL TASKS & PROCESS EDITOR (CAT006)
-- Ajout de la hiérarchie infinie (parent_id) et support multimédia (video_url)
-- ==============================================================================

-- 1. catalogue_taches
ALTER TABLE public.catalogue_taches
ADD COLUMN IF NOT EXISTS parent_id UUID NULL REFERENCES public.catalogue_taches(id) ON DELETE CASCADE,
ADD COLUMN IF NOT EXISTS video_url TEXT NULL;

CREATE INDEX IF NOT EXISTS idx_catalogue_taches_parent ON public.catalogue_taches(parent_id);

-- 2. intervention_taches
ALTER TABLE public.intervention_taches
ADD COLUMN IF NOT EXISTS parent_id UUID NULL REFERENCES public.intervention_taches(id) ON DELETE CASCADE,
ADD COLUMN IF NOT EXISTS video_url TEXT NULL;

CREATE INDEX IF NOT EXISTS idx_intervention_taches_parent ON public.intervention_taches(parent_id);
