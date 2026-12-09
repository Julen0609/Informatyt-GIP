-- ==============================================================================
-- Migration : Ajout du champ taille_ecran sur la table materiels
-- Ticket : MAT020
-- ==============================================================================

ALTER TABLE public.materiels 
ADD COLUMN IF NOT EXISTS taille_ecran TEXT;

COMMENT ON COLUMN public.materiels.taille_ecran IS 'Taille de l''écran de l''appareil en format libre (ex: 13", 15.6", 27")';
