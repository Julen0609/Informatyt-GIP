-- ==============================================================================
-- SCRIPT SQL : SUPPORT MULTI-APPAREILS PAR INTERVENTION (TABLE DE LIAISON)
-- ==============================================================================

BEGIN;

-- 1. Création de la table d'association interventions_materiels
CREATE TABLE IF NOT EXISTS public.interventions_materiels (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    intervention_id UUID NOT NULL REFERENCES public.interventions_sur_site(id) ON DELETE CASCADE,
    materiel_id UUID NOT NULL REFERENCES public.materiels(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ DEFAULT now(),
    UNIQUE (intervention_id, materiel_id)
);

-- Index pour optimiser les performances des jointures et filtres
CREATE INDEX IF NOT EXISTS idx_interventions_materiels_intervention_id 
    ON public.interventions_materiels(intervention_id);

CREATE INDEX IF NOT EXISTS idx_interventions_materiels_materiel_id 
    ON public.interventions_materiels(materiel_id);

-- 2. Transfert sécurisé des liaisons existantes (avant suppression de la colonne)
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' 
          AND table_name = 'interventions_sur_site' 
          AND column_name = 'materiel_id'
    ) THEN
        INSERT INTO public.interventions_materiels (intervention_id, materiel_id)
        SELECT iss.id, iss.materiel_id
        FROM public.interventions_sur_site iss
        WHERE iss.materiel_id IS NOT NULL
        ON CONFLICT (intervention_id, materiel_id) DO NOTHING;
    END IF;
END $$;

-- 3. Activation de Row Level Security (RLS) et politiques pour interventions_materiels
ALTER TABLE public.interventions_materiels ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read on interventions_materiels" ON public.interventions_materiels;
CREATE POLICY "Allow public read on interventions_materiels" 
    ON public.interventions_materiels FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow public insert on interventions_materiels" ON public.interventions_materiels;
CREATE POLICY "Allow public insert on interventions_materiels" 
    ON public.interventions_materiels FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public update on interventions_materiels" ON public.interventions_materiels;
CREATE POLICY "Allow public update on interventions_materiels" 
    ON public.interventions_materiels FOR UPDATE USING (true);

DROP POLICY IF EXISTS "Allow public delete on interventions_materiels" ON public.interventions_materiels;
CREATE POLICY "Allow public delete on interventions_materiels" 
    ON public.interventions_materiels FOR DELETE USING (true);

-- 4. Suppression de la colonne materiel_id dans interventions_sur_site
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' 
          AND table_name = 'interventions_sur_site' 
          AND column_name = 'materiel_id'
    ) THEN
        ALTER TABLE public.interventions_sur_site DROP COLUMN materiel_id;
    END IF;
END $$;

COMMIT;
