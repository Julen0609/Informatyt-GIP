-- ==============================================================================
-- Migration : Ajout du champ reference_apple sur la table materiels
-- Ticket : MAT022
-- ==============================================================================

ALTER TABLE public.materiels 
ADD COLUMN IF NOT EXISTS reference_apple TEXT;

COMMENT ON COLUMN public.materiels.reference_apple IS 'Référence Apple du matériel (format A + 4 chiffres, ex: A1234)';
