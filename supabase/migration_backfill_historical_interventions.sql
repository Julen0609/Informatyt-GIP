-- Backfill script for historical interventions created prior to the multi-service architecture
-- 1. Copy old 'prix' to 'total_ca_ht' for historical rows
UPDATE public.interventions_sur_site
SET total_ca_ht = prix
WHERE (total_ca_ht IS NULL OR total_ca_ht = 0) AND prix > 0;

-- 2. Populate interventions_lignes_sur_site for historical interventions that have no sub-service lines yet
INSERT INTO public.interventions_lignes_sur_site (intervention_id, inter_type_id, nom_prestation, prix_ht, quantite)
SELECT 
  i.id, 
  i.inter_type_id, 
  COALESCE(t.nom, 'Prestation'), 
  COALESCE(i.prix, 0.00), 
  1.00
FROM public.interventions_sur_site i
LEFT JOIN public.interventions_types_sur_site t ON t.id = i.inter_type_id
WHERE NOT EXISTS (
  SELECT 1 FROM public.interventions_lignes_sur_site l WHERE l.intervention_id = i.id
);
