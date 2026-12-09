-- Migration: Add telephones_client table, migrate existing phone numbers and drop clients.phone column

-- 1. Create table telephones_client
CREATE TABLE IF NOT EXISTS public.telephones_client (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID REFERENCES public.clients(id) ON DELETE CASCADE,
  titre TEXT DEFAULT 'Principal',
  numero TEXT NOT NULL,
  nom TEXT,
  prenom TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Migrate existing phone numbers from clients.phone before dropping the column
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 
    FROM information_schema.columns 
    WHERE table_schema = 'public' 
      AND table_name = 'clients' 
      AND column_name = 'phone'
  ) THEN
    INSERT INTO public.telephones_client (client_id, titre, numero, nom, prenom)
    SELECT 
      id AS client_id,
      'Principal' AS titre,
      TRIM(phone) AS numero,
      nom,
      prenom
    FROM public.clients
    WHERE phone IS NOT NULL AND TRIM(phone) != '';
  END IF;
END $$;

-- 3. Drop legacy phone column from clients table
ALTER TABLE public.clients DROP COLUMN IF EXISTS phone;

-- 4. Enable RLS and add public policies
ALTER TABLE public.telephones_client ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public select on telephones_client" ON public.telephones_client;
CREATE POLICY "Allow public select on telephones_client" ON public.telephones_client FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow public insert on telephones_client" ON public.telephones_client;
CREATE POLICY "Allow public insert on telephones_client" ON public.telephones_client FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public update on telephones_client" ON public.telephones_client;
CREATE POLICY "Allow public update on telephones_client" ON public.telephones_client FOR UPDATE USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public delete on telephones_client" ON public.telephones_client;
CREATE POLICY "Allow public delete on telephones_client" ON public.telephones_client FOR DELETE USING (true);
