-- Migration: Add pays and numero_tva columns to clients table

ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS pays TEXT DEFAULT 'France';
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS numero_tva TEXT;
