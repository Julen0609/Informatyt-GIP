-- Migration: Create catalogue_taches and intervention_taches tables

CREATE TABLE IF NOT EXISTS public.catalogue_taches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    catalogue_item_id UUID NOT NULL,
    catalogue_type TEXT NOT NULL CHECK (catalogue_type IN ('prestation', 'produit')),
    nom TEXT NOT NULL,
    ordre INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_catalogue_taches_item ON public.catalogue_taches(catalogue_item_id, catalogue_type);

CREATE TABLE IF NOT EXISTS public.intervention_taches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    intervention_id UUID NOT NULL REFERENCES public.interventions_sur_site(id) ON DELETE CASCADE,
    catalogue_item_id UUID NULL,
    catalogue_type TEXT NULL,
    source_line_id TEXT NULL,
    nom TEXT NOT NULL,
    ordre INTEGER NOT NULL DEFAULT 0,
    is_completed BOOLEAN NOT NULL DEFAULT false,
    completed_at TIMESTAMPTZ NULL,
    completed_by TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_intervention_taches_inter ON public.intervention_taches(intervention_id);

-- Enable RLS
ALTER TABLE public.catalogue_taches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.intervention_taches ENABLE ROW LEVEL SECURITY;

-- RLS policies
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'catalogue_taches' AND policyname = 'Allow all operations on catalogue_taches'
    ) THEN
        CREATE POLICY "Allow all operations on catalogue_taches" ON public.catalogue_taches FOR ALL USING (true) WITH CHECK (true);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'intervention_taches' AND policyname = 'Allow all operations on intervention_taches'
    ) THEN
        CREATE POLICY "Allow all operations on intervention_taches" ON public.intervention_taches FOR ALL USING (true) WITH CHECK (true);
    END IF;
END $$;
