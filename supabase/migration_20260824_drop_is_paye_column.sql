-- ======================================================================================
-- MIGRATION: DROP OBSOLETE is_paye COLUMN FROM interventions_sur_site
-- Date: 2026-08-24
-- Description: Payment statuses are now solely tracked in public.paiement_interventions.
-- ======================================================================================

ALTER TABLE public.interventions_sur_site
DROP COLUMN IF EXISTS is_paye;
