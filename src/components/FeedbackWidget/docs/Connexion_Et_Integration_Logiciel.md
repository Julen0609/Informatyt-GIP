# Connexion et Intégration de l'ADS à un Logiciel SaaS

## Overview
L'un des atouts majeurs d'ADS réside dans son architecture découplée et exportable : l'intelligence, la synthèse vocale, la facturation et la télémétrie sont centralisées sur le serveur ADS, tandis que le logiciel client n'a besoin que du dossier `FeedbackWidget` pour devenir immédiatement pilotable par l'IA en temps réel.

Ce document synthétise l'architecture client-serveur et la manière dont le widget se connecte au serveur ADS, au Project Tracker et aux bases de données de bypass.

---

## Architecture Client-Serveur

```
┌────────────────────────────────────────────────────────┐
│               1. Serveur Central ADS                   │
│   (Node.js / Fastify / TypeScript - VPS)               │
│   - Gestion des clés fournisseurs (Google, ElevenLabs) │
│   - Décompte de crédits & quotas (ads_client_credits)  │
│   - Télémétrie granulaire In/Out ($) (ads_credit_logs) │
│   - Moteur RAG & Embedding                             │
└───────────────────────────▲────────────────────────────┘
                            │ REST / SSE
┌───────────────────────────▼────────────────────────────┐
│               2. Logiciel Client Hôte                  │
│   (Next.js / React)                                    │
│   - Composant Widget (<FeedbackWidget />)              │
│   - Catalogue des Fonctions Maîtresses (masterFunctions)│
│   - Registre de formulaires actifs (useNemesIAPageForm)│
│   - Court-circuitage Base de Données (tracker_db_bypass)│
└────────────────────────────────────────────────────────┘
```

---

## Raccordement Complet d'un Nouveau Logiciel

Toutes les commandes et extraits de code prêts à copier-coller se trouvent dans `../README.md`. Voici la chaîne complète de raccordement à respecter :

### 1. Variables d'environnement (`.env.local`)
* `NEXT_PUBLIC_TRACKER_SUPABASE_URL` & `NEXT_PUBLIC_TRACKER_SUPABASE_ANON_KEY` : Connexion au Project Tracker (stockage tickets, versions, annonces, et configuration de bypass BDD).
* `NEXT_PUBLIC_TRACKER_CLIENT_EMAIL` & `NEXT_PUBLIC_TRACKER_CLIENT_PASSWORD` : Identifiants du compte client créé dans Project Tracker.
* `NEXT_PUBLIC_TRACKER_PROJECT_ID` : UUID du projet dans Project Tracker.
* `NEXT_PUBLIC_ADS_URL` *(optionnel si configuré dans Project Tracker)* : URL du serveur backend ADS.

### 2. Court-circuitage de Base de Données (`tracker_db_bypass`)
Pour permettre aux testeurs et au mode staging de basculer dynamiquement vers une base Supabase de test sans toucher à la production :
* Le widget écrit la configuration active dans `localStorage` (`tracker_db_bypass`) et dans le cookie `tracker_db_bypass` (pour SSR / Edge Middleware).
* Le client Supabase de votre application hôte (client & serveur/middleware) doit lire `tracker_db_bypass` avant d'utiliser les variables d'environnement par défaut (voir **Section 7 de `../README.md`**).

### 3. Déclaration du Widget et des Fonctions Maîtresses
Dans le layout racine (`app/layout.tsx`) ou un wrapper client global :
* Passer `masterFunctions={getAppMasterFunctions(router)}` et `softwareName="NomDeVotreLogiciel"`.
* **Attention** : Ne pas importer `trackerMasterFunctions.ts` (qui est spécifique au Project Tracker) dans un autre logiciel ; servez-vous en uniquement comme **modèle de référence** pour rédiger votre propre fichier `masterFunctions` couvrant 100% des actions de votre application.

### 4. Moteur de Formulaires Actifs (`useNemesIAPageForm`)
* Déclarer les formulaires de réglages, profils et éditions de pages avec `useNemesIAPageForm` et `data-nemesia-field="<id>"`.
* Cela permet à NemesIA de modifier n'importe quel champ ou switch visible à l'écran via `modifier_champs_page` avec scroll automatique et halo lumineux.

---

## Sécurité & Facturation

* **Isolation par Client** : Chaque appel requiert un `clientId` ou un `suiteToken` valide. Le solde de crédits est vérifié et déduit avant et après exécution.
* **Pas de fuite de clés API** : Les clés API Google Gemini, ElevenLabs, Cartesia ou OpenRouter restent cantonnées au serveur ADS VPS.

