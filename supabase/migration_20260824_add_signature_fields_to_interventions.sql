-- Migration: Add signatures (dépôt & retrait) to interventions_sur_site
ALTER TABLE public.interventions_sur_site 
ADD COLUMN IF NOT EXISTS signature_depot TEXT,
ADD COLUMN IF NOT EXISTS signataire_depot TEXT,
ADD COLUMN IF NOT EXISTS date_depot TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS signature_retrait TEXT,
ADD COLUMN IF NOT EXISTS signataire_retrait TEXT,
ADD COLUMN IF NOT EXISTS date_retrait TIMESTAMPTZ;

COMMENT ON COLUMN public.interventions_sur_site.signature_depot IS 'Image base64 de la signature client au dépôt';
COMMENT ON COLUMN public.interventions_sur_site.signataire_depot IS 'Nom du signataire au dépôt';
COMMENT ON COLUMN public.interventions_sur_site.date_depot IS 'Date et heure de la signature au dépôt';
COMMENT ON COLUMN public.interventions_sur_site.signature_retrait IS 'Image base64 de la signature client au retrait';
COMMENT ON COLUMN public.interventions_sur_site.signataire_retrait IS 'Nom du signataire au retrait';
COMMENT ON COLUMN public.interventions_sur_site.date_retrait IS 'Date et heure du retrait client / signature de remise';
