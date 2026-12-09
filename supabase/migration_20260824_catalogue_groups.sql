-- Migration : Système de Groupes de Catalogue et Assignation aux Clients (CAT004)

-- 1. Table catalogue_groupes
CREATE TABLE IF NOT EXISTS public.catalogue_groupes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nom TEXT NOT NULL,
    description TEXT NULL,
    color TEXT DEFAULT '#3b82f6',
    is_default BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- RLS pour catalogue_groupes
ALTER TABLE public.catalogue_groupes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "GIP_select_catalogue_groupes" ON public.catalogue_groupes;
CREATE POLICY "GIP_select_catalogue_groupes" ON public.catalogue_groupes FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "GIP_insert_catalogue_groupes" ON public.catalogue_groupes;
CREATE POLICY "GIP_insert_catalogue_groupes" ON public.catalogue_groupes FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "GIP_update_catalogue_groupes" ON public.catalogue_groupes;
CREATE POLICY "GIP_update_catalogue_groupes" ON public.catalogue_groupes FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "GIP_delete_catalogue_groupes" ON public.catalogue_groupes;
CREATE POLICY "GIP_delete_catalogue_groupes" ON public.catalogue_groupes FOR DELETE TO anon, authenticated USING (true);

-- 2. Créer le groupe "Général / Par défaut" si aucun groupe par défaut n'existe
INSERT INTO public.catalogue_groupes (nom, description, color, is_default)
SELECT 'Général / Par défaut', 'Catalogue commun disponible pour tous les clients par défaut', '#3b82f6', true
WHERE NOT EXISTS (SELECT 1 FROM public.catalogue_groupes WHERE is_default = true);

-- 3. Colonne catalogue_group_id sur produits_types
ALTER TABLE public.produits_types 
ADD COLUMN IF NOT EXISTS catalogue_group_id UUID NULL REFERENCES public.catalogue_groupes(id) ON DELETE SET NULL;

-- 4. Colonne catalogue_group_id sur interventions_types_sur_site
ALTER TABLE public.interventions_types_sur_site 
ADD COLUMN IF NOT EXISTS catalogue_group_id UUID NULL REFERENCES public.catalogue_groupes(id) ON DELETE SET NULL;

-- 5. Colonne catalogue_group_id sur clients
ALTER TABLE public.clients 
ADD COLUMN IF NOT EXISTS catalogue_group_id UUID NULL REFERENCES public.catalogue_groupes(id) ON DELETE SET NULL;
