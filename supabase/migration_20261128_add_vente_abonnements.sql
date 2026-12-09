-- ==============================================================================
-- MIGRATION: 2026-11-28
-- 1. Ajout de la 3e section Catalogue : public.abonnements_vente_types
-- 2. Ajout des lignes d'intervention : public.abonnements_vente_intervention
-- 3. Extension de catalogue_taches / intervention_taches pour 'abonnement_vente'
-- 4. Colonnes ca_vente_abonnements_ht & charges_abonnements_ht sur interventions_sur_site
-- 5. Mise à jour de perform_single_intervention_recalc, trigger & get_unified_analytics_stats
-- ==============================================================================

-- 1. Table Catalogue : abonnements_vente_types
CREATE TABLE IF NOT EXISTS public.abonnements_vente_types (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nom TEXT NOT NULL,
    description TEXT NULL,
    prix_achat_ht NUMERIC(10,2) NOT NULL DEFAULT 0.00,
    prix_vente_ht NUMERIC(10,2) NOT NULL DEFAULT 0.00,
    frequence TEXT NOT NULL DEFAULT 'annuel' CHECK (frequence IN ('annuel', 'mensuel')),
    catalogue_group_id UUID NULL REFERENCES public.catalogue_groupes(id) ON DELETE SET NULL,
    is_archived BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_abonnements_vente_types_group ON public.abonnements_vente_types(catalogue_group_id);

ALTER TABLE public.abonnements_vente_types ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'abonnements_vente_types' AND policyname = 'Allow all operations on abonnements_vente_types'
    ) THEN
        CREATE POLICY "Allow all operations on abonnements_vente_types" ON public.abonnements_vente_types FOR ALL USING (true) WITH CHECK (true);
    END IF;
END $$;

-- 2. Table Lignes d'intervention : abonnements_vente_intervention
CREATE TABLE IF NOT EXISTS public.abonnements_vente_intervention (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    intervention_sur_site_id UUID NOT NULL REFERENCES public.interventions_sur_site(id) ON DELETE CASCADE,
    abonnement_vente_type_id UUID NULL REFERENCES public.abonnements_vente_types(id) ON DELETE SET NULL,
    nom_abonnement TEXT NOT NULL,
    description TEXT NULL,
    prix_unitaire NUMERIC(10,2) NOT NULL DEFAULT 0.00,
    prix_achat NUMERIC(10,2) NULL DEFAULT 0.00,
    quantite NUMERIC(10,2) NOT NULL DEFAULT 1,
    remise NUMERIC(10,2) NULL DEFAULT 0.00,
    frequence TEXT NOT NULL DEFAULT 'annuel' CHECK (frequence IN ('annuel', 'mensuel')),
    date_debut DATE NOT NULL DEFAULT CURRENT_DATE,
    date_fin DATE NOT NULL DEFAULT (CURRENT_DATE + INTERVAL '1 year')::DATE,
    is_offert BOOLEAN NOT NULL DEFAULT false,
    is_aligned BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_abonnements_vente_inter_id ON public.abonnements_vente_intervention(intervention_sur_site_id);

ALTER TABLE public.abonnements_vente_intervention ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'abonnements_vente_intervention' AND policyname = 'Allow all operations on abonnements_vente_intervention'
    ) THEN
        CREATE POLICY "Allow all operations on abonnements_vente_intervention" ON public.abonnements_vente_intervention FOR ALL USING (true) WITH CHECK (true);
    END IF;
END $$;

-- 3. Extension des tâches catalogue & intervention pour 'abonnement_vente'
DO $$
DECLARE
    v_conname TEXT;
BEGIN
    SELECT conname INTO v_conname
    FROM pg_constraint
    WHERE conrelid = 'public.catalogue_taches'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) LIKE '%catalogue_type%';
    IF v_conname IS NOT NULL THEN
        EXECUTE format('ALTER TABLE public.catalogue_taches DROP CONSTRAINT %I', v_conname);
    END IF;
