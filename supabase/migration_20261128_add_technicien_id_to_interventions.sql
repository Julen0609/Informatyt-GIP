ALTER TABLE public.interventions_sur_site
ADD COLUMN IF NOT EXISTS technicien_id UUID REFERENCES public.techniciens(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_interventions_sur_site_technicien_id
ON public.interventions_sur_site(technicien_id);

