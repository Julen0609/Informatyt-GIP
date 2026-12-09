-- Migration SQL : Activation et correction de TOUTES les politiques RLS (SELECT, INSERT, UPDATE, DELETE)

-- 1. Table materiels
ALTER TABLE public.materiels ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public select materiels" ON public.materiels;
CREATE POLICY "Public select materiels" ON public.materiels FOR SELECT USING (true);
DROP POLICY IF EXISTS "Public insert materiels" ON public.materiels;
CREATE POLICY "Public insert materiels" ON public.materiels FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "Public update materiels" ON public.materiels;
CREATE POLICY "Public update materiels" ON public.materiels FOR UPDATE USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Public delete materiels" ON public.materiels;
CREATE POLICY "Public delete materiels" ON public.materiels FOR DELETE USING (true);

-- 2. Table clients
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public select clients" ON public.clients;
CREATE POLICY "Public select clients" ON public.clients FOR SELECT USING (true);
DROP POLICY IF EXISTS "Public insert clients" ON public.clients;
CREATE POLICY "Public insert clients" ON public.clients FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "Public update clients" ON public.clients;
CREATE POLICY "Public update clients" ON public.clients FOR UPDATE USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Public delete clients" ON public.clients;
CREATE POLICY "Public delete clients" ON public.clients FOR DELETE USING (true);

-- 3. Table interventions_sur_site
ALTER TABLE public.interventions_sur_site ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public select interventions_sur_site" ON public.interventions_sur_site;
CREATE POLICY "Public select interventions_sur_site" ON public.interventions_sur_site FOR SELECT USING (true);
DROP POLICY IF EXISTS "Public insert interventions_sur_site" ON public.interventions_sur_site;
CREATE POLICY "Public insert interventions_sur_site" ON public.interventions_sur_site FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "Public update interventions_sur_site" ON public.interventions_sur_site;
CREATE POLICY "Public update interventions_sur_site" ON public.interventions_sur_site FOR UPDATE USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Public delete interventions_sur_site" ON public.interventions_sur_site;
CREATE POLICY "Public delete interventions_sur_site" ON public.interventions_sur_site FOR DELETE USING (true);

-- 4. Table techniciens
ALTER TABLE public.techniciens ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public select techniciens" ON public.techniciens;
CREATE POLICY "Public select techniciens" ON public.techniciens FOR SELECT USING (true);
DROP POLICY IF EXISTS "Public insert techniciens" ON public.techniciens;
CREATE POLICY "Public insert techniciens" ON public.techniciens FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "Public update techniciens" ON public.techniciens;
CREATE POLICY "Public update techniciens" ON public.techniciens FOR UPDATE USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Public delete techniciens" ON public.techniciens;
CREATE POLICY "Public delete techniciens" ON public.techniciens FOR DELETE USING (true);

-- 5. Table sessions_materiel
ALTER TABLE public.sessions_materiel ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public select sessions_materiel" ON public.sessions_materiel;
CREATE POLICY "Public select sessions_materiel" ON public.sessions_materiel FOR SELECT USING (true);
DROP POLICY IF EXISTS "Public insert sessions_materiel" ON public.sessions_materiel;
CREATE POLICY "Public insert sessions_materiel" ON public.sessions_materiel FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "Public update sessions_materiel" ON public.sessions_materiel;
CREATE POLICY "Public update sessions_materiel" ON public.sessions_materiel FOR UPDATE USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Public delete sessions_materiel" ON public.sessions_materiel;
CREATE POLICY "Public delete sessions_materiel" ON public.sessions_materiel FOR DELETE USING (true);

-- 6. Table mails_materiel
ALTER TABLE public.mails_materiel ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public select mails_materiel" ON public.mails_materiel;
CREATE POLICY "Public select mails_materiel" ON public.mails_materiel FOR SELECT USING (true);
DROP POLICY IF EXISTS "Public insert mails_materiel" ON public.mails_materiel;
CREATE POLICY "Public insert mails_materiel" ON public.mails_materiel FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "Public update mails_materiel" ON public.mails_materiel;
CREATE POLICY "Public update mails_materiel" ON public.mails_materiel FOR UPDATE USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Public delete mails_materiel" ON public.mails_materiel;
CREATE POLICY "Public delete mails_materiel" ON public.mails_materiel FOR DELETE USING (true);

-- 7. Table navigateurs_materiel
ALTER TABLE public.navigateurs_materiel ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public select navigateurs_materiel" ON public.navigateurs_materiel;
CREATE POLICY "Public select navigateurs_materiel" ON public.navigateurs_materiel FOR SELECT USING (true);
DROP POLICY IF EXISTS "Public insert navigateurs_materiel" ON public.navigateurs_materiel;
CREATE POLICY "Public insert navigateurs_materiel" ON public.navigateurs_materiel FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "Public update navigateurs_materiel" ON public.navigateurs_materiel;
CREATE POLICY "Public update navigateurs_materiel" ON public.navigateurs_materiel FOR UPDATE USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Public delete navigateurs_materiel" ON public.navigateurs_materiel;
CREATE POLICY "Public delete navigateurs_materiel" ON public.navigateurs_materiel FOR DELETE USING (true);

-- 8. Table produits_intervention
ALTER TABLE public.produits_intervention ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public select produits_intervention" ON public.produits_intervention;
CREATE POLICY "Public select produits_intervention" ON public.produits_intervention FOR SELECT USING (true);
DROP POLICY IF EXISTS "Public insert produits_intervention" ON public.produits_intervention;
CREATE POLICY "Public insert produits_intervention" ON public.produits_intervention FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "Public update produits_intervention" ON public.produits_intervention;
CREATE POLICY "Public update produits_intervention" ON public.produits_intervention FOR UPDATE USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Public delete produits_intervention" ON public.produits_intervention;
CREATE POLICY "Public delete produits_intervention" ON public.produits_intervention FOR DELETE USING (true);
