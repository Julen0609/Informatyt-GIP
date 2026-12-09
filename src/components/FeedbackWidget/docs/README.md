# Annuaire de Documentation Globale ADS (Agentic Driven Software)

Bienvenue dans l'annuaire central de documentation d'**ADS (Agentic Driven Software)** et de son agent autonome **NemesIA**.
Ce dossier embarqué rend le widget `FeedbackWidget` **100% autonome à l'export** : toute personne ou IA qui lit ce dossier dispose de toutes les instructions pour connecter, configurer et couvrir **100% des usages d'un logiciel cible**.

---

## Cartographie des Guides de Référence

1. **[Méthodologie de Couverture à 100% (Matrice en 5 Couches)](./Methodologie_Couverture_100_Pourcent.md)** *(À lire en priorité lors d'une nouvelle intégration)*
   * Matrice universelle en 5 couches : Navigation/Inspection, CRUD Exhaustif de toutes les entités, Processus/Chronomètres, Surface UI Dynamique (`useNemesIAPageForm`), Communication.
   * Audit de référence à 28 fonctions maîtresses (cf. `../trackerMasterFunctions.ts`).
2. **[Création des Fonctions Maîtresses (MCP Tools)](./Creation_Fonctions_Maitresses_MCP.md)**
   * Contrat technique (`name`, `description` avec exclusions négatives, JSON Schema compatible Gemini/OpenAI, `execute`).
   * Pattern de radiation visuelle (`nemesia-radiation`) et gestion des retours en boucle agentique.
3. **[Connexion & Intégration Logicielle](./Connexion_Et_Integration_Logiciel.md)**
   * Architecture Client-Serveur (Serveur ADS VPS <-> SDK `<FeedbackWidget />`).
   * Déclaration du widget, hook `useNemesIAPageForm`, gestion des variables d'environnement et court-circuitage de base de données (DB Bypass).
4. **[Architecture RAG & Embedding Vectoriel ADS](./Architecture_RAG_Embedding_ADS.md)**
   * Déport des règles métier dans `pgvector` (`ads_knowledge_documents`, `text-embedding-004`).
   * Modes d'exécution ADS (`classic` 2 passes par défaut, `agentic` multi-étapes, `one_pass` legacy), double seuil sémantique et Dynamic Tool Retrieval.

---

## Principes Directeurs d'ADS

1. **Zéro angle mort (100% d'accessibilité)** : Tout ce qu'un humain peut faire en cliquant dans l'interface doit pouvoir être ordonné à l'oral ou par message écrit avec la même précision.
2. **Économie de tokens & Vitesse** : Prompt système épuré à ~300 tokens, RAG contextuel à la volée, sélection dynamique des outils par cosinus.
3. **Visibilité & Confiance** : Chaque action logicielle s'accompagne d'une radiation visuelle instantanée (`nemesia-radiation` / `data-nemesia-field`) qui montre à l'utilisateur où et comment l'action a été réalisée.

