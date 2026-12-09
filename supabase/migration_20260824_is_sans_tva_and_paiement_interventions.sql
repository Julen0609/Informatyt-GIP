-- Migration: Ajout exonération manuelle TVA et table des paiements échelonnés
-- Ticket: INT042

-- 1. Ajout de la colonne is_sans_tva sur interventions_sur_site
ALTER TABLE public.interventions_sur_site 
ADD COLUMN IF NOT EXISTS is_sans_tva BOOLEAN DEFAULT false;

-- 2. Création de la table paiement_interventions
CREATE TABLE IF NOT EXISTS public.paiement_interventions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    intervention_id UUID NOT NULL REFERENCES public.interventions_sur_site(id) ON DELETE CASCADE,
    date_paiement TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    montant_ht NUMERIC(10,2) NOT NULL DEFAULT 0.00,
    montant_ttc NUMERIC(10,2) NOT NULL DEFAULT 0.00,
    mode_paiement TEXT DEFAULT 'CB',
    statut TEXT DEFAULT 'paye', -- 'paye', 'en_attente', 'annule'
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index pour optimiser les performances des requêtes analytiques et de jointures
CREATE INDEX IF NOT EXISTS idx_paiement_interventions_inter_id ON public.paiement_interventions(intervention_id);
CREATE INDEX IF NOT EXISTS idx_paiement_interventions_date_paiement ON public.paiement_interventions(date_paiement);
CREATE INDEX IF NOT EXISTS idx_paiement_interventions_statut ON public.paiement_interventions(statut);

-- Activer RLS sur paiement_interventions
ALTER TABLE public.paiement_interventions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow public all access on paiement_interventions" 
ON public.paiement_interventions 
FOR ALL 
USING (true) 
WITH CHECK (true);

-- 3. Backfill initial pour les interventions existantes marquées comme payées
INSERT INTO public.paiement_interventions (
    intervention_id,
    date_paiement,
    montant_ht,
    montant_ttc,
    mode_paiement,
    statut,
    created_at
)
SELECT 
    i.id,
    COALESCE(i.date_du_bon::TIMESTAMPTZ, i.created_at) AS date_paiement,
    COALESCE(i.total_ca_ht, 0.00) AS montant_ht,
    CASE 
        WHEN COALESCE(i.is_sans_tva, false) OR COALESCE(i.is_trsh, false) OR t.is_auto_entrepreneur = true 
            THEN COALESCE(i.total_ca_ht, 0.00)
        ELSE ROUND(COALESCE(i.total_ca_ht, 0.00) * 1.20, 2)
    END AS montant_ttc,
    'CB' AS mode_paiement,
    CASE WHEN COALESCE(i.is_paye, false) THEN 'paye' ELSE 'en_attente' END AS statut,
    i.created_at
FROM public.interventions_sur_site i
LEFT JOIN public.techniciens t ON i.beneficiaire_id = t.id
WHERE NOT EXISTS (
    SELECT 1 FROM public.paiement_interventions p WHERE p.intervention_id = i.id
);
