-- Migration: Drop all existing overloads and recreate merge_clients RPC function

-- 1. Cleanly drop all previous overloads of merge_clients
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

-- 2. Create the unified merge_clients function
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
  p_chosen_pass TEXT DEFAULT NULL,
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

  -- 1. Reassign materiels
  UPDATE public.materiels
  SET client_id = p_target_id
  WHERE client_id = p_source_id;

  -- 2. Reassign interventions sur site
  UPDATE public.interventions_sur_site
  SET client_id = p_target_id
  WHERE client_id = p_source_id;

  -- 3. Reassign magic_interventions
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'magic_interventions') THEN
    UPDATE public.magic_interventions
    SET client_id = p_target_id
    WHERE client_id = p_source_id;
  END IF;

  -- 4. Reassign magic_tickets
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'magic_tickets') THEN
    UPDATE public.magic_tickets
    SET client_id = p_target_id
    WHERE client_id = p_source_id;
  END IF;

  -- 5. Reassign abonnements
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'abonnements') THEN
    UPDATE public.abonnements
    SET client_id = p_target_id
    WHERE client_id = p_source_id;
  END IF;

  -- 6. Reassign factures_clients and legacy factures
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'factures_clients') THEN
    UPDATE public.factures_clients
    SET client_id = p_target_id
    WHERE client_id = p_source_id;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'factures') THEN
    EXECUTE 'UPDATE public.factures SET client_id = $1 WHERE client_id = $2' USING p_target_id, p_source_id;
  END IF;

  -- 7. Reassign devis if table exists
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'devis') THEN
    EXECUTE 'UPDATE public.devis SET client_id = $1 WHERE client_id = $2' USING p_target_id, p_source_id;
  END IF;

  -- 8. Reassign & Merge telephones_client (deduplicating identical numbers)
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
        AND REPLACE(tt.numero, ' ', '') = REPLACE(st.numero, ' ', '')
    );

  -- Delete source phones
  DELETE FROM public.telephones_client
  WHERE client_id = p_source_id;

  -- 9. Update target client record with chosen values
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
    pass = COALESCE(p_chosen_pass, pass),
    date_anniversaire = COALESCE(p_chosen_date_anniversaire, date_anniversaire)
  WHERE id = p_target_id;

  -- 10. Delete source client
  DELETE FROM public.clients
  WHERE id = p_source_id;

  RETURN TRUE;
END;
$$;

-- 3. Grant execution permissions with explicit signature
GRANT EXECUTE ON FUNCTION public.merge_clients(UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, UUID, TEXT, DATE) TO authenticated;
GRANT EXECUTE ON FUNCTION public.merge_clients(UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, UUID, TEXT, DATE) TO anon;
GRANT EXECUTE ON FUNCTION public.merge_clients(UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, UUID, TEXT, DATE) TO service_role;
