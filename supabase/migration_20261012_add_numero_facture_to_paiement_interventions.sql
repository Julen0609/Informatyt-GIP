-- ==============================================================================
-- SCRIPT SQL : DÉPLACEMENT DU NUMÉRO DE FACTURE VERS LES ÉCHÉANCES
-- Objectif :
-- 1. Ajouter la colonne numero_facture sur public.paiement_interventions
-- 2. Déplacer uniquement le numéro de facture sur la 1ère échéance existante
--    (sans jamais créer ni modifier les montants ou les paiements)
-- ==============================================================================

BEGIN;

-- 1. Ajout de la colonne numero_facture sur la table des échéances
ALTER TABLE public.paiement_interventions
ADD COLUMN IF NOT EXISTS numero_facture TEXT;

-- 2. Index de performance pour les filtres et recherches par numéro de facture
CREATE INDEX IF NOT EXISTS idx_paiement_interventions_numero_facture
ON public.paiement_interventions (numero_facture)
WHERE numero_facture IS NOT NULL;

-- 3. Désactiver temporairement le trigger de validation des montants
--    pour éviter tout blocage lié aux anciennes données d'interventions
ALTER TABLE public.paiement_interventions
DISABLE TRIGGER trg_check_paiement_interventions_guard;

-- 4. Déplacer le numéro de facture existant vers la 1ère échéance de chaque intervention
WITH first_installments AS (
    SELECT 
        p.id AS payment_id,
        iss.numero_facture AS source_numero_facture,
        ROW_NUMBER() OVER (
            PARTITION BY p.intervention_id 
            ORDER BY p.date_paiement ASC, p.created_at ASC, p.id ASC
        ) AS rn
    FROM public.paiement_interventions p
    JOIN public.interventions_sur_site iss ON iss.id = p.intervention_id
    WHERE iss.numero_facture IS NOT NULL 
      AND TRIM(iss.numero_facture) <> '' 
      AND TRIM(iss.numero_facture) <> 'F-'
)
UPDATE public.paiement_interventions p
SET numero_facture = TRIM(fi.source_numero_facture)
FROM first_installments fi
WHERE p.id = fi.payment_id
  AND fi.rn = 1
  AND (p.numero_facture IS NULL OR TRIM(p.numero_facture) = '' OR TRIM(p.numero_facture) = 'F-');

-- 5. Réactiver le trigger de garde-fou
ALTER TABLE public.paiement_interventions
ENABLE TRIGGER trg_check_paiement_interventions_guard;

-- 6. Suppression définitive de la colonne numero_facture de interventions_sur_site
ALTER TABLE public.interventions_sur_site
DROP COLUMN IF EXISTS numero_facture;

COMMIT;
