-- ==============================================================================
-- Migration : Ajout du champ annee sur la table materiels
-- Ticket : MAT019
-- ==============================================================================

ALTER TABLE public.materiels 
ADD COLUMN IF NOT EXISTS annee TEXT;

COMMENT ON COLUMN public.materiels.annee IS 'Année du matériel (ex: 2020, Début 2021), particulièrement utilisé pour les machines Apple';
