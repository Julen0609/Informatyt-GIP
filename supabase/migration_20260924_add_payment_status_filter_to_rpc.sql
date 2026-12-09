-- ======================================================================================
-- MIGRATION : AJOUT DU FILTRE STATUT DE PAIEMENT (ALL / PAID / UNPAID) A LA RPC
-- Permet de switcher entre :
--   - 'all' (défaut) : Toutes les interventions (payées et non payées), sans distinction
--   - 'paid' (ou 'paye') : Uniquement les interventions/échéances payées
--   - 'unpaid' (ou 'non_paye', 'pending') : Uniquement les interventions/échéances non payées / en attente
--
-- Prise en compte de 100% des interventions (LEFT JOIN sur paiement_interventions) :
-- les interventions sans échéance de paiement sont considérées comme non payées et incluses
-- dans 'all' et 'unpaid'.
-- Date: 2026-09-24
-- ======================================================================================

-- Nettoyage des anciennes signatures
DROP FUNCTION IF EXISTS public.get_unified_analytics_stats(date, date, text, text, uuid[], uuid[], uuid[], uuid[], boolean, text[], boolean, text);
DROP FUNCTION IF EXISTS public.get_unified_analytics_stats(date, date, text, text, uuid[], uuid[], uuid[], uuid[], boolean, text[], boolean);
DROP FUNCTION IF EXISTS public.get_unified_analytics_stats(date, date, text, text, uuid[], uuid[], uuid[], uuid[], boolean, text[]);
DROP FUNCTION IF EXISTS public.get_unified_analytics_stats(date, date, text, text, uuid[], uuid[], uuid[], uuid[], boolean);
DROP FUNCTION IF EXISTS public.get_unified_analytics_stats(date, date, text, text, text[], text[], text[], text[], boolean, text[], boolean);
DROP FUNCTION IF EXISTS public.get_unified_analytics_stats(date, date, text, text, text[], text[], text[], text[], boolean, text[]);
DROP FUNCTION IF EXISTS public.get_unified_analytics_stats(date, date, text, text);
DROP FUNCTION IF EXISTS public.get_unified_analytics_stats(date, date, text);
DROP FUNCTION IF EXISTS public.get_unified_analytics_stats(date, date);

CREATE OR REPLACE FUNCTION public.get_unified_analytics_stats(
    p_from DATE,
    p_to DATE,
    p_granularity TEXT DEFAULT 'day',
    p_dimension TEXT DEFAULT 'vendeur',
    p_client_ids UUID[] DEFAULT NULL,
    p_group_ids UUID[] DEFAULT NULL,
    p_vendeur_tech_ids UUID[] DEFAULT NULL,
    p_beneficiaire_tech_ids UUID[] DEFAULT NULL,
    p_is_trsh BOOLEAN DEFAULT NULL,
    p_sources TEXT[] DEFAULT ARRAY['interventions_gip', 'produits_gip', 'prestations_gip', 'tickets_gti', 'antivirus_bdf'],
    p_only_interventions BOOLEAN DEFAULT true,
    p_payment_status TEXT DEFAULT 'all'
)
RETURNS JSONB
AS $$
DECLARE
    v_from_ts TIMESTAMPTZ := (p_from::TEXT || ' 00:00:00 Europe/Paris')::TIMESTAMPTZ;
    v_to_ts TIMESTAMPTZ := (p_to::TEXT || ' 23:59:59.999 Europe/Paris')::TIMESTAMPTZ;
    v_sql_trunc TEXT;
    v_buckets JSONB;
