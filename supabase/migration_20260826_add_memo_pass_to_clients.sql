-- ==============================================================================
-- Migration: Add memo_pass to clients & status_hors_paiement to abonnements
-- Date: 2026-08-26
-- ==============================================================================

-- 1. Add memo_pass column to clients table
ALTER TABLE public.clients 
ADD COLUMN IF NOT EXISTS memo_pass TEXT;

-- 2. Add status_hors_paiement column to abonnements table (Antivirus pre-pay status)
ALTER TABLE public.abonnements 
ADD COLUMN IF NOT EXISTS status_hors_paiement UUID REFERENCES public.abonnement_status(id) ON DELETE SET NULL;

-- 3. Create index for faster joins & lookups
CREATE INDEX IF NOT EXISTS idx_abonnements_status_hors_paiement 
ON public.abonnements(status_hors_paiement);
