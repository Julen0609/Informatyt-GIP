ALTER TABLE public.produits_types 
ADD COLUMN IF NOT EXISTS description TEXT NULL;

ALTER TABLE public.interventions_types_sur_site
ADD COLUMN IF NOT EXISTS description TEXT NULL;

ALTER TABLE public.inter_presta
ADD COLUMN IF NOT EXISTS ca_ht NUMERIC(10,2) DEFAULT 0;
