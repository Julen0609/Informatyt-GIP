-- Migration: Add last_lock_id foreign key column to entity tables with auto-sync trigger
-- + Explicit SQL Logging RPC and Delete Triggers

-- 0. Table: entity_locks (ajout colonne delete_reason pour affichage direct dans event_message)
ALTER TABLE public.entity_locks 
ADD COLUMN IF NOT EXISTS delete_reason TEXT;

-- 1. Table: clients
ALTER TABLE public.clients 
ADD COLUMN IF NOT EXISTS last_lock_id UUID REFERENCES public.entity_locks(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_clients_last_lock ON public.clients(last_lock_id);

-- 2. Table: materiels
ALTER TABLE public.materiels 
ADD COLUMN IF NOT EXISTS last_lock_id UUID REFERENCES public.entity_locks(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_materiels_last_lock ON public.materiels(last_lock_id);

-- 3. Table: interventions_sur_site
ALTER TABLE public.interventions_sur_site 
ADD COLUMN IF NOT EXISTS last_lock_id UUID REFERENCES public.entity_locks(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_interventions_sur_site_last_lock ON public.interventions_sur_site(last_lock_id);

-- 4. Table: abonnements
ALTER TABLE public.abonnements 
ADD COLUMN IF NOT EXISTS last_lock_id UUID REFERENCES public.entity_locks(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_abonnements_last_lock ON public.abonnements(last_lock_id);

-- 5. Table: magic_tickets (si la table existe)
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'magic_tickets' AND table_schema = 'public') THEN
        ALTER TABLE public.magic_tickets 
        ADD COLUMN IF NOT EXISTS last_lock_id UUID REFERENCES public.entity_locks(id) ON DELETE SET NULL;
        CREATE INDEX IF NOT EXISTS idx_magic_tickets_last_lock ON public.magic_tickets(last_lock_id);
    END IF;
END $$;

-- 6. Trigger to automatically sync last_lock_id on target entity tables when a lock is inserted or updated
CREATE OR REPLACE FUNCTION public.sync_entity_last_lock()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    IF (TG_OP = 'INSERT' OR TG_OP = 'UPDATE') THEN
        IF NEW.entity_type = 'client' THEN
            UPDATE public.clients SET last_lock_id = NEW.id WHERE id::text = NEW.entity_id::text;
        ELSIF NEW.entity_type = 'materiel' THEN
            UPDATE public.materiels SET last_lock_id = NEW.id WHERE id::text = NEW.entity_id::text;
        ELSIF NEW.entity_type = 'intervention' OR NEW.entity_type = 'intervention sur site' THEN
            UPDATE public.interventions_sur_site SET last_lock_id = NEW.id WHERE id::text = NEW.entity_id::text;
        ELSIF NEW.entity_type = 'abonnement' THEN
            UPDATE public.abonnements SET last_lock_id = NEW.id WHERE id::text = NEW.entity_id::text;
        ELSIF (NEW.entity_type = 'ticket' OR NEW.entity_type = 'magic_ticket') AND EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'magic_tickets' AND table_schema = 'public') THEN
            EXECUTE format('UPDATE public.magic_tickets SET last_lock_id = %L WHERE id::text = %L', NEW.id, NEW.entity_id);
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_entity_last_lock ON public.entity_locks;
CREATE TRIGGER trg_sync_entity_last_lock
AFTER INSERT OR UPDATE ON public.entity_locks
FOR EACH ROW
EXECUTE FUNCTION public.sync_entity_last_lock();

-- 7. RPC explicite de libération avec message dans les Postgres Logs
CREATE OR REPLACE FUNCTION public.release_entity_lock(
    p_entity_type TEXT,
    p_entity_id TEXT,
    p_app_name TEXT DEFAULT 'GIP (Gestion Inter Presentiel)',
    p_reason TEXT DEFAULT 'Fermeture de la modale'
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    -- Écrit directement dans les Logs Supabase (Database / Postgres Logs)
    RAISE WARNING '[ENTITY_LOCK_RELEASE] App: % | Entite: % (ID: %) | Raison: %', p_app_name, p_entity_type, p_entity_id, p_reason;

    DELETE FROM public.entity_locks
    WHERE entity_type = p_entity_type AND entity_id = p_entity_id;
END;
$$;

-- 8. Trigger de journalisation sur TOUTE suppression dans entity_locks
CREATE OR REPLACE FUNCTION public.log_entity_lock_delete()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    RAISE WARNING '[TRIGGER_DELETE_ENTITY_LOCK] Verrou supprime en base | Entite: % (ID: %) | Tech ID: %', OLD.entity_type, OLD.entity_id, OLD.technicien_id;
    RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_log_entity_lock_delete ON public.entity_locks;
CREATE TRIGGER trg_log_entity_lock_delete
BEFORE DELETE ON public.entity_locks
FOR EACH ROW
EXECUTE FUNCTION public.log_entity_lock_delete();
