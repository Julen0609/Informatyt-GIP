-- 1. Create navigateurs_materiel table
CREATE TABLE IF NOT EXISTS public.navigateurs_materiel (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  materiel_id UUID REFERENCES public.materiels(id) ON DELETE CASCADE,
  navigateur TEXT NOT NULL,
  login TEXT,
  pass TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS and add policies for navigateurs_materiel
ALTER TABLE public.navigateurs_materiel ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow public select on navigateurs_materiel" ON public.navigateurs_materiel;
CREATE POLICY "Allow public select on navigateurs_materiel" ON public.navigateurs_materiel FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow public insert on navigateurs_materiel" ON public.navigateurs_materiel;
CREATE POLICY "Allow public insert on navigateurs_materiel" ON public.navigateurs_materiel FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public update on navigateurs_materiel" ON public.navigateurs_materiel;
CREATE POLICY "Allow public update on navigateurs_materiel" ON public.navigateurs_materiel FOR UPDATE USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public delete on navigateurs_materiel" ON public.navigateurs_materiel;
CREATE POLICY "Allow public delete on navigateurs_materiel" ON public.navigateurs_materiel FOR DELETE USING (true);

-- 2. Add materiel_id to mails_materiel if missing
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' 
      AND table_name = 'mails_materiel' 
      AND column_name = 'materiel_id'
  ) THEN
    ALTER TABLE public.mails_materiel ADD COLUMN materiel_id UUID REFERENCES public.materiels(id) ON DELETE CASCADE;
  END IF;
END $$;

-- 3. Add code_postal and ville to clients if missing
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' 
      AND table_name = 'clients' 
      AND column_name = 'code_postal'
  ) THEN
    ALTER TABLE public.clients ADD COLUMN code_postal TEXT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' 
      AND table_name = 'clients' 
      AND column_name = 'ville'
  ) THEN
    ALTER TABLE public.clients ADD COLUMN ville TEXT;
  END IF;
END $$;
