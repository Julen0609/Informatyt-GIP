-- Migration: Suppression de la colonne mode_paiement sur paiement_interventions
-- Ticket: INT053

ALTER TABLE public.paiement_interventions 
DROP COLUMN IF EXISTS mode_paiement;
