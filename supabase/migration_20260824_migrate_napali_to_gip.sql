-- ==============================================================================
-- MIGRATION SCRIPT: NAPALI (fiche_pc, interventions_napali) -> GIP (materiels, interventions_sur_site)
-- Client cible : 305e0b1a-dd80-4165-8f86-b54c48bdb76d
-- ==============================================================================

BEGIN;

-- 1. MIGRATION DES MATÉRIELS (fiche_pc -> materiels)
-- Tous les matériels sont rattachés au client spécifié
INSERT INTO public.materiels (
    id,
    client_id,
    reference,
    modele,
    emc,
    numero_serie,
    authenticator,
    created_at
)
SELECT 
    f.id,
    '305e0b1a-dd80-4165-8f86-b54c48bdb76d'::uuid AS client_id,
    COALESCE(NULLIF(TRIM(f.reference), ''), 'MAT-' || SUBSTRING(f.id::text, 1, 8)) AS reference,
    COALESCE(NULLIF(TRIM(f.modele), ''), NULLIF(TRIM(f.model), ''), 'Non renseigné') AS modele,
    f.emc,
    f.num_serie,
    false AS authenticator,
    f.created_at
FROM public.fiche_pc f
ON CONFLICT (id) DO UPDATE SET
    client_id = EXCLUDED.client_id,
    reference = EXCLUDED.reference,
    modele = EXCLUDED.modele,
    emc = EXCLUDED.emc,
    numero_serie = EXCLUDED.numero_serie;


-- 2. MIGRATION DES SESSIONS / IDENTIFIANTS (fiche_pc -> sessions_materiel)
-- On transfère login (identifiant ou 'User') et mot de passe dans sessions_materiel
INSERT INTO public.sessions_materiel (
    materiel_id,
    login_session,
    pass_session,
    created_at
)
SELECT 
    f.id AS materiel_id,
    COALESCE(NULLIF(TRIM(f.identifiant), ''), 'User') AS login_session,
    f.mot_de_passe AS pass_session,
    f.created_at
FROM public.fiche_pc f
WHERE (f.mot_de_passe IS NOT NULL AND TRIM(f.mot_de_passe) != '')
   OR (f.identifiant IS NOT NULL AND TRIM(f.identifiant) != '')
ON CONFLICT DO NOTHING;


-- 3. MIGRATION DES INTERVENTIONS (interventions_napali -> interventions_sur_site)
-- Toutes les interventions sont rattachées au client spécifié
INSERT INTO public.interventions_sur_site (
    id,
    client_id,
    materiel_id,
    chargeur,
    devis_envoye,
    numero_devis,
    numero_facture,
    notes,
    diagnostic_inft,
    total_ca_ht,
    ca_prestations_ht,
    total_marge_ht,
    charges_materiel_ht,
    date_depot,
    date_retrait,
    signature_depot,
    signataire_depot,
    signature_retrait,
    signataire_retrait,
    created_at,
    date_du_bon
)
SELECT 
    i.id,
    '305e0b1a-dd80-4165-8f86-b54c48bdb76d'::uuid AS client_id,
    i.fiche_pc_id AS materiel_id,
    COALESCE(i.avec_chargeur, false) AS chargeur,
    COALESCE(i.devis_envoye, false) AS devis_envoye,
    i.devis_num AS numero_devis,
    i.facture_num AS numero_facture,
    i.motif AS notes,
    i.motif AS diagnostic_inft,
    COALESCE(i.ht, 0) AS total_ca_ht,
    COALESCE(i.ht, 0) AS ca_prestations_ht,
    COALESCE(i.marge_ht, 0) AS total_marge_ht,
    COALESCE(i.cout_materiel, 0) AS charges_materiel_ht,
    i.date_depot,
    i.date_recup AS date_retrait,
    i.signature_depot,
    i.signataire_depot,
    i.signature_retrait,
    i.signataire_retrait,
    i.created_at,
    COALESCE(i.date_depot, i.created_at) AS date_du_bon
FROM public.interventions_napali i
ON CONFLICT (id) DO UPDATE SET
    client_id = EXCLUDED.client_id,
    materiel_id = EXCLUDED.materiel_id,
    chargeur = EXCLUDED.chargeur,
    devis_envoye = EXCLUDED.devis_envoye,
    numero_devis = EXCLUDED.numero_devis,
    numero_facture = EXCLUDED.numero_facture,
    notes = EXCLUDED.notes,
    diagnostic_inft = EXCLUDED.diagnostic_inft,
    total_ca_ht = EXCLUDED.total_ca_ht,
    ca_prestations_ht = EXCLUDED.ca_prestations_ht,
    total_marge_ht = EXCLUDED.total_marge_ht,
    charges_materiel_ht = EXCLUDED.charges_materiel_ht,
    date_depot = EXCLUDED.date_depot,
    date_retrait = EXCLUDED.date_retrait,
    signature_depot = EXCLUDED.signature_depot,
    signataire_depot = EXCLUDED.signataire_depot,
    signature_retrait = EXCLUDED.signature_retrait,
    signataire_retrait = EXCLUDED.signataire_retrait;


