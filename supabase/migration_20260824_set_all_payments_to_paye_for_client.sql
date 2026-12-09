-- ==============================================================================
-- SCRIPT : PASSER TOUS LES PAIEMENTS DU CLIENT EN STATUT 'PAYÉ'
-- Client : 305e0b1a-dd80-4165-8f86-b54c48bdb76d
-- ==============================================================================

BEGIN;

-- 1. Mettre à jour tous les paiements existants de ce client à 'paye'
UPDATE public.paiement_interventions p
SET statut = 'paye',
    updated_at = NOW()
FROM public.interventions_sur_site i
WHERE p.intervention_id = i.id
  AND i.client_id = '305e0b1a-dd80-4165-8f86-b54c48bdb76d'::uuid
  AND (p.statut IS NULL OR p.statut != 'paye');

-- 2. Pour toute intervention de ce client qui n'aurait pas encore de ligne de paiement, en créer une en 'paye'
INSERT INTO public.paiement_interventions (
    intervention_id,
    date_paiement,
    montant_ht,
    montant_ttc,
    mode_paiement,
    statut,
    created_at
)
SELECT 
    i.id,
    COALESCE(i.date_retrait::timestamptz, i.date_depot::timestamptz, i.date_du_bon::timestamptz, i.created_at::timestamptz) AS date_paiement,
    COALESCE(i.total_ca_ht, 0.00) AS montant_ht,
    COALESCE(i.total_ca_ht, 0.00) AS montant_ttc,
    'Virement' AS mode_paiement,
    'paye' AS statut,
    i.created_at
FROM public.interventions_sur_site i
WHERE i.client_id = '305e0b1a-dd80-4165-8f86-b54c48bdb76d'::uuid
  AND NOT EXISTS (
      SELECT 1 FROM public.paiement_interventions p WHERE p.intervention_id = i.id
  );

COMMIT;
