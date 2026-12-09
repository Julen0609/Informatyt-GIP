# Méthodologie de Cartographie et Couverture Fonctionnelle à 100%

## Overview
La plupart des intégrations d'assistants IA dans les logiciels s'arrêtent à 70% ou 80% de couverture : elles permettent de créer un élément ou poser une question, mais échouent dès que l'utilisateur veut modifier un paramètre secondaire, transférer une entité, valider une étape de checklist ou démarrer un chronomètre.

L'objectif d'ADS est d'atteindre une **couverture absolue de 100%** : l'utilisateur doit pouvoir piloter l'intégralité du logiciel à la voix ou au clavier sans jamais être contraint de reprendre sa souris.

Ce document définit la **Matrice en 5 Couches Exhaustives** que vous (ou votre agent IA) devez appliquer pour auditer le logiciel cible et créer toutes ses fonctions maîtresses.

---

## La Matrice en 5 Couches Exhaustives

Pour garantir qu'aucun recoin de l'application ne soit oublié, l'audit fonctionnel du logiciel doit obligatoirement couvrir ces 5 strates :

### Couche 1 : Navigation & Inspection d'Écran
* **Objectif** : Permettre à l'IA d'aller n'importe où et de « voir » l'état de l'application.
* **Fonctions maîtresses obligatoires** :
  * `naviguer_page(page, context_id?, tab?)` : Résolution directe d'URL ou d'entité avec bascule automatique.
  * `inspecter_champs_page()` : Lecture des champs et formulaires affichés sur l'écran actif.

### Couche 2 : CRUD Exhaustif de TOUTES les Entités Maîtresses
* **Règle absolue** : Pour **CHAQUE** table/entité principale de l'application (Utilisateurs, Dossiers, Projets, Commandes, Factures, Tâches, etc.), il doit exister :
  1. `creer_{entite}(...)` : Création avec paramètres obligatoires et optionnels.
  2. `modifier_{entite}(...)` : Ajustement des attributs sans recréation.
  3. `supprimer_{entite}(...)` : Suppression contrôlée avec gestion des éléments enfants ou orphelins.
  4. `deplacer_{entite}(...)` / `associer_{entite}(...)` : Transfert d'une entité vers un autre parent (ex: transférer une tâche d'une version à une autre, déplacer un élément dans un dossier).

### Couche 3 : Processus Métier & Cycles de Vie Temporels
* **Objectif** : Piloter les changements d'état dynamiques et les compteurs temps réel.
* **Fonctions maîtresses obligatoires** :
  * `changer_statut_{entite}(id, nouveau_statut)` : Fait franchir une étape de workflow (ex: Brouillon -> Validé -> Payé).
  * `demarrer_chronometre(...)` / `arreter_chronometre(...)` : Si le logiciel comporte des timers ou workflows temps réel.
  * `valider_{etape}(...)` : Validation formelle par un rôle donné (ex: approbation, checklist).

### Couche 4 : Surface UI Dynamique & Réglages Secondaires (Universal Form Engine)
* **Objectif** : Couvrir les centaines de switches, checkboxes et champs isolés sans coder 100 fonctions ad-hoc.
* **Outil universel** : `modifier_champs_page(champs)` couplé au hook `useNemesIAPageForm` (voir `../README.md`).
* Permet de modifier instantanément tout champ actif à l'écran par simple association de libellé/valeur courante et nouvelle valeur.

### Couche 5 : Communication, Annonces & Signalement d'Anomalies
* **Objectif** : Diffuser des messages et remonter des anomalies vers les équipes humaines.
* **Fonctions maîtresses obligatoires** :
  * `afficher_notification(message, type)` : Toast in-app instantané.
  * `creer_annonce(...)` / `modifier_annonce(...)` / `supprimer_annonce(...)` : Si le logiciel gère des annonces ou bannières.
  * `propose_feedback(...)` : Remontée d'un bug ou d'une suggestion à l'équipe (intégré côté serveur ADS).

---

## Exemple de Référence : Les 28 Fonctions du Project Tracker
Pour un exemple concret complet d'implémentation à 100%, consultez `../trackerMasterFunctions.ts` :
* **Navigation & UI (3)** : `naviguer_page`, `inspecter_champs_page`, `modifier_champs_page`
* **Dossiers & Projets (7)** : `deplacer_projet_dossier`, `creer_dossier`, `renommer_dossier`, `supprimer_dossier`, `creer_projet`, `modifier_projet`, `archiver_ou_supprimer_projet`
* **Versions SemVer (4)** : `creer_version`, `changer_statut_version`, `modifier_version`, `supprimer_version`
* **Sessions & Chronos (5)** : `creer_session_dev`, `modifier_session_dev`, `demarrer_chronometre`, `arreter_chronometre`, `supprimer_session`
* **Backlog & Requêtes (5)** : `creer_requete`, `modifier_requete`, `deplacer_requete_version`, `valider_requete_testeur`, `supprimer_requete`
* **Communication (4)** : `creer_annonce`, `modifier_annonce`, `supprimer_annonce`, `afficher_notification`

---

## Checklist Obligatoire lors de l'Intégration dans un Nouveau Logiciel
1. Scanner toutes les routes/pages, tables de base de données et modales du logiciel cible.
2. Remplir la matrice des 5 couches (lister **toutes** les entités métier).
3. Créer un fichier dédié (ex: `src/lib/appMasterFunctions.ts`) implémentant les 4 opérations CRUD + workflows pour **100%** des entités.
4. Déclarer tous les formulaires et écrans de réglages avec `useNemesIAPageForm`.
5. Vérifier qu'aucune action faisable à la souris ne reste impossible à l'oral ou au clavier.

