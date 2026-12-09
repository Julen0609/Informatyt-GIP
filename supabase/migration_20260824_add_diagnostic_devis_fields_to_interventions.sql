-- Migration: Add diagnostic and devis fields to interventions_sur_site
ALTER TABLE public.interventions_sur_site 
ADD COLUMN IF NOT EXISTS is_urgent BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS chargeur BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS prediagnostic_client TEXT,
ADD COLUMN IF NOT EXISTS diagnostic_inft TEXT,
ADD COLUMN IF NOT EXISTS devis_envoye BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS numero_devis TEXT;

COMMENT ON COLUMN public.interventions_sur_site.is_urgent IS 'Indique si l''intervention est urgente';
COMMENT ON COLUMN public.interventions_sur_site.chargeur IS 'Indique si le matériel a été déposé avec chargeur';
COMMENT ON COLUMN public.interventions_sur_site.prediagnostic_client IS 'Prédiagnostic initial / constatations client ou groupe';
COMMENT ON COLUMN public.interventions_sur_site.diagnostic_inft IS 'Diagnostic INFT / motif de l''intervention';
COMMENT ON COLUMN public.interventions_sur_site.devis_envoye IS 'Indique si un devis a été envoyé';
COMMENT ON COLUMN public.interventions_sur_site.numero_devis IS 'Numéro de devis associé';
