-- Migration: Add is_paye column to interventions_sur_site and filter stats by paid status
-- INT031: Ajout du statut de paiement (is_paye) et exclusion des interventions impayées dans les statistiques

-- 1. Add is_paye column to interventions_sur_site
ALTER TABLE public.interventions_sur_site 
ADD COLUMN IF NOT EXISTS is_paye BOOLEAN NOT NULL DEFAULT false;

-- 2. Backfill existing historical interventions as paid
UPDATE public.interventions_sur_site 
SET is_paye = true;

-- Drop previous overloaded signatures to avoid ambiguity
DROP FUNCTION IF EXISTS public.get_gip_dashboard_stats(DATE, DATE, TEXT, UUID);
DROP FUNCTION IF EXISTS public.get_gip_dashboard_stats(DATE, DATE, TEXT, TEXT);
DROP FUNCTION IF EXISTS public.get_gip_dashboard_stats(DATE, DATE, TEXT);
DROP FUNCTION IF EXISTS public.get_gip_dashboard_stats(DATE, DATE);

-- 3. Update get_gip_dashboard_stats RPC to exclude unpaid interventions from stats
CREATE OR REPLACE FUNCTION public.get_gip_dashboard_stats(
    p_from DATE,
    p_to DATE,
    p_granularity TEXT DEFAULT 'day',
    p_group_id TEXT DEFAULT NULL
)
RETURNS JSONB
AS $$
DECLARE
    v_from_ts TIMESTAMPTZ := (p_from::TEXT || ' 00:00:00 Europe/Paris')::TIMESTAMPTZ;
    v_to_ts TIMESTAMPTZ := (p_to::TEXT || ' 23:59:59.999 Europe/Paris')::TIMESTAMPTZ;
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

    -- Global group distribution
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

    -- Filtered clients based on p_group_id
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
          AND COALESCE(i.is_paye, false) = true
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
          AND COALESCE(i.is_paye, false) = true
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
        SELECT id FROM client_filter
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
          AND COALESCE(i.is_paye, false) = true
          AND COALESCE(i.date_du_bon::TIMESTAMPTZ, i.created_at) >= v_from_ts
          AND COALESCE(i.date_du_bon::TIMESTAMPTZ, i.created_at) <= v_to_ts
        GROUP BY 1
    ),
    aggregated_clients AS (
        SELECT 
            date_trunc(v_sql_trunc, created_at AT TIME ZONE 'Europe/Paris')::DATE AS bucket_start,
            COUNT(id) AS new_clients_count
        FROM public.clients
        WHERE (p_group_id IS NULL OR p_group_id = '' OR p_group_id = 'all' OR group_id::TEXT = p_group_id)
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
        'buckets', COALESCE(v_buckets, '[]'::JSONB),
        'groups', COALESCE(v_groups, '[]'::JSONB)
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 4. Update get_gip_technician_stats RPC
DROP FUNCTION IF EXISTS public.get_gip_technician_stats(UUID, DATE, DATE, TEXT);
DROP FUNCTION IF EXISTS public.get_gip_technician_stats(DATE, DATE, UUID, TEXT);
DROP FUNCTION IF EXISTS public.get_gip_technician_stats(TEXT, DATE, DATE, TEXT);
DROP FUNCTION IF EXISTS public.get_gip_technician_stats(UUID, DATE, DATE);
DROP FUNCTION IF EXISTS public.get_gip_technician_stats(DATE, DATE, UUID);

CREATE OR REPLACE FUNCTION public.get_gip_technician_stats(
    p_tech_id UUID,
    p_from DATE,
    p_to DATE,
    p_granularity TEXT DEFAULT 'day'
)
RETURNS JSONB
AS $$
DECLARE
    v_from_ts TIMESTAMPTZ := (p_from::TEXT || ' 00:00:00 Europe/Paris')::TIMESTAMPTZ;
    v_to_ts TIMESTAMPTZ := (p_to::TEXT || ' 23:59:59.999 Europe/Paris')::TIMESTAMPTZ;
    v_buckets JSONB;
    v_sql_trunc TEXT;
BEGIN
    IF p_granularity = 'week' THEN v_sql_trunc := 'week';
    ELSIF p_granularity = 'month' THEN v_sql_trunc := 'month';
    ELSIF p_granularity = 'quarter' OR p_granularity = 'trimester' THEN v_sql_trunc := 'quarter';
    ELSIF p_granularity = 'year' THEN v_sql_trunc := 'year';
    ELSE v_sql_trunc := 'day';
    END IF;

    WITH bucket_series AS (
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
    tech_inters AS (
        SELECT 
            date_trunc(v_sql_trunc, COALESCE(i.date_du_bon::TIMESTAMPTZ, i.created_at) AT TIME ZONE 'Europe/Paris')::DATE AS bucket_start,
            SUM(CASE WHEN i.beneficiaire_id = p_tech_id THEN COALESCE(i.total_ca_ht, 0.00) ELSE 0.00 END) AS ca_beneficiaire,
            SUM(CASE WHEN i.vendeur_id = p_tech_id THEN COALESCE(i.total_ca_ht, 0.00) ELSE 0.00 END) AS ca_vendeur,
            SUM(CASE WHEN i.vendeur_id = p_tech_id AND NOT COALESCE(i.is_trsh, false) THEN COALESCE(i.total_ca_ht, 0.00) ELSE 0.00 END) AS ca_vendeur_normal,
            SUM(CASE WHEN i.vendeur_id = p_tech_id AND COALESCE(i.is_trsh, false) THEN COALESCE(i.total_ca_ht, 0.00) ELSE 0.00 END) AS ca_vendeur_trsh,
            COUNT(CASE WHEN i.beneficiaire_id = p_tech_id THEN i.id END) AS inter_count
        FROM public.interventions_sur_site i
        WHERE (i.beneficiaire_id = p_tech_id OR i.vendeur_id = p_tech_id)
          AND COALESCE(i.is_paye, false) = true
          AND COALESCE(i.date_du_bon::TIMESTAMPTZ, i.created_at) >= v_from_ts
          AND COALESCE(i.date_du_bon::TIMESTAMPTZ, i.created_at) <= v_to_ts
        GROUP BY 1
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
            COALESCE(ti.ca_beneficiaire, 0.00) AS ca_beneficiaire,
            COALESCE(ti.ca_vendeur, 0.00) AS ca_vendeur,
            COALESCE(ti.ca_vendeur_normal, 0.00) AS ca_vendeur_normal,
            COALESCE(ti.ca_vendeur_trsh, 0.00) AS ca_vendeur_trsh,
            COALESCE(ti.inter_count, 0) AS inter_count
        FROM bucket_series b
        LEFT JOIN tech_inters ti ON b.bucket_start = ti.bucket_start
        ORDER BY b.bucket_start ASC
    ),
    bucket_accumulated AS (
        SELECT 
            bd.*,
            SUM(bd.ca_beneficiaire) OVER (ORDER BY bd.bucket_start ASC) AS ca_beneficiaire_cumul
        FROM bucket_data bd
    )
    SELECT jsonb_agg(
        jsonb_build_object(
            'label', ba.label,
            'startIso', TO_CHAR(ba.bucket_start, 'YYYY-MM-DD'),
            'endIso', TO_CHAR(ba.bucket_end, 'YYYY-MM-DD'),
            'caBeneficiaire', ba.ca_beneficiaire,
            'caVendeur', ba.ca_vendeur,
            'caVendeurNormal', ba.ca_vendeur_normal,
            'caVendeurTrsh', ba.ca_vendeur_trsh,
            'interventionsCount', ba.inter_count,
            'caBeneficiaireCumul', ba.ca_beneficiaire_cumul
        )
    ) INTO v_buckets FROM bucket_accumulated ba;

    RETURN COALESCE(v_buckets, '[]'::jsonb);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.get_gip_dashboard_stats(DATE, DATE, TEXT, TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_gip_technician_stats(UUID, DATE, DATE, TEXT) TO anon, authenticated, service_role;

-- 5. Update get_unified_analytics_stats RPC (Dashboard stats engine used by stats/page.tsx)
DROP FUNCTION IF EXISTS public.get_unified_analytics_stats(date, date, text, text, uuid[], uuid[], uuid[], uuid[], boolean, text[]);
DROP FUNCTION IF EXISTS public.get_unified_analytics_stats(date, date, text, text, uuid[], uuid[], uuid[], uuid[], boolean, text[], boolean);
DROP FUNCTION IF EXISTS public.get_unified_analytics_stats(date, date, text, text, text[], text[], text[], text[], boolean, text[]);
DROP FUNCTION IF EXISTS public.get_unified_analytics_stats(date, date, text, text, text[], text[], text[], text[], boolean, text[], boolean);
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
    p_only_interventions BOOLEAN DEFAULT true
)
RETURNS JSONB
AS $$
DECLARE
    v_from_ts TIMESTAMPTZ := (p_from::TEXT || ' 00:00:00 Europe/Paris')::TIMESTAMPTZ;
    v_to_ts TIMESTAMPTZ := (p_to::TEXT || ' 23:59:59.999 Europe/Paris')::TIMESTAMPTZ;
    v_sql_trunc TEXT;
    v_kpis JSONB;
    v_buckets JSONB;
BEGIN
    IF p_granularity = 'week' THEN v_sql_trunc := 'week';
    ELSIF p_granularity = 'month' THEN v_sql_trunc := 'month';
    ELSIF p_granularity = 'quarter' OR p_granularity = 'trimester' THEN v_sql_trunc := 'quarter';
    ELSIF p_granularity = 'year' THEN v_sql_trunc := 'year';
    ELSE v_sql_trunc := 'day';
    END IF;

    WITH base_interventions AS (
        SELECT 
            i.id,
            i.client_id,
            i.vendeur_id,
            i.beneficiaire_id,
            COALESCE(i.is_trsh, false) AS is_trsh,
            COALESCE(i.is_paye, false) AS is_paye,
            COALESCE(i.date_du_bon::TIMESTAMPTZ, i.created_at) AS date_ref,
            COALESCE(i.total_ca_ht, 0.00) AS total_ca_ht,
            COALESCE(i.total_charges_ht, 0.00) AS total_charges_ht,
            -- Prestations CA
            COALESCE((
                SELECT SUM(CASE WHEN l.is_offert THEN 0 ELSE (l.prix_ht * l.quantite - COALESCE(l.remise, 0)) END)
                FROM public.interventions_lignes_sur_site l
                WHERE l.intervention_id = i.id
            ), i.ca_prestations_ht, 0.00) AS ca_prestations,
            -- Produits CA
            COALESCE((
                SELECT SUM(CASE WHEN p.is_offert THEN 0 WHEN p.type_transaction = 'vente' THEN (p.prix_unitaire * p.quantite - COALESCE(p.remise, 0)) ELSE -(p.prix_unitaire * p.quantite) END)
                FROM public.produits_intervention p
                WHERE p.intervention_sur_site_id = i.id
            ), i.ca_produits_ht, 0.00) AS ca_produits,
            -- Antivirus CA
            COALESCE((
                SELECT SUM(CASE WHEN a.is_gift THEN 0 ELSE (a.prix_client - COALESCE(a.remise, 0)) END)
                FROM public.abonnements a
                WHERE a.intervention_id = i.id
            ), i.ca_antivirus_ht, 0.00) AS ca_antivirus,
            -- Tickets CA
            COALESCE((
                SELECT SUM(CASE WHEN t.is_offert THEN 0 ELSE (COALESCE(t.prix, t.minutes_achetees, 0) - COALESCE(t.remise, 0)) END)
                FROM public.magic_tickets t
                WHERE t.intervention_id = i.id
            ), i.ca_tickets_ht, 0.00) AS ca_tickets,
            -- Prestataires CA
            COALESCE((
                SELECT SUM(CASE WHEN pr.is_offert THEN 0 ELSE (COALESCE(pr.prix_vente, pr.cout_prestation, 0.00) - COALESCE(pr.remise, 0)) END)
                FROM public.inter_presta pr
                WHERE pr.intervention_sur_site_id = i.id
            ), 0.00) AS ca_prestataires,
            -- Charges matériel
            COALESCE((
                SELECT SUM(COALESCE(p.prix_achat, 0) * COALESCE(p.quantite, 1))
                FROM public.produits_intervention p
                WHERE p.intervention_sur_site_id = i.id
            ), i.charges_materiel_ht, 0.00) AS charges_materiel,
            -- Charges prestations (prestataires cout)
            COALESCE((
                SELECT SUM(COALESCE(pr.cout_prestation, 0.00))
                FROM public.inter_presta pr
                WHERE pr.intervention_sur_site_id = i.id
            ), i.charges_prestations_ht, 0.00) AS charges_prestations,
            -- Tech assigned according to dimension
            CASE 
                WHEN p_dimension = 'beneficiaire' THEN i.beneficiaire_id
                ELSE i.vendeur_id
            END AS tech_id
        FROM public.interventions_sur_site i
        LEFT JOIN public.clients c ON (COALESCE(i.client_id, (SELECT m.client_id FROM public.materiels m WHERE m.id = i.materiel_id)) = c.id)
        WHERE COALESCE(i.is_paye, false) = true
          AND COALESCE(i.date_du_bon::TIMESTAMPTZ, i.created_at) >= v_from_ts
          AND COALESCE(i.date_du_bon::TIMESTAMPTZ, i.created_at) <= v_to_ts
          AND (p_client_ids IS NULL OR c.id = ANY(p_client_ids))
          AND (p_group_ids IS NULL OR c.group_id = ANY(p_group_ids))
          AND (p_vendeur_tech_ids IS NULL OR i.vendeur_id = ANY(p_vendeur_tech_ids))
          AND (p_beneficiaire_tech_ids IS NULL OR i.beneficiaire_id = ANY(p_beneficiaire_tech_ids))
          AND (p_is_trsh IS NULL OR COALESCE(i.is_trsh, false) = p_is_trsh)
    ),
    enriched_interventions AS (
        SELECT 
            bi.*,
            (bi.ca_prestations + bi.ca_produits + bi.ca_antivirus + bi.ca_tickets + bi.ca_prestataires) AS dynamic_ca,
            (bi.charges_materiel + bi.charges_prestations) AS dynamic_charges,
            COALESCE(t.prenom || ' ' || t.nom, t.nom, t.prenom, 'Non assigné') AS tech_name
        FROM base_interventions bi
        LEFT JOIN public.techniciens t ON bi.tech_id = t.id
    ),
    kpi_aggregation AS (
        SELECT 
            COALESCE(SUM(dynamic_ca), 0.00) AS total_ventes,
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
            COUNT(id) AS nb_interventions,
            CASE 
                WHEN COUNT(id) > 0 THEN ROUND((SUM(dynamic_ca) / COUNT(id))::NUMERIC, 2)
                ELSE 0.00
            END AS panier_moyen
        FROM enriched_interventions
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
            date_trunc(v_sql_trunc, ei.date_ref AT TIME ZONE 'Europe/Paris')::DATE AS bucket_start,
            COALESCE(SUM(ei.dynamic_ca), 0.00) AS ca_total,
            COALESCE(SUM(CASE WHEN NOT ei.is_trsh THEN ei.dynamic_ca ELSE 0 END), 0.00) AS ca_normal,
            COALESCE(SUM(CASE WHEN ei.is_trsh THEN ei.dynamic_ca ELSE 0 END), 0.00) AS ca_trsh,
            COALESCE(SUM(ei.ca_prestations), 0.00) AS ca_prestations,
            COALESCE(SUM(ei.ca_produits), 0.00) AS ca_produits,
            COALESCE(SUM(ei.ca_antivirus), 0.00) AS ca_antivirus,
            COALESCE(SUM(ei.ca_tickets), 0.00) AS ca_tickets,
            COALESCE(SUM(ei.ca_prestataires), 0.00) AS ca_prestataires,
            COALESCE(SUM(ei.dynamic_charges), 0.00) AS charges,
            COALESCE(SUM(CASE WHEN NOT ei.is_trsh THEN ei.dynamic_charges ELSE 0 END), 0.00) AS charges_normal,
            COALESCE(SUM(CASE WHEN ei.is_trsh THEN ei.dynamic_charges ELSE 0 END), 0.00) AS charges_trsh,
            COALESCE(SUM(ei.charges_materiel), 0.00) AS charges_materiel,
            COALESCE(SUM(ei.charges_prestations), 0.00) AS charges_prestations,
            COALESCE(SUM(ei.dynamic_ca - ei.dynamic_charges), 0.00) AS marge,
            COUNT(ei.id) AS interventions_count
        FROM enriched_interventions ei
        GROUP BY 1
    ),
    bucket_techs AS (
        SELECT 
            date_trunc(v_sql_trunc, ei.date_ref AT TIME ZONE 'Europe/Paris')::DATE AS bucket_start,
            ei.tech_name,
            COALESCE(SUM(ei.dynamic_ca), 0.00) AS total,
            COALESCE(SUM(CASE WHEN NOT ei.is_trsh THEN ei.dynamic_ca ELSE 0 END), 0.00) AS normal,
            COALESCE(SUM(CASE WHEN ei.is_trsh THEN ei.dynamic_ca ELSE 0 END), 0.00) AS trsh,
            COALESCE(SUM(ei.dynamic_charges), 0.00) AS charges,
            COALESCE(SUM(CASE WHEN NOT ei.is_trsh THEN ei.dynamic_charges ELSE 0 END), 0.00) AS charges_normal,
            COALESCE(SUM(CASE WHEN ei.is_trsh THEN ei.dynamic_charges ELSE 0 END), 0.00) AS charges_trsh,
            COALESCE(SUM(ei.dynamic_ca - ei.dynamic_charges), 0.00) AS marge
        FROM enriched_interventions ei
        GROUP BY 1, 2
    ),
    bucket_tech_agg AS (
        SELECT 
            bt.bucket_start,
            jsonb_object_agg(
                bt.tech_name,
                jsonb_build_object(
                    'total', bt.total,
                    'normal', bt.normal,
                    'trsh', bt.trsh,
                    'charges', bt.charges,
                    'charges_normal', bt.charges_normal,
                    'charges_trsh', bt.charges_trsh,
                    'marge', bt.marge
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
            COALESCE(bi.interventions_count, 0) AS interventions_count,
            COALESCE(bta.tech_breakdown, '{}'::JSONB) AS tech_breakdown,
            COALESCE(bta.breakdown, '{}'::JSONB) AS breakdown,
            COALESCE(bta.charges_breakdown, '{}'::JSONB) AS charges_breakdown
        FROM grid_series gs
        LEFT JOIN bucket_interventions bi ON gs.bucket_start = bi.bucket_start
        LEFT JOIN bucket_tech_agg bta ON gs.bucket_start = bta.bucket_start
        ORDER BY gs.bucket_start ASC
    )
    SELECT 
        (SELECT jsonb_build_object(
            'totalVentes', ka.total_ventes,
            'caNormal', ka.ca_normal,
            'caTrsh', ka.ca_trsh,
            'caPrestations', ka.ca_prestations,
            'caProduitsVente', ka.ca_produits_vente,
            'caAntivirus', ka.ca_antivirus,
            'caTickets', ka.ca_tickets,
            'caPrestataires', ka.ca_prestataires,
            'totalCharges', ka.total_charges,
            'chargesNormal', ka.charges_normal,
            'chargesTrsh', ka.charges_trsh,
            'chargesMateriel', ka.charges_materiel,
            'chargesPrestations', ka.charges_prestations,
            'margeGlobale', ka.marge_globale,
            'nbInterventions', ka.nb_interventions,
            'panierMoyen', ka.panier_moyen,
            'dimension', p_dimension
        ) FROM kpi_aggregation ka),
        (SELECT jsonb_agg(
            jsonb_build_object(
                'date', fb.date,
                'caTotal', fb.ca_total,
                'caNormal', fb.ca_normal,
                'caTrsh', fb.ca_trsh,
                'caPrestations', fb.ca_prestations,
                'caProduits', fb.ca_produits,
                'caAntivirus', fb.ca_antivirus,
                'caTickets', fb.ca_tickets,
                'caPrestataires', fb.ca_prestataires,
                'charges', fb.charges,
                'chargesNormal', fb.charges_normal,
                'chargesTrsh', fb.charges_trsh,
                'chargesMateriel', fb.charges_materiel,
                'chargesPrestations', fb.charges_prestations,
                'marge', fb.marge,
                'interventionsCount', fb.interventions_count,
                'techBreakdown', fb.tech_breakdown,
                'breakdown', fb.breakdown,
                'chargesBreakdown', fb.charges_breakdown
            )
        ) FROM final_buckets fb)
    INTO v_kpis, v_buckets;

    RETURN jsonb_build_object(
        'kpis', COALESCE(v_kpis, '{}'::JSONB),
        'buckets', COALESCE(v_buckets, '[]'::JSONB)
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.get_unified_analytics_stats(DATE, DATE, TEXT, TEXT, UUID[], UUID[], UUID[], UUID[], BOOLEAN, TEXT[], BOOLEAN) TO anon, authenticated, service_role;
