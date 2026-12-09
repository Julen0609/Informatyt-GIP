-- ==============================================================================
-- Migration : Nettoyage automatique des verrous expirés (Cron) + Logs d'audit
-- ==============================================================================

-- 1. Table de logs (si pas encore créée)
CREATE TABLE IF NOT EXISTS public.entity_locks_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    app_name TEXT NOT NULL,                                     -- 'GIP', 'BDF', 'IFT_GIC', 'CRON_CLEANUP'
    action TEXT NOT NULL DEFAULT 'DELETE',                      -- 'DELETE', 'TIMEOUT_30M', 'CRON_PURGE', etc.
    entity_type TEXT NOT NULL,                                  -- 'client', 'materiel', 'intervention sur site', etc.
    entity_id TEXT NOT NULL,                                    -- ID de l'entité
    technicien_id UUID REFERENCES public.techniciens(id) ON DELETE SET NULL,
    technicien_email TEXT,
    reason TEXT NOT NULL                                        -- Raison détaillée
);

CREATE INDEX IF NOT EXISTS idx_entity_locks_logs_created_at ON public.entity_locks_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_entity_locks_logs_entity ON public.entity_locks_logs(entity_type, entity_id);

ALTER TABLE public.entity_locks_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow all select on entity_locks_logs" ON public.entity_locks_logs;
CREATE POLICY "Allow all select on entity_locks_logs" ON public.entity_locks_logs FOR SELECT USING (true);
DROP POLICY IF EXISTS "Allow all insert on entity_locks_logs" ON public.entity_locks_logs;
CREATE POLICY "Allow all insert on entity_locks_logs" ON public.entity_locks_logs FOR INSERT WITH CHECK (true);

-- 2. Fonction de nettoyage avec enregistrement automatique dans entity_locks_logs
CREATE OR REPLACE FUNCTION public.cleanup_expired_entity_locks()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    rec RECORD;
    v_reason TEXT;
BEGIN
    -- Parcourt tous les verrous dont le heartbeat a > 45s OU dont l'inactivité a > 30 minutes
    FOR rec IN 
        SELECT id, entity_type, entity_id, technicien_id, heartbeat_at, last_activity_at, created_at
        FROM public.entity_locks
        WHERE (heartbeat_at IS NOT NULL AND heartbeat_at < NOW() - INTERVAL '45 seconds')
           OR (last_activity_at IS NOT NULL AND last_activity_at < NOW() - INTERVAL '30 minutes')
           OR (heartbeat_at IS NULL AND last_activity_at < NOW() - INTERVAL '45 seconds')
    LOOP
        -- Détermine la raison précise de l'expiration
        IF rec.heartbeat_at IS NOT NULL AND rec.heartbeat_at < NOW() - INTERVAL '45 seconds' THEN
            v_reason := 'CRON: NON_HEARTBEAT_45S (Onglet fermé / crash machine)';
        ELSIF rec.last_activity_at IS NOT NULL AND rec.last_activity_at < NOW() - INTERVAL '30 minutes' THEN
            v_reason := 'CRON: TIMEOUT_INACTIVITE_30M (30 min sans interaction)';
        ELSE
            v_reason := 'CRON: EXPIRED_LOCK';
        END IF;

        -- A. Insère la trace dans la table entity_locks_logs
        INSERT INTO public.entity_locks_logs (
            app_name,
            action,
            entity_type,
            entity_id,
            technicien_id,
            reason,
            created_at
        ) VALUES (
            'CRON_CLEANUP',
            'DELETE',
            rec.entity_type,
            rec.entity_id,
            rec.technicien_id,
            v_reason,
            NOW()
        );

        -- B. Supprime le verrou expiré
        DELETE FROM public.entity_locks WHERE id = rec.id;
    END LOOP;
END;
$$;

-- 3. Configuration et activation du Cron PostgreSQL (pg_cron)
CREATE EXTENSION IF NOT EXISTS pg_cron;

DO $$
BEGIN
    -- Supprime l'ancien job s'il existe pour éviter les doublons
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'cleanup_expired_entity_locks_job';
EXCEPTION
    WHEN OTHERS THEN NULL;
END $$;

-- Planifie l'exécution toutes les minutes
SELECT cron.schedule(
    'cleanup_expired_entity_locks_job',
    '* * * * *',
    'SELECT public.cleanup_expired_entity_locks();'
);
