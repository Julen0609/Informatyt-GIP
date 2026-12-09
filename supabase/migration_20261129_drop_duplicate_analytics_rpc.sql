-- ==============================================================================
-- FIX: Suppression des anciennes surcharges (overloads) de get_unified_analytics_stats
-- Résout l'erreur PostgREST PGRST203 / PostgreSQL 42725 ("function is not unique")
-- ==============================================================================

DROP FUNCTION IF EXISTS public.get_unified_analytics_stats(DATE, DATE, TEXT, TEXT, UUID[], UUID[], UUID[], UUID[], BOOLEAN, TEXT[], BOOLEAN, TEXT, TEXT);
DROP FUNCTION IF EXISTS public.get_unified_analytics_stats(DATE, DATE, TEXT, TEXT, UUID[], UUID[], UUID[], UUID[], BOOLEAN, TEXT, TEXT, BOOLEAN, UUID[], TEXT);

-- Recharger le cache schéma PostgREST
NOTIFY pgrst, 'reload schema';