-- 4. MIGRATION DES LIGNES DE PRESTATIONS (prestatype_inter_napali -> interventions_lignes_sur_site)
-- Règle demandée : Le prix total HT de l'intervention est divisé par le nombre de prestations associées.

-- A) Interventions avec au moins 1 prestation rattachée
INSERT INTO public.interventions_lignes_sur_site (
    intervention_id,
    nom_prestation,
    quantite,
    prix_ht,
    is_hourly,
    is_aligned,
    is_offert,
    remise,
    created_at
)
SELECT 
    rp.intervention_id,
    COALESCE(NULLIF(TRIM(rp.nom_prestation), ''), 'Prestation Atelier') AS nom_prestation,
    1 AS quantite,
    -- Division du montant HT total par le nombre de prestations (avec ajustement des centimes pour un total exact)
    CASE 
        WHEN rp.nb_prestas <= 1 THEN COALESCE(rp.total_ht, 0)
        WHEN rp.rang_presta = 1 THEN 
            ROUND((COALESCE(rp.total_ht, 0) - (ROUND((COALESCE(rp.total_ht, 0) / rp.nb_prestas)::numeric, 2) * (rp.nb_prestas - 1)))::numeric, 2)
        ELSE 
            ROUND((COALESCE(rp.total_ht, 0) / rp.nb_prestas)::numeric, 2)
    END AS prix_ht,
    false AS is_hourly,
    false AS is_aligned,
    false AS is_offert,
    0 AS remise,
    rp.created_at
FROM (
    SELECT 
        p.intervention_id,
        p.prestation_type_id,
        pt.nom AS nom_prestation,
        i.ht AS total_ht,
        COUNT(*) OVER (PARTITION BY p.intervention_id) AS nb_prestas,
        ROW_NUMBER() OVER (PARTITION BY p.intervention_id ORDER BY p.created_at, p.prestation_type_id) AS rang_presta,
        p.created_at
    FROM public.prestatype_inter_napali p
    JOIN public.interventions_napali i ON i.id = p.intervention_id
    LEFT JOIN public.prestation_type pt ON pt.id = p.prestation_type_id
) rp
ON CONFLICT DO NOTHING;


-- B) Interventions sans aucune prestation liée dans prestatype_inter_napali
-- Création d'une ligne par défaut avec le motif ou 'Intervention Atelier' et le montant HT
INSERT INTO public.interventions_lignes_sur_site (
    intervention_id,
    nom_prestation,
    quantite,
    prix_ht,
    is_hourly,
    is_aligned,
    is_offert,
    remise,
    created_at
)
SELECT 
    i.id AS intervention_id,
    COALESCE(NULLIF(TRIM(i.motif), ''), 'Intervention Atelier') AS nom_prestation,
    1 AS quantite,
    COALESCE(i.ht, 0) AS prix_ht,
    false AS is_hourly,
    false AS is_aligned,
    false AS is_offert,
    0 AS remise,
    i.created_at
FROM public.interventions_napali i
WHERE NOT EXISTS (
    SELECT 1 FROM public.prestatype_inter_napali p WHERE p.intervention_id = i.id
)
AND NOT EXISTS (
    SELECT 1 FROM public.interventions_lignes_sur_site ils WHERE ils.intervention_id = i.id
)
ON CONFLICT DO NOTHING;


-- 5. MIGRATION DES PRESTATIONS EXTERNES / SOUS-TRAITANCE (inter_presta)
-- La table inter_presta a une contrainte d'exclusion mutuelle : soit intervention_id, soit intervention_sur_site_id.
-- On duplique donc les enregistrements vers intervention_sur_site_id (avec intervention_id = NULL).
INSERT INTO public.inter_presta (
    prestataire_id,
    titre_intervention,
    motif,
    cout_prestation,
    prix_vente,
    remise,
    is_offert,
    date_depot_presta,
    date_recup_presta,
    date_recup_estimee,
    session,
    status,
    devis,
    intervention_sur_site_id,
    intervention_id,
    created_at
)
SELECT 
    ip.prestataire_id,
    ip.titre_intervention,
    ip.motif,
    ip.cout_prestation,
    ip.prix_vente,
    ip.remise,
    ip.is_offert,
    ip.date_depot_presta,
    ip.date_recup_presta,
    ip.date_recup_estimee,
    ip.session,
    ip.status,
    ip.devis,
    ip.intervention_id AS intervention_sur_site_id,
    NULL AS intervention_id,
    ip.created_at
FROM public.inter_presta ip
WHERE ip.intervention_id IS NOT NULL 
  AND EXISTS (SELECT 1 FROM public.interventions_napali i WHERE i.id = ip.intervention_id)
  AND NOT EXISTS (
      SELECT 1 FROM public.inter_presta existing 
      WHERE existing.intervention_sur_site_id = ip.intervention_id 
        AND existing.prestataire_id = ip.prestataire_id
  );

COMMIT;
