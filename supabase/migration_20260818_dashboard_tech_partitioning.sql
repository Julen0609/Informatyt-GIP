-- Migration: Add tech_sales and tech_beneficiaires breakdown to get_gip_dashboard_stats RPC

CREATE OR REPLACE FUNCTION public.get_gip_dashboard_stats(
    p_from DATE,
    p_to DATE,
    p_granularity TEXT DEFAULT 'day',
    p_group_id TEXT DEFAULT NULL
)
RETURNS JSONB
AS $$
DECLARE
    v_from_ts TIMESTAMPTZ := (p_from::TEXT || ' 00:00:00')::TIMESTAMPTZ;
    v_to_ts TIMESTAMPTZ := (p_to::TEXT || ' 23:59:59.999')::TIMESTAMPTZ;
    v_30d_ts TIMESTAMPTZ := (NOW() - INTERVAL '30 days');
    v_kpis JSONB;
    v_buckets JSONB;
    v_groups JSONB;
    v_sql_trunc TEXT;
BEGIN
    IF p_granularity = 'week' THEN v_sql_trunc := 'week';
    ELSIF p_granularity = 'month' THEN v_sql_trunc := 'month';
    ELSIF p_granularity = 'quarter' OR p_granularity = 'trimester' THEN v_sql_trunc := 'quarter';
    ELSIF p_granularity = 'year' THEN v_sql_trunc := 'year';
    ELSE v_sql_trunc := 'day';
    END IF;

    -- Global group distribution (including 'Sans groupe') across all active clients
    WITH all_clients AS (
        SELECT c.id, c.group_id
        FROM public.clients c
        WHERE c.is_archived IS NOT TRUE
    ),
    group_counts AS (
        SELECT 
            COALESCE(g.id::TEXT, 'none') AS id,
            COALESCE(g.nom, 'Sans groupe') AS name,
            COALESCE(g.couleur, '#64748b') AS color,
            COUNT(c.id)::INT AS count
        FROM all_clients c
        LEFT JOIN public.client_groups g ON c.group_id = g.id
        GROUP BY g.id, g.nom, g.couleur
        ORDER BY (CASE WHEN g.id IS NULL THEN 1 ELSE 0 END), count DESC
    )
    SELECT jsonb_agg(
        jsonb_build_object(
            'id', gc.id,
            'name', gc.name,
            'color', gc.color,
            'count', gc.count
        )
    ) INTO v_groups FROM group_counts gc;

    -- Filtered clients based on p_group_id parameter
    WITH client_filter AS (
        SELECT c.id, c.group_id, c.created_at
        FROM public.clients c
        WHERE (c.is_archived IS NOT TRUE)
          AND (
            CASE 
                WHEN p_group_id IS NULL OR p_group_id = '' OR p_group_id = 'all' THEN true
                WHEN p_group_id = 'none' OR p_group_id = 'no_group' OR p_group_id = '00000000-0000-0000-0000-000000000000' THEN c.group_id IS NULL
                ELSE c.group_id::TEXT = p_group_id
            END
          )
    ),
    client_ids AS (
        SELECT id FROM client_filter
    ),
    interventions_period AS (
        SELECT 
            i.id,
            COALESCE(i.total_ca_ht, 0.00) AS price_ht,
            GREATEST(
                COALESCE(i.ca_produits_ht, 0.00),
                COALESCE((
                    SELECT SUM(CASE WHEN p.type_transaction = 'vente' THEN (p.prix_unitaire * p.quantite - COALESCE(p.remise, 0)) ELSE -(p.prix_unitaire * p.quantite) END)
                    FROM public.produits_intervention p
                    WHERE p.intervention_sur_site_id = i.id
                ), 0.00)
            ) AS ca_produits_ht,
            COALESCE(i.total_charges_ht, 0.00) AS charges_ht,
            GREATEST(
                COALESCE(i.charges_materiel_ht, 0.00),
                COALESCE((
                    SELECT SUM(p.prix_achat * p.quantite)
                    FROM public.produits_intervention p
                    WHERE p.intervention_sur_site_id = i.id
                ), 0.00)
            ) AS charges_materiel_ht,
            COALESCE(i.charges_prestations_ht, 0.00) AS charges_prestations_ht,
            (COALESCE(i.total_ca_ht, 0.00) - COALESCE(i.total_charges_ht, 0.00)) AS marge_ht,
            COALESCE(i.is_trsh, false) AS is_trsh,
            COALESCE(i.date_du_bon::TIMESTAMPTZ, i.created_at) AS date_ref
        FROM public.interventions_sur_site i
        LEFT JOIN public.materiels m ON i.materiel_id = m.id
        WHERE COALESCE(i.client_id, m.client_id) IN (SELECT id FROM client_ids)
          AND COALESCE(i.date_du_bon::TIMESTAMPTZ, i.created_at) >= v_from_ts
          AND COALESCE(i.date_du_bon::TIMESTAMPTZ, i.created_at) <= v_to_ts
    ),
    interventions_enriched AS (
        SELECT 
            ip.*,
            GREATEST(0.00, ip.price_ht - ip.ca_produits_ht) AS ca_prestations_ht,
            GREATEST(0.00, ip.charges_ht - ip.charges_materiel_ht) AS calc_charges_prestations_ht
        FROM interventions_period ip
    ),
    interventions_all AS (
        SELECT 
            i.id,
            COALESCE(i.total_ca_ht, 0.00) AS price_ht,
            COALESCE(i.date_du_bon::TIMESTAMPTZ, i.created_at) AS date_ref
        FROM public.interventions_sur_site i
        LEFT JOIN public.materiels m ON i.materiel_id = m.id
        WHERE COALESCE(i.client_id, m.client_id) IN (SELECT id FROM client_ids)
    ),
    interventions_30d AS (
        SELECT COALESCE(SUM(price_ht), 0.00) AS ca_30j
        FROM interventions_all
        WHERE date_ref >= v_30d_ts
    ),
    materials_group AS (
        SELECT m.id, m.created_at
        FROM public.materiels m
        WHERE m.client_id IN (SELECT id FROM client_ids)
    )
    SELECT jsonb_build_object(
        'caProduit', COALESCE((SELECT SUM(price_ht) FROM interventions_enriched), 0.00),
        'caNormal', COALESCE((SELECT SUM(price_ht) FROM interventions_enriched WHERE NOT is_trsh), 0.00),
        'caTrsh', COALESCE((SELECT SUM(price_ht) FROM interventions_enriched WHERE is_trsh), 0.00),
        'caProduitsVente', COALESCE((SELECT SUM(ca_produits_ht) FROM interventions_enriched), 0.00),
        'caPrestations', COALESCE((SELECT SUM(ca_prestations_ht) FROM interventions_enriched), 0.00),
        'totalCharges', COALESCE((SELECT SUM(charges_ht) FROM interventions_enriched), 0.00),
        'chargesNormal', COALESCE((SELECT SUM(charges_ht) FROM interventions_enriched WHERE NOT is_trsh), 0.00),
        'chargesTrsh', COALESCE((SELECT SUM(charges_ht) FROM interventions_enriched WHERE is_trsh), 0.00),
        'chargesMateriel', COALESCE((SELECT SUM(charges_materiel_ht) FROM interventions_enriched), 0.00),
        'chargesPrestations', COALESCE((SELECT SUM(calc_charges_prestations_ht) FROM interventions_enriched), 0.00),
        'totalMarge', COALESCE((SELECT SUM(marge_ht) FROM interventions_enriched), 0.00),
        'nbInterventions', (SELECT COUNT(*) FROM interventions_all),
        'nbInterventionsDelta', (SELECT COUNT(*) FROM interventions_enriched),
        'panierMoyen', CASE 
            WHEN (SELECT COUNT(*) FROM interventions_enriched) > 0 
            THEN COALESCE((SELECT SUM(price_ht) FROM interventions_enriched), 0.00) / (SELECT COUNT(*) FROM interventions_enriched)
            ELSE 0.00 
        END,
        'nbClients', (SELECT COUNT(*) FROM client_filter),
        'nbClientsDelta', (SELECT COUNT(*) FROM client_filter WHERE created_at >= v_from_ts AND created_at <= v_to_ts),
        'totalMateriels', (SELECT COUNT(*) FROM materials_group),
        'nouveauxMaterielsDelta', (SELECT COUNT(*) FROM materials_group WHERE created_at >= v_from_ts AND created_at <= v_to_ts),
        'moy30j', (SELECT ca_30j FROM interventions_30d)
    ) INTO v_kpis;

    -- Compute Buckets for Charts with Technician breakdowns
    WITH client_filter AS (
        SELECT c.id, c.group_id, c.created_at
        FROM public.clients c
        WHERE (c.is_archived IS NOT TRUE)
          AND (
            CASE 
                WHEN p_group_id IS NULL OR p_group_id = '' OR p_group_id = 'all' THEN true
                WHEN p_group_id = 'none' OR p_group_id = 'no_group' OR p_group_id = '00000000-0000-0000-0000-000000000000' THEN c.group_id IS NULL
                ELSE c.group_id::TEXT = p_group_id
            END
          )
    ),
    client_ids AS (
        SELECT id FROM client_filter
    ),
    bucket_series AS (
        SELECT 
            date_trunc(v_sql_trunc, d)::DATE AS bucket_start,
            (date_trunc(v_sql_trunc, d) + 
                CASE 
                    WHEN v_sql_trunc = 'week' THEN INTERVAL '1 week - 1 day'
                    WHEN v_sql_trunc = 'month' THEN INTERVAL '1 month - 1 day'
                    WHEN v_sql_trunc = 'quarter' THEN INTERVAL '3 months - 1 day'
                    WHEN v_sql_trunc = 'year' THEN INTERVAL '1 year - 1 day'
                    ELSE INTERVAL '0 days'
                END)::DATE AS bucket_end
        FROM generate_series(p_from, p_to, ('1 ' || v_sql_trunc)::INTERVAL) d
    ),
    interventions_bucket AS (
        SELECT 
            date_trunc(v_sql_trunc, COALESCE(i.date_du_bon::TIMESTAMPTZ, i.created_at))::DATE AS bucket_start,
            SUM(CASE WHEN NOT COALESCE(i.is_trsh, false) THEN COALESCE(i.total_ca_ht, 0.00) ELSE 0.00 END) AS ca_normal,
            SUM(CASE WHEN COALESCE(i.is_trsh, false) THEN COALESCE(i.total_ca_ht, 0.00) ELSE 0.00 END) AS ca_trsh,
            SUM(COALESCE(i.total_ca_ht, 0.00)) AS ca_produit,
            SUM(
                GREATEST(
                    COALESCE(i.ca_produits_ht, 0.00),
                    COALESCE((
                        SELECT SUM(CASE WHEN p.type_transaction = 'vente' THEN (p.prix_unitaire * p.quantite - COALESCE(p.remise, 0)) ELSE -(p.prix_unitaire * p.quantite) END)
                        FROM public.produits_intervention p
                        WHERE p.intervention_sur_site_id = i.id
                    ), 0.00)
                )
            ) AS ca_produits_vente,
            SUM(
                GREATEST(
                    0.00,
                    COALESCE(i.total_ca_ht, 0.00) - GREATEST(
                        COALESCE(i.ca_produits_ht, 0.00),
                        COALESCE((
                            SELECT SUM(CASE WHEN p.type_transaction = 'vente' THEN (p.prix_unitaire * p.quantite - COALESCE(p.remise, 0)) ELSE -(p.prix_unitaire * p.quantite) END)
                            FROM public.produits_intervention p
                            WHERE p.intervention_sur_site_id = i.id
                        ), 0.00)
                    )
                )
            ) AS ca_prestations,
            SUM(COALESCE(i.total_charges_ht, 0.00)) AS total_charges,
            SUM(
                GREATEST(
                    COALESCE(i.charges_materiel_ht, 0.00),
                    COALESCE((
                        SELECT SUM(p.prix_achat * p.quantite)
                        FROM public.produits_intervention p
                        WHERE p.intervention_sur_site_id = i.id
                    ), 0.00)
                )
            ) AS charges_materiel,
            SUM(
                GREATEST(
                    0.00,
                    COALESCE(i.total_charges_ht, 0.00) - GREATEST(
                        COALESCE(i.charges_materiel_ht, 0.00),
                        COALESCE((
                            SELECT SUM(p.prix_achat * p.quantite)
                            FROM public.produits_intervention p
                            WHERE p.intervention_sur_site_id = i.id
                        ), 0.00)
                    )
                )
            ) AS charges_prestations,
            SUM(COALESCE(i.total_ca_ht, 0.00) - COALESCE(i.total_charges_ht, 0.00)) AS total_marge,
            COUNT(i.id) AS inter_count,
            (
                SELECT COALESCE(jsonb_object_agg(
                    sub.vendeur_id,
                    jsonb_build_object(
                        'total', sub.total,
                        'normal', sub.normal,
                        'trsh', sub.trsh
                    )
                ), '{}'::jsonb)
                FROM (
                    SELECT 
                        COALESCE(i2.vendeur_id::TEXT, 'unassigned') AS vendeur_id,
                        SUM(COALESCE(i2.total_ca_ht, 0.00)) AS total,
                        SUM(CASE WHEN NOT COALESCE(i2.is_trsh, false) THEN COALESCE(i2.total_ca_ht, 0.00) ELSE 0.00 END) AS normal,
                        SUM(CASE WHEN COALESCE(i2.is_trsh, false) THEN COALESCE(i2.total_ca_ht, 0.00) ELSE 0.00 END) AS trsh
                    FROM public.interventions_sur_site i2
                    LEFT JOIN public.materiels m2 ON i2.materiel_id = m2.id
                    WHERE COALESCE(i2.client_id, m2.client_id) IN (SELECT id FROM client_ids)
                      AND date_trunc(v_sql_trunc, COALESCE(i2.date_du_bon::TIMESTAMPTZ, i2.created_at))::DATE = date_trunc(v_sql_trunc, COALESCE(i.date_du_bon::TIMESTAMPTZ, i.created_at))::DATE
                      AND COALESCE(i2.date_du_bon::TIMESTAMPTZ, i2.created_at) >= v_from_ts
                      AND COALESCE(i2.date_du_bon::TIMESTAMPTZ, i2.created_at) <= v_to_ts
                    GROUP BY 1
                ) sub
            ) AS tech_sales,
            (
                SELECT COALESCE(jsonb_object_agg(
                    sub.beneficiaire_id,
                    jsonb_build_object(
                        'total', sub.total,
                        'normal', sub.normal,
                        'trsh', sub.trsh
                    )
                ), '{}'::jsonb)
                FROM (
                    SELECT 
                        COALESCE(i2.beneficiaire_id::TEXT, 'unassigned') AS beneficiaire_id,
                        SUM(COALESCE(i2.total_ca_ht, 0.00)) AS total,
                        SUM(CASE WHEN NOT COALESCE(i2.is_trsh, false) THEN COALESCE(i2.total_ca_ht, 0.00) ELSE 0.00 END) AS normal,
                        SUM(CASE WHEN COALESCE(i2.is_trsh, false) THEN COALESCE(i2.total_ca_ht, 0.00) ELSE 0.00 END) AS trsh
                    FROM public.interventions_sur_site i2
                    LEFT JOIN public.materiels m2 ON i2.materiel_id = m2.id
                    WHERE COALESCE(i2.client_id, m2.client_id) IN (SELECT id FROM client_ids)
                      AND date_trunc(v_sql_trunc, COALESCE(i2.date_du_bon::TIMESTAMPTZ, i2.created_at))::DATE = date_trunc(v_sql_trunc, COALESCE(i.date_du_bon::TIMESTAMPTZ, i.created_at))::DATE
                      AND COALESCE(i2.date_du_bon::TIMESTAMPTZ, i2.created_at) >= v_from_ts
                      AND COALESCE(i2.date_du_bon::TIMESTAMPTZ, i2.created_at) <= v_to_ts
                    GROUP BY 1
                ) sub
            ) AS tech_beneficiaires
        FROM public.interventions_sur_site i
        LEFT JOIN public.materiels m ON i.materiel_id = m.id
        WHERE COALESCE(i.client_id, m.client_id) IN (SELECT id FROM client_ids)
          AND COALESCE(i.date_du_bon::TIMESTAMPTZ, i.created_at) >= v_from_ts
          AND COALESCE(i.date_du_bon::TIMESTAMPTZ, i.created_at) <= v_to_ts
        GROUP BY 1
    ),
    clients_bucket AS (
        SELECT 
            date_trunc(v_sql_trunc, c.created_at)::DATE AS bucket_start,
            COUNT(c.id) AS new_clients_count
        FROM client_filter c
        WHERE c.created_at >= v_from_ts AND c.created_at <= v_to_ts
        GROUP BY 1
    ),
    base_client_count AS (
        SELECT COUNT(*) AS base_count
        FROM client_filter
        WHERE created_at < v_from_ts
    ),
    bucket_data AS (
        SELECT 
            b.bucket_start,
            b.bucket_end,
            CASE 
                WHEN p_granularity = 'day' THEN TO_CHAR(b.bucket_start, 'DD Mon')
                WHEN p_granularity = 'week' THEN 'Sém ' || TO_CHAR(b.bucket_start, 'DD/MM')
                WHEN p_granularity = 'month' THEN TO_CHAR(b.bucket_start, 'Mon YYYY')
                WHEN p_granularity = 'quarter' OR p_granularity = 'trimester' THEN 'Q' || TO_CHAR(b.bucket_start, 'Q YYYY')
                ELSE TO_CHAR(b.bucket_start, 'YYYY')
            END AS label,
            COALESCE(ib.ca_normal, 0.00) AS ca_normal,
            COALESCE(ib.ca_trsh, 0.00) AS ca_trsh,
            COALESCE(ib.ca_produit, 0.00) AS ca_produit,
            COALESCE(ib.ca_produits_vente, 0.00) AS ca_produits_vente,
            COALESCE(ib.ca_prestations, 0.00) AS ca_prestations,
            COALESCE(ib.total_charges, 0.00) AS total_charges,
            COALESCE(ib.charges_materiel, 0.00) AS charges_materiel,
            COALESCE(ib.charges_prestations, 0.00) AS charges_prestations,
            COALESCE(ib.total_marge, 0.00) AS total_marge,
            COALESCE(ib.inter_count, 0) AS inter_count,
            COALESCE(ib.tech_sales, '{}'::jsonb) AS tech_sales,
            COALESCE(ib.tech_beneficiaires, '{}'::jsonb) AS tech_beneficiaires,
            COALESCE(cb.new_clients_count, 0) AS new_clients_count
        FROM bucket_series b
        LEFT JOIN interventions_bucket ib ON b.bucket_start = ib.bucket_start
        LEFT JOIN clients_bucket cb ON b.bucket_start = cb.bucket_start
        ORDER BY b.bucket_start ASC
    ),
    bucket_accumulated AS (
        SELECT 
            bd.bucket_start,
            bd.bucket_end,
            bd.label,
            bd.ca_normal,
            bd.ca_trsh,
            bd.ca_produit,
            bd.ca_produits_vente,
            bd.ca_prestations,
            bd.total_charges,
            bd.charges_materiel,
            bd.charges_prestations,
            bd.total_marge,
            bd.inter_count,
            bd.tech_sales,
            bd.tech_beneficiaires,
            bd.new_clients_count,
            SUM(bd.ca_produit) OVER (ORDER BY bd.bucket_start ASC) AS ca_growth_cumul,
            ((SELECT base_count FROM base_client_count) + SUM(bd.new_clients_count) OVER (ORDER BY bd.bucket_start ASC)) AS client_growth_cumul
        FROM bucket_data bd
    )
    SELECT jsonb_agg(
        jsonb_build_object(
            'label', ba.label,
            'startIso', TO_CHAR(ba.bucket_start, 'YYYY-MM-DD'),
            'endIso', TO_CHAR(ba.bucket_end, 'YYYY-MM-DD'),
            'produit', ba.ca_produit,
            'caNormal', ba.ca_normal,
            'caTrsh', ba.ca_trsh,
            'caProduitsVente', ba.ca_produits_vente,
            'caPrestations', ba.ca_prestations,
            'totalCharges', ba.total_charges,
            'chargesMateriel', ba.charges_materiel,
            'chargesPrestations', ba.charges_prestations,
            'totalMarge', ba.total_marge,
            'caGrowthCumul', ba.ca_growth_cumul,
            'clientGrowthCumul', ba.client_growth_cumul,
            'interventionsCount', ba.inter_count,
            'techSales', ba.tech_sales,
            'techBeneficiaires', ba.tech_beneficiaires,
            'newClientsCount', ba.new_clients_count
        )
    ) INTO v_buckets FROM bucket_accumulated ba;

    RETURN jsonb_build_object(
        'kpis', v_kpis,
        'buckets', COALESCE(v_buckets, '[]'::jsonb),
        'groupDistribution', COALESCE(v_groups, '[]'::jsonb)
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.get_gip_dashboard_stats TO anon, authenticated, service_role;
