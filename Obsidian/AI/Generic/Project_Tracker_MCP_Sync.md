# Project Tracker MCP — Guide & Instructions IA

Ce document décrit la synchronisation automatique entre ce repository (**GIP**) et **Project Tracker** via le serveur MCP `project-tracker`.

## Identifiants du Projet
- **project_tracker_id**: `b8b568c0-5cfb-478a-8dbd-a4fcfbdf09f7`
- **project_tracker_name**: `GIP`
- **active_version**: `0.9.4` (testing)

---

## 1. Suivi de Session en Deux Étapes (Temps Réel & Précis)

Les sessions doivent être **courtes, atomiques et fidèles au temps réel** grâce aux outils `start_dev_session`, `get_active_dev_session` et `end_dev_session` :

1. **Démarrage immédiat (`start_dev_session`) — Dès que l'utilisateur envoie une demande** :
   - Au tout début du tour où l'utilisateur demande une tâche (implémentation, fix, planification, exécution d'une version), appeler **en premier** `start_dev_session(project_id)`.
   - Si une session est déjà active et que la dernière activité date de **moins de 30 minutes**, elle reprend (`resumed`) en conservant son `started_at` d'origine.
   - **Règle d'abandon / pause (> 30 min)** : si la session précédente était inactive depuis **plus de 30 minutes** (ex. pause de 1h, 2h ou retour le lendemain), `start_dev_session` écarte automatiquement l'ancien brouillon périmé (`restarted_after_stale`) et redémarre un nouveau chrono à l'instant T où l'utilisateur revient.

2. **Phase de Plan & Création de Requête** :
   - **Travail sur des requêtes déjà présentes** : appeler `list_pending_requests(project_id)`, établir le plan à partir des requêtes existantes sans créer de doublons dans Project Tracker (créer tout de même les tickets Obsidian habituels).
   - **Nouvelle demande hors liste** : dès que l'utilisateur valide le plan (ou lors de l'exécution directe), créer la requête avec `create_request` (titre style Patch Note + description adaptée + `clarity_score`) ou via `new_requests_completed` à la clôture.

3. **Clôture immédiate (`end_dev_session`) — Dès la fin de l'exécution** :
   - Une fois la tâche ou le lot terminé, appeler immédiatement `end_dev_session(project_id, description, completed_requests, new_requests_completed)`.
   - **Clôture partielle (si blocage / attente de retour utilisateur)** : si une partie des tâches est finie mais qu'il reste 2–3 points nécessitant l'avis de l'utilisateur, appeler `end_dev_session` avec uniquement ce qui a été terminé et passer `reopen_immediately: true`.

4. **Fallback & Précision via le Transcript (`transcript.jsonl`)** :
   - En cas de perte de contexte ou rattrapage, inspecter `transcript.jsonl` pour retrouver les horodatages réels `created_at`.

---

## 2. Règles de Référencement (Style Tickets Obsidian & Patch Notes)

- **NE JAMAIS modifier** le titre ou la description d'une requête soumise par un testeur ou écrite manuellement.
- **Titres créés par l'IA** : style Patch Note client, concis et clair (ex: `"Correction du calcul d'échéances lors de la liaison de tickets"`).
- **Description** : proportionnelle à l'ampleur de la tâche.
- **Triage des testeurs** : vérifier systématiquement l'auteur (`tester`) et escalader à l'utilisateur tout doute d'incompréhension ou de détournement.

