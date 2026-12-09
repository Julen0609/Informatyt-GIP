# FeedbackWidget — Guide d'installation

Widget de contact intégrable dans n'importe quel projet Next.js. Permet à vos clients de signaler des problèmes, demander des améliorations ou de nouvelles fonctionnalités, directement depuis leur interface — les requêtes remontent automatiquement dans votre **Project Tracker**.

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
            ├── FeedbackWidget.tsx
            ├── FeedbackWidget.module.css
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
| Version du widget | `v0.9.0` |
| Compatibilité | Next.js (App Router & Pages Router) + Vite (React) |

---

## Comportement en cas d'erreur de config

Si une ou plusieurs variables d'environnement sont manquantes ou incorrectes, le widget **n'affiche rien** — il ne bloque pas le reste de l'application.

---

## 6. Commandes Personnalisées (Custom Commands)

Le widget supporte l'exécution de commandes à distance pilotées depuis le Project Tracker. Pour en savoir plus sur la configuration et l'usage de cette fonctionnalité, consultez le guide [CUSTOM_COMMANDS.md](file:///d:/Desktop/Projet/Saas/Internal/Project%20Tracker/ProjectTracker/src/components/FeedbackWidget/CUSTOM_COMMANDS.md).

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


