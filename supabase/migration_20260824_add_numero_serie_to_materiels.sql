-- Migration: Add numero_serie to materiels table
ALTER TABLE public.materiels 
ADD COLUMN IF NOT EXISTS numero_serie TEXT;

COMMENT ON COLUMN public.materiels.numero_serie IS 'Numéro de série constructeur (S/N)';
