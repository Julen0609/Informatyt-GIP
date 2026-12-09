-- ==============================================================================
-- MIGRATION SQL : CORRECTION DES RÈGLES RLS (ROW LEVEL SECURITY)
-- Tables : abonnements, packs, offres, abonnement_status, magic_tickets, inter_presta
-- Objectif : Rétablir l'accès complet (SELECT, INSERT, UPDATE, DELETE) pour les rôles anon et authenticated
-- ==============================================================================

BEGIN;

-- 1. Table abonnements (AntiVirus BDF)
ALTER TABLE public.abonnements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "GIP_select_abonnements" ON public.abonnements;
CREATE POLICY "GIP_select_abonnements" ON public.abonnements FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "GIP_insert_abonnements" ON public.abonnements;
CREATE POLICY "GIP_insert_abonnements" ON public.abonnements FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "GIP_update_abonnements" ON public.abonnements;
CREATE POLICY "GIP_update_abonnements" ON public.abonnements FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "GIP_delete_abonnements" ON public.abonnements;
CREATE POLICY "GIP_delete_abonnements" ON public.abonnements FOR DELETE TO anon, authenticated USING (true);


-- 2. Table packs (Packs AntiVirus BDF)
ALTER TABLE public.packs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "GIP_select_packs" ON public.packs;
CREATE POLICY "GIP_select_packs" ON public.packs FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "GIP_insert_packs" ON public.packs;
CREATE POLICY "GIP_insert_packs" ON public.packs FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "GIP_update_packs" ON public.packs;
CREATE POLICY "GIP_update_packs" ON public.packs FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "GIP_delete_packs" ON public.packs;
CREATE POLICY "GIP_delete_packs" ON public.packs FOR DELETE TO anon, authenticated USING (true);


-- 3. Table offres (Offres BDF)
ALTER TABLE public.offres ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "GIP_select_offres" ON public.offres;
CREATE POLICY "GIP_select_offres" ON public.offres FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "GIP_insert_offres" ON public.offres;
CREATE POLICY "GIP_insert_offres" ON public.offres FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "GIP_update_offres" ON public.offres;
CREATE POLICY "GIP_update_offres" ON public.offres FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "GIP_delete_offres" ON public.offres;
CREATE POLICY "GIP_delete_offres" ON public.offres FOR DELETE TO anon, authenticated USING (true);


-- 4. Table abonnement_status
ALTER TABLE public.abonnement_status ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "GIP_select_abonnement_status" ON public.abonnement_status;
CREATE POLICY "GIP_select_abonnement_status" ON public.abonnement_status FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "GIP_insert_abonnement_status" ON public.abonnement_status;
CREATE POLICY "GIP_insert_abonnement_status" ON public.abonnement_status FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "GIP_update_abonnement_status" ON public.abonnement_status;
CREATE POLICY "GIP_update_abonnement_status" ON public.abonnement_status FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "GIP_delete_abonnement_status" ON public.abonnement_status;
CREATE POLICY "GIP_delete_abonnement_status" ON public.abonnement_status FOR DELETE TO anon, authenticated USING (true);


-- 5. Table magic_tickets (Tickets Temps)
ALTER TABLE public.magic_tickets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "GIP_select_magic_tickets" ON public.magic_tickets;
CREATE POLICY "GIP_select_magic_tickets" ON public.magic_tickets FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "GIP_insert_magic_tickets" ON public.magic_tickets;
CREATE POLICY "GIP_insert_magic_tickets" ON public.magic_tickets FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "GIP_update_magic_tickets" ON public.magic_tickets;
CREATE POLICY "GIP_update_magic_tickets" ON public.magic_tickets FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "GIP_delete_magic_tickets" ON public.magic_tickets;
CREATE POLICY "GIP_delete_magic_tickets" ON public.magic_tickets FOR DELETE TO anon, authenticated USING (true);


-- 6. Table inter_presta (Prestations Partenaires)
ALTER TABLE public.inter_presta ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "GIP_select_inter_presta" ON public.inter_presta;
CREATE POLICY "GIP_select_inter_presta" ON public.inter_presta FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "GIP_insert_inter_presta" ON public.inter_presta;
CREATE POLICY "GIP_insert_inter_presta" ON public.inter_presta FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "GIP_update_inter_presta" ON public.inter_presta;
CREATE POLICY "GIP_update_inter_presta" ON public.inter_presta FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "GIP_delete_inter_presta" ON public.inter_presta;
CREATE POLICY "GIP_delete_inter_presta" ON public.inter_presta FOR DELETE TO anon, authenticated USING (true);

COMMIT;
