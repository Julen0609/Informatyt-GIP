-- Migration: Create comptes_client table, RLS policies, and update merge_clients RPC
-- Date: 2026-09-21
-- Domain: Client (CLI009)

-- 1. Table comptes_client
CREATE TABLE IF NOT EXISTS public.comptes_client (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('Google', 'Apple', 'Mail')),
  nom_boite TEXT,
  email TEXT NOT NULL,
  password TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index for fast lookup by client
CREATE INDEX IF NOT EXISTS idx_comptes_client_client_id ON public.comptes_client(client_id);

-- Enable Row Level Security
ALTER TABLE public.comptes_client ENABLE ROW LEVEL SECURITY;

-- Policies for public / authenticated / anon access matching GIP standards
DROP POLICY IF EXISTS "Allow public select on comptes_client" ON public.comptes_client;
CREATE POLICY "Allow public select on comptes_client" ON public.comptes_client FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow public insert on comptes_client" ON public.comptes_client;
CREATE POLICY "Allow public insert on comptes_client" ON public.comptes_client FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public update on comptes_client" ON public.comptes_client;
CREATE POLICY "Allow public update on comptes_client" ON public.comptes_client FOR UPDATE USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public delete on comptes_client" ON public.comptes_client;
CREATE POLICY "Allow public delete on comptes_client" ON public.comptes_client FOR DELETE USING (true);

-- 2. Drop all overloads of merge_clients
DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN (
        SELECT oid::regprocedure AS func_sig 
        FROM pg_proc 
        WHERE proname = 'merge_clients' 
          AND pronamespace = 'public'::regnamespace
    ) LOOP
        EXECUTE 'DROP FUNCTION ' || r.func_sig || ' CASCADE';
    END LOOP;
END $$;

-- 3. Recreate merge_clients with comptes_client support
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
  p_chosen_date_anniversaire DATE DEFAULT NULL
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

  -- 1. Réassigner les matériels (materiels)
  UPDATE public.materiels
  SET client_id = p_target_id
  WHERE client_id = p_source_id;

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

  -- 5. Réassigner les stats client (magic_dashboard_client_stats)
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'magic_dashboard_client_stats') THEN
    UPDATE public.magic_dashboard_client_stats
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

  -- 11. Mettre à jour le client cible avec les données retenues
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
    date_anniversaire = COALESCE(p_chosen_date_anniversaire, date_anniversaire)
  WHERE id = p_target_id;

  -- 12. Supprimer le client source
  DELETE FROM public.clients
  WHERE id = p_source_id;

  RETURN TRUE;
END;
$$;

GRANT EXECUTE ON FUNCTION public.merge_clients TO authenticated;
GRANT EXECUTE ON FUNCTION public.merge_clients TO anon;
