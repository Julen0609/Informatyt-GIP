-- Migration: Add heartbeat_at to entity_locks and update cleanup cron function

-- 1. Add heartbeat_at column if not exists
ALTER TABLE public.entity_locks 
ADD COLUMN IF NOT EXISTS heartbeat_at TIMESTAMPTZ DEFAULT now();

-- 2. Backfill heartbeat_at from existing last_activity_at
UPDATE public.entity_locks 
SET heartbeat_at = COALESCE(last_activity_at, created_at, now())
WHERE heartbeat_at IS NULL;

-- 3. Create index for fast heartbeat lookups
CREATE INDEX IF NOT EXISTS idx_entity_locks_heartbeat ON public.entity_locks(heartbeat_at);
CREATE INDEX IF NOT EXISTS idx_entity_locks_activity ON public.entity_locks(last_activity_at);

-- 4. Create / Update the cleanup function focusing on heartbeat_at and 30m inactivity
CREATE OR REPLACE FUNCTION public.cleanup_expired_entity_locks()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    -- Supprime les verrous dont la machine / l'onglet ne répond plus (heartbeat > 45 secondes)
    -- OU dont l'utilisateur humain n'a plus interagi avec la modale depuis 30 minutes
    DELETE FROM public.entity_locks
    WHERE (heartbeat_at IS NOT NULL AND heartbeat_at < NOW() - INTERVAL '45 seconds')
       OR (last_activity_at IS NOT NULL AND last_activity_at < NOW() - INTERVAL '30 minutes');
END;
$$;

-- 5. Planifier le cron pg_cron s'il est disponible (toutes les minutes)
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
        -- Nettoyer les anciens jobs entity_locks si existants
        PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'cleanup_entity_locks_job';
        -- Planifier la suppression des verrous expirés chaque minute
        PERFORM cron.schedule('cleanup_entity_locks_job', '* * * * *', 'SELECT public.cleanup_expired_entity_locks()');
    END IF;
EXCEPTION
    WHEN OTHERS THEN
        RAISE NOTICE 'pg_cron extension not active or permission restricted; function cleanup_expired_entity_locks created successfully.';
END $$;
