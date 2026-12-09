# FeedbackWidget & ADS (NemesIA) — Guide Complet d'Intégration

Widget de contact, de court-circuitage de base de données et d'assistant IA autonome (**NemesIA / ADS**) intégrable dans n'importe quel projet Next.js.

---

## 🤖 Instructions pour l'Agent IA d'Intégration (Checklist Obligatoire)

> **Si l'utilisateur t'a demandé de lire ce `README.md` et de l'appliquer sur ce logiciel**, exécute **toutes** les étapes suivantes dans l'ordre :
>
> 1. **Lire l'Annuaire ADS** : Consulte [`./docs/README.md`](./docs/README.md) et les 4 guides de référence dans `./docs/` :
>    * [`./docs/Methodologie_Couverture_100_Pourcent.md`](./docs/Methodologie_Couverture_100_Pourcent.md) — **Matrice en 5 couches** pour couvrir **100%** des usages du logiciel (zéro angle mort).
>    * [`./docs/Creation_Fonctions_Maitresses_MCP.md`](./docs/Creation_Fonctions_Maitresses_MCP.md) — Contrat technique des Master Functions, exclusions négatives, schémas stricts et `nemesia-radiation`.
>    * [`./docs/Connexion_Et_Integration_Logiciel.md`](./docs/Connexion_Et_Integration_Logiciel.md) — Architecture Client-Serveur ADS, `useNemesIAPageForm` et sécurité.
>    * [`./docs/Architecture_RAG_Embedding_ADS.md`](./docs/Architecture_RAG_Embedding_ADS.md) — Fonctionnement du RAG vectoriel (`pgvector`) et Dynamic Tool Retrieval.
> 2. **Installer les dépendances & vérifier les fichiers** (Sections 1 & 2 ci-dessous).
> 3. **Configurer les variables d'environnement** dans `.env.local` (Section 3 : identifiants Project Tracker + `NEXT_PUBLIC_ADS_URL` si besoin).
> 4. **Brancher le Court-circuitage de Base de Données (`tracker_db_bypass`)** côté client **et** middleware SSR si l'application utilise Supabase (Section 7).
> 5. **Intégrer `<FeedbackWidget />`** dans le layout racine (Section 4) et connecter `useNemesIAPageForm` sur tous les formulaires et écrans de réglages (Section 8).
> 6. **OBLIGATOIRE — Auditer 100% de ce logiciel et créer ses Fonctions Maîtresses** :
>    * Scanne toutes les routes, tables de base de données, modales et actions utilisateur de ce logiciel.
>    * Applique la **Matrice en 5 Couches** ([`./docs/Methodologie_Couverture_100_Pourcent.md`](./docs/Methodologie_Couverture_100_Pourcent.md)).
>    * Crée un fichier dédié (ex: `src/lib/appMasterFunctions.ts`) implémentant **100% des actions possibles** dans ce logiciel (en t'inspirant de `trackerMasterFunctions.ts` qui est l'exemple de référence à 28 fonctions pour Project Tracker, **sans** l'importer tel quel).
>    * Passe `masterFunctions={getAppMasterFunctions(router)}` et `softwareName="<NomDuLogiciel>"` au `<FeedbackWidget />` (Section 9).

---

## Prérequis

- Projet **Next.js** (App Router ou Pages Router)
- Packages npm : `@supabase/supabase-js` et `lucide-react`

---

## 1. Copier le dossier

Copiez l'intégralité du dossier `FeedbackWidget/` dans votre projet :

```
votre-projet/
└── src/
    └── components/
        └── FeedbackWidget/       ← coller ici
            ├── README.md
            ├── docs/             ← Annuaire ADS & guides (100% couverture, MCP, RAG, Intégration)
            ├── FeedbackWidget.tsx
            ├── FeedbackWidget.module.css
            ├── useNemesIA.ts
            ├── nemesiaFormRegistry.ts
            ├── trackerMasterFunctions.ts  ← Exemple de référence (28 fonctions Project Tracker)
            ├── ImageUploader.tsx
            ├── ImageUploader.module.css
            ├── trackerSupabase.ts
            └── index.ts
```

---

## 2. Installer les dépendances

Si ces packages ne sont pas déjà dans votre projet :

```bash
npm install @supabase/supabase-js lucide-react
```

---

## 3. Variables d'environnement

Ajoutez les 5 variables suivantes dans le fichier `.env.local` de **votre projet** (pas du tracker) :

```env
# URL de la base de données du Project Tracker (toujours la même)
NEXT_PUBLIC_TRACKER_SUPABASE_URL=https://xxxxxxxxxxxx.supabase.co

# Clé anonyme de la base de données du Project Tracker (toujours la même)
NEXT_PUBLIC_TRACKER_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIs...

# Email du compte client créé depuis l'onglet "Clients" du tracker
NEXT_PUBLIC_TRACKER_CLIENT_EMAIL=client@example.com

# Mot de passe du compte client (copié depuis la fiche client)
NEXT_PUBLIC_TRACKER_CLIENT_PASSWORD=MotDePasseGenere123!

# ID du projet concerné (bouton 📋 sur la carte projet du dashboard)
NEXT_PUBLIC_TRACKER_PROJECT_ID=xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx

# (Optionnel — déjà hardcodé par défaut dans FeedbackWidget.tsx sur https://agenticdrivensoftware.contentmaker.to)
# Ne pas définir de placeholder fictif : ne renseigner que pour pointer vers un ADS local/custom.
# NEXT_PUBLIC_ADS_URL=https://agenticdrivensoftware.contentmaker.to
```

### Où trouver ces valeurs ?

| Variable | Où la trouver |
|---|---|
| `SUPABASE_URL` | Paramètres Supabase → Project Settings → API |
| `SUPABASE_ANON_KEY` | Paramètres Supabase → Project Settings → API |
| `CLIENT_EMAIL` | Project Tracker → Onglet Clients → fiche du client |
| `CLIENT_PASSWORD` | Project Tracker → Onglet Clients → bouton "Copier les identifiants" |
| `PROJECT_ID` | Project Tracker → Dashboard → bouton 📋 sur la carte du projet |

> ⚠️ Le compte client doit avoir été créé au préalable depuis l'onglet **Clients** du Project Tracker (bouton "Créer accès widget").

---

## 4. Intégrer dans le layout

Ajoutez le widget une seule fois dans votre layout racine, il s'affichera sur toutes les pages :

### App Router (`app/layout.tsx`)

```tsx
import FeedbackWidget from '@/components/FeedbackWidget'

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>
        {children}
        <FeedbackWidget />
      </body>
    </html>
  )
}
```

### Pages Router (`pages/_app.tsx`)

```tsx
import FeedbackWidget from '@/components/FeedbackWidget'
import type { AppProps } from 'next/app'

export default function App({ Component, pageProps }: AppProps) {
  return (
    <>
      <Component {...pageProps} />
      <FeedbackWidget />
    </>
  )
}
```

---

## 5. Résultat

Un bouton flottant apparaît en bas à droite de l'interface. En cliquant dessus, le client peut :

1. Renseigner un **titre** et une **description**
2. Choisir un **type** : Problème / Amélioration / Fonctionnalité
3. Envoyer la requête → elle apparaît instantanément dans la chronologie du projet sur le Project Tracker

---

## Versions

| Champ | Valeur |
|---|---|
| Version du widget | `v1.1.0` |
| Modes d'exécution ADS | `classic` (2 passes, défaut), `agentic` (multi-passes + `chercher_outils`), `one_pass` (legacy) |
| Compatibilité | Next.js (App Router & Pages Router) + Vite (React) |

> **Exigence clé pour les modes Classique (2 passes) & Agentique :**
> Les mêmes Master Functions alimentent les deux modes :
> - En **Classique (2 passes)**, s'il manque un identifiant ou qu'une étape préalable est requise, l'IA navigue/liste d'abord (via les **Getters `get_*` / `lister_*`**), puis en Passe 2 **guide l'utilisateur** avec les options ou candidats proches (sans mur bloquant ni faux succès), en mémorisant les résultats pour le message suivant.
> - En **Agentique**, elle enchaîne ces mêmes getters et actions de manière autonome jusqu'à complétion.
> Toute fonction résolvant une entité par nom **doit donc implémenter un moteur de recherche probabiliste** (multi-mots, normalisation, fuzzy/Levenshtein avec seuil de confiance) et ne renvoyer en `isValidationError` que les **3 à 5 candidats les plus proches**.

---

## Comportement en cas d'erreur de config

Si une ou plusieurs variables d'environnement sont manquantes ou incorrectes, le widget **n'affiche rien** — il ne bloque pas le reste de l'application.

---

## 6. Commandes Personnalisées (Custom Commands)

Le widget supporte l'exécution de commandes à distance pilotées depuis le Project Tracker. Pour en savoir plus sur la configuration et l'usage de cette fonctionnalité, consultez le guide [CUSTOM_COMMANDS.md](file:///d:/Desktop/Projet/Saas/Internal/Project%20Tracker/ProjectTracker/src/components/FeedbackWidget/CUSTOM_COMMANDS.md).

---

## 6 bis. Variables & Quotas Logiciels (`readonly` / `editable`) — v1.1.0+

Project Tracker permet de définir des **variables et quotas** par projet (ex. `max_users = 5`, `max_managers = 2`, `max_readers = null` pour illimité), immédiatement disponibles dès le chargement du site — **sans avoir besoin d'ouvrir le widget**.

### Modes d'accès
- **`readonly`** : Modifiable **uniquement depuis Project Tracker** (protégé côté client et côté PostgreSQL/RPC). Idéal pour les quotas contractuels (`max_users`, `max_managers`, `feature_enabled`, etc.).
- **`editable`** : Lisible et modifiable aussi par le logiciel cible via `updateProjectVariable(key, value)`.

> **Convention « Illimité »** : pour une variable numérique, `null` (ou `-1`) signifie *illimité*. Utilisez `isUnlimited(key)` dans le hook.

### Comment brancher dans votre logiciel

#### Option A : Hook React `useProjectVariables` (Recommandé)
```tsx
import { useProjectVariables } from '@/components/FeedbackWidget'

export function UserInviteButton({ currentUsersCount }: { currentUsersCount: number }) {
  const { getVariable, isUnlimited, updateVariable, loading } = useProjectVariables()

  const maxUsers = getVariable<number>('max_users', 5)
  const unlimitedUsers = isUnlimited('max_users')
  const quotaReached = !unlimitedUsers && maxUsers !== null && currentUsersCount >= maxUsers

  return (
    <button disabled={loading || quotaReached}>
      {quotaReached ? `Limite atteinte (${maxUsers} utilisateurs max)` : 'Inviter un utilisateur'}
    </button>
  )
}
```

#### Option B : Fonctions impératives (hors React / handlers / API client)
```ts
import {
  fetchProjectVariables,
  getProjectVariable,
  updateProjectVariable,
} from '@/components/FeedbackWidget'

// 1. Lire immédiatement depuis le cache (ou forcer un rafraîchissement async)
await fetchProjectVariables()
const maxManagers = getProjectVariable<number>('max_managers', 2)

// 2. Modifier une variable `editable` (lève une erreur si `readonly`)
await updateProjectVariable('last_sync_status', 'ok')
```

---

## 7. Court-circuitage de Base de Données (Database Bypass)

Le widget intègre un mécanisme de **court-circuitage automatique de la base de données** de votre application hôte.

### Principe & Utilité
Lorsqu'un projet passe en phase de test ou que des testeurs externes interviennent, vous pouvez souhaiter qu'ils interagissent avec une base de données isolée (staging, test sandbox, mock DB) plutôt que la base principale configurée dans le `.env` de votre application.

### Configuration côté Project Tracker
1. Référencez vos différentes bases de données Supabase dans la page `/supabase` (URL + clé anon).
2. Dans le panneau de modification du projet concerné, section **Court-circuitage Base de Données (Widget)**, configurez :
   - **Tout le temps** : redirige toujours l'application hôte vers cette base référencée.
   - **En mode tests** : redirige uniquement lorsque le widget est en mode testeur / phase de test.

### Comment brancher votre application hôte (Guide pas-à-pas pour développeur ou IA)

Le widget s'occupe de **tout le cycle de vie** :
- Détection automatique de l'environnement (Production Vercel vs Preview CLI/Git vs Localhost).
- Écriture automatique des identifiants de la base de test dans `localStorage` **ET** dans un cookie `tracker_db_bypass` (compatible avec le serveur et le middleware Next.js SSR).
- Nettoyage automatique en production pour ne jamais perturber la vraie base.
- Émission de l'événement DOM `tracker-db-bypass`.

Choisissez la configuration correspondant à votre architecture :

---

#### Option 1 : Application Client-Side / SPA (Vite, React classique, ou Next.js avec `@supabase/supabase-js`)

Ce pattern est universel pour toute application fonctionnant côté client (`@supabase/supabase-js`) :

```typescript
// src/lib/supabase.ts (ou supabaseClient.ts)
import { createClient, SupabaseClient } from '@supabase/supabase-js'

// 1. Récupération universelle des variables par défaut (.env native pour Next.js ET Vite)
const defaultUrl = 
  (typeof process !== 'undefined' && (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.VITE_SUPABASE_URL)) ||
  (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_SUPABASE_URL) ||
  ''

const defaultKey = 
  (typeof process !== 'undefined' && (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY)) ||
  (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_SUPABASE_ANON_KEY) ||
  ''

let cachedClient: SupabaseClient | null = null
let cachedUrl: string | null = null

export function getAppSupabaseClient(): SupabaseClient {
  let targetUrl = defaultUrl
  let targetKey = defaultKey

  // 2. Détection synchrone du court-circuitage dans le localStorage
  if (typeof window !== 'undefined') {
    const bypassRaw = localStorage.getItem('tracker_db_bypass')
    if (bypassRaw) {
      try {
        const bypass = JSON.parse(bypassRaw)
        if (bypass.isBypassed && bypass.supabaseUrl && bypass.supabaseAnonKey) {
          targetUrl = bypass.supabaseUrl
          targetKey = bypass.supabaseAnonKey
        }
      } catch (e) {
        console.error('Erreur lecture tracker_db_bypass:', e)
      }
    }
  }

  // 3. Cache mémoire : si déjà connecté sur la bonne base, retour immédiat en 0 ms
  if (cachedClient && cachedUrl === targetUrl) {
    return cachedClient
  }

  // 4. Initialisation ou changement de base de données
  cachedUrl = targetUrl
  cachedClient = createClient(targetUrl, targetKey)
  return cachedClient
}

// 5. Export singleton dynamique universel
export const supabase = new Proxy({} as SupabaseClient, {
  get(_target, prop) {
    const client = getAppSupabaseClient()
    const value = (client as any)[prop]
    return typeof value === 'function' ? value.bind(client) : value
  }
})

// 6. Invalidation du cache en direct lors d'une bascule de base sans rechargement
if (typeof window !== 'undefined') {
  window.addEventListener('tracker-db-bypass', () => {
    cachedClient = null
    cachedUrl = null
  })
}
```

---

#### Option 2 : Application Next.js SSR avec `@supabase/ssr` et `middleware.ts`

Si votre projet Next.js utilise le package `@supabase/ssr` (`createBrowserClient` / `createServerClient`) avec un middleware d'authentification serveur (`src/middleware.ts`), vous devez respecter **deux règles cruciales** :

##### A. Côté Navigateur : Désactiver le singleton interne (`src/lib/supabase.ts`)
Par défaut, `createBrowserClient` met en cache une instance singleton unique qui réutilise silencieusement les variables du `.env` d'origine. Vous devez lui passer `{ isSingleton: false }` :

```typescript
// src/lib/supabase.ts (Projets Next.js SSR avec @supabase/ssr)
import { createBrowserClient } from '@supabase/ssr'

let cachedClient: any = null
let cachedUrl: string | null = null

export function createClient() {
  let targetUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
  let targetKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

  // 1. Détection du bypass dans localStorage
  if (typeof window !== 'undefined') {
    const bypassRaw = localStorage.getItem('tracker_db_bypass')
    if (bypassRaw) {
      try {
        const bypass = JSON.parse(bypassRaw)
        if (bypass.isBypassed && bypass.supabaseUrl && bypass.supabaseAnonKey) {
          targetUrl = bypass.supabaseUrl
          targetKey = bypass.supabaseAnonKey
        }
      } catch (e) {}
    }
  }

  if (cachedClient && cachedUrl === targetUrl) {
    return cachedClient
  }

  cachedUrl = targetUrl
  // IMPORTANT: isSingleton: false empêche @supabase/ssr de bloquer sur l'ancienne base
  cachedClient = createBrowserClient(targetUrl, targetKey, {
    isSingleton: false
  })
  return cachedClient
}

export const supabase = new Proxy({} as any, {
  get(_target, prop) {
    const client = createClient()
    const value = client[prop]
    return typeof value === 'function' ? value.bind(client) : value
  }
})
```

##### B. Côté Serveur / Middleware : Lire le cookie `tracker_db_bypass` (`src/middleware.ts`)
Le middleware s'exécute côté serveur (Edge Runtime) et ne peut pas accéder à `localStorage`. Le widget synchronise automatiquement un cookie `tracker_db_bypass`. Votre middleware doit lire ce cookie pour connecter `createServerClient` sur la base de test :

```typescript
// src/middleware.ts
import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request: { headers: request.headers } })

  // 1. Base par défaut du .env
  let supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
  let supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

  // 2. Détection du cookie de bypass synchronisé par le widget
  const bypassCookie = request.cookies.get('tracker_db_bypass')?.value
  if (bypassCookie) {
    try {
      const bypass = JSON.parse(decodeURIComponent(bypassCookie))
      if (bypass.isBypassed && bypass.supabaseUrl && bypass.supabaseAnonKey) {
        supabaseUrl = bypass.supabaseUrl
        supabaseAnonKey = bypass.supabaseAnonKey
      }
    } catch (e) {}
  }

  // 3. Initialisation du client SSR serveur sur la bonne base
  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
        response = NextResponse.next({ request })
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
      },
    },
  })

  await supabase.auth.getUser()
  return response
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
}
```

### Forçage et Contrôles en Localhost
Sur `localhost`, vous disposez de deux contrôles pour ne jamais être coincé :
1. **Bouton d'urgence sur la mire de testeur** : Si la version est en phase de test mais que vous souhaitez coder sur votre base locale, un bouton *"Basculer en Mode Classique (.env native)"* est affiché directement sous le formulaire de connexion pour débloquer l'accès en 1 clic.
2. **Bandeau Développeur dans le widget** : Le bouton flottant du widget reste toujours disponible en `localhost`. Le panneau supérieur permet de :
   - Basculer instantanément entre **Mode Classique** (.env local) et **Mode Testeur** (base de test configurée).
   - Cliquer sur **"Recharger app"** pour synchroniser instantanément l'ensemble de l'application hôte.
   - Forcer la base locale `.env` même si une base de test est associée au projet.

### Gestion des Sessions Utilisateurs (Auth) entre bases
- **Coexistence automatique** : Supabase JS stocke les jetons d'authentification dans le `localStorage` sous une clé indexée par le projet : `sb-<project-ref>-auth-token`. Comme la base principale et la base de test ont des URLs distinctes, **vos deux sessions (dev et test) coexistent sans jamais s'écraser mutuellement**.
- **Comptes de test** : Chaque base ayant sa propre table `auth.users`, un utilisateur de dev n'existe pas d'office sur la base de test. Depuis le **Project Tracker** (page `/supabase`), vous disposez d'un outil **"Sessions Auth"** pour inspecter les sessions et créer des utilisateurs testeurs pré-validés en un clic.
- **Éditeur de Tables en direct** : Toujours sur `/supabase`, le bouton **"Éditeur Tables"** vous permet de parcourir les tables de la base de test, d'éditer des cellules ou d'insérer/supprimer des lignes pour alimenter vos scénarios de test.

---

## 8. Mode Testeur, Checklist & Contre-Requêtes

- **Formulaire simplifié (Mode Classique)** : Pour les utilisateurs finaux, le formulaire est affiché sur une seule page épurée (Titre, Description, Type, Images) sans accordéon ni étapes de reproduction.
- **Checklist Version (Mode Testeur)** : Les testeurs authentifiés peuvent consulter la liste des requêtes développées pour la version active, valider leur bon fonctionnement (ce qui les fait descendre en bas et crédite leur bilan), ou émettre une **contre-requête liée** si un échec est constaté.
- **Portail Testeur (`/testers`)** : Accès direct depuis le widget à l'espace personnel du testeur (bilan, projets en test exclusifs, modification d'avatar, ressources documentaires).

---

## 9. Assistant IA Opérationnel NemesIA (ADS) & Fonctions Métier

### Présentation
Le `FeedbackWidget` intègre nativement **NemesIA**, un assistant IA opérationnel complet (écrit + vocal avec transcription Whisper et voix IA ElevenLabs).
Contrairement à un simple chatbot passif, NemesIA est capable de **piloter votre application hôte** en langage naturel grâce aux **Master Functions** (création de données métier, navigation intelligente, automatisation d'actions).

### Ce que NemesIA intègre par défaut :
* **Remontée Agence automatique (`propose_feedback`)** : Détecte si l'utilisateur formule un bug ou propose une amélioration technique pour la transmettre directement aux développeurs sur le Project Tracker.
* **Auto-Migration & Synchronisation Serveur VPS** : Dès que votre application se connecte au serveur ADS, le VPS vérifie l'état de la base Supabase `ads_functions`, insère automatiquement vos fonctions métier déclarées, met à jour les schémas et purge d'éventuels prototypes obsolètes sans **aucun script SQL manuel**.

---

### Comment brancher vos propres fonctions métier (Master Functions)

Pour permettre à NemesIA d'exécuter des actions dans votre logiciel (créer un dossier, exporter des données, basculer un statut, naviguer...), passez vos fonctions via la prop `masterFunctions` et nommez votre logiciel avec `softwareName` :

#### Étape A : Définir vos fonctions métier (ex: `src/lib/mesFonctionsNemesIA.ts`)

```typescript
import { MasterFunctionDefinition } from '@/components/FeedbackWidget'

export function getAppMasterFunctions(router: any): MasterFunctionDefinition[] {
  return [
    {
      name: 'creer_dossier',
      description: "Crée un nouveau dossier client dans l'application avec un nom et une catégorie.",
      parameters: {
        type: 'object',
        properties: {
          nom: { 
            type: 'string', 
            description: 'Nom du dossier' 
          },
          categorie: { 
            type: 'string', 
            enum: ['pro', 'particulier'], 
            description: 'Catégorie du client' 
          },
        },
        required: ['nom'],
      },
      // Exécution de l'action dans le logiciel hôte
      execute: async (params, refMap) => {
        // 1. Logique métier applicative (API, base de données, state...)
        const nouveauDossier = await api.dossiers.creer({
          nom: params.nom,
          categorie: params.categorie || 'pro',
        })

        // 2. Retour standardisé
        return {
          realId: nouveauDossier.id, // Utilisé pour résoudre les créations dépendantes en cascade (temp:id)
          description: `Dossier "${params.nom}" créé avec succès`,
          highlight: () => router.push(`/dossiers/${nouveauDossier.id}`), // Téléporte l'utilisateur sur l'élément au clic sur "Voir >"
        }
      },
    },
    {
      name: 'naviguer_ecran',
      description: "Redirige l'utilisateur vers un écran précis de l'application (ex: '/dashboard', '/clients', '/settings').",
      parameters: {
        type: 'object',
        properties: {
          chemin: { type: 'string', description: 'URL cible' },
        },
        required: ['chemin'],
      },
      execute: async (params) => {
        router.push(params.chemin)
        return {
          description: `Navigation vers ${params.chemin}`,
        }
      },
    },
  ]
}
```

#### Étape B : Intégrer les fonctions au FeedbackWidget dans votre layout

```tsx
// src/app/layout.tsx ou Providers.tsx
'use client'

import { useRouter } from 'next/navigation'
import FeedbackWidget from '@/components/FeedbackWidget'
import { getAppMasterFunctions } from '@/lib/mesFonctionsNemesIA'

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const myFunctions = getAppMasterFunctions(router)

  return (
    <html lang="fr">
      <body>
        {children}
        <FeedbackWidget
          softwareName="MonSuperLogiciel"
          masterFunctions={myFunctions}
          customContext={{
            // Contexte dynamique visible par l'IA lors de ses décisions
            currentRole: 'admin',
          }}
        />
      </body>
    </html>
  )
}
```

---

### Fonctionnalités avancées du moteur NemesIA

#### 1. Bouton interactif « Voir > » (`highlight`)
Lorsqu'une fonction renvoie la propriété optionnelle `highlight: () => void`, NemesIA affiche dans la discussion une carte de confirmation interactive dotée d'un bouton **"Voir >"**.
En cliquant dessus, l'utilisateur est instantanément téléporté sur l'élément créé ou modifié (redirection fluide, ouverture d'un tiroir, scroll ou mise en surbrillance).

#### 2. Exécution en cascade (`refMap` & références `temp:id`)
Si un utilisateur formule une consigne combinée en une seule phrase :
> *"Crée un dossier Client ACME et ajoute une facture de 1200€ à l'intérieur"*
NemesIA planifie automatiquement 2 actions successives :
1. `creer_dossier` -> retourne `{ realId: "dossier-uuid-123" }`
2. `creer_facture` avec `dossier_id: "temp:creer_dossier_1"`
Le hook `useNemesIA` résout automatiquement `"temp:creer_dossier_1"` vers le vrai ID généré (`"dossier-uuid-123"`) avant d'exécuter la seconde fonction.

#### 3. Auto-Migration & Synchronisation Serveur VPS (Zéro configuration manuelle)
Lorsqu'un nouveau logiciel hôte se connecte au serveur ADS :
* Le serveur VPS inspecte automatiquement les fonctions déclarées sous `softwareName`.
* Si ces fonctions n'existent pas encore dans Supabase `ads_functions`, le VPS les insère directement avec leur schéma JSON complet et leur étiquette logicielle.
* Si le schéma ou la description d'une fonction évolue dans votre code, le VPS met à jour la base de données automatiquement.
* Dans l'interface d'administration `/ads` du Project Tracker, vos fonctions apparaissent immédiatement dans la grille **« Fonctionnalités & Outils Métier IA »** et peuvent être filtrées par votre nom de logiciel.

---

### 🏛️ Philosophie de Conception ADS : « Une Fonction ADS = Une Modale UI »

Pour qu'un autre logiciel ou développeur intègre efficacement l'ADS, il est essentiel de comprendre le modèle mental de NemesIA :

#### 1. Le Principe : Remplacer l'ouverture et la validation d'une Modale
Dans une application web classique, un utilisateur clique sur un bouton, ouvre une **modale (formulaire)**, renseigne des informations obligatoires et des options facultatives, puis clique sur « Valider ».
Une fonction ADS fait **exactement la même chose** par la voix ou l'écrit :
- Les paramètres de la fonction doivent reproduire l'ensemble des champs du formulaire de la modale.
- Le développeur ne doit pas se limiter à un ou deux arguments sommaires, mais exposer l'ensemble des options disponibles dans l'UI (ex: dates précises, liaisons avec des éléments enfants, cases à cocher, notes descriptives).

#### 2. Champs Obligatoires vs Champs Facultatifs

| Type de champ | Définition | Comportement attendu de l'IA |
| :--- | :--- | :--- |
| **Obligatoire** | Donnée sans laquelle l'action ne peut pas exister ou être valide (ex: identifiant, numéro de version SemVer, durée ou heures de début/fin d'une session de travail). | **Si l'info manque dans la consigne de l'utilisateur** et n'est pas évidente dans le contexte actif : l'IA **ne déclenche pas la fonction**. Elle pose une question de clarification conversationnelle pour demander le champ manquant (*« Pour enregistrer cette session de travail, pourriez-vous préciser les horaires ou la durée ? »*). |
| **Facultatif** | Options du formulaire (ex: cocher les tickets complétés durant la session, ajouter des notes, renseigner un montant optionnel). | **Si l'utilisateur mentionne ces options dans son message** (ex: *« dans laquelle tu complètes les requêtes actuelles en les marquant comme validées »*), l'IA a **l'obligation absolue** de les renseigner dans les arguments de la fonction. |

#### 3. Gestion des Erreurs : Erreur Métier (`isValidationError`) vs Autoréparation Technique (Autocorrect)

Le moteur ADS opère une distinction nette entre deux types d'anomalies :

* **Erreur de validation métier / Saisie incomplète (`isValidationError: true`)** :
  - Survient quand l'utilisateur demande explicitement de forcer une action sans donner les informations nécessaires (*« Crée quand même sans l'heure »*), ou si une contrainte logique est enfreinte (ex: date de fin antérieure à la date de début).
  - Dans votre code de fonction hôte, levez une erreur annotée :
    ```typescript
    const err = new Error("Pour valider une session, une heure de début et de fin est nécessaire.")
    ;(err as any).isValidationError = true
    throw err
    ```
  - **Résultat** : NemesIA intercepte ce drapeau et réexplique simplement la règle à l'utilisateur dans le chat. **Aucun système d'autoréparation (autocorrect) n'est déclenché, aucun ticket de bug agence n'est créé et aucun crédit d'erreur n'est débité.**

* **Autoréparation technique (Autocorrect)** :
  - Déclenchée **uniquement** lors d'une défaillance logicielle réelle (crash inattendu, contrainte SQL cassée, panne réseau, erreur serveur 500).
  - Dans ce cas précis, le système d'autoréparation analyse le crash, notifie l'équipe de développement et tente une correction technique guidée.

---

### 📝 Pilotage Intelligent des Formulaires et Écrans par l'IA

NemesIA dispose d'un **moteur de réflexion et de manipulation directe des formulaires de l'écran actif**.

L'utilisateur peut piloter n'importe quel formulaire visible en langage naturel sans avoir à coder une fonction ADS spécifique pour chaque champ :
> *« Renomme le nom d'affichage de l'IA en DIAgoat »*  
> *« Remplace l'application BDF par BDH dans la liste du hub »*  
> *« Passe le solde de crédits à 2500 et enregistre »*  
> *« Quels sont les champs que tu peux modifier sur cette page ? »*

---

#### 🌟 1. Mode par Défaut : L'Auto-Découverte Universelle (DOM Scanner — Zéro Code)

Dans 90% des cas, **vous n'avez absolument rien à coder**. Dès que le `FeedbackWidget` est monté dans votre layout :

1. **Scan automatique du DOM visible** :
   À chaque chargement d'écran ou changement de route, NemesIA scanne automatiquement tous les champs éditables de la page (`<input>`, `<textarea>`, `<select>`).
2. **Déduction intelligente des libellés** :
   Le nom de chaque champ est extrait automatiquement sans aucune configuration :
   - Par son `<label>` HTML associé (via `for="..."` ou balise `<label>` parente),
   - Par son attribut `aria-label`,
   - Par son `placeholder`,
   - Ou par le texte descriptif situé juste au-dessus.
3. **Modification native React** :
   Quand l'utilisateur demande une modification, NemesIA injecte la nouvelle valeur et émet les événements synthétiques React (`input`, `change`, `blur`), synchronisant immédiatement le state interne de votre composant.
4. **Sauvegarde automatique** :
   Si l'utilisateur demande d'enregistrer (*« et sauvegarde »*, *« enregistre les modifications »*), NemesIA repère automatiquement le bouton `[type="submit"]` ou le bouton contenant *« Enregistrer »* / *« Sauvegarder »* et clique dessus.
5. **Sécurité et exclusion** :
   Les champs de type `password`, `hidden`, `file` et les éléments internes du widget NemesIA sont automatiquement ignorés.

##### Attributs HTML d'assistance optionnels (HTML pur) :
Si vos champs n'ont pas de balise `<label>` explicite ou si vous souhaitez guider l'IA avec un nom sur-mesure, vous pouvez simplement ajouter ces attributs dans votre JSX :

* **`data-nemesia-label="Libellé Compréhensible"`** : Force le libellé que NemesIA utilisera pour identifier et lister ce champ.
* **`data-nemesia-field="mon_id"`** : Attribue un identifiant stable au champ pour le scroll automatique et le halo lumineux.
* **`data-nemesia-widget="true"`** : Permet d'exclure un conteneur entier du scanner.

---

#### 🛠️ 2. Mode Avancé : Le Registre Déclaratif (`useNemesIAPageForm`)

Pour les formulaires complexes nécessitant une logique métier sur-mesure, vous pouvez utiliser le hook `useNemesIAPageForm`.

##### Quand l'utiliser ?
* **Accordéons ou onglets fermés** : Lorsqu'un champ n'est pas encore présent dans le DOM et nécessite d'être déplié au préalable via `unfold()`.
* **Composants 100% sur mesure** : Sliders graphiques, palettes de couleurs ou sélecteurs personnalisés sans balise `<input>` native.
* **Sauvegarde asynchrone complexe** : Traitement avec validation spécifique, affichage d'un toast ou redirection après enregistrement.

##### Exemple d'implémentation :

```tsx
'use client'

import { useState, useRef } from 'react'
import { useNemesIAPageForm } from '@/components/FeedbackWidget/nemesiaFormRegistry'

export default function MonFormulairePage() {
  const [titre, setTitre] = useState('Mon application')
  const [isActif, setIsActif] = useState(false)
  const [accordeonOuvert, setAccordeonOuvert] = useState(false)
  const [champReplie, setChampReplie] = useState('Valeur A')

  // Synchronisation par Ref pour garantir une persistance sans faille lors du onSave immédiat
  const titreRef = useRef(titre)
  titreRef.current = titre

  const handleSave = async () => {
    // Appel API ou mutation base de données
    await api.sauvegarder({ titre: titreRef.current, isActif, champReplie })
  }

  useNemesIAPageForm({
    formId: 'mon_formulaire_principal',
    formTitle: 'Paramètres du Logiciel',
    fields: [
      {
        id: 'titre_app',
        label: "Titre de l'application",
        type: 'text',
        value: titre,
        onUpdate: (val) => {
          setTitre(String(val))
          titreRef.current = String(val)
        },
      },
      {
        id: 'statut_actif',
        label: 'Activer la synchronisation',
        type: 'boolean',
        value: isActif,
        onUpdate: (val) => setIsActif(Boolean(val)),
      },
      {
        id: 'element_replie',
        label: 'Option interne repliée',
        type: 'text',
        value: champReplie,
        // Callback appelé automatiquement par NemesIA si le champ est replié
        unfold: () => setAccordeonOuvert(true),
        onUpdate: (val) => setChampReplie(String(val)),
      },
    ],
    // Déclenché automatiquement par NemesIA après la modification
    onSave: handleSave,
  })

  return (
    <form onSubmit={(e) => { e.preventDefault(); handleSave() }}>
      {/* data-nemesia-field permet le scroll automatique et le halo lumineux */}
      <input
        type="text"
        data-nemesia-field="titre_app"
        value={titre}
        onChange={(e) => setTitre(e.target.value)}
      />

      <input
        type="checkbox"
        data-nemesia-field="statut_actif"
        checked={isActif}
        onChange={(e) => setIsActif(e.target.checked)}
      />

      {accordeonOuvert && (
        <input
          type="text"
          data-nemesia-field="element_replie"
          value={champReplie}
          onChange={(e) => setChampReplie(e.target.value)}
        />
      )}

      <button type="submit">Enregistrer</button>
    </form>
  )
}
```

##### Les 4 piliers du registre déclaratif :
1. **Matching par Valeur Courante (Tolérance au Langage Naturel)** :  
   L'utilisateur n'a pas besoin de connaître l'identifiant technique (`id`) ou le libellé exact. S'il dit : *« Remplace Valeur A par Valeur B »*, NemesIA repère que le champ contient actuellement `"Valeur A"`, cible immédiatement ce champ et applique la modification.
2. **Dépliage Automatique (`unfold`)** :  
   Si un champ est masqué dans un accordéon ou un onglet replié, renseignez le callback `unfold: () => setOpen(true)`. NemesIA l'exécutera avant d'appliquer la valeur pour que l'élément apparaisse à l'écran.
3. **Mise en Valeur Visuelle et Recentrage (`data-nemesia-field`)** :  
   En ajoutant l'attribut `data-nemesia-field="<id>"` :
   - La page défile automatiquement de manière fluide (`scrollIntoView`) jusqu'au champ ciblé.
   - Un halo lumineux violet/indigo pulse pendant 2,5 secondes sur le composant pour rassurer visuellement l'utilisateur.
   - Si l'utilisateur clique sur le bouton **« Voir > »** dans la carte d'action du chat, le halo se réactive instantanément.
4. **Sauvegarde Automatique Réactive (`onSave`)** :  
   Lorsque NemesIA modifie des champs, elle exécute automatiquement la méthode `onSave` du formulaire pour persister les changements en base de données sans intervention manuelle.

---

### 💳 9. Modèle Économique & Tarification des Crédits

L'utilisation de NemesIA consomme des crédits alloués à chaque client dans votre Project Tracker. Le calcul respecte fidèlement les coûts réels des fournisseurs d'IA :

#### 1. Tarification Asymétrique des Tokens LLM (In vs Out)
Les modèles de langage (Google Gemini, Anthropic Claude, OpenAI GPT) facturent les tokens d'entrée (prompts, historique, schéma d'outils) nettement moins cher que les tokens de sortie (réponses générées, appels d'outils). 

La consommation de crédits est donc calculée de façon asymétrique par tranche de 10 000 tokens :

$$\text{Crédits Déduits} = \left(\frac{\text{Tokens In}}{10\,000} \times \text{Tarif In}\right) + \left(\frac{\text{Tokens Out}}{10\,000} \times \text{Tarif Out}\right)$$

* **Tokens In (Entrée)** : Contexte de l'application, historique de conversation, instructions système et requêtes utilisateur (tarification très économique, ex: `0.25` à `0.5` crédit / 10k).
* **Tokens Out (Sortie)** : Réponses rédigées par l'assistant et arguments des fonctions exécutées (ex: `1.0` à `2.0` crédits / 10k).

#### 2. Voix et Audio (STT & TTS ElevenLabs)
* **Reconnaissance Vocale (STT - ElevenLabs Scribe v2)** : Facturée strictement à la durée audio par tranche de 10 minutes (ex: `1.0` crédit / 10 min).
* **Synthèse Vocale (TTS - ElevenLabs v4 Turbo / Multilingual v2)** : Facturée strictement au nombre de caractères prononcés par tranche de 1 000 caractères (ex: `1.0` crédit / 1 000 car.).

---

### ⚙️ 10. Modes d'Exécution de l'IA (Classic vs Agentic)

Chaque client peut être configuré selon deux modes d'exécution distincts depuis l'onglet ADS du Project Tracker :

* **Mode Classique (`classic`)** :  
  Exécution en passe unique (*one-shot*). Rapide, ultra-économe en tokens et crédits. Parfait pour les questions d'assistance, les navigations simples et les modifications directes de formulaires.
* **Mode Agentique (`agentic`)** :  
  Boucle ReAct multi-passes autonome avec auto-réflexion, chaînage d'outils successifs et requêtes exploratoires. Idéal pour les tâches complexes nécessitant plusieurs étapes de vérification. Toutes les passes intermédiaires sont regroupées et comptabilisées comme une seule interaction unifiée dans le journal client.

---

### 🛡️ 11. Garde-fou MCP, Catégorisation Automatique & Confirmation Utilisateur

Chaque fonction maîtresse déclarée via `masterFunctions` est automatiquement référencée par le serveur ADS lors des requêtes chat/vocales, rangée par **logiciel** (`softwareName`) puis par **catégorie** (champ optionnel `group?: string` sur `MasterFunctionDefinition`, ou classement automatique selon le préfixe/domaine si `group` est omis).

Dans **Project Tracker → `/ads`**, vous disposez d'une vue dédiée (*liste des projets → slide vers les catégories dépliantes*) pour configurer les permissions d'exécution en masse ou par fonction :
* **`Jamais`** : outil masqué au modèle et bloqué.
* **`Sur confirmation`** : demande une validation **Accepter / Refuser** à l'utilisateur avant exécution (inline dans le chatbot, ou via une notification flottante *« Le chatbot a besoin de votre confirmation »* en mode vocal lorsque le chatbot est fermé).
* **`Contrôle total`** : exécution autonome immédiate.

Par défaut (avant toute surcharge manuelle), les fonctions de lecture/navigation (`get_*`, `lister_*`, `chercher_*`, `naviguer_*`, `afficher_*`, etc.) sont en **`Contrôle total`**, et toutes les fonctions de création, modification ou suppression sont en **`Sur confirmation`**.

#### Afficheur de validation personnalisé (`formatConfirmation`)
Pour les actions sensibles manipulant des identifiants techniques (UUID, `folder_id`, `task_id`, etc.), il est fortement recommandé de définir une fonction `formatConfirmation(parameters, refMap)` sur votre `MasterFunctionDefinition`. Exécutée localement sur le logiciel hôte avant d'afficher la carte de confirmation, elle permet de résoudre les UUIDs depuis votre store (Zustand/Redux/Supabase) vers un libellé lisible par l'utilisateur :

```typescript
{
  name: 'supprimer_dossier',
  description: 'Supprime un dossier WBS par son identifiant.',
  parameters: {
    type: 'object',
    properties: {
      folder_id: { type: 'string', description: 'UUID du dossier à supprimer' },
    },
    required: ['folder_id'],
  },
  formatConfirmation: (params) => {
    const folder = useGanttStore.getState().tasks.find((t) => t.id === params.folder_id)
    const childCount = useGanttStore.getState().tasks.filter((t) => t.parentId === params.folder_id).length
    return {
      title: folder ? `Suppression du dossier "${folder.name}"` : `Suppression du dossier (${params.folder_id})`,
      subtitle: folder ? `${childCount} tâche(s) contenue(s)` : undefined,
      details: folder ? [{ label: 'Dossier', value: folder.name }] : undefined,
    }
  },
  execute: async (params) => { /* ... */ },
}
```
Si `formatConfirmation` n'est pas fourni, le widget utilise automatiquement le résumé généré par ADS accompagné des paramètres reçus.





