-- Fix RLS Policies for sessions_materiel and mails_materiel

-- 1. sessions_materiel RLS Policies
ALTER TABLE public.sessions_materiel ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public select on sessions_materiel" ON public.sessions_materiel;
CREATE POLICY "Allow public select on sessions_materiel" ON public.sessions_materiel FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow public insert on sessions_materiel" ON public.sessions_materiel;
CREATE POLICY "Allow public insert on sessions_materiel" ON public.sessions_materiel FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public update on sessions_materiel" ON public.sessions_materiel;
CREATE POLICY "Allow public update on sessions_materiel" ON public.sessions_materiel FOR UPDATE USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public delete on sessions_materiel" ON public.sessions_materiel;
CREATE POLICY "Allow public delete on sessions_materiel" ON public.sessions_materiel FOR DELETE USING (true);


-- 2. mails_materiel RLS Policies
ALTER TABLE public.mails_materiel ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public select on mails_materiel" ON public.mails_materiel;
CREATE POLICY "Allow public select on mails_materiel" ON public.mails_materiel FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow public insert on mails_materiel" ON public.mails_materiel;
CREATE POLICY "Allow public insert on mails_materiel" ON public.mails_materiel FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public update on mails_materiel" ON public.mails_materiel;
CREATE POLICY "Allow public update on mails_materiel" ON public.mails_materiel FOR UPDATE USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public delete on mails_materiel" ON public.mails_materiel;
CREATE POLICY "Allow public delete on mails_materiel" ON public.mails_materiel FOR DELETE USING (true);
