-- Migration: Nettoyage des paiements superflus en doublon et garde-fou strict à la sauvegarde
-- Date: 2026-09-28
-- Description:
-- 1. Supprime les paiements en doublon créés accidentellement (notamment sur Lascano et 10 autres interventions).
-- 2. Garantit que l'échéance conservée est au statut 'paye'.
-- 3. Installe un Trigger SQL 'check_paiement_interventions_guard' qui bloque formellement
--    toute tentative future d'insérer un paiement en doublon ou dépassant le total de l'intervention.

-- ======================================================================================
-- ÉTAPE 1 : Nettoyage des paiements superflus (les lignes 'Paiement comptant' orphelines)
-- ======================================================================================

DELETE FROM public.paiement_interventions
WHERE id IN (
  '12430957-60b3-4686-ad5b-c30b60ac29d8', -- LASCANO (F-20260143)
  'c7204a2d-02cd-4ad5-8fd2-312519c219e3',
  'cbd4c4f1-fe29-4b1c-b6f7-8b02d9b176c7', -- F-20260136
  '185bdf3f-9a66-4bae-a3c7-bfe965d7f2a3', -- F-20260129
  '6ce601b7-d791-444e-a303-45488cf01f10',
  '806a00fa-c742-46d4-9c6b-bab674bcd932', -- F-20260138
  '1668fbe2-7e61-41e2-95c1-f1c2fb05454b',
  'e3117852-b537-4b93-9d77-0d637312ba56',
  '83bcdad0-34c7-42c6-8908-e5683966b435',
  '8ae7f741-929d-471d-bdf1-c0875cd9356d',
  'a45d93b6-5a5b-44e1-90b3-3906e841e614',
  'f972d5c1-11d4-466d-8180-6141c927b338'
);

-- ======================================================================================
-- ÉTAPE 2 : S'assurer que les échéances conservées sont bien marquées 'paye'
-- ======================================================================================

UPDATE public.paiement_interventions
SET statut = 'paye', updated_at = NOW()
WHERE intervention_id IN (
  '16588dc0-1aa0-4947-a350-3300c3ef326c',
  'a8d2413a-0753-49ab-b19e-df3f675e8161',
  'a1b61723-aa34-443b-a147-d6efdba7605c',
  '238cf6d7-46fd-46d5-a6e3-b42e77def629',
  'fe735147-14a0-4d91-8b2a-8d5e60161d83',
  'fc3b4d99-338d-4cdd-b789-0e361b66b6c8',
  '3802a91a-1274-41e1-bf63-80c4fecb4958',
  '1fe2c326-774e-4469-b18d-8de60c58a17a',
  'db19efa8-4a97-4673-86dd-3ea056bb0d04',
  '54852a04-5572-4ce7-813a-23a5a2c72dd9',
  '88d04881-1307-45da-b33a-22e3a94da19d'
);

-- ======================================================================================
-- ÉTAPE 3 : Garde-fou strict en base de données (Trigger de validation)
-- ======================================================================================

CREATE OR REPLACE FUNCTION public.check_paiement_interventions_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_inter_total_ht NUMERIC;
  v_existing_payments_ht NUMERIC;
  v_has_single_installment BOOLEAN;
BEGIN
  -- 1. Récupérer le montant total de l'intervention
  SELECT total_ca_ht INTO v_inter_total_ht
  FROM public.interventions_sur_site
  WHERE id = NEW.intervention_id;

  IF v_inter_total_ht IS NOT NULL AND v_inter_total_ht > 0 THEN
    -- 2. Empêcher l'insertion d'un paiement en doublon si une échéance complète existe déjà
    IF TG_OP = 'INSERT' THEN
      SELECT EXISTS (
        SELECT 1 FROM public.paiement_interventions
        WHERE intervention_id = NEW.intervention_id
          AND montant_ht >= (v_inter_total_ht - 0.05)
      ) INTO v_has_single_installment;

      IF v_has_single_installment AND NEW.montant_ht >= (v_inter_total_ht - 0.05) THEN
        RAISE EXCEPTION 'Garde-fou : Une échéance complète existe déjà pour cette intervention (%). Mise à jour requise plutôt qu''une réinsertion.', NEW.intervention_id;
      END IF;
    END IF;

    -- 3. Vérifier que la somme cumulée des échéances ne dépasse pas le total de l'intervention (+0.10€ tolérance arrondi)
    SELECT COALESCE(SUM(montant_ht), 0)
    INTO v_existing_payments_ht
    FROM public.paiement_interventions
    WHERE intervention_id = NEW.intervention_id
      AND (TG_OP = 'INSERT' OR id != NEW.id);

    IF (v_existing_payments_ht + NEW.montant_ht) > (v_inter_total_ht + 0.10) THEN
      RAISE EXCEPTION 'Garde-fou : Le total des paiements cumulés (%.2f €) dépasse le montant de l''intervention (%.2f €).',
        (v_existing_payments_ht + NEW.montant_ht), v_inter_total_ht;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_check_paiement_interventions_guard ON public.paiement_interventions;

CREATE TRIGGER trg_check_paiement_interventions_guard
BEFORE INSERT OR UPDATE ON public.paiement_interventions
FOR EACH ROW
EXECUTE FUNCTION public.check_paiement_interventions_guard();
