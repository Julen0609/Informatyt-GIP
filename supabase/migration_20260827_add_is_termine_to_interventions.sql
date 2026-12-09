-- Migration: Add is_termine and date_effective generated column for hybrid ordering (INT051)
ALTER TABLE public.interventions_sur_site 
ADD COLUMN IF NOT EXISTS is_termine BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN public.interventions_sur_site.is_termine IS 'Indique si l intervention est terminee / cloturee';

-- Rétroactivité : passer à is_termine = true toutes les anciennes interventions ayant déjà une date de retrait
UPDATE public.interventions_sur_site 
SET is_termine = true 
WHERE date_retrait IS NOT NULL AND (is_termine IS FALSE OR is_termine IS NULL);

-- Hybrid date column for ordering:
-- If finished (is_termine is true or date_retrait is set): uses date_retrait (or date_retour_estimee if date_retrait is null)
-- Otherwise: uses date_du_bon (or created_at if date_du_bon is null)
ALTER TABLE public.interventions_sur_site
ADD COLUMN IF NOT EXISTS date_effective TIMESTAMPTZ GENERATED ALWAYS AS (
  CASE 
    WHEN (is_termine IS TRUE OR date_retrait IS NOT NULL) THEN COALESCE(date_retrait, date_retour_estimee, date_du_bon, created_at)
    ELSE COALESCE(date_du_bon, created_at)
  END
) STORED;

CREATE INDEX IF NOT EXISTS idx_interventions_date_effective ON public.interventions_sur_site (date_effective DESC);

COMMENT ON COLUMN public.interventions_sur_site.date_effective IS 'Date de tri hybride indexee (date_retrait si termine, sinon date_du_bon)';
