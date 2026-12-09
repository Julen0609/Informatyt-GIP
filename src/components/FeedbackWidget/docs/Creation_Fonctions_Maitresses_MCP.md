# Création des Fonctions Maîtresses (Master Functions / MCP Tools)

## Overview
Les fonctions maîtresses constituent la colonne vertébrale exécutive d'ADS. Elles permettent au moteur IA de transformer une intention exprimée en langage naturel en un appel fonctionnel structuré capable de modifier la base de données, piloter l'interface utilisateur ou interagir avec des API externes.

Ce document détaille les règles de déclaration, de conception de schémas, de capture d'erreurs et le pattern fondamental de **radiation visuelle**.

---

## Anatomie d'une Master Function (`MasterFunctionDefinition`)

Une fonction maîtresse se définit à travers un contrat standardisé (`import { MasterFunctionDefinition } from '@/components/FeedbackWidget'`) :

### 1. `name` (Identifiant d'action)
* Format : `snake_case` impératif, verbe d'action suivi de l'objet (ex: `creer_facture`, `changer_statut_commande`, `deplacer_fichier_dossier`).
* Éviter les dénominations floues ou génériques comme `action`, `update_data` ou `do_task`.

### 2. `description` (Consigne sémantique et exclusion)
* La description est le texte lu par le LLM (et vectorisé par le RAG) pour déterminer s'il doit invoquer cet outil.
* **Obligation d'exclusion négative** : Indiquer expressément quand *ne pas* l'utiliser pour bannir les conflits d'outils.
* *Exemple type* :
  > "Modifie les métadonnées d'une version logicielle (titre, deadline, finances). NE JAMAIS utiliser cet outil pour modifier le statut SemVer (Design, Dev, Beta, Completed) : appeler expressément 'changer_statut_version'."

### 3. `parameters` (JSON Schema strict)
* Conforme aux validateurs stricts de Google Gemini et OpenAI.
* Les tableaux (`type: 'array'`) **doivent impérativement** définir la propriété `items` (ex: `items: { type: 'string' }`). L'omission de cette propriété engendre un rejet HTTP 400 de l'API Gemini.
* Expliciter chaque paramètre avec des descriptions contextuelles et des exemples concrets de valeurs attendues.

### 4. `group` (Catégorie ADS — optionnel)
* Permet de ranger explicitement la fonction dans un menu dépliant de l'onglet **Garde-fou & Fonctions Maîtresses MCP** de `/ads` (ex: `"Facturation"`, `"Commandes"`, `"Stock"`).
* Si `group` est omis, le serveur ADS classe automatiquement la fonction à l'enregistrement selon son préfixe et son domaine métier (`Lecture & Consultation`, `Navigation & Interface`, `Dossiers`, `Projets`, `Versions & Releases`, `Requêtes & Tickets`, `Sessions de travail`, `Clients, Testeurs & ADS`, `Annonces & Communication`, `Agence & Retours`).

### 5. `formatConfirmation` (Afficheur de validation — recommandé sur toute action sensible)
* Fonction optionnelle (synchrone ou asynchrone) exécutée côté logiciel hôte **avant** l'affichage de la carte de confirmation (`Sur confirmation`).
* Permet de garder des paramètres techniques fiables côté `execute` (ex: `folder_id` UUID) tout en affichant à l'utilisateur le **vrai nom** et le contexte résolus depuis l'état local de l'application (store Zustand/Redux, cache, etc.).
* Signature :
  ```typescript
  formatConfirmation?: (
    parameters: Record<string, any>,
    refMap: Map<string, any>
  ) =>
    | string
    | {
        title: string
        subtitle?: string
        details?: Array<{ label: string; value: string }>
      }
    | Promise<...>
  ```
* *Exemple* :
  ```typescript
  formatConfirmation: (params) => {
    const folder = useStore.getState().folders.find((f) => f.id === params.folder_id)
    return {
      title: folder ? `Supprimer le dossier "${folder.name}"` : 'Supprimer ce dossier',
      subtitle: folder ? `${folder.itemsCount} élément(s) impacté(s)` : undefined,
      details: folder ? [{ label: 'Dossier', value: folder.name }] : undefined,
    }
  }
  ```

