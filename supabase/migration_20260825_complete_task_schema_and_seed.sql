-- ==============================================================================
-- MIGRATION GLOBALE : TÂCHES PRODUITS & PRESTATIONS (CATALOGUE & INTERVENTIONS)
-- + DESCRIPTIONS, LIENS DE DOCUMENTATION ET TECHNICIEN RÉSOLVEUR
-- ==============================================================================

-- 1. Ajout des colonnes sur catalogue_taches (description, lien)
ALTER TABLE public.catalogue_taches 
ADD COLUMN IF NOT EXISTS description TEXT NULL,
ADD COLUMN IF NOT EXISTS lien TEXT NULL;

-- 2. Ajout des colonnes sur intervention_taches (description, lien, technicien_id)
ALTER TABLE public.intervention_taches 
ADD COLUMN IF NOT EXISTS description TEXT NULL,
ADD COLUMN IF NOT EXISTS lien TEXT NULL,
ADD COLUMN IF NOT EXISTS technicien_id UUID NULL REFERENCES public.techniciens(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_intervention_taches_tech ON public.intervention_taches(technicien_id);

-- 3. Initialiser 1 tâche par défaut dans le CATALOGUE pour toutes les PRESTATIONS (si non existante)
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

-- 4. Initialiser 1 tâche par défaut dans le CATALOGUE pour tous les PRODUITS (si non existante)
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

-- 5. Initialiser 1 tâche par défaut dans les INTERVENTIONS EXISTANTES pour chaque PRESTATION (si non existante)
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

-- 6. Initialiser 1 tâche par défaut dans les INTERVENTIONS EXISTANTES pour chaque PRODUIT (si non existante)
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
