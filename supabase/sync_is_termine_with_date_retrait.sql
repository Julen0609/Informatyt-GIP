-- ==============================================================================
-- Synchronisation : passer is_termine = true pour les interventions avec date_retrait
-- ==============================================================================

-- 1. Vérification préalable : voir le nombre d'interventions concernées
SELECT COUNT(*) AS interventions_a_mettre_a_jour
FROM public.interventions_sur_site
WHERE date_retrait IS NOT NULL
  AND (is_termine IS FALSE OR is_termine IS NULL);

-- 2. Mise à jour : passer is_termine = true et aligner date_retour_estimee si nulle
UPDATE public.interventions_sur_site
SET 
  is_termine = true,
  date_retour_estimee = COALESCE(date_retour_estimee, date_retrait)
WHERE date_retrait IS NOT NULL
  AND (is_termine IS FALSE OR is_termine IS NULL);

-- 3. Vérification post-exécution : doit retourner 0
SELECT COUNT(*) AS interventions_restantes_non_synchronisees
FROM public.interventions_sur_site
WHERE date_retrait IS NOT NULL
  AND (is_termine IS FALSE OR is_termine IS NULL);
