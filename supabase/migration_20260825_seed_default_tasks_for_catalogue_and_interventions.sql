-- Migration: Seed default tasks for existing catalogue items and intervention lines
-- Date: 2026-08-25

-- 1. Insérer 1 tâche par défaut dans catalogue_taches pour toutes les prestations du catalogue si aucune tâche n'existe
INSERT INTO public.catalogue_taches (catalogue_item_id, catalogue_type, nom, ordre)
SELECT 
    i.id,
    'prestation',
    i.nom,
    0
FROM public.interventions_types_sur_site i
WHERE NOT EXISTS (
    SELECT 1 
    FROM public.catalogue_taches ct 
    WHERE ct.catalogue_item_id = i.id 
      AND ct.catalogue_type = 'prestation'
);

-- 2. Insérer 1 tâche par défaut dans catalogue_taches pour tous les produits du catalogue si aucune tâche n'existe
INSERT INTO public.catalogue_taches (catalogue_item_id, catalogue_type, nom, ordre)
SELECT 
    p.id,
    'produit',
    p.nom,
    0
FROM public.produits_types p
WHERE NOT EXISTS (
    SELECT 1 
    FROM public.catalogue_taches ct 
    WHERE ct.catalogue_item_id = p.id 
      AND ct.catalogue_type = 'produit'
);

-- 3. Insérer 1 tâche par défaut dans intervention_taches pour toutes les lignes de prestations d'interventions existantes
INSERT INTO public.intervention_taches (
    intervention_id,
    catalogue_item_id,
    catalogue_type,
    nom,
    ordre,
    is_completed
)
SELECT 
    ils.intervention_id,
    ils.inter_type_id,
    'prestation',
    ils.nom_prestation,
    0,
    false
FROM public.interventions_lignes_sur_site ils
WHERE ils.intervention_id IS NOT NULL 
  AND ils.nom_prestation IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 
    FROM public.intervention_taches it 
    WHERE it.intervention_id = ils.intervention_id 
      AND (
        it.nom = ils.nom_prestation 
        OR (ils.inter_type_id IS NOT NULL AND it.catalogue_item_id = ils.inter_type_id)
      )
);

-- 4. Insérer 1 tâche par défaut dans intervention_taches pour toutes les lignes de produits d'interventions existantes
INSERT INTO public.intervention_taches (
    intervention_id,
    catalogue_item_id,
    catalogue_type,
    nom,
    ordre,
    is_completed
)
SELECT 
    pi.intervention_sur_site_id,
    pi.produit_type_id,
    'produit',
    pi.nom_produit,
    0,
    false
FROM public.produits_intervention pi
WHERE pi.intervention_sur_site_id IS NOT NULL 
  AND pi.nom_produit IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 
    FROM public.intervention_taches it 
    WHERE it.intervention_id = pi.intervention_sur_site_id 
      AND (
        it.nom = pi.nom_produit 
        OR (pi.produit_type_id IS NOT NULL AND it.catalogue_item_id = pi.produit_type_id)
      )
);
