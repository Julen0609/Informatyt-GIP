-- Add numero_facture to interventions_sur_site
ALTER TABLE public.interventions_sur_site
ADD COLUMN IF NOT EXISTS numero_facture TEXT;
