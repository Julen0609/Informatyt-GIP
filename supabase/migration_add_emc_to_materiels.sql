-- Migration: Add EMC column to materiels table
ALTER TABLE public.materiels 
ADD COLUMN IF NOT EXISTS emc TEXT;
