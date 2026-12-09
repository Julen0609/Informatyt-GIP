-- ==============================================================================
-- Migration : Table app_settings (Configuration globale de l'application)
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.app_settings (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Activation du Row Level Security (RLS)
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

-- Politiques d'accès permissives pour les utilisateurs authentifiés et publics
DROP POLICY IF EXISTS "Allow public read access to app_settings" ON public.app_settings;
CREATE POLICY "Allow public read access to app_settings"
    ON public.app_settings FOR SELECT
    TO public
    USING (true);

DROP POLICY IF EXISTS "Allow public all access to app_settings" ON public.app_settings;
CREATE POLICY "Allow public all access to app_settings"
    ON public.app_settings FOR ALL
    TO public
    USING (true)
    WITH CHECK (true);

-- Insertion de la valeur par défaut pour l'objectif journalier (500 €/j)
INSERT INTO public.app_settings (key, value)
VALUES ('daily_target', '{"amount": 500}'::jsonb)
ON CONFLICT (key) DO UPDATE 
SET value = EXCLUDED.value,
    updated_at = timezone('utc'::text, now());