BEGIN
    IF p_granularity = 'week' THEN v_sql_trunc := 'week';
    ELSIF p_granularity = 'month' THEN v_sql_trunc := 'month';
    ELSIF p_granularity = 'quarter' OR p_granularity = 'trimester' THEN v_sql_trunc := 'quarter';
    ELSIF p_granularity = 'year' THEN v_sql_trunc := 'year';
    ELSE v_sql_trunc := 'day';
    END IF;

    WITH raw_payments AS (
        -- 1. Récupération des interventions et de leurs éventuelles échéances de paiement (LEFT JOIN)
        -- Date de référence : Date de fin (date_retrait ou date_retour_estimee), sinon date de début (date_effective, date_du_bon, created_at)
        SELECT 
            COALESCE(p.id, i.id) AS payment_id,
            i.id AS intervention_id,
            COALESCE(i.date_retrait, i.date_retour_estimee, i.date_effective, i.date_du_bon, i.created_at, p.date_paiement) AS date_ref,
            COALESCE(p.statut, 'en_attente') AS payment_statut,
            COALESCE(p.montant_ht, i.total_ca_ht, 0.00) AS payment_montant_ht,
            COALESCE(p.montant_ttc, CASE WHEN i.is_sans_tva THEN i.total_ca_ht ELSE i.total_ca_ht * 1.20 END, 0.00) AS payment_montant_ttc,
            i.client_id,
            i.vendeur_id,
            i.beneficiaire_id,
            COALESCE(i.is_trsh, false) AS is_trsh,
            COALESCE(i.total_ca_ht, 0.00) AS total_ca_ht,
            COALESCE(i.total_charges_ht, 0.00) AS total_charges_ht,
            -- Prestations CA (liaison sur intervention_id)
            COALESCE((
                SELECT SUM(CASE WHEN l.is_offert THEN 0 ELSE (l.prix_ht * COALESCE(l.quantite, 1) - COALESCE(l.remise, 0)) END)
                FROM public.interventions_lignes_sur_site l
                WHERE l.intervention_id = i.id
            ), i.ca_prestations_ht, 0.00) AS full_ca_prestations,
            -- Produits CA
            COALESCE((
                SELECT SUM(CASE WHEN pr.is_offert THEN 0 WHEN pr.type_transaction = 'vente' THEN (pr.prix_unitaire * pr.quantite - COALESCE(pr.remise, 0)) ELSE -(pr.prix_unitaire * pr.quantite) END)
                FROM public.produits_intervention pr
                WHERE pr.intervention_sur_site_id = i.id
            ), i.ca_produits_ht, 0.00) AS full_ca_produits,
            -- Antivirus CA
            COALESCE((
                SELECT SUM(CASE WHEN a.is_gift THEN 0 ELSE (a.prix_client - COALESCE(a.remise, 0)) END)
                FROM public.abonnements a
                WHERE a.intervention_id = i.id
            ), i.ca_antivirus_ht, 0.00) AS full_ca_antivirus,
            -- Tickets CA
            COALESCE((
                SELECT SUM(CASE WHEN t.is_offert THEN 0 ELSE (COALESCE(t.prix, t.minutes_achetees, 0) - COALESCE(t.remise, 0)) END)
                FROM public.magic_tickets t
                WHERE t.intervention_id = i.id
            ), i.ca_tickets_ht, 0.00) AS full_ca_tickets,
            -- Prestataires CA (avec fallback sécurisé sur total_ca_ht)
            COALESCE((
                SELECT SUM(CASE WHEN pe.is_offert THEN 0 ELSE (COALESCE(pe.prix_vente, pe.cout_prestation, 0.00) - COALESCE(pe.remise, 0)) END)
                FROM public.inter_presta pe
                WHERE pe.intervention_sur_site_id = i.id
            ), GREATEST(0.00, COALESCE(i.total_ca_ht, 0.00) - COALESCE(i.ca_produits_ht, 0.00) - COALESCE(i.ca_prestations_ht, 0.00) - COALESCE(i.ca_antivirus_ht, 0.00) - COALESCE(i.ca_tickets_ht, 0.00)), 0.00) AS full_ca_prestataires,
            -- Charges matériel
            COALESCE((
                SELECT SUM(COALESCE(pr.prix_achat, 0) * COALESCE(pr.quantite, 1))
                FROM public.produits_intervention pr
                WHERE pr.intervention_sur_site_id = i.id
            ), i.charges_materiel_ht, 0.00) AS full_charges_materiel,
            -- Charges prestations / sous-traitants
            COALESCE((
                SELECT SUM(COALESCE(pe.cout_prestation, 0.00))
                FROM public.inter_presta pe
                WHERE pe.intervention_sur_site_id = i.id
            ), i.charges_prestations_ht, 0.00) AS full_charges_prestations,
            CASE 
                WHEN p_dimension = 'beneficiaire' THEN i.beneficiaire_id
                ELSE i.vendeur_id
            END AS tech_id
        FROM public.interventions_sur_site i
        LEFT JOIN public.paiement_interventions p ON p.intervention_id = i.id
        LEFT JOIN public.clients c ON (
            COALESCE(
                i.client_id, 
                (SELECT m.client_id FROM public.interventions_materiels im JOIN public.materiels m ON im.materiel_id = m.id WHERE im.intervention_id = i.id LIMIT 1)
            ) = c.id
        )
        WHERE COALESCE(i.date_retrait, i.date_retour_estimee, i.date_effective, i.date_du_bon, i.created_at, p.date_paiement) >= v_from_ts
          AND COALESCE(i.date_retrait, i.date_retour_estimee, i.date_effective, i.date_du_bon, i.created_at, p.date_paiement) <= v_to_ts
          AND (p_client_ids IS NULL OR c.id = ANY(p_client_ids))
          AND (p_group_ids IS NULL OR c.group_id = ANY(p_group_ids))
          AND (p_vendeur_tech_ids IS NULL OR i.vendeur_id = ANY(p_vendeur_tech_ids))
          AND (p_beneficiaire_tech_ids IS NULL OR i.beneficiaire_id = ANY(p_beneficiaire_tech_ids))
          AND (p_is_trsh IS NULL OR COALESCE(i.is_trsh, false) = p_is_trsh)
    ),
    proportional_payments AS (
        SELECT 
            rp.payment_id,
            rp.intervention_id,
            rp.date_ref,
            rp.payment_statut,
            rp.is_trsh,
            rp.tech_id,
            rp.payment_montant_ht,
            GREATEST(
                (rp.full_ca_prestations + rp.full_ca_produits + rp.full_ca_antivirus + rp.full_ca_tickets + rp.full_ca_prestataires),
                rp.total_ca_ht,
                rp.payment_montant_ht
            ) AS full_dynamic_ca,
            (rp.full_charges_materiel + rp.full_charges_prestations) AS full_dynamic_charges,
            CASE 
                WHEN GREATEST(
                    (rp.full_ca_prestations + rp.full_ca_produits + rp.full_ca_antivirus + rp.full_ca_tickets + rp.full_ca_prestataires),
                    rp.total_ca_ht,
                    rp.payment_montant_ht
                ) > 0 
                THEN LEAST(1.0, rp.payment_montant_ht / GREATEST(
                    (rp.full_ca_prestations + rp.full_ca_produits + rp.full_ca_antivirus + rp.full_ca_tickets + rp.full_ca_prestataires),
                    rp.total_ca_ht,
                    rp.payment_montant_ht
                ))
                ELSE 1.0
            END AS ratio,
            rp.full_ca_prestations,
            rp.full_ca_produits,
            rp.full_ca_antivirus,
            rp.full_ca_tickets,
            rp.full_ca_prestataires,
            rp.full_charges_materiel,
            rp.full_charges_prestations
        FROM raw_payments rp
    ),
    enriched_payments AS (
        SELECT 
            pp.payment_id,
            pp.intervention_id,
            pp.date_ref,
            pp.payment_statut,
            (pp.payment_statut = 'paye') AS is_paid,
            pp.is_trsh,
            pp.tech_id,
            pp.payment_montant_ht AS dynamic_ca,
            ROUND((pp.full_ca_prestations * pp.ratio)::NUMERIC, 2) AS ca_prestations,
            ROUND((pp.full_ca_produits * pp.ratio)::NUMERIC, 2) AS ca_produits,
            ROUND((pp.full_ca_antivirus * pp.ratio)::NUMERIC, 2) AS ca_antivirus,
            ROUND((pp.full_ca_tickets * pp.ratio)::NUMERIC, 2) AS ca_tickets,
            ROUND((pp.full_ca_prestataires * pp.ratio)::NUMERIC, 2) AS ca_prestataires,
            ROUND((pp.full_charges_materiel * pp.ratio)::NUMERIC, 2) AS charges_materiel,
            ROUND((pp.full_charges_prestations * pp.ratio)::NUMERIC, 2) AS charges_prestations,
            ROUND((pp.full_dynamic_charges * pp.ratio)::NUMERIC, 2) AS dynamic_charges,
            COALESCE(t.prenom || ' ' || t.nom, t.nom, t.prenom, 'Non assigné') AS tech_name
        FROM proportional_payments pp
        LEFT JOIN public.techniciens t ON pp.tech_id = t.id
        WHERE (
            p_payment_status = 'all'
            OR p_payment_status IS NULL
            OR (p_payment_status IN ('paid', 'paye') AND pp.payment_statut = 'paye')
            OR (p_payment_status IN ('unpaid', 'non_paye', 'pending') AND pp.payment_statut != 'paye')
        )
    ),
    kpi_aggregation AS (
        SELECT 
            COALESCE(SUM(dynamic_ca), 0.00) AS total_ventes,
            COALESCE(SUM(CASE WHEN NOT is_paid THEN dynamic_ca ELSE 0 END), 0.00) AS total_ventes_pending,
            COALESCE(SUM(CASE WHEN NOT is_trsh THEN dynamic_ca ELSE 0 END), 0.00) AS ca_normal,
            COALESCE(SUM(CASE WHEN is_trsh THEN dynamic_ca ELSE 0 END), 0.00) AS ca_trsh,
            COALESCE(SUM(ca_prestations), 0.00) AS ca_prestations,
            COALESCE(SUM(ca_produits), 0.00) AS ca_produits_vente,
            COALESCE(SUM(ca_antivirus), 0.00) AS ca_antivirus,
            COALESCE(SUM(ca_tickets), 0.00) AS ca_tickets,
            COALESCE(SUM(ca_prestataires), 0.00) AS ca_prestataires,
            COALESCE(SUM(dynamic_charges), 0.00) AS total_charges,
            COALESCE(SUM(CASE WHEN NOT is_trsh THEN dynamic_charges ELSE 0 END), 0.00) AS charges_normal,
            COALESCE(SUM(CASE WHEN is_trsh THEN dynamic_charges ELSE 0 END), 0.00) AS charges_trsh,
            COALESCE(SUM(charges_materiel), 0.00) AS charges_materiel,
            COALESCE(SUM(charges_prestations), 0.00) AS charges_prestations,
            COALESCE(SUM(dynamic_ca - dynamic_charges), 0.00) AS marge_globale,
            COALESCE(SUM(CASE WHEN NOT is_paid THEN (dynamic_ca - dynamic_charges) ELSE 0 END), 0.00) AS marge_pending,
            COUNT(DISTINCT intervention_id) AS nb_interventions,
            COUNT(DISTINCT CASE WHEN NOT is_paid THEN intervention_id ELSE NULL END) AS nb_interventions_pending,
            CASE 
                WHEN COUNT(DISTINCT intervention_id) > 0 
                THEN ROUND((SUM(dynamic_ca) / COUNT(DISTINCT intervention_id))::NUMERIC, 2)
                ELSE 0.00
            END AS panier_moyen
        FROM enriched_payments
    ),
    grid_series AS (
        SELECT 
            date_trunc(v_sql_trunc, d)::DATE AS bucket_start
        FROM generate_series(p_from, p_to, ('1 ' || v_sql_trunc)::INTERVAL) d
        GROUP BY 1
        ORDER BY 1
    ),
    bucket_interventions AS (
        SELECT 
            date_trunc(v_sql_trunc, ep.date_ref AT TIME ZONE 'Europe/Paris')::DATE AS bucket_start,
            COALESCE(SUM(ep.dynamic_ca), 0.00) AS ca_total,
            COALESCE(SUM(CASE WHEN NOT ep.is_paid THEN ep.dynamic_ca ELSE 0 END), 0.00) AS ca_pending,
            COALESCE(SUM(CASE WHEN NOT ep.is_trsh THEN ep.dynamic_ca ELSE 0 END), 0.00) AS ca_normal,
            COALESCE(SUM(CASE WHEN ep.is_trsh THEN ep.dynamic_ca ELSE 0 END), 0.00) AS ca_trsh,
            COALESCE(SUM(ep.ca_prestations), 0.00) AS ca_prestations,
            COALESCE(SUM(ep.ca_produits), 0.00) AS ca_produits,
            COALESCE(SUM(ep.ca_antivirus), 0.00) AS ca_antivirus,
            COALESCE(SUM(ep.ca_tickets), 0.00) AS ca_tickets,
            COALESCE(SUM(ep.ca_prestataires), 0.00) AS ca_prestataires,
            COALESCE(SUM(ep.dynamic_charges), 0.00) AS charges,
            COALESCE(SUM(CASE WHEN NOT ep.is_trsh THEN ep.dynamic_charges ELSE 0 END), 0.00) AS charges_normal,
            COALESCE(SUM(CASE WHEN ep.is_trsh THEN ep.dynamic_charges ELSE 0 END), 0.00) AS charges_trsh,
            COALESCE(SUM(ep.charges_materiel), 0.00) AS charges_materiel,
            COALESCE(SUM(ep.charges_prestations), 0.00) AS charges_prestations,
            COALESCE(SUM(ep.dynamic_ca - ep.dynamic_charges), 0.00) AS marge,
            COALESCE(SUM(CASE WHEN NOT ep.is_paid THEN (ep.dynamic_ca - ep.dynamic_charges) ELSE 0 END), 0.00) AS marge_pending,
            COUNT(DISTINCT ep.intervention_id) AS interventions_count
        FROM enriched_payments ep
        GROUP BY 1
    ),
    bucket_techs AS (
        SELECT 
            date_trunc(v_sql_trunc, ep.date_ref AT TIME ZONE 'Europe/Paris')::DATE AS bucket_start,
            ep.tech_name,
            COALESCE(SUM(ep.dynamic_ca), 0.00) AS total,
            COALESCE(SUM(CASE WHEN NOT ep.is_paid THEN ep.dynamic_ca ELSE 0 END), 0.00) AS pending,
            COALESCE(SUM(CASE WHEN NOT ep.is_trsh THEN ep.dynamic_ca ELSE 0 END), 0.00) AS normal,
            COALESCE(SUM(CASE WHEN NOT ep.is_paid AND NOT ep.is_trsh THEN ep.dynamic_ca ELSE 0 END), 0.00) AS normal_pending,
            COALESCE(SUM(CASE WHEN ep.is_trsh THEN ep.dynamic_ca ELSE 0 END), 0.00) AS trsh,
            COALESCE(SUM(CASE WHEN NOT ep.is_paid AND ep.is_trsh THEN ep.dynamic_ca ELSE 0 END), 0.00) AS trsh_pending,
            COALESCE(SUM(ep.dynamic_charges), 0.00) AS charges,
            COALESCE(SUM(CASE WHEN NOT ep.is_trsh THEN ep.dynamic_charges ELSE 0 END), 0.00) AS charges_normal,
            COALESCE(SUM(CASE WHEN ep.is_trsh THEN ep.dynamic_charges ELSE 0 END), 0.00) AS charges_trsh,
            COALESCE(SUM(ep.charges_materiel), 0.00) AS charges_materiel,
            COALESCE(SUM(ep.charges_prestations), 0.00) AS charges_prestations,
            COALESCE(SUM(ep.dynamic_ca - ep.dynamic_charges), 0.00) AS marge,
            COALESCE(SUM(CASE WHEN NOT ep.is_paid THEN (ep.dynamic_ca - ep.dynamic_charges) ELSE 0 END), 0.00) AS marge_pending
        FROM enriched_payments ep
        GROUP BY 1, 2
    ),
    bucket_tech_agg AS (
        SELECT 
            bt.bucket_start,
            jsonb_object_agg(
                bt.tech_name,
                jsonb_build_object(
                    'total', bt.total,
                    'pending', bt.pending,
                    'normal', bt.normal,
                    'normal_pending', bt.normal_pending,
                    'trsh', bt.trsh,
                    'trsh_pending', bt.trsh_pending,
                    'charges', bt.charges,
                    'charges_normal', bt.charges_normal,
                    'charges_trsh', bt.charges_trsh,
                    'charges_materiel', bt.charges_materiel,
                    'charges_prestations', bt.charges_prestations,
                    'marge', bt.marge,
                    'marge_pending', bt.marge_pending
                )
            ) AS tech_breakdown,
            jsonb_object_agg(bt.tech_name, bt.total) AS breakdown,
            jsonb_object_agg(bt.tech_name, bt.charges) AS charges_breakdown
        FROM bucket_techs bt
        GROUP BY 1
    ),
    final_buckets AS (
        SELECT 
            gs.bucket_start,
            TO_CHAR(gs.bucket_start, 'YYYY-MM-DD') AS date,
            COALESCE(bi.ca_total, 0.00) AS ca_total,
            COALESCE(bi.ca_pending, 0.00) AS ca_pending,
            COALESCE(bi.ca_normal, 0.00) AS ca_normal,
            COALESCE(bi.ca_trsh, 0.00) AS ca_trsh,
            COALESCE(bi.ca_prestations, 0.00) AS ca_prestations,
            COALESCE(bi.ca_produits, 0.00) AS ca_produits,
            COALESCE(bi.ca_antivirus, 0.00) AS ca_antivirus,
            COALESCE(bi.ca_tickets, 0.00) AS ca_tickets,
            COALESCE(bi.ca_prestataires, 0.00) AS ca_prestataires,
            COALESCE(bi.charges, 0.00) AS charges,
            COALESCE(bi.charges_normal, 0.00) AS charges_normal,
            COALESCE(bi.charges_trsh, 0.00) AS charges_trsh,
            COALESCE(bi.charges_materiel, 0.00) AS charges_materiel,
            COALESCE(bi.charges_prestations, 0.00) AS charges_prestations,
            COALESCE(bi.marge, 0.00) AS marge,
            COALESCE(bi.marge_pending, 0.00) AS marge_pending,
            COALESCE(bi.interventions_count, 0) AS interventions_count,
            COALESCE(bta.tech_breakdown, '{}'::JSONB) AS tech_breakdown,
            COALESCE(bta.breakdown, '{}'::JSONB) AS breakdown,
            COALESCE(bta.charges_breakdown, '{}'::JSONB) AS charges_breakdown
        FROM grid_series gs
        LEFT JOIN bucket_interventions bi ON gs.bucket_start = bi.bucket_start
        LEFT JOIN bucket_tech_agg bta ON gs.bucket_start = bta.bucket_start
        ORDER BY gs.bucket_start ASC
    )
    SELECT jsonb_build_object(
        'kpis', (SELECT ROW_TO_JSON(kpi_aggregation.*) FROM kpi_aggregation),
        'buckets', COALESCE((SELECT jsonb_agg(ROW_TO_JSON(final_buckets.*)) FROM final_buckets), '[]'::JSONB)
    ) INTO v_buckets;

    RETURN v_buckets;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.get_unified_analytics_stats(DATE, DATE, TEXT, TEXT, UUID[], UUID[], UUID[], UUID[], BOOLEAN, TEXT[], BOOLEAN, TEXT) TO anon, authenticated, service_role;