### 6. `execute` (Handler d'exécution)
* Fonction asynchrone exécutant l'action locale, Supabase ou API.
* Retourne un objet normalisé :
  * `description` : Phrase de synthèse concise retournée à l'utilisateur.
  * `highlight` : Fonction callback pour centrer l'affichage (bouton **"Voir >"** dans le chat).
  * `targetType` / `targetId` : Identifiants pour déclencher la radiation visuelle.

---

## Le Pattern de Radiation Visuelle (`nemesia-radiation`)

L'agent IA ne doit jamais agir comme une « boîte noire silencieuse ». L'utilisateur doit immédiatement voir ce qui a été modifié.

### Déroulement du cycle de radiation :
1. **Émission de l'événement** : À la fin de l'exécution d'une fonction, un événement personnalisé est diffusé sur `window` :
   ```typescript
   window.dispatchEvent(new CustomEvent('nemesia-radiation', {
     detail: {
       targetType: 'element-type',
       targetId: 'element-uuid-or-selector',
       title: 'Titre affiché',
       action: { toolName: 'mon_outil', parameters: params }
     }
   }))
   ```
2. **Navigation automatique** : Si l'utilisateur ne se trouve pas sur la page concernée, le callback `highlight()` ou le routeur applicatif le redirige automatiquement vers la vue cible.
3. **Dépliage automatique des conteneurs** : Si l'élément cible est situé dans un dossier replié, un accordéon fermé ou une sous-section, le conteneur écoute `nemesia-radiation` et s'ouvre automatiquement.
4. **Impulsion lumineuse (Halo)** : L'élément cible reçoit une classe CSS temporaire provoquant une impulsion lumineuse (halo cyan/indigo) pour guider le regard de l'utilisateur.

---

## Gestion des Retours, Modes d'Exécution et Erreurs Métier

ADS supporte 3 modes d'exécution configurables par client (`Project Tracker → /ads`) :
* **`classic` (2 passes — Défaut)** : l'IA planifie l'action, le navigateur l'exécute réellement et renvoie le résultat via `/api/ai/voice-chat/complete` (ou `postMessage` en mode texte) avant que l'IA ne valide le statut et ne génère la réponse finale.
* **`agentic` (Multi-passes)** : même vérification réelle avec possibilité pour l'IA d'enchaîner plusieurs actions (ex. recherche puis navigation) jusqu'à complétion.
* **`one_pass` (1 passe — Obsolète)** : réponse et TTS générés immédiatement sans attendre le retour d'exécution locale.

Chaque exécution d'outil est enregistrée avec son statut réel :
* **Succès** : Les données retournées par `execute()` (ex: identifiant, liste ou suggestions) sont renvoyées à l'IA pour confirmation ou enchaînement.
* **Erreur métier (`isValidationError = true`)** : Si une contrainte métier échoue (ex: nom introuvable, champ invalide), créez une `Error("Message explicite avec les 3 à 5 suggestions les plus proches")` et posez `(err as any).isValidationError = true`. Le widget utilise alors `console.warn` (sans déclencher l'overlay d'erreur Next.js en développement) et transmet le message exact à l'IA pour qu'elle **annonce honnêtement l'erreur** en passe 2 (sans jamais inventer de succès) et propose une correction.
* **Système de recherche efficace obligatoire pour le mode 2 passes (`classic`)** : En mode 2 passes, l'IA ne fait pas de recherche préalable avant d'appeler une fonction d'ouverture ou d'édition ; les enchaînements multi-étapes sont réservés au mode **Agentique**. Pour éviter un taux d'échec élevé en 2 passes (surtout en vocal), toute fonction qui résout une entité par nom **doit** implémenter :
  1. Un **croisement multi-mots** sur tous les champs pertinents (ex. `first_name + last_name + company` pour retrouver *"Christophe Léglise InformatiT"*).
  2. Une **normalisation** stricte (insensible à la casse, aux accents et aux espaces/tirets).
  3. Un **scoring probabiliste (0 → 1)** (Levenshtein / trigrammes / `pg_trgm`) avec **seuil de confiance** (ex. `>= 0.45`) : on prend le candidat ayant la plus haute probabilité s'il dépasse le seuil ; si le score est trop faible, **on refuse de deviner** et on lève `isValidationError = true`.
  4. En cas d'échec sous le seuil, le message d'erreur mentionne uniquement le **Top 3–5 des candidats proches** (jamais toute la base) afin que l'IA en Passe 2 annonce honnêtement que l'élément n'a pas été trouvé.
