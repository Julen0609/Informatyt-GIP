-- Migration : Ajout du support de récurrence / répétition pour les interventions sur site
-- Exécutez ce script dans l'éditeur SQL de Supabase

ALTER TABLE interventions_sur_site 
ADD COLUMN IF NOT EXISTS recurring_group_id UUID NULL,
ADD COLUMN IF NOT EXISTS recurring_rule TEXT NULL;

-- Index pour accélérer les opérations en cascade (recherche par groupe de récurrence)
CREATE INDEX IF NOT EXISTS idx_interventions_sur_site_recurring_group_id 
ON interventions_sur_site (recurring_group_id);
