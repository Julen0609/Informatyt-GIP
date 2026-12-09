-- Migration SQL : Règles RLS Supabase adaptées à l'application GIP (rôles 'anon' et 'authenticated')

-- 1. Table materiels
ALTER TABLE public.materiels ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "GIP_select_materiels" ON public.materiels;
CREATE POLICY "GIP_select_materiels" ON public.materiels FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "GIP_insert_materiels" ON public.materiels;
CREATE POLICY "GIP_insert_materiels" ON public.materiels FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "GIP_update_materiels" ON public.materiels;
CREATE POLICY "GIP_update_materiels" ON public.materiels FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "GIP_delete_materiels" ON public.materiels;
CREATE POLICY "GIP_delete_materiels" ON public.materiels FOR DELETE TO anon, authenticated USING (true);


-- 2. Table clients
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "GIP_select_clients" ON public.clients;
CREATE POLICY "GIP_select_clients" ON public.clients FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "GIP_insert_clients" ON public.clients;
CREATE POLICY "GIP_insert_clients" ON public.clients FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "GIP_update_clients" ON public.clients;
CREATE POLICY "GIP_update_clients" ON public.clients FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "GIP_delete_clients" ON public.clients;
CREATE POLICY "GIP_delete_clients" ON public.clients FOR DELETE TO anon, authenticated USING (true);


-- 3. Table interventions_sur_site
ALTER TABLE public.interventions_sur_site ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "GIP_select_interventions" ON public.interventions_sur_site;
CREATE POLICY "GIP_select_interventions" ON public.interventions_sur_site FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "GIP_insert_interventions" ON public.interventions_sur_site;
CREATE POLICY "GIP_insert_interventions" ON public.interventions_sur_site FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "GIP_update_interventions" ON public.interventions_sur_site;
CREATE POLICY "GIP_update_interventions" ON public.interventions_sur_site FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "GIP_delete_interventions" ON public.interventions_sur_site;
CREATE POLICY "GIP_delete_interventions" ON public.interventions_sur_site FOR DELETE TO anon, authenticated USING (true);


-- 4. Table techniciens
ALTER TABLE public.techniciens ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "GIP_select_techniciens" ON public.techniciens;
CREATE POLICY "GIP_select_techniciens" ON public.techniciens FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "GIP_insert_techniciens" ON public.techniciens;
CREATE POLICY "GIP_insert_techniciens" ON public.techniciens FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "GIP_update_techniciens" ON public.techniciens;
CREATE POLICY "GIP_update_techniciens" ON public.techniciens FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "GIP_delete_techniciens" ON public.techniciens;
CREATE POLICY "GIP_delete_techniciens" ON public.techniciens FOR DELETE TO anon, authenticated USING (true);


-- 5. Table sessions_materiel
ALTER TABLE public.sessions_materiel ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "GIP_select_sessions_materiel" ON public.sessions_materiel;
CREATE POLICY "GIP_select_sessions_materiel" ON public.sessions_materiel FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "GIP_insert_sessions_materiel" ON public.sessions_materiel;
CREATE POLICY "GIP_insert_sessions_materiel" ON public.sessions_materiel FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "GIP_update_sessions_materiel" ON public.sessions_materiel;
CREATE POLICY "GIP_update_sessions_materiel" ON public.sessions_materiel FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "GIP_delete_sessions_materiel" ON public.sessions_materiel;
CREATE POLICY "GIP_delete_sessions_materiel" ON public.sessions_materiel FOR DELETE TO anon, authenticated USING (true);


-- 6. Table mails_materiel
ALTER TABLE public.mails_materiel ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "GIP_select_mails_materiel" ON public.mails_materiel;
CREATE POLICY "GIP_select_mails_materiel" ON public.mails_materiel FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "GIP_insert_mails_materiel" ON public.mails_materiel;
CREATE POLICY "GIP_insert_mails_materiel" ON public.mails_materiel FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "GIP_update_mails_materiel" ON public.mails_materiel;
CREATE POLICY "GIP_update_mails_materiel" ON public.mails_materiel FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "GIP_delete_mails_materiel" ON public.mails_materiel;
CREATE POLICY "GIP_delete_mails_materiel" ON public.mails_materiel FOR DELETE TO anon, authenticated USING (true);


-- 7. Table navigateurs_materiel
ALTER TABLE public.navigateurs_materiel ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "GIP_select_navigateurs_materiel" ON public.navigateurs_materiel;
CREATE POLICY "GIP_select_navigateurs_materiel" ON public.navigateurs_materiel FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "GIP_insert_navigateurs_materiel" ON public.navigateurs_materiel;
CREATE POLICY "GIP_insert_navigateurs_materiel" ON public.navigateurs_materiel FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "GIP_update_navigateurs_materiel" ON public.navigateurs_materiel;
CREATE POLICY "GIP_update_navigateurs_materiel" ON public.navigateurs_materiel FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "GIP_delete_navigateurs_materiel" ON public.navigateurs_materiel;
CREATE POLICY "GIP_delete_navigateurs_materiel" ON public.navigateurs_materiel FOR DELETE TO anon, authenticated USING (true);


-- 8. Table produits_intervention
ALTER TABLE public.produits_intervention ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "GIP_select_produits_intervention" ON public.produits_intervention;
CREATE POLICY "GIP_select_produits_intervention" ON public.produits_intervention FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "GIP_insert_produits_intervention" ON public.produits_intervention;
CREATE POLICY "GIP_insert_produits_intervention" ON public.produits_intervention FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "GIP_update_produits_intervention" ON public.produits_intervention;
CREATE POLICY "GIP_update_produits_intervention" ON public.produits_intervention FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "GIP_delete_produits_intervention" ON public.produits_intervention;
CREATE POLICY "GIP_delete_produits_intervention" ON public.produits_intervention FOR DELETE TO anon, authenticated USING (true);
