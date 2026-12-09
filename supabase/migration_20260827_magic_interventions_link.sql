-- Migration : Liaison des Interventions Magic aux Interventions Sur Site & RLS
-- Date : 2026-08-27

ALTER TABLE public.magic_interventions 
ADD COLUMN IF NOT EXISTS intervention_id UUID REFERENCES public.interventions_sur_site(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_magic_interventions_intervention_id 
ON public.magic_interventions(intervention_id);

CREATE INDEX IF NOT EXISTS idx_magic_interventions_client_id 
ON public.magic_interventions(client_id);

-- RLS Policies pour magic_interventions
ALTER TABLE public.magic_interventions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "GIP_select_magic_interventions" ON public.magic_interventions;
CREATE POLICY "GIP_select_magic_interventions" ON public.magic_interventions FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "GIP_insert_magic_interventions" ON public.magic_interventions;
CREATE POLICY "GIP_insert_magic_interventions" ON public.magic_interventions FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "GIP_update_magic_interventions" ON public.magic_interventions;
CREATE POLICY "GIP_update_magic_interventions" ON public.magic_interventions FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "GIP_delete_magic_interventions" ON public.magic_interventions;
CREATE POLICY "GIP_delete_magic_interventions" ON public.magic_interventions FOR DELETE TO anon, authenticated USING (true);

-- RLS Policies pour magic_tickets (au cas où)
ALTER TABLE public.magic_tickets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "GIP_select_magic_tickets" ON public.magic_tickets;
CREATE POLICY "GIP_select_magic_tickets" ON public.magic_tickets FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "GIP_insert_magic_tickets" ON public.magic_tickets;
CREATE POLICY "GIP_insert_magic_tickets" ON public.magic_tickets FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "GIP_update_magic_tickets" ON public.magic_tickets;
CREATE POLICY "GIP_update_magic_tickets" ON public.magic_tickets FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "GIP_delete_magic_tickets" ON public.magic_tickets;
CREATE POLICY "GIP_delete_magic_tickets" ON public.magic_tickets FOR DELETE TO anon, authenticated USING (true);