END $$;

ALTER TABLE public.catalogue_taches
ADD CONSTRAINT catalogue_taches_catalogue_type_check
CHECK (catalogue_type IN ('prestation', 'produit', 'abonnement_vente'));

ALTER TABLE public.intervention_taches
ADD COLUMN IF NOT EXISTS abonnement_vente_ligne_id UUID NULL;

-- 4. Colonnes CA et charges sur interventions_sur_site
ALTER TABLE public.interventions_sur_site
ADD COLUMN IF NOT EXISTS ca_vente_abonnements_ht NUMERIC(10,2) NOT NULL DEFAULT 0.00;

ALTER TABLE public.interventions_sur_site
ADD COLUMN IF NOT EXISTS charges_abonnements_ht NUMERIC(10,2) NOT NULL DEFAULT 0.00;

-- 5. Mise à jour de perform_single_intervention_recalc
CREATE OR REPLACE FUNCTION public.perform_single_intervention_recalc(p_intervention_id UUID)
RETURNS VOID AS $$
DECLARE
  v_services_ht NUMERIC(10,2) := 0.00;
  v_produits_ca_ht NUMERIC(10,2) := 0.00;
  v_produits_achats_ht NUMERIC(10,2) := 0.00;
  v_abonnements_ht NUMERIC(10,2) := 0.00;
  v_vente_abos_ca_ht NUMERIC(10,2) := 0.00;
  v_vente_abos_achats_ht NUMERIC(10,2) := 0.00;
  v_tickets_ht NUMERIC(10,2) := 0.00;
  v_prestas_cout_ht NUMERIC(10,2) := 0.00;
  v_total_ca NUMERIC(10,2) := 0.00;
  v_total_charges NUMERIC(10,2) := 0.00;
BEGIN
  IF p_intervention_id IS NULL THEN
    RETURN;
  END IF;

  -- 1. Prestations de service
  SELECT COALESCE(SUM(
    CASE
      WHEN COALESCE(is_offert, false) THEN 0.00
      ELSE (prix_ht - COALESCE(remise, 0.00)) * COALESCE(quantite, 1.00)
    END
  ), 0.00)
  INTO v_services_ht
  FROM public.interventions_lignes_sur_site
  WHERE intervention_id = p_intervention_id;

  -- 2. Produits & Marchandises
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

  -- 3. Abonnements AntiVirus BDF
  SELECT COALESCE(SUM(
    CASE
      WHEN COALESCE(is_gift, false) THEN 0.00
      ELSE (prix_client - COALESCE(remise, 0.00))
    END
  ), 0.00)
  INTO v_abonnements_ht
  FROM public.abonnements
  WHERE intervention_id = p_intervention_id;

  -- 4. Ventes Abonnements (Catalogue Vente Abonnement)
  SELECT
    COALESCE(SUM(
      CASE
        WHEN COALESCE(is_offert, false) THEN 0.00
        ELSE (prix_unitaire - COALESCE(remise, 0.00)) * COALESCE(quantite, 1.00)
      END
    ), 0.00),
    COALESCE(SUM(COALESCE(prix_achat, 0.00) * COALESCE(quantite, 1.00)), 0.00)
  INTO v_vente_abos_ca_ht, v_vente_abos_achats_ht
  FROM public.abonnements_vente_intervention
  WHERE intervention_sur_site_id = p_intervention_id;

  -- 5. Tickets Magic
  SELECT COALESCE(SUM(
    CASE
      WHEN COALESCE(is_offert, false) THEN 0.00
      ELSE (prix - COALESCE(remise, 0.00))
    END
  ), 0.00)
  INTO v_tickets_ht
  FROM public.magic_tickets
  WHERE intervention_id = p_intervention_id;

  -- 6. Partenaires sous-traitants
  SELECT COALESCE(SUM(COALESCE(cout_prestation, 0.00)), 0.00)
  INTO v_prestas_cout_ht
  FROM public.inter_presta
  WHERE intervention_sur_site_id = p_intervention_id;

  v_total_ca := v_services_ht + v_produits_ca_ht + v_abonnements_ht + v_vente_abos_ca_ht + v_tickets_ht;
  v_total_charges := v_produits_achats_ht + v_vente_abos_achats_ht + v_prestas_cout_ht;

  UPDATE public.interventions_sur_site
  SET
    total_ca_ht = v_total_ca,
    total_charges_ht = v_total_charges,
    total_marge_ht = (v_total_ca - v_total_charges),
    ca_prestations_ht = v_services_ht,
    ca_produits_ht = v_produits_ca_ht,
    ca_antivirus_ht = v_abonnements_ht,
    ca_vente_abonnements_ht = v_vente_abos_ca_ht,
    ca_tickets_ht = v_tickets_ht,
    charges_materiel_ht = v_produits_achats_ht,
    charges_abonnements_ht = v_vente_abos_achats_ht,
    charges_prestations_ht = v_prestas_cout_ht
  WHERE id = p_intervention_id;
