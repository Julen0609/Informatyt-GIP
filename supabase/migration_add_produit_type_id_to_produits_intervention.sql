-- ==============================================================================
-- Migration : Ajout de la liaison produit_type_id sur la table produits_intervention
-- Permet de relier les produits d'interventions au catalogue produits_types
-- ==============================================================================

-- 1. Ajout de la colonne produit_type_id
ALTER TABLE public.produits_intervention
ADD COLUMN IF NOT EXISTS produit_type_id UUID REFERENCES public.produits_types(id) ON DELETE SET NULL;

-- 2. Création de l'index pour optimiser les jointures et statistiques
CREATE INDEX IF NOT EXISTS idx_produits_intervention_produit_type_id
ON public.produits_intervention(produit_type_id);

-- 3. Rétro-liaison automatique (Backfill) des produits existants avec le catalogue par correspondance de nom
UPDATE public.produits_intervention pi
SET produit_type_id = pt.id
FROM public.produits_types pt
WHERE LOWER(TRIM(pi.nom_produit)) = LOWER(TRIM(pt.nom))
  AND pi.produit_type_id IS NULL;
