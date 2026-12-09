---
cssclasses:
  - hide-doc-metadata
MetaDataBase:
  domain: Intervention
  related_domains:
    - Technicien
    - Stats
    - Catalogue
  features:
    - Alignement Prix Entreprise
    - Gestion TVA Auto-Entrepreneur
    - Synchronisation d'état et Modale Commerciale
  doc_type: spec_tech
  doc_format: note
---

# Spécification Technique - Alignement Tarifaire Auto-Entrepreneur & Gestion TVA

## Overview
Cette spécification documente les règles métier, l'architecture de persistance et les flux de synchronisation régissant le régime des techniciens bénéficiaires en Auto-Entreprise (franchise en base de TVA / Exonéré) ainsi que le mécanisme d'alignement sur les tarifs entreprise (+20%).

---

## Design Decisions

- **Écriture en dur des montants alignés en base de données :**
  - Lorsque l'alignement sur le tarif entreprise (+20%) est activé (globalement ou par ligne), la valeur majorée (ex. `600 € * 1.20 = 720 €`) est **écrite en dur** dans les colonnes `prix_unitaire`, `prix_ht`, `prix_client`, `tarif_ht` et `total_ca_ht`.
  - Le système ne doit **jamais** effectuer de multiplication dynamique `* 1.20` à la lecture des données.

- **Rôle strict du booléen `is_aligned` :**
  - Le drapeau `is_aligned` sert exclusivement d'indicateur d'état pour l'interface utilisateur.
  - Il permet au bouton d'alignement ou à la case à cocher de savoir si le prochain clic de l'utilisateur doit appliquer la majoration (+20%) ou la retirer (/1.20).

- **Compatibilité native avec les fonctions analytiques & RPC SQL :**
  - Les fonctions PostgreSQL (notamment la RPC `get_unified_analytics_stats` et les triggers de recalcul comptable) effectuent directement la somme des colonnes numériques (`prix_unitaire * quantite`, `prix_ht`, etc.) sans évaluer `is_aligned`.
  - L'écriture en dur garantit l'exactitude des calculs de chiffre d'affaires, de marges et de statistiques financières sans disparité entre l'interface et la base de données.

- **Masquage dynamique du badge TTC en régime exonéré (`isZeroTva`) :**
  - Dès qu'une intervention est associée à un technicien Auto-Entrepreneur (`isBeneficiaryAutoAE`), au mode TRSH (`isTrsh`) ou au mode Sans TVA (`isSansTva`), l'indicateur `isZeroTva` devient vrai.
  - Le badge `TTC:` est alors masqué sur toutes les cartes de lignes d'éléments (`InterventionElementCard.tsx`) et le total est affiché sous la mention explicite `TVA 0% (Exonéré)`.

- **Synchronisation bidirectionnelle sans régression d'état :**
  - La sélection d'un technicien bénéficiaire Auto-Entrepreneur déclenche l'alignement des lignes, ce qui émet `onPrestationsListChange` vers le composant parent (`src/app/page.tsx`).
  - Pour éviter que le re-render parent n'écrase la sélection du technicien en cours, la transmission d'état est garantie par des callbacks directs (`onBeneficiaireIdChange`, `onVendeurIdChange`) et un suivi par référence (`useRef`) dans `InterventionEditor.tsx`.

- **Désambiguïsation des relations PostgREST Supabase (Code PGRST201) :**
  - La table `abonnements` possède deux clés étrangères vers `abonnement_status` (`status_id` et `status_hors_paiement`).
  - Toute jointure Supabase sur cette table doit obligatoirement expliciter la relation ciblée via la syntaxe `abonnement_status:status_id(...)`.

---

## Technical Constraints

- **Multiples clés étrangères :** L'omission de l'alias de clé étrangère dans les sélecteurs Supabase provoque l'erreur bloquante `PGRST201` qui vide les listes d'abonnements.
- **Précision monétaire :** Tout calcul de majoration ou de division par 1.20 doit être arrondi à deux décimales (`Math.round(val * 100) / 100`) pour éviter les décalages de centimes.

---

## Integration Points

- **Éditeur d'intervention :** `src/components/InterventionEditor.tsx` (gestion de l'état fiscal, alignement global et lignes).
- **Modale d'édition commerciale :** `src/components/EditCommercialModal.tsx` (ajustement unitaire, remises et bascule d'alignement avec répercussion immédiate dans le champ de saisie).
- **Cartes des lignes d'intervention :** `src/components/InterventionElementCard.tsx` (affichage HT / masquage du TTC si exonéré).
- **Moteur analytique SQL :** Fonction RPC `get_unified_analytics_stats` dans `supabase/migration_20260824_rpc_stats_with_payment_installments.sql`.

---

## Rejected Approaches

- **Calcul du +20% à la volée à l'affichage :** Rejeté car les triggers de base de données et la RPC des statistiques n'ont pas connaissance de ce calcul côté client, ce qui générait des incohérences comptables majeures.
- **Conservation d'une relation implicite `abonnement_status(*)` :** Rejetée suite à l'introduction de `status_hors_paiement` qui rend la relation ambiguë pour l'API Supabase PostgREST.

---

## References
- [[Kanban - Intervention]]
- [[spec_tech - Systeme_Prestataires_Partenaires]]
- [[spech_tech - Système_Argent_Trsh]]
