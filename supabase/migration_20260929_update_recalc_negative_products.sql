-- ==============================================================================
-- Migration : Support des Remboursements / Produits Négatifs dans le Recalcul
-- Supprime le bridage GREATEST(0.00, ...) pour que les prix négatifs se déduisent
-- correctement du total_ca_ht et ca_produits_ht de l'intervention.
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.perform_single_intervention_recalc(p_intervention_id UUID)
RETURNS VOID AS $$
DECLARE
  v_services_ht NUMERIC(10,2) := 0.00;
  v_produits_ca_ht NUMERIC(10,2) := 0.00;
  v_produits_achats_ht NUMERIC(10,2) := 0.00;
  v_abonnements_ht NUMERIC(10,2) := 0.00;
  v_tickets_ht NUMERIC(10,2) := 0.00;
  v_prestas_cout_ht NUMERIC(10,2) := 0.00;
  v_total_ca NUMERIC(10,2) := 0.00;
  v_total_charges NUMERIC(10,2) := 0.00;
BEGIN
  IF p_intervention_id IS NULL THEN
    RETURN;
  END IF;

  -- 1. Prestations de service (interventions_lignes_sur_site)
  SELECT COALESCE(SUM(
    CASE 
      WHEN COALESCE(is_offert, false) THEN 0.00
      ELSE (prix_ht - COALESCE(remise, 0.00)) * COALESCE(quantite, 1.00)
    END
  ), 0.00)
  INTO v_services_ht
  FROM public.interventions_lignes_sur_site
  WHERE intervention_id = p_intervention_id;

  -- 2. Produits & Marchandises (produits_intervention) - autorise les montants négatifs (remboursements)
  SELECT 
    COALESCE(SUM(
      CASE 
        WHEN COALESCE(is_offert, false) THEN 0.00
        WHEN type_transaction = 'vente' THEN (prix_unitaire - COALESCE(remise, 0.00)) * COALESCE(quantite, 1.00)
        ELSE -(prix_unitaire - COALESCE(remise, 0.00)) * COALESCE(quantite, 1.00)
      END
    ), 0.00),
    COALESCE(SUM(COALESCE(prix_achat, 0.00) * COALESCE(quantite, 1.00)), 0.00)
  INTO v_produits_ca_ht, v_produits_achats_ht
  FROM public.produits_intervention
  WHERE intervention_sur_site_id = p_intervention_id;

  -- 3. Abonnements AntiVirus BDF (abonnements)
  SELECT COALESCE(SUM(
    CASE 
      WHEN COALESCE(is_gift, false) THEN 0.00
      ELSE (prix_client - COALESCE(remise, 0.00))
    END
  ), 0.00)
  INTO v_abonnements_ht
  FROM public.abonnements
  WHERE intervention_id = p_intervention_id;

  -- 4. Tickets Magic (magic_tickets)
  SELECT COALESCE(SUM(
    CASE 
      WHEN COALESCE(is_offert, false) THEN 0.00
      ELSE (prix - COALESCE(remise, 0.00))
    END
  ), 0.00)
  INTO v_tickets_ht
  FROM public.magic_tickets
  WHERE intervention_id = p_intervention_id;

  -- 5. Partenaires sous-traitants (inter_presta)
  SELECT COALESCE(SUM(COALESCE(cout_prestation, 0.00)), 0.00)
  INTO v_prestas_cout_ht
  FROM public.inter_presta
  WHERE intervention_sur_site_id = p_intervention_id;

  -- Totaux généraux
  v_total_ca := v_services_ht + v_produits_ca_ht + v_abonnements_ht + v_tickets_ht;
  v_total_charges := v_produits_achats_ht + v_prestas_cout_ht;

  -- Enregistrement sur l'intervention parente
  UPDATE public.interventions_sur_site
  SET 
    total_ca_ht = v_total_ca,
    total_charges_ht = v_total_charges,
    total_marge_ht = (v_total_ca - v_total_charges),
    ca_prestations_ht = v_services_ht,
    ca_produits_ht = v_produits_ca_ht,
    ca_antivirus_ht = v_abonnements_ht,
    ca_tickets_ht = v_tickets_ht,
    charges_materiel_ht = v_produits_achats_ht,
    charges_prestations_ht = v_prestas_cout_ht
  WHERE id = p_intervention_id;
END;
$$ LANGUAGE plpgsql;

GRANT EXECUTE ON FUNCTION public.perform_single_intervention_recalc(UUID) TO anon, authenticated, service_role;
