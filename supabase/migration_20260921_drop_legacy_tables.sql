-- ==============================================================================
-- Migration : Nettoyage des anciennes tables comptes matériel
-- À exécuter UNIQUEMENT APRÈS la migration des données vers comptes_client
-- ==============================================================================

DROP TABLE IF EXISTS public.mails_materiel CASCADE;
DROP TABLE IF EXISTS public.navigateurs_materiel CASCADE;
