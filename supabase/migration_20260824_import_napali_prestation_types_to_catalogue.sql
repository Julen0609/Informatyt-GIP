-- ==============================================================================
-- MIGRATION SCRIPT: IMPORT PRESTATION_TYPE (Napali) -> INTERVENTIONS_TYPES_SUR_SITE (Catalogue GIP)
-- Catalogue Group : 1c1d16b4-03f9-4e6b-890f-5ea58815d359
-- Tous les types importés sont marqués comme archivés (is_archived = true)
-- ==============================================================================

BEGIN;

-- 1. IMPORTATION DES TYPES D'INTERVENTION NAPALI DANS LE CATALOGUE GIP
INSERT INTO public.interventions_types_sur_site (
    id,
    nom,
    description,
    prix_ht,
    is_hourly,
    is_temp,
    is_archived,
    catalogue_group_id,
    created_at
)
SELECT 
    pt.id,
    pt.nom,
    'Importé depuis Napali' AS description,
    0 AS prix_ht,
    false AS is_hourly,
    false AS is_temp,
    true AS is_archived,
    '1c1d16b4-03f9-4e6b-890f-5ea58815d359'::uuid AS catalogue_group_id,
    COALESCE(pt.created_at, NOW()) AS created_at
FROM public.prestation_type pt
ON CONFLICT (id) DO UPDATE SET
    nom = EXCLUDED.nom,
    catalogue_group_id = EXCLUDED.catalogue_group_id,
    is_archived = EXCLUDED.is_archived;


-- 2. LIER LES LIGNES D'INTERVENTION EXISTANTES (interventions_lignes_sur_site) AUX TYPES DU CATALOGUE
-- Raccorde la clé étrangère inter_type_id pour toutes les lignes migrées depuis prestatype_inter_napali
UPDATE public.interventions_lignes_sur_site ils
SET inter_type_id = pin.prestation_type_id
FROM public.prestatype_inter_napali pin
JOIN public.prestation_type pt ON pt.id = pin.prestation_type_id
WHERE ils.intervention_id = pin.intervention_id
  AND (ils.nom_prestation = pt.nom OR ils.inter_type_id IS NULL);

COMMIT;
