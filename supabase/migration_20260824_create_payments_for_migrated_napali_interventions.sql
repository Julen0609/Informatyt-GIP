-- ==============================================================================
-- MIGRATION SCRIPT: CRÉATION DES PAIEMENTS POUR LES INTERVENTIONS NAPALI MIGRÉES
-- Table cible : public.paiement_interventions
-- Mode de paiement : 'Virement' pour toutes les interventions Napali
-- ==============================================================================

BEGIN;

-- Insertion des paiements dans la table paiement_interventions pour chaque intervention Napali migrée
INSERT INTO public.paiement_interventions (
    intervention_id,
    date_paiement,
    montant_ht,
    montant_ttc,
    mode_paiement,
    statut,
    notes,
    created_at
)
SELECT 
    i.id AS intervention_id,
    -- Date du paiement : date_virement en priorité, sinon date_recup / date_depot / created_at
    COALESCE(
        i.date_virement::timestamptz,
        i.date_recup::timestamptz,
        i.date_depot::timestamptz,
        i.created_at::timestamptz
    ) AS date_paiement,
    COALESCE(i.ht, 0.00) AS montant_ht,
    COALESCE(i.ttc, i.ht, 0.00) AS montant_ttc,
    -- Mode de paiement : toujours 'Virement' pour Napali
    'Virement' AS mode_paiement,
    'paye' AS statut,
    CASE 
        WHEN i.numero_virement IS NOT NULL AND TRIM(i.numero_virement) != '' 
            THEN 'Virement N° ' || TRIM(i.numero_virement)
        ELSE NULL 
    END AS notes,
    i.created_at
FROM public.interventions_napali i
-- On ne crée le paiement que si l'intervention existe bien dans interventions_sur_site
WHERE EXISTS (
    SELECT 1 FROM public.interventions_sur_site iss WHERE iss.id = i.id
)
-- Évite les doublons si le paiement est déjà enregistré
AND NOT EXISTS (
    SELECT 1 FROM public.paiement_interventions p WHERE p.intervention_id = i.id
);

COMMIT;