END;
$$ LANGUAGE plpgsql;

GRANT EXECUTE ON FUNCTION public.perform_single_intervention_recalc(UUID) TO anon, authenticated, service_role;

-- 6. Trigger sur abonnements_vente_intervention
DROP TRIGGER IF EXISTS trg_recalc_abonnements_vente ON public.abonnements_vente_intervention;
CREATE TRIGGER trg_recalc_abonnements_vente
AFTER INSERT OR UPDATE OR DELETE ON public.abonnements_vente_intervention
FOR EACH ROW EXECUTE FUNCTION public.recalculate_intervention_totals();

-- 7. Mise à jour de la RPC get_unified_analytics_stats
DROP FUNCTION IF EXISTS public.get_unified_analytics_stats(DATE, DATE, TEXT, TEXT, UUID[], UUID[], UUID[], UUID[], BOOLEAN, TEXT[], BOOLEAN, TEXT, TEXT, TEXT[]);

CREATE OR REPLACE FUNCTION public.get_unified_analytics_stats(
    p_from DATE,
    p_to DATE,
    p_granularity TEXT DEFAULT 'month',
    p_dimension TEXT DEFAULT 'beneficiaire',
    p_client_ids UUID[] DEFAULT NULL,
    p_group_ids UUID[] DEFAULT NULL,
    p_vendeur_tech_ids UUID[] DEFAULT NULL,
    p_beneficiaire_tech_ids UUID[] DEFAULT NULL,
    p_is_trsh BOOLEAN DEFAULT NULL,
    p_payment_statuses TEXT[] DEFAULT NULL,
    p_only_interventions BOOLEAN DEFAULT true,
    p_payment_status TEXT DEFAULT 'all',
    p_date_basis TEXT DEFAULT 'intervention',
    p_sources TEXT[] DEFAULT NULL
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

    WITH lines_agg AS (
        SELECT l.intervention_id,
               SUM(CASE WHEN l.is_offert THEN 0 ELSE (l.prix_ht * COALESCE(l.quantite, 1) - COALESCE(l.remise, 0)) END) AS ca_prestations
        FROM public.interventions_lignes_sur_site l
        GROUP BY l.intervention_id
    ),
    produits_agg AS (
        SELECT pr.intervention_sur_site_id AS intervention_id,
               SUM(CASE WHEN pr.is_offert THEN 0 WHEN pr.type_transaction = 'vente' THEN (pr.prix_unitaire * pr.quantite - COALESCE(pr.remise, 0)) ELSE -(pr.prix_unitaire * pr.quantite) END) AS ca_produits,
               SUM(COALESCE(pr.prix_achat, 0) * COALESCE(pr.quantite, 1)) AS charges_materiel
        FROM public.produits_intervention pr
        GROUP BY pr.intervention_sur_site_id
    ),
    abos_agg AS (
        SELECT a.intervention_id,
               SUM(CASE WHEN a.is_gift THEN 0 ELSE (a.prix_client - COALESCE(a.remise, 0)) END) AS ca_antivirus
        FROM public.abonnements a
        GROUP BY a.intervention_id
    ),
    vente_abos_agg AS (
        SELECT av.intervention_sur_site_id AS intervention_id,
               SUM(CASE WHEN av.is_offert THEN 0 ELSE (av.prix_unitaire * COALESCE(av.quantite, 1) - COALESCE(av.remise, 0)) END) AS ca_vente_abonnements,
               SUM(COALESCE(av.prix_achat, 0) * COALESCE(av.quantite, 1)) AS charges_abonnements
        FROM public.abonnements_vente_intervention av
        GROUP BY av.intervention_sur_site_id
    ),
    tickets_agg AS (
        SELECT t.intervention_id,
               SUM(CASE WHEN t.is_offert THEN 0 ELSE (COALESCE(t.prix, t.minutes_achetees, 0) - COALESCE(t.remise, 0)) END) AS ca_tickets
        FROM public.magic_tickets t
        GROUP BY t.intervention_id
    ),
    prestas_agg AS (
        SELECT pe.intervention_sur_site_id AS intervention_id,
               SUM(CASE WHEN pe.is_offert THEN 0 ELSE (COALESCE(pe.prix_vente, pe.cout_prestation, 0.00) - COALESCE(pe.remise, 0)) END) AS ca_prestataires,
               SUM(COALESCE(pe.cout_prestation, 0.00)) AS charges_prestations
        FROM public.inter_presta pe
        GROUP BY pe.intervention_sur_site_id
    ),
    mat_clients AS (
        SELECT DISTINCT ON (im.intervention_id) im.intervention_id, m.client_id
        FROM public.interventions_materiels im
        JOIN public.materiels m ON im.materiel_id = m.id
    ),
    raw_payments AS (
        SELECT
            COALESCE(p.id, i.id) AS payment_id,
            i.id AS intervention_id,
            CASE
                WHEN p_date_basis = 'paiement' AND COALESCE(p.compter_date_intervention, false) = false
                    THEN COALESCE(p.date_paiement, i.date_retrait, i.date_retour_estimee, i.date_effective, i.date_du_bon, i.created_at)
                ELSE
                    COALESCE(i.date_retrait, i.date_retour_estimee, i.date_effective, i.date_du_bon, i.created_at, p.date_paiement)
            END AS date_ref,
            COALESCE(p.statut, 'en_attente') AS payment_statut,
            COALESCE(p.montant_ht, i.total_ca_ht, 0.00) AS payment_montant_ht,
            COALESCE(p.montant_ttc, CASE WHEN i.is_sans_tva THEN i.total_ca_ht ELSE i.total_ca_ht * 1.20 END, 0.00) AS payment_montant_ttc,
            i.client_id,
            i.vendeur_id,
            i.beneficiaire_id,
            COALESCE(i.is_trsh, false) AS is_trsh,
            COALESCE(i.total_ca_ht, 0.00) AS total_ca_ht,
            COALESCE(i.total_charges_ht, 0.00) AS total_charges_ht,
            COALESCE(la.ca_prestations, i.ca_prestations_ht, 0.00) AS full_ca_prestations,
            COALESCE(pa.ca_produits, i.ca_produits_ht, 0.00) AS full_ca_produits,
            COALESCE(aa.ca_antivirus, i.ca_antivirus_ht, 0.00) AS full_ca_antivirus,
            COALESCE(vaa.ca_vente_abonnements, i.ca_vente_abonnements_ht, 0.00) AS full_ca_vente_abonnements,
            COALESCE(ta.ca_tickets, i.ca_tickets_ht, 0.00) AS full_ca_tickets,
            COALESCE(pea.ca_prestataires, GREATEST(0.00, COALESCE(i.total_ca_ht, 0.00) - COALESCE(i.ca_produits_ht, 0.00) - COALESCE(i.ca_prestations_ht, 0.00) - COALESCE(i.ca_antivirus_ht, 0.00) - COALESCE(i.ca_vente_abonnements_ht, 0.00) - COALESCE(i.ca_tickets_ht, 0.00)), 0.00) AS full_ca_prestataires,
            COALESCE(pa.charges_materiel, i.charges_materiel_ht, 0.00) AS full_charges_materiel,
            COALESCE(vaa.charges_abonnements, i.charges_abonnements_ht, 0.00) AS full_charges_abonnements,
            COALESCE(pea.charges_prestations, i.charges_prestations_ht, 0.00) AS full_charges_prestations,
            CASE
                WHEN p_dimension = 'beneficiaire' THEN i.beneficiaire_id
                ELSE i.vendeur_id
            END AS tech_id
        FROM public.interventions_sur_site i
        LEFT JOIN public.paiement_interventions p ON p.intervention_id = i.id
        LEFT JOIN lines_agg la ON la.intervention_id = i.id
        LEFT JOIN produits_agg pa ON pa.intervention_id = i.id
        LEFT JOIN abos_agg aa ON aa.intervention_id = i.id
        LEFT JOIN vente_abos_agg vaa ON vaa.intervention_id = i.id
        LEFT JOIN tickets_agg ta ON ta.intervention_id = i.id
        LEFT JOIN prestas_agg pea ON pea.intervention_id = i.id
        LEFT JOIN mat_clients mc ON mc.intervention_id = i.id
        LEFT JOIN public.clients c ON COALESCE(i.client_id, mc.client_id) = c.id
        WHERE (
            CASE
                WHEN p_date_basis = 'paiement' AND COALESCE(p.compter_date_intervention, false) = false
                    THEN COALESCE(p.date_paiement, i.date_retrait, i.date_retour_estimee, i.date_effective, i.date_du_bon, i.created_at)
                ELSE
                    COALESCE(i.date_retrait, i.date_retour_estimee, i.date_effective, i.date_du_bon, i.created_at, p.date_paiement)
            END
        ) >= v_from_ts
          AND (
            CASE
                WHEN p_date_basis = 'paiement' AND COALESCE(p.compter_date_intervention, false) = false
                    THEN COALESCE(p.date_paiement, i.date_retrait, i.date_retour_estimee, i.date_effective, i.date_du_bon, i.created_at)
                ELSE
                    COALESCE(i.date_retrait, i.date_retour_estimee, i.date_effective, i.date_du_bon, i.created_at, p.date_paiement)
            END
        ) <= v_to_ts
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
                (rp.full_ca_prestations + rp.full_ca_produits + rp.full_ca_antivirus + rp.full_ca_vente_abonnements + rp.full_ca_tickets + rp.full_ca_prestataires),
                rp.total_ca_ht,
                rp.payment_montant_ht
            ) AS full_dynamic_ca,
            (rp.full_charges_materiel + rp.full_charges_abonnements + rp.full_charges_prestations) AS full_dynamic_charges,
            CASE
                WHEN GREATEST(
                    (rp.full_ca_prestations + rp.full_ca_produits + rp.full_ca_antivirus + rp.full_ca_vente_abonnements + rp.full_ca_tickets + rp.full_ca_prestataires),
                    rp.total_ca_ht,
                    rp.payment_montant_ht
                ) > 0
                THEN LEAST(1.0, rp.payment_montant_ht / GREATEST(
                    (rp.full_ca_prestations + rp.full_ca_produits + rp.full_ca_antivirus + rp.full_ca_vente_abonnements + rp.full_ca_tickets + rp.full_ca_prestataires),
                    rp.total_ca_ht,
                    rp.payment_montant_ht
                ))
                ELSE 1.0
            END AS ratio,
            rp.full_ca_prestations,
            rp.full_ca_produits,
            rp.full_ca_antivirus,
            rp.full_ca_vente_abonnements,
            rp.full_ca_tickets,
            rp.full_ca_prestataires,
            rp.full_charges_materiel,
            rp.full_charges_abonnements,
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
            ROUND((pp.full_ca_vente_abonnements * pp.ratio)::NUMERIC, 2) AS ca_vente_abonnements,
            ROUND((pp.full_ca_tickets * pp.ratio)::NUMERIC, 2) AS ca_tickets,
            ROUND((pp.full_ca_prestataires * pp.ratio)::NUMERIC, 2) AS ca_prestataires,
            ROUND((pp.full_charges_materiel * pp.ratio)::NUMERIC, 2) AS charges_materiel,
            ROUND((pp.full_charges_abonnements * pp.ratio)::NUMERIC, 2) AS charges_abonnements,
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
            COALESCE(SUM(ca_vente_abonnements), 0.00) AS ca_vente_abonnements,
            COALESCE(SUM(ca_tickets), 0.00) AS ca_tickets,
            COALESCE(SUM(ca_prestataires), 0.00) AS ca_prestataires,
            COALESCE(SUM(dynamic_charges), 0.00) AS total_charges,
            COALESCE(SUM(CASE WHEN NOT is_trsh THEN dynamic_charges ELSE 0 END), 0.00) AS charges_normal,
            COALESCE(SUM(CASE WHEN is_trsh THEN dynamic_charges ELSE 0 END), 0.00) AS charges_trsh,
            COALESCE(SUM(charges_materiel), 0.00) AS charges_materiel,
            COALESCE(SUM(charges_abonnements), 0.00) AS charges_abonnements,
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
            COALESCE(SUM(ep.ca_vente_abonnements), 0.00) AS ca_vente_abonnements,
            COALESCE(SUM(ep.ca_tickets), 0.00) AS ca_tickets,
            COALESCE(SUM(ep.ca_prestataires), 0.00) AS ca_prestataires,
            COALESCE(SUM(ep.dynamic_charges), 0.00) AS charges,
            COALESCE(SUM(CASE WHEN NOT ep.is_trsh THEN ep.dynamic_charges ELSE 0 END), 0.00) AS charges_normal,
            COALESCE(SUM(CASE WHEN ep.is_trsh THEN ep.dynamic_charges ELSE 0 END), 0.00) AS charges_trsh,
            COALESCE(SUM(ep.charges_materiel), 0.00) AS charges_materiel,
            COALESCE(SUM(ep.charges_abonnements), 0.00) AS charges_abonnements,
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
            COALESCE(SUM(ep.charges_abonnements), 0.00) AS charges_abonnements,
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
                    'charges_abonnements', bt.charges_abonnements,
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
            COALESCE(bi.ca_vente_abonnements, 0.00) AS ca_vente_abonnements,
            COALESCE(bi.ca_tickets, 0.00) AS ca_tickets,
            COALESCE(bi.ca_prestataires, 0.00) AS ca_prestataires,
            COALESCE(bi.charges, 0.00) AS charges,
            COALESCE(bi.charges_normal, 0.00) AS charges_normal,
            COALESCE(bi.charges_trsh, 0.00) AS charges_trsh,
            COALESCE(bi.charges_materiel, 0.00) AS charges_materiel,
            COALESCE(bi.charges_abonnements, 0.00) AS charges_abonnements,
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

GRANT EXECUTE ON FUNCTION public.get_unified_analytics_stats(DATE, DATE, TEXT, TEXT, UUID[], UUID[], UUID[], UUID[], BOOLEAN, TEXT[], BOOLEAN, TEXT, TEXT, TEXT[]) TO anon, authenticated, service_role;

