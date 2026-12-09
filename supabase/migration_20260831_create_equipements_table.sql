-- Migration: Create equipements table
CREATE TABLE IF NOT EXISTS public.equipements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    type TEXT NOT NULL,
    nom TEXT NOT NULL,
    etat TEXT NOT NULL DEFAULT 'Fonctionnel' CHECK (etat IN ('Fonctionnel', 'A tester', 'HS')),
    client_id UUID NULL REFERENCES public.clients(id) ON DELETE SET NULL,
    date_equipement DATE NOT NULL DEFAULT CURRENT_DATE,
    notes TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_equipements_client_id ON public.equipements(client_id);
CREATE INDEX IF NOT EXISTS idx_equipements_etat ON public.equipements(etat);
CREATE INDEX IF NOT EXISTS idx_equipements_date ON public.equipements(date_equipement);

-- Enable RLS
ALTER TABLE public.equipements ENABLE ROW LEVEL SECURITY;

-- RLS policies
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'equipements' AND policyname = 'Allow all operations on equipements'
    ) THEN
        CREATE POLICY "Allow all operations on equipements" ON public.equipements FOR ALL USING (true) WITH CHECK (true);
    END IF;
END $$;
