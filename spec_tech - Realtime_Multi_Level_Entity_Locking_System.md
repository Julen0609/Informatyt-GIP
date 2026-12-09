---
cssclasses:
  - hide-doc-metadata
MetaDataBase:
  domain: UI
  related_domains:
    - Database
    - BitPanel
    - Clients
  features:
    - Realtime Entity Locking
    - Multi-Level Dependency Locking
    - Conflict Interception Modal
    - Heartbeat and Timeout Expiration
  doc_type: spec_tech
  doc_format: note
---

# Spécification Technique : Système Universel de Verrouillage Temps Réel et Multi-Niveaux des Modales

## Overview
Ce document décrit l'architecture, la logique métier et les règles d'implémentation d'un système universel de verrouillage d'entités en temps réel (*Entity Locking System*). Ce système prévient la perte de données et les conflits d'écrasement lorsque plusieurs utilisateurs ou onglets accèdent simultanément à des modales d'édition au sein d'une même application ou d'un écosystème logiciel partagé.

---

## 1. Principes Fondamentaux

1. **Présence Temps Réel Exclusive** : Dès qu'un utilisateur ouvre une modale d'édition, l'entité concernée est verrouillée en base de données avec son identité (`technicien_id`), un horodatage d'activité humaine (`last_activity_at`), et un signal de présence machine (`heartbeat_at`).
2. **Rayonnement Visuel Immédiat** : Les autres utilisateurs voient instantanément l'élément passer en surbrillance rouge avec un badge indiquant qui l'utilise et le temps restant avant expiration.
3. **Interception par Modale de Conflit** : Si un tiers tente d'ouvrir une modale sur un élément déjà verrouillé, une modale d'avertissement s'affiche avec le message :
   > *"Cette modale est déjà ouverte par [Nom du technicien] dans ce logiciel ou un autre. Vous risquez d'écraser son travail ou le vôtre risque d'être écrasé par erreur."*
4. **Double Horodatage (Heartbeat Réseau vs Activité Humaine)** :
   - **`heartbeat_at` (15s)** : Signal technique envoyé toutes les 15 secondes attestant que le navigateur est ouvert et connecté. Permet de purger les crashs en moins de 45 secondes.
   - **`last_activity_at` (30 min)** : Horodatage mis à jour uniquement lors des interactions réelles (frappes clavier, clics, modifications de champs).
   - En cas d'inactivité continue de 30 minutes, la modale se ferme/actualise automatiquement et libère le verrou.

---

## 2. Le Verrouillage Multi-Niveaux (Multi-Entity & Cascade Locking)

Certaines modales complexes ont un impact sur plusieurs lignes de base de données simultanément (ex: une modale de commande qui modifie 5 lignes d'articles, une modale de pack qui modifie ses slots d'abonnements, une modale client qui modifie ses contacts liés).

### Règle A : Condition Préalable à l'Ouverture Sans Avertissement
Pour qu'une modale composite s'ouvre normalement et sans avertissement :
- Le système doit vérifier l'état de verrouillage de **chacune des entités cibles** qui seront impactées par l'enregistrement.
- **Toutes** les entités cibles doivent être libres (non verrouillées par un tiers).
- Si **au moins une seule ligne** parmi l'ensemble est occupée par un autre utilisateur, l'ouverture directe est bloquée et la modale d'avertissement de conflit est affichée en listant l'élément bloquant et l'utilisateur en cause.

