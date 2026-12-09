const { createClient } = require("@supabase/supabase-js");
const fs = require("fs");

const env = fs.readFileSync(".env.local", "utf8");
const lines = env.split("\n");
let supabaseUrl = "";
let supabaseAnonKey = "";

for (const line of lines) {
  if (line.startsWith("NEXT_PUBLIC_SUPABASE_URL=")) {
    supabaseUrl = line.split("=")[1].trim();
  }
  if (line.startsWith("NEXT_PUBLIC_SUPABASE_ANON_KEY=")) {
    supabaseAnonKey = line.split("=")[1].trim();
  }
}

const supabase = createClient(supabaseUrl, supabaseAnonKey);

const migrationSql = `
-- 1. Mettre à jour perform_single_intervention_recalc pour supporter les montants négatifs (remises, forfaits négatifs)
CREATE OR REPLACE FUNCTION public.perform_single_intervention_recalc(p_intervention_id UUID)
RETURNS VOID AS $$
DECLARE
  v_services_ht NUMERIC(10,2) := 0.00;
  v_produits_ca_ht NUMERIC(10,2) := 0.00;
  v_produits_achats_ht NUMERIC(10,2) := 0.00;
  v_abonnements_ht NUMERIC(10,2) := 0.00;
  v_tickets_ht NUMERIC(10,2) := 0.00;
  v_prestas_cout_ht NUMERIC(10,2) := 0.00;
  v_total_ca NUMERIC(10,2) := 0.00;
  v_total_charges NUMERIC(10,2) := 0.00;
BEGIN
  IF p_intervention_id IS NULL THEN
    RETURN;
  END IF;

  -- 1. Prestations de service (interventions_lignes_sur_site)
  SELECT COALESCE(SUM(
    CASE 
      WHEN COALESCE(is_offert, false) THEN 0.00
      ELSE (prix_ht - COALESCE(remise, 0.00)) * COALESCE(quantite, 1.00)
    END
  ), 0.00)
  INTO v_services_ht
  FROM public.interventions_lignes_sur_site
  WHERE intervention_id = p_intervention_id;

  -- 2. Produits & Marchandises (produits_intervention)
  SELECT 
    COALESCE(SUM(
      CASE 
        WHEN COALESCE(is_offert, false) THEN 0.00
        WHEN type_transaction = 'vente' THEN (prix_unitaire - COALESCE(remise, 0.00)) * COALESCE(quantite, 1.00)
        ELSE -(prix_unitaire - COALESCE(remise, 0.00)) * COALESCE(quantite, 1.00)
      END
    ), 0.00),
    COALESCE(SUM(COALESCE(prix_achat, 0.00) * COALESCE(quantite, 1.00)), 0.00)
  INTO v_produits_ca_ht, v_produits_achats_ht
  FROM public.produits_intervention
  WHERE intervention_sur_site_id = p_intervention_id;

  -- 3. Abonnements AntiVirus BDF (abonnements)
  SELECT COALESCE(SUM(
    CASE 
      WHEN COALESCE(is_gift, false) THEN 0.00
      ELSE (prix_client - COALESCE(remise, 0.00))
    END
  ), 0.00)
  INTO v_abonnements_ht
  FROM public.abonnements
  WHERE intervention_id = p_intervention_id;

  -- 4. Tickets Magic (magic_tickets)
  SELECT COALESCE(SUM(
    CASE 
      WHEN COALESCE(is_offert, false) THEN 0.00
      ELSE (prix - COALESCE(remise, 0.00))
    END
  ), 0.00)
  INTO v_tickets_ht
  FROM public.magic_tickets
  WHERE intervention_id = p_intervention_id;

  -- 5. Partenaires sous-traitants (inter_presta)
  SELECT COALESCE(SUM(COALESCE(cout_prestation, 0.00)), 0.00)
  INTO v_prestas_cout_ht
  FROM public.inter_presta
  WHERE intervention_sur_site_id = p_intervention_id;

  -- Totaux généraux
  v_total_ca := v_services_ht + v_produits_ca_ht + v_abonnements_ht + v_tickets_ht;
  v_total_charges := v_produits_achats_ht + v_prestas_cout_ht;

  -- Enregistrement sur l'intervention parente avec TOUTES les divisions de CA
  UPDATE public.interventions_sur_site
  SET 
    total_ca_ht = v_total_ca,
    total_charges_ht = v_total_charges,
    total_marge_ht = (v_total_ca - v_total_charges),
    ca_prestations_ht = v_services_ht,
    ca_produits_ht = v_produits_ca_ht,
    ca_antivirus_ht = v_abonnements_ht,
    ca_tickets_ht = v_tickets_ht,
    charges_materiel_ht = v_produits_achats_ht,
    charges_prestations_ht = v_prestas_cout_ht
  WHERE id = p_intervention_id;
END;
$$ LANGUAGE plpgsql;

-- 2. Mettre à jour get_unified_analytics_stats pour autoriser les valeurs négatives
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
            -- Prestations CA (sans bridage GREATEST 0)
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
            -- Charges prestations
            COALESCE((
                SELECT SUM(COALESCE(pr.cout_prestation, 0.00))
                FROM public.inter_presta pr
                WHERE pr.intervention_sur_site_id = i.id
            ), i.charges_prestations_ht, 0.00) AS charges_prestations,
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
    SELECT jsonb_build_object(
        'kpis', (
            SELECT jsonb_build_object(
                'totalVentes', total_ventes,
                'caNormal', ca_normal,
                'caTrsh', ca_trsh,
                'caPrestations', ca_prestations,
                'caProduits', ca_produits_vente,
                'caAntivirus', ca_antivirus,
                'caTickets', ca_tickets,
                'caPrestataires', ca_prestataires,
                'totalCharges', total_charges,
                'chargesNormal', charges_normal,
                'chargesTrsh', charges_trsh,
                'chargesMateriel', charges_materiel,
                'chargesPrestations', charges_prestations,
                'margeGlobale', marge_globale,
                'nbInterventions', nb_interventions,
                'panierMoyen', panier_moyen
            )
            FROM kpi_aggregation
        ),
        'buckets', COALESCE((
            SELECT jsonb_agg(
                jsonb_build_object(
                    'bucket_start', fb.bucket_start,
                    'date', fb.date,
                    'caTotal', fb.caTotal,
                    'caNormal', fb.caNormal,
                    'caTrsh', fb.caTrsh,
                    'caPrestations', fb.caPrestations,
                    'caProduits', fb.caProduits,
                    'caAntivirus', fb.caAntivirus,
                    'caTickets', fb.caTickets,
                    'caPrestataires', fb.caPrestataires,
                    'charges', fb.charges,
                    'chargesNormal', fb.chargesNormal,
                    'chargesTrsh', fb.chargesTrsh,
                    'chargesMateriel', fb.chargesMateriel,
                    'chargesPrestations', fb.chargesPrestations,
                    'marge', fb.marge,
                    'interventionsCount', fb.interventions_count,
                    'techBreakdown', fb.tech_breakdown,
                    'breakdown', fb.breakdown,
                    'chargesBreakdown', fb.charges_breakdown
                )
            )
            FROM final_buckets fb
        ), '[]'::JSONB)
    )
    INTO v_buckets;

    RETURN v_buckets;
END;
$$ LANGUAGE plpgsql;

GRANT EXECUTE ON FUNCTION public.get_unified_analytics_stats(DATE, DATE, TEXT, TEXT, UUID[], UUID[], UUID[], UUID[], BOOLEAN, TEXT[], BOOLEAN) TO anon, authenticated, service_role;
`;

async function run() {
  console.log("Applying negative values & recalculation SQL update...");
  const { data, error } = await supabase.rpc("exec_sql", { sql: migrationSql });
  if (error) {
    console.error("Error executing SQL:", error);
  } else {
    console.log("SQL functions successfully updated!");
  }
}

run();
