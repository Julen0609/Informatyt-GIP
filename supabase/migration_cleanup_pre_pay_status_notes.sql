-- Migration de nettoyage : Suppression des tags [PRE_PAY_STATUS:...] dans le champ note des abonnements
-- Tout en s'assurant que la colonne technique status_hors_paiement conserve bien l'ancien statut.

-- 1. Sauvegarder dans status_hors_paiement si jamais il était vide
UPDATE abonnements
SET status_hors_paiement = SUBSTRING(note FROM '\[PRE_PAY_STATUS:([a-f0-9-]+)\]')::uuid
WHERE note ILIKE '%[PRE_PAY_STATUS:%'
  AND (status_hors_paiement IS NULL);

-- 2. Nettoyer la mention [PRE_PAY_STATUS:...] du champ note
-- Si la note ne contenait que ce tag, elle devient NULL (plus de bandeau jaune sur BDF)
-- Si l'utilisateur avait écrit une vraie note en plus, celle-ci est conservée intacte.
UPDATE abonnements
SET note = NULLIF(TRIM(REGEXP_REPLACE(note, '\[PRE_PAY_STATUS:[a-f0-9-]+\]\s*', '', 'gi')), '')
WHERE note ILIKE '%[PRE_PAY_STATUS:%';
