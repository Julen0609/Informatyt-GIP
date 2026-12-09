-- Migration: Fix get_gip_technician_stats RPC function to prevent 400 error on nonexistent column is_paye
-- Ticket: TEC003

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

GRANT EXECUTE ON FUNCTION public.get_gip_technician_stats(UUID, DATE, DATE, TEXT) TO anon, authenticated, service_role;
