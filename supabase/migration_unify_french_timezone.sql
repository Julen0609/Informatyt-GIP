-- Migration: Unify all date and timestamp evaluations on Europe/Paris timezone
-- Solves date-boundary offsets (e.g., 1am Aug 1st being counted in July instead of August)

CREATE OR REPLACE FUNCTION public.get_gip_dashboard_stats(
    p_from DATE,
    p_to DATE,
    p_granularity TEXT DEFAULT 'day',
    p_group_id UUID DEFAULT NULL
)
RETURNS JSONB
AS $$
DECLARE
    -- Interpret start and end of day strictly in Europe/Paris timezone
    v_from_ts TIMESTAMPTZ := (p_from::TEXT || ' 00:00:00 Europe/Paris')::TIMESTAMPTZ;
    v_to_ts TIMESTAMPTZ := (p_to::TEXT || ' 23:59:59.999 Europe/Paris')::TIMESTAMPTZ;
    v_30d_ts TIMESTAMPTZ := (NOW() - INTERVAL '30 days');
    v_kpis JSONB;
    v_buckets JSONB;
    v_sql_trunc TEXT;
BEGIN
    IF p_granularity = 'week' THEN v_sql_trunc := 'week';
    ELSIF p_granularity = 'month' THEN v_sql_trunc := 'month';
    ELSIF p_granularity = 'quarter' OR p_granularity = 'trimester' THEN v_sql_trunc := 'quarter';
    ELSIF p_granularity = 'year' THEN v_sql_trunc := 'year';
    ELSE v_sql_trunc := 'day';
    END IF;

    WITH client_filter AS (
        SELECT c.id, c.group_id, c.created_at
        FROM public.clients c
        WHERE p_group_id IS NULL OR c.group_id = p_group_id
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
            (CASE WHEN NOT ip.is_trsh THEN ip.price_ht ELSE 0.00 END) AS ca_normal,
            (CASE WHEN ip.is_trsh THEN ip.price_ht ELSE 0.00 END) AS ca_trsh,
            (CASE WHEN NOT ip.is_trsh THEN ip.charges_ht ELSE 0.00 END) AS charges_normal,
            (CASE WHEN ip.is_trsh THEN ip.charges_ht ELSE 0.00 END) AS charges_trsh
        FROM interventions_period ip
    ),
    past_30d_ca AS (
        SELECT COALESCE(SUM(i.total_ca_ht), 0.00) AS ca_30d
        FROM public.interventions_sur_site i
        LEFT JOIN public.materiels m ON i.materiel_id = m.id
        WHERE COALESCE(i.client_id, m.client_id) IN (SELECT id FROM client_ids)
          AND COALESCE(i.date_du_bon::TIMESTAMPTZ, i.created_at) >= v_30d_ts
    ),
    kpi_calc AS (
        SELECT 
            (SELECT COUNT(*) FROM public.materiels m WHERE m.client_id IN (SELECT id FROM client_ids)) AS total_materiels,
            COALESCE(SUM(ie.price_ht), 0.00) AS ca_produit,
            COALESCE(SUM(ie.ca_normal), 0.00) AS ca_normal,
            COALESCE(SUM(ie.ca_trsh), 0.00) AS ca_trsh,
            COALESCE(SUM(ie.ca_produits_ht), 0.00) AS ca_produits_vente,
            COALESCE(SUM(ie.ca_prestations_ht), 0.00) AS ca_prestations,
            COALESCE(SUM(ie.charges_ht), 0.00) AS total_charges,
            COALESCE(SUM(ie.charges_normal), 0.00) AS charges_normal,
            COALESCE(SUM(ie.charges_trsh), 0.00) AS charges_trsh,
            COALESCE(SUM(ie.charges_materiel_ht), 0.00) AS charges_materiel,
            COALESCE(SUM(ie.charges_prestations_ht), 0.00) AS charges_prestations,
            COALESCE(SUM(ie.marge_ht), 0.00) AS total_marge,
            CASE 
                WHEN COUNT(ie.id) > 0 THEN ROUND((COALESCE(SUM(ie.price_ht), 0.00) / COUNT(ie.id))::NUMERIC, 2)
                ELSE 0.00 
            END AS panier_moyen,
            COUNT(ie.id) AS nb_interventions,
            (SELECT COUNT(*) FROM client_filter) AS nb_clients,
            (
                SELECT COUNT(*) 
                FROM public.materiels m 
                WHERE m.client_id IN (SELECT id FROM client_ids)
                  AND m.created_at >= v_from_ts 
                  AND m.created_at <= v_to_ts
            ) AS nouveaux_materiels_delta,
            (
                SELECT COUNT(*) 
                FROM client_filter cf 
                WHERE cf.created_at >= v_from_ts 
                  AND cf.created_at <= v_to_ts
            ) AS nb_clients_delta,
            ROUND(((SELECT ca_30d FROM past_30d_ca) / 30.0)::NUMERIC, 2) AS moy_30j
        FROM interventions_enriched ie
    )
    SELECT jsonb_build_object(
        'totalMateriels', total_materiels,
        'caProduit', ca_produit,
        'caNormal', ca_normal,
        'caTrsh', ca_trsh,
        'caProduitsVente', ca_produits_vente,
        'caPrestations', ca_prestations,
        'totalCharges', total_charges,
        'chargesNormal', charges_normal,
        'chargesTrsh', charges_trsh,
        'chargesMateriel', charges_materiel,
        'chargesPrestations', charges_prestations,
        'totalMarge', total_marge,
        'panierMoyen', panier_moyen,
        'nbInterventions', nb_interventions,
        'nbClients', nb_clients,
        'nbClientsDelta', nb_clients_delta,
        'nouveauxMaterielsDelta', nouveaux_materiels_delta,
        'moy30j', moy_30j
    ) INTO v_kpis
    FROM kpi_calc;

    -- Buckets computation
    WITH grid_series AS (
        SELECT generate_series(
            date_trunc(v_sql_trunc, v_from_ts AT TIME ZONE 'Europe/Paris')::DATE,
            date_trunc(v_sql_trunc, v_to_ts AT TIME ZONE 'Europe/Paris')::DATE,
            (CASE 
                WHEN v_sql_trunc = 'week' THEN '1 week'::INTERVAL
                WHEN v_sql_trunc = 'month' THEN '1 month'::INTERVAL
                WHEN v_sql_trunc = 'quarter' THEN '3 months'::INTERVAL
                WHEN v_sql_trunc = 'year' THEN '1 year'::INTERVAL
                ELSE '1 day'::INTERVAL
            END)
        )::DATE AS bucket_start
    ),
    client_ids AS (
        SELECT id FROM public.clients WHERE p_group_id IS NULL OR group_id = p_group_id
    ),
    aggregated_interventions AS (
        SELECT 
            date_trunc(v_sql_trunc, COALESCE(i.date_du_bon::TIMESTAMPTZ, i.created_at) AT TIME ZONE 'Europe/Paris')::DATE AS bucket_start,
            COALESCE(SUM(i.total_ca_ht), 0.00) AS produit,
            COALESCE(SUM(CASE WHEN NOT COALESCE(i.is_trsh, false) THEN i.total_ca_ht ELSE 0.00 END), 0.00) AS ca_normal,
            COALESCE(SUM(CASE WHEN COALESCE(i.is_trsh, false) THEN i.total_ca_ht ELSE 0.00 END), 0.00) AS ca_trsh,
            COALESCE(SUM(i.total_charges_ht), 0.00) AS total_charges,
            COALESCE(SUM(COALESCE(i.total_ca_ht, 0.00) - COALESCE(i.total_charges_ht, 0.00)), 0.00) AS total_marge,
            COUNT(i.id) AS interventions_count
        FROM public.interventions_sur_site i
        LEFT JOIN public.materiels m ON i.materiel_id = m.id
        WHERE COALESCE(i.client_id, m.client_id) IN (SELECT id FROM client_ids)
          AND COALESCE(i.date_du_bon::TIMESTAMPTZ, i.created_at) >= v_from_ts
          AND COALESCE(i.date_du_bon::TIMESTAMPTZ, i.created_at) <= v_to_ts
        GROUP BY 1
    ),
    aggregated_clients AS (
        SELECT 
            date_trunc(v_sql_trunc, created_at AT TIME ZONE 'Europe/Paris')::DATE AS bucket_start,
            COUNT(id) AS new_clients_count
        FROM public.clients
        WHERE (p_group_id IS NULL OR group_id = p_group_id)
          AND created_at >= v_from_ts
          AND created_at <= v_to_ts
        GROUP BY 1
    ),
    merged_buckets AS (
        SELECT 
            gs.bucket_start,
            COALESCE(ai.produit, 0.00) AS produit,
            COALESCE(ai.ca_normal, 0.00) AS ca_normal,
            COALESCE(ai.ca_trsh, 0.00) AS ca_trsh,
            COALESCE(ai.total_charges, 0.00) AS total_charges,
            COALESCE(ai.total_marge, 0.00) AS total_marge,
            COALESCE(ai.interventions_count, 0) AS interventions_count,
            COALESCE(ac.new_clients_count, 0) AS new_clients_count
        FROM grid_series gs
        LEFT JOIN aggregated_interventions ai ON gs.bucket_start = ai.bucket_start
        LEFT JOIN aggregated_clients ac ON gs.bucket_start = ac.bucket_start
        ORDER BY gs.bucket_start ASC
    ),
    cumul_buckets AS (
        SELECT 
            mb.bucket_start,
            mb.produit,
            mb.ca_normal,
            mb.ca_trsh,
            mb.total_charges,
            mb.total_marge,
            mb.interventions_count,
            mb.new_clients_count,
            SUM(mb.produit) OVER (ORDER BY mb.bucket_start ASC) AS ca_growth_cumul,
            SUM(mb.new_clients_count) OVER (ORDER BY mb.bucket_start ASC) AS client_growth_cumul
        FROM merged_buckets mb
    )
    SELECT jsonb_agg(
        jsonb_build_object(
            'bucketStart', cb.bucket_start,
            'label', CASE 
                WHEN p_granularity = 'week' THEN 'S' || to_char(cb.bucket_start, 'IW/YYYY')
                WHEN p_granularity = 'month' THEN to_char(cb.bucket_start, 'TMMon YYYY')
                WHEN p_granularity = 'quarter' OR p_granularity = 'trimester' THEN 'Q' || to_char(cb.bucket_start, 'Q YYYY')
                WHEN p_granularity = 'year' THEN to_char(cb.bucket_start, 'YYYY')
                ELSE to_char(cb.bucket_start, 'DD/MM')
            END,
            'produit', cb.produit,
            'caNormal', cb.ca_normal,
            'caTrsh', cb.ca_trsh,
            'totalCharges', cb.total_charges,
            'totalMarge', cb.total_marge,
            'interventionsCount', cb.interventions_count,
            'newClientsCount', cb.new_clients_count,
            'caGrowthCumul', cb.ca_growth_cumul,
            'clientGrowthCumul', cb.client_growth_cumul
        )
    ) INTO v_buckets
    FROM cumul_buckets cb;

    RETURN jsonb_build_object(
        'kpis', COALESCE(v_kpis, '{}'::JSONB),
        'buckets', COALESCE(v_buckets, '[]'::JSONB)
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
