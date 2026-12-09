# Architecture RAG & Embedding Vectoriel ADS

## Overview
L'architecture RAG (Retrieval-Augmented Generation) d'ADS résout le problème fondamental du passage à l'échelle des assistants IA : **comment piloter des dizaines de règles métier complexes et un vaste catalogue d'actions sans surcharger le prompt système de milliers de tokens statiques à chaque message**.

Ce document décrit le stockage vectoriel, l'extraction sémantique à deux seuils et le mécanisme de Dynamic Tool Retrieval gérés côté serveur ADS.

---

## Le Problème du Prompt Système Statique

Dans une implémentation naïve, toutes les connaissances d'un logiciel (règles de facturation, étapes de remontée de bugs, règles d'archivage, structures de formulaires) sont empilées dans le prompt système :
* **Coût prohibitif** : 3 000 à 10 000 tokens d'entrée facturés sur chaque appel utilisateur, même pour un simple « Bonjour » ou une navigation de page.
* **Dilution de l'attention** : Plus le contexte d'entrée est lourd, plus le LLM risque d'ignorer une consigne critique ou d'halluciner.
* **Latence dégradée** : Temps de calcul initial allongé de 500 ms à 2 secondes.

### Solution ADS : Le Core Prompt Épuré (~300 tokens)
Le prompt système statique ne contient que l'identité de l'agent, le ton et les directives d'orchestration fondamentales. **100% des règles métier applicatives sont déportées dans la base vectorielle**.

---

## Stockage Vectoriel & Modèle d'Embedding

### 1. La Table `ads_knowledge_documents`
* Stockée dans Supabase / PostgreSQL avec l'extension `pgvector`.
* Chaque fragment documentaire contient :
  * `title` : Titre explicite du fragment (ex: "Règles de Remontée de Feedback Agence").
  * `content` : Texte markdown synthétique de la règle métier.
  * `embedding` : Vecteur dense à 768 dimensions (produit par `text-embedding-004`).
  * `category` : Catégorie d'organisation (ex: `system_rules`, `pricing`, `faq`, `domain_workflows`).
  * `is_active` : Drapeau d'activation.

### 2. Fonction de Recherche Cosinus (`match_ads_knowledge_documents`)
Une fonction stockée PostgreSQL calcule la similarité cosinus (`1 - (embedding <=> query_embedding)`) et extrait les fragments les plus pertinents.

---

## Double Seuil de Recherche Sémantique

ADS adapte la largeur de son faisceau de recherche vectorielle en fonction du mode d'orchestration sélectionné :

| Paramètre | Mode Classique (`classic`, 2 passes) / `one_pass` | Mode Agentique (`agentic`) | Rationale |
| :--- | :---: | :---: | :--- |
| **Knowledge RAG (Seuil / Top-K)** | **0.60 / 4 docs** | **0.65 / 2 docs** | En 2 passes / direct, l'agent dispose d'un contexte documentaire plus large dès la Passe 1. En agentique, on évite de polluer sa réflexion. |
| **Tool RAG (Seuil / Top-K)** | **0.30 / 8 outils** *(Large)* | **0.45 / 5 outils** *(Strict + `chercher_outils`)* | En 2 passes, il faut un faisceau large pour avoir tous les outils nécessaires dès le 1er tir. En agentique, le faisceau initial est très sélectif (Top-5), mais l'IA dispose du méta-outil système **`chercher_outils(besoin)`** pour rappeler le RAG et charger dynamiquement les outils manquants au tour suivant. |

---

## Dynamic Tool Retrieval (Embedding des Fonctions)

Lorsque le catalogue des fonctions maîtresses du logiciel cible dépasse un seuil critique (> 15-20 fonctions) :
1. **Synchronisation automatique** : Dès que le logiciel client s'initialise avec `masterFunctions`, le widget synchronise automatiquement les définitions vers le serveur ADS (`/api/functions/register`).
2. **Indexation des fonctions** : Chaque signature JSON Schema et description de fonction est vectorisée dans `ads_function_embeddings`.
3. **Injection sélective** : Avant d'appeler le modèle LLM, la requête utilisateur enrichie du contexte conversationnel (`buildContextualRagQuery`) est comparée aux embeddings de fonctions pour n'injecter que les **5 à 8 fonctions maîtresses les plus pertinentes**.
4. **Gain mesuré** : Réduction drastique des tokens de définition d'outils et élimination des hallucinations croisées entre outils éloignés.

---

## Requête RAG Contextuelle (`buildContextualRagQuery`)

Lorsqu'un utilisateur répond brièvement à une proposition ou question de l'assistant (ex. Assistant : *« Souhaitez-vous que je vous ouvre sa fiche client ? »* → Utilisateur : *« Oui, je veux bien, s'il te plaît. »*), le dernier message seul ne contient aucun mot-clé métier.

`ADS/src/services/geminiService.ts` construit donc une requête vectorielle enrichie (`buildContextualRagQuery`) avant d'appeler `filterToolsByRelevance` (Tool RAG) et `searchKnowledge` (Knowledge RAG), ainsi que dans `continueVoiceWithToolResults` :
* **Message courant** (`userMessage`)
* **Dernier message de l'assistant** (jusqu'à 350 caractères)
* **Demande précédente de l'utilisateur** (si différente du message courant, jusqu'à 200 caractères)

Cela garantit que les confirmations courtes et les enchaînements multi-tours conservent le contexte sémantique nécessaire pour remonter les bons outils (`naviguer_page`, etc.) et la documentation associée.


