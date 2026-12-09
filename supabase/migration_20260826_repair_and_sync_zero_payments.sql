-- ==============================================================================
-- SCRIPT SQL : SYNCHRONISATION ET RÉPARATION DES PAIEMENTS À 0€
-- Objectif : Réaligner tous les paiements sur le montant réel des interventions
-- ==============================================================================

BEGIN;

-- 1. Mise à jour des paiements existants à 0€ dont l'intervention possède un montant réel (> 0)
UPDATE public.paiement_interventions p
SET 
    montant_ht = iss.total_ca_ht,
    montant_ttc = CASE 
        WHEN iss.is_sans_tva THEN iss.total_ca_ht
        ELSE ROUND((iss.total_ca_ht * 1.20)::numeric, 2)
    END,
    updated_at = NOW()
FROM public.interventions_sur_site iss
WHERE p.intervention_id = iss.id
  AND (p.montant_ht = 0 OR p.montant_ttc = 0)
  AND iss.total_ca_ht > 0;

-- 2. Création automatique d'une ligne de paiement pour toute intervention qui n'en possèderait pas
INSERT INTO public.paiement_interventions (
    intervention_id,
    date_paiement,
    montant_ht,
    montant_ttc,
    mode_paiement,
    statut,
    notes,
    created_at,
    updated_at
)
SELECT 
    iss.id AS intervention_id,
    COALESCE(iss.date_du_bon, iss.created_at, NOW()) AS date_paiement,
    COALESCE(iss.total_ca_ht, 0.00) AS montant_ht,
    CASE 
        WHEN iss.is_sans_tva THEN COALESCE(iss.total_ca_ht, 0.00)
        ELSE ROUND((COALESCE(iss.total_ca_ht, 0.00) * 1.20)::numeric, 2)
    END AS montant_ttc,
    'CB' AS mode_paiement,
    'en_attente' AS statut,
    'Paiement comptant' AS notes,
    NOW() AS created_at,
    NOW() AS updated_at
FROM public.interventions_sur_site iss
WHERE NOT EXISTS (
    SELECT 1 FROM public.paiement_interventions p WHERE p.intervention_id = iss.id
);

-- 3. Synchronisation spécifique si des données existent dans interventions_napali
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'public' AND table_name = 'interventions_napali'
    ) THEN
        UPDATE public.paiement_interventions p
        SET 
            montant_ht = COALESCE(n.ht, p.montant_ht),
            montant_ttc = COALESCE(n.ttc, n.ht, p.montant_ttc),
            mode_paiement = 'Virement',
            statut = 'paye',
            notes = COALESCE(
                p.notes, 
                CASE 
                    WHEN n.numero_virement IS NOT NULL AND TRIM(n.numero_virement) != '' 
                        THEN 'Virement N° ' || TRIM(n.numero_virement)
                    ELSE 'Virement WhatsApp / Napali'
                END
            ),
            updated_at = NOW()
        FROM public.interventions_napali n
        WHERE p.intervention_id = n.id
          AND (p.montant_ht = 0 OR p.montant_ttc = 0)
          AND (n.ht > 0 OR n.ttc > 0);
    END IF;
END $$;

COMMIT;

-- ==============================================================================
-- CONTRÔLE ET VÉRIFICATION FINALE
-- ==============================================================================
SELECT 
    COUNT(*) AS total_paiements,
    COUNT(CASE WHEN p.montant_ht = 0 AND iss.total_ca_ht > 0 THEN 1 END) AS paiements_incoherents_restants,
    ROUND(SUM(p.montant_ht)::numeric, 2) AS total_ca_ht_paiements,
    ROUND(SUM(p.montant_ttc)::numeric, 2) AS total_ttc_paiements
FROM public.paiement_interventions p
LEFT JOIN public.interventions_sur_site iss ON iss.id = p.intervention_id;
