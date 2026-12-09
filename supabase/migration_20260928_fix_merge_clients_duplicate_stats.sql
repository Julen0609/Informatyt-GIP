-- Migration: Correction de la contrainte unique dashboard_client_stats lors de la fusion
-- Date: 2026-09-28
-- Description:
-- Lors de la fusion de deux clients (ex: Pierre Lalanne -> Sylvie Lalanne),
-- si les deux fiches possédaient déjà des statistiques enregistrées au même jour (date_stat),
-- l'instruction UPDATE provoquait une violation de contrainte unique :
-- "duplicate key value violates unique constraint dashboard_client_stats_client_id_date_stat_key".
--
-- Cette migration remplace l'UPDATE direct par un cumul propre des indicateurs (CA, compteurs, minutes)
-- sur la ligne cible avant de supprimer les doublons côté source et de transférer les dates uniques restantes.

-- 1. Nettoyage des anciennes signatures de merge_clients
DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN (
        SELECT oid::regprocedure AS func_signature
        FROM pg_proc
        WHERE proname = 'merge_clients' 
          AND pronamespace = 'public'::regnamespace
    ) LOOP
        EXECUTE 'DROP FUNCTION ' || r.func_signature || ' CASCADE;';
    END LOOP;
END $$;

-- 2. Recréation de la fonction merge_clients sécurisée
CREATE OR REPLACE FUNCTION public.merge_clients(
  p_source_id UUID,
  p_target_id UUID,
  p_chosen_nom TEXT DEFAULT NULL,
  p_chosen_prenom TEXT DEFAULT NULL,
  p_chosen_email TEXT DEFAULT NULL,
  p_chosen_pays TEXT DEFAULT NULL,
  p_chosen_adresse TEXT DEFAULT NULL,
  p_chosen_code_postal TEXT DEFAULT NULL,
  p_chosen_ville TEXT DEFAULT NULL,
  p_chosen_societe TEXT DEFAULT NULL,
  p_chosen_siren TEXT DEFAULT NULL,
  p_chosen_siret TEXT DEFAULT NULL,
  p_chosen_numero_tva TEXT DEFAULT NULL,
  p_chosen_note TEXT DEFAULT NULL,
  p_chosen_point_de_vente_id UUID DEFAULT NULL,
  p_chosen_group_id UUID DEFAULT NULL,
  p_chosen_catalogue_group_id UUID DEFAULT NULL,
  p_chosen_pass TEXT DEFAULT NULL,
  p_chosen_memo_pass TEXT DEFAULT NULL,
  p_chosen_date_anniversaire DATE DEFAULT NULL,
  p_chosen_en_lien_avec JSONB DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- Validate inputs
  IF p_source_id IS NULL OR p_target_id IS NULL THEN
    RAISE EXCEPTION 'Les identifiants source et cible sont obligatoires.';
  END IF;

  IF p_source_id = p_target_id THEN
    RAISE EXCEPTION 'Impossible de fusionner un client avec lui-même.';
  END IF;

  -- 1. Réassigner les matériels et équipements (materiels & equipements)
  UPDATE public.materiels
  SET client_id = p_target_id
  WHERE client_id = p_source_id;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'equipements') THEN
    UPDATE public.equipements
    SET client_id = p_target_id
    WHERE client_id = p_source_id;
  END IF;

  -- 2. Réassigner les interventions (interventions_sur_site)
  UPDATE public.interventions_sur_site
  SET client_id = p_target_id
  WHERE client_id = p_source_id;

  -- 3. Réassigner les tickets (magic_tickets)
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'magic_tickets') THEN
    UPDATE public.magic_tickets
    SET client_id = p_target_id
    WHERE client_id = p_source_id;
  END IF;

  -- 4. Réassigner les abonnements (abonnements)
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'abonnements') THEN
    UPDATE public.abonnements
    SET client_id = p_target_id
    WHERE client_id = p_source_id;
  END IF;

  -- 5. Réassigner et fusionner les stats client (magic_dashboard_client_stats)
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'magic_dashboard_client_stats') THEN
    -- 5.A. Pour les dates communes, cumuler les montants et compteurs dans la ligne du client cible
    UPDATE public.magic_dashboard_client_stats target
    SET
      ca_genere = COALESCE(target.ca_genere, 0) + COALESCE(source.ca_genere, 0),
      ca_normal = COALESCE(target.ca_normal, 0) + COALESCE(source.ca_normal, 0),
      ca_sur_site = COALESCE(target.ca_sur_site, 0) + COALESCE(source.ca_sur_site, 0),
      ca_trsh = COALESCE(target.ca_trsh, 0) + COALESCE(source.ca_trsh, 0),
      interventions_count = COALESCE(target.interventions_count, 0) + COALESCE(source.interventions_count, 0),
      interventions_sur_site_count = COALESCE(target.interventions_sur_site_count, 0) + COALESCE(source.interventions_sur_site_count, 0),
      minutes_achetees = COALESCE(target.minutes_achetees, 0) + COALESCE(source.minutes_achetees, 0),
      minutes_consommees = COALESCE(target.minutes_consommees, 0) + COALESCE(source.minutes_consommees, 0),
      minutes_restantes = COALESCE(target.minutes_restantes, 0) + COALESCE(source.minutes_restantes, 0),
      pending_total = COALESCE(target.pending_total, 0) + COALESCE(source.pending_total, 0)
    FROM public.magic_dashboard_client_stats source
    WHERE target.client_id = p_target_id
      AND source.client_id = p_source_id
      AND target.date_stat = source.date_stat;

    -- 5.B. Supprimer les lignes du client source qui ont été cumulées dans la cible
    DELETE FROM public.magic_dashboard_client_stats source
    WHERE source.client_id = p_source_id
      AND EXISTS (
        SELECT 1 FROM public.magic_dashboard_client_stats target
        WHERE target.client_id = p_target_id
          AND target.date_stat = source.date_stat
      );

    -- 5.C. Réassigner les dates uniques restantes
    UPDATE public.magic_dashboard_client_stats
    SET client_id = p_target_id
    WHERE client_id = p_source_id;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'dashboard_client_stats') THEN
    UPDATE public.dashboard_client_stats target
    SET
      ca_genere = COALESCE(target.ca_genere, 0) + COALESCE(source.ca_genere, 0),
      ca_normal = COALESCE(target.ca_normal, 0) + COALESCE(source.ca_normal, 0),
      ca_sur_site = COALESCE(target.ca_sur_site, 0) + COALESCE(source.ca_sur_site, 0),
      ca_trsh = COALESCE(target.ca_trsh, 0) + COALESCE(source.ca_trsh, 0),
      interventions_count = COALESCE(target.interventions_count, 0) + COALESCE(source.interventions_count, 0),
      interventions_sur_site_count = COALESCE(target.interventions_sur_site_count, 0) + COALESCE(source.interventions_sur_site_count, 0),
      minutes_achetees = COALESCE(target.minutes_achetees, 0) + COALESCE(source.minutes_achetees, 0),
      minutes_consommees = COALESCE(target.minutes_consommees, 0) + COALESCE(source.minutes_consommees, 0),
      minutes_restantes = COALESCE(target.minutes_restantes, 0) + COALESCE(source.minutes_restantes, 0),
      pending_total = COALESCE(target.pending_total, 0) + COALESCE(source.pending_total, 0)
    FROM public.dashboard_client_stats source
    WHERE target.client_id = p_target_id
      AND source.client_id = p_source_id
      AND target.date_stat = source.date_stat;

    DELETE FROM public.dashboard_client_stats source
    WHERE source.client_id = p_source_id
      AND EXISTS (
        SELECT 1 FROM public.dashboard_client_stats target
        WHERE target.client_id = p_target_id
          AND target.date_stat = source.date_stat
      );

    UPDATE public.dashboard_client_stats
    SET client_id = p_target_id
    WHERE client_id = p_source_id;
  END IF;

  -- 6. Réassigner les factures
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'factures_clients') THEN
    UPDATE public.factures_clients
    SET client_id = p_target_id
    WHERE client_id = p_source_id;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'factures') THEN
    EXECUTE 'UPDATE public.factures SET client_id = $1 WHERE client_id = $2' USING p_target_id, p_source_id;
  END IF;

  -- 7. Réassigner les devis
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'devis') THEN
    EXECUTE 'UPDATE public.devis SET client_id = $1 WHERE client_id = $2' USING p_target_id, p_source_id;
  END IF;

  -- 8. Réassigner les magic_interventions
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'magic_interventions') THEN
    UPDATE public.magic_interventions
    SET client_id = p_target_id
    WHERE client_id = p_source_id;
  END IF;

  -- 9. Fusionner et dédupliquer les téléphones (telephones_client)
  INSERT INTO public.telephones_client (client_id, titre, numero, nom, prenom)
  SELECT 
    p_target_id,
    COALESCE(st.titre, 'Portable'),
    st.numero,
    st.nom,
    st.prenom
  FROM public.telephones_client st
  WHERE st.client_id = p_source_id
    AND NOT EXISTS (
      SELECT 1 
      FROM public.telephones_client tt
      WHERE tt.client_id = p_target_id
        AND REPLACE(REPLACE(tt.numero, ' ', ''), '.', '') = REPLACE(REPLACE(st.numero, ' ', ''), '.', '')
    );

  DELETE FROM public.telephones_client
  WHERE client_id = p_source_id;

  -- 10. Fusionner et dédupliquer les comptes client (comptes_client)
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'comptes_client') THEN
    INSERT INTO public.comptes_client (client_id, type, nom_boite, email, password)
    SELECT
      p_target_id,
      sc.type,
      sc.nom_boite,
      sc.email,
      sc.password
    FROM public.comptes_client sc
    WHERE sc.client_id = p_source_id
      AND NOT EXISTS (
        SELECT 1
        FROM public.comptes_client tc
        WHERE tc.client_id = p_target_id
          AND LOWER(TRIM(tc.email)) = LOWER(TRIM(sc.email))
          AND tc.type = sc.type
      );

    DELETE FROM public.comptes_client
    WHERE client_id = p_source_id;
  END IF;

  -- 10.B. Réassigner les logs email (email_logs)
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'email_logs') THEN
    UPDATE public.email_logs
    SET client_id = p_target_id
    WHERE client_id = p_source_id;
  END IF;

  -- 10.C. Réassigner napali_client_assigned
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'napali_client_assigned') THEN
    UPDATE public.napali_client_assigned
    SET client_id = p_target_id
    WHERE client_id = p_source_id
      AND NOT EXISTS (SELECT 1 FROM public.napali_client_assigned WHERE client_id = p_target_id);
    DELETE FROM public.napali_client_assigned WHERE client_id = p_source_id;
  END IF;

  -- 11. Mettre à jour le client cible avec les données retenues (dont en_lien_avec)
  UPDATE public.clients
  SET
    nom = COALESCE(p_chosen_nom, nom),
    prenom = COALESCE(p_chosen_prenom, prenom),
    email = COALESCE(p_chosen_email, email),
    pays = COALESCE(p_chosen_pays, pays, 'France'),
    adresse = COALESCE(p_chosen_adresse, adresse),
    code_postal = COALESCE(p_chosen_code_postal, code_postal),
    ville = COALESCE(p_chosen_ville, ville),
    societe = COALESCE(p_chosen_societe, societe),
    siren = COALESCE(p_chosen_siren, siren),
    siret = COALESCE(p_chosen_siret, siret),
    numero_tva = COALESCE(p_chosen_numero_tva, numero_tva),
    note = COALESCE(p_chosen_note, note),
    point_de_vente_id = COALESCE(p_chosen_point_de_vente_id, point_de_vente_id),
    group_id = COALESCE(p_chosen_group_id, group_id),
    catalogue_group_id = COALESCE(p_chosen_catalogue_group_id, catalogue_group_id),
    pass = COALESCE(p_chosen_pass, pass),
    memo_pass = COALESCE(p_chosen_memo_pass, memo_pass),
    date_anniversaire = COALESCE(p_chosen_date_anniversaire, date_anniversaire),
    en_lien_avec = COALESCE(p_chosen_en_lien_avec, en_lien_avec)
  WHERE id = p_target_id;

  -- 12. Supprimer le client source
  DELETE FROM public.clients
  WHERE id = p_source_id;

  RETURN TRUE;
END;
$$;

GRANT EXECUTE ON FUNCTION public.merge_clients TO authenticated;
GRANT EXECUTE ON FUNCTION public.merge_clients TO anon;
GRANT EXECUTE ON FUNCTION public.merge_clients TO service_role;
