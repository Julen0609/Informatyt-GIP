-- ==============================================================================
-- MIGRATION: LIER DIRECTEMENT LES TÂCHES AUX LIGNES DE PRESTATIONS ET PRODUITS
-- + SUPPRESSION DE completed_by REDONDANT (REMPLACÉ PAR technicien_id)
-- ==============================================================================

-- 1. Ajouter les colonnes de clés étrangères directes vers les lignes de l'intervention
ALTER TABLE public.intervention_taches 
ADD COLUMN IF NOT EXISTS prestation_ligne_id UUID NULL REFERENCES public.interventions_lignes_sur_site(id) ON DELETE CASCADE,
ADD COLUMN IF NOT EXISTS produit_ligne_id UUID NULL REFERENCES public.produits_intervention(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_intervention_taches_presta_line ON public.intervention_taches(prestation_ligne_id);
CREATE INDEX IF NOT EXISTS idx_intervention_taches_prod_line ON public.intervention_taches(produit_ligne_id);

-- 2. Rattacher rétroactivement les tâches existantes à leur prestation_ligne_id
UPDATE public.intervention_taches it
SET prestation_ligne_id = ils.id
FROM public.interventions_lignes_sur_site ils
WHERE it.intervention_id = ils.intervention_id
  AND (it.catalogue_item_id = ils.inter_type_id OR it.nom = ils.nom_prestation)
  AND it.prestation_ligne_id IS NULL;

-- 3. Rattacher rétroactivement les tâches existantes à leur produit_ligne_id
UPDATE public.intervention_taches it
SET produit_ligne_id = pi.id
FROM public.produits_intervention pi
WHERE it.intervention_id = pi.intervention_sur_site_id
  AND (it.catalogue_item_id = pi.produit_type_id OR it.nom = pi.nom_produit)
  AND it.produit_ligne_id IS NULL;

-- 4. Pour les lignes de prestations n'ayant pas encore de tâche, en créer une liée avec prestation_ligne_id
INSERT INTO public.intervention_taches (
    intervention_id,
    prestation_ligne_id,
    catalogue_item_id,
    catalogue_type,
    nom,
    ordre,
    is_completed
)
SELECT 
    ils.intervention_id,
    ils.id,
    ils.inter_type_id,
    'prestation',
    ils.nom_prestation,
    0,
    false
FROM public.interventions_lignes_sur_site ils
WHERE NOT EXISTS (
    SELECT 1 
    FROM public.intervention_taches it 
    WHERE it.prestation_ligne_id = ils.id
);

-- 5. Pour les lignes de produits n'ayant pas encore de tâche, en créer une liée avec produit_ligne_id
INSERT INTO public.intervention_taches (
    intervention_id,
    produit_ligne_id,
    catalogue_item_id,
    catalogue_type,
    nom,
    ordre,
    is_completed
)
SELECT 
    pi.intervention_sur_site_id,
    pi.id,
    pi.produit_type_id,
    'produit',
    pi.nom_produit,
    0,
    false
FROM public.produits_intervention pi
WHERE NOT EXISTS (
    SELECT 1 
    FROM public.intervention_taches it 
    WHERE it.produit_ligne_id = pi.id
);

-- 6. Supprimer la colonne redondante completed_by (le technicien_id est la référence officielle)
ALTER TABLE public.intervention_taches 
DROP COLUMN IF EXISTS completed_by;
