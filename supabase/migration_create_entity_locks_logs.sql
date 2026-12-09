-- Migration: Table de logs dédiée pour le suivi en temps réel des suppressions et actions sur les verrous (entity_locks)

CREATE TABLE IF NOT EXISTS public.entity_locks_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    app_name TEXT NOT NULL,                                     -- 'GIP', 'BDF', 'IFT_GIC', 'CRON_CLEANUP'
    action TEXT NOT NULL DEFAULT 'DELETE',                      -- 'DELETE', 'EXPIRED_30M', 'CRON_PURGE', etc.
    entity_type TEXT NOT NULL,                                  -- 'client', 'materiel', 'intervention sur site', etc.
    entity_id TEXT NOT NULL,                                    -- ID de l'entité
    technicien_id UUID REFERENCES public.techniciens(id) ON DELETE SET NULL,
    technicien_email TEXT,
    reason TEXT NOT NULL                                        -- 'FERMETURE_MODALE', 'NAVIGATION_PAGE', etc.
);

-- Index pour trier rapidement par date et rechercher par entité
CREATE INDEX IF NOT EXISTS idx_entity_locks_logs_created_at ON public.entity_locks_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_entity_locks_logs_entity ON public.entity_locks_logs(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_entity_locks_logs_app ON public.entity_locks_logs(app_name);

-- RLS
ALTER TABLE public.entity_locks_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all select on entity_locks_logs" 
ON public.entity_locks_logs FOR SELECT USING (true);

CREATE POLICY "Allow all insert on entity_locks_logs" 
ON public.entity_locks_logs FOR INSERT WITH CHECK (true);