### Règle B : Acquisition Multiple Atomique
Dès confirmation de l'ouverture de la modale composite :
- Le système pose un verrou sur **toutes les entités concernées** (insertion/mise à jour d'une ligne de verrou pour chaque `(entity_type, entity_id)`).
- Tous les éléments correspondants s'illuminent en rouge sur les écrans des autres utilisateurs.

### Règle C : Libération Multiple Atomique
À la fermeture de la modale (sauvegarde, annulation ou timeout d'inactivité) :
- Le système libère / supprime simultanément tous les verrous posés par cette modale.

---

## 3. Schéma de Données Recommandé (`entity_locks`)

La table de verrouillage doit être légère, indexée et liée à la table des profils utilisateurs par clé étrangère :

```sql
CREATE TABLE public.entity_locks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entity_type TEXT NOT NULL,          -- Type : 'abonnement', 'client', 'pack', 'ticket', etc.
    entity_id TEXT NOT NULL,            -- ID de l'élément verrouillé (UUID ou chaîne)
    technicien_id UUID REFERENCES public.techniciens(id) ON DELETE CASCADE, -- Clé étrangère vers le profil utilisateur
    technicien_nom TEXT,                -- Nom dénormalisé pour affichage rapide
    heartbeat_at TIMESTAMPTZ NOT NULL DEFAULT now(),     -- Signal de présence technique (toutes les 15s)
    last_activity_at TIMESTAMPTZ NOT NULL DEFAULT now(), -- Véritable interaction humaine (expiration après 30m)
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT unique_entity_lock UNIQUE (entity_type, entity_id)
);

-- Index indispensables pour la performance
CREATE INDEX idx_entity_locks_lookup ON public.entity_locks(entity_type, entity_id);
CREATE INDEX idx_entity_locks_heartbeat ON public.entity_locks(heartbeat_at);
CREATE INDEX idx_entity_locks_active ON public.entity_locks(last_activity_at);
CREATE INDEX idx_entity_locks_tech ON public.entity_locks(technicien_id);

-- Fonction de nettoyage cron (concentrée sur heartbeat_at < 45s OU last_activity_at < 30m)
CREATE OR REPLACE FUNCTION public.cleanup_expired_entity_locks()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    DELETE FROM public.entity_locks
    WHERE (heartbeat_at IS NOT NULL AND heartbeat_at < NOW() - INTERVAL '45 seconds')
       OR (last_activity_at IS NOT NULL AND last_activity_at < NOW() - INTERVAL '30 minutes');
END;
$$;

---

## 4. Algorithme de Résolution de l'Utilisateur Actif

> [!CAUTION]
> **Ne jamais déduire l'identité de l'utilisateur à partir des données de l'entité affichée** (par exemple le responsable ou commercial assigné à la ligne).

1. Récupérer l'adresse email ou l'identifiant unique (`auth.uid()`) de la **session active connectée**.
2. Faire correspondre cette session avec le profil utilisateur correspondant dans la table `techniciens` / `users` (par email insensible à la casse : `.ilike('email', session.email)`).
3. Transmettre cet identifiant exact (`technicien.id`) et ce nom complet lors de tout appel à `acquireLock()`.

---

## 5. Logique des Hooks Côté Client

### 1. Hook d'Écoute Globale (`useActiveEntityLocks`)
- Effectue une requête `SELECT` avec jointure sur `techniciens` :
  `supabase.from('entity_locks').select('*, technicien:techniciens(id, nom, prenom, email)')`
- S'abonne au canal Realtime (`postgres_changes` sur la table `entity_locks`).
- Calcule dynamiquement si le verrou est actif :
  `isLockActive = (Date.now() - last_activity_at) < 30 * 60 * 1000`
- Fournit une fonction `getLockInfo(type, id)` retournant le nom de l'utilisateur, le temps restant et l'état.

### 2. Hook de Modale Active (`useModalEntityLock`)
- **À l'ouverture (`isOpen = true`)** : appelle `acquireLock()` pour la ou les entités concernées.
- **Minuteur interne (30 min)** : décrémente chaque seconde. À 0 seconde, déclenche `onAutoClose()` et libère le verrou.
- **Heartbeat aux interactions utilisateur** : intercepte les clics (`onClick`, `onKeyDown`, `onChange`) dans le conteneur de la modale. Réinitialise le compteur à 30 min et envoie une mise à jour throttlée (maximum une fois toutes les 4 secondes) de `last_activity_at = now()`.
- **À la fermeture (`isOpen = false` / unmount)** : appelle `releaseLock()` pour libérer immédiatement les verrous.

---

## 6. Synthèse des Bonnes Pratiques pour Tout Logiciel

1. **Isolation des Sessions Multi-Onglets** : S'assurer que le client d'authentification utilise un singleton ou un nom de cookie dédié pour ne pas invalider les tokens entre plusieurs onglets ou projets sur le même domaine.
2. **Nettoyage Automatique** : La libération d'un verrou doit être idempotente (suppression de la ligne ou mise à jour `is_used: false`).
3. **Expérience Utilisateur Non Bloquante** : La modale de conflit doit toujours proposer deux actions claires :
   - **Annuler** : Quitte sans toucher à la ressource.
   - **Passer outre / Forcer** : Permet de reprendre la main en cas d'urgence en écrasant le verrou précédent.