* **Getters d'Entités (`get_*` / `lister_*`) — Utiles dans les 2 modes** : Exposez des **Getters en lecture seule** sur les entités clés (`get_client`, `get_projet`, `get_version`…) retournant un JSON structuré avec les champs utiles et les relations enfants directes (jamais toute la base) :
  * En **Agentique**, l'IA les enchaîne de façon autonome sur plusieurs tours.
  * En **Classique (2 passes)**, ils servent à éviter tout mur bloquant : l'IA navigue/liste en Passe 1, présente les choix réels à l'utilisateur en Passe 2 pour le guider, puis réutilise les vrais IDs mémorisés dans l'historique dès que l'utilisateur répond au tour suivant.

---

## Système de Garde-fou MCP (`Jamais` / `Sur confirmation` / `Contrôle total`)

Toutes les fonctions maîtresses enregistrées auprès d'ADS sont automatiquement soumises au système de garde-fou configurable par logiciel et par catégorie dans **Project Tracker → `/ads`** :

1. **Modes disponibles** :
   * **`Jamais` (`never`)** : la fonction est exclue avant même l'appel au LLM (l'IA ne peut ni la voir ni l'invoquer).
   * **`Sur confirmation` (`confirm`)** : l'IA planifie l'action puis l'exécution est mise en pause en attendant la validation explicite de l'utilisateur (**Accepter** / **Refuser**) :
     * *Chatbot ouvert* : carte de confirmation inline dans la conversation.
     * *Mode vocal chatbot fermé* : notification flottante *« Le chatbot a besoin de votre confirmation »* avec le détail des actions et les boutons **Accepter** / **Refuser**.
     * En cas de refus, l'IA est informée proprement sans déclencher de ticket d'erreur `[Auto-IA]`.
   * **`Contrôle total` (`auto`)** : l'IA exécute l'action directement sans demande de confirmation.
2. **Règle automatique par défaut (zéro configuration requise)** :
   * Les fonctions de lecture et navigation (`get_*`, `lister_*`, `chercher_*`, `rechercher_*`, `inspecter_*`, `voir_*`, `lire_*`, `consulter_*`, `naviguer_*`, `afficher_*`, `ouvrir_*`) sont automatiquement en **`Contrôle total`**.
   * Toutes les fonctions d'action, création, modification ou suppression (ainsi que `propose_feedback`) sont automatiquement en **`Sur confirmation`**.
3. **Gestion en masse dans `/ads`** :
   * L'interface `/ads` regroupe les fonctions par **projet/logiciel** (clic sur un projet → slide vers la gauche), puis par **catégories dépliantes**, avec un switch en masse global, un switch rapide par catégorie et un bouton **Reset défaut**.

---

## Intradépendance & Référencement en Cascade (`temp:...` / `realId`)

Pour permettre à l'IA d'exécuter un graphe complet d'actions liées **en un seul tour** (ex. créer un dossier → créer plusieurs tâches dedans → créer des dépendances entre elles → ajouter un jalon) sans avoir à demander de découper ou attendre que la base existe déjà :

1. **Retourner obligatoirement `realId`** :
   * Toute fonction maîtresse de création (`creer_*`) **doit** retourner `realId: createdEntity.id` dans son résultat `execute()`.
2. **Accepter les références temporaires `temp:...` dans les schémas enfants** :
   * Les paramètres relationnels (`parent_id`, `version_id`, `predecessor_id`, `successor_id`, `dossier_id`, etc.) doivent être typés `string` et documenter qu'ils acceptent un UUID réel **ou** une référence temporaire (`"temp:dossier1"`, `"temp:tache1"`, …).
   * Lors de l'exécution séquentielle dans `useNemesIA.ts`, chaque `temp:...` est automatiquement substitué à la volée par le `realId` retourné par l'action précédente.
3. **Règle de découpage adaptatif côté IA** :
   * **Capacité en 1 tour** : lorsque toutes les données nécessaires sont connues (ou chaînées via `temp:...`), l'IA émet **tout le réseau d'actions d'un seul coup**.
   * **Découpage nécessaire** : lorsque l'action dépend d'identifiants existants inconnus à rechercher en base (ou d'un outil sans support `temp:...`), l'IA procède étape par étape (recherche / lecture d'abord, puis action ciblée).


