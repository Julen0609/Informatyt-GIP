-- Migration to add produit_type column to materiels table
ALTER TABLE materiels
ADD COLUMN IF NOT EXISTS produit_type TEXT;
