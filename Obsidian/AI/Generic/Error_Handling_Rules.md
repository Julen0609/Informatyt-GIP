# Règles d'Or : Gestion des Erreurs et Interdiction des Fallbacks Silencieux

## 1. INTERDICTION ABSOLUE DES FALLBACKS SILENCIEUX
- **JAMAIS de fallback silencieux** qui tente d'ignorer une erreur ou de bricoler une alternative cachée côté client lorsqu'une fonction SQL / RPC, une API ou une transaction échoue.
- **JAMAIS de `console.warn(...)` ou `console.error(...)` suivi d'une tentative de continuer en douce** en masquant l'erreur à l'utilisateur.
- Si une RPC ou une requête échoue :
  - **L'opération DOIT S'ARRÊTER IMMÉDIATEMENT**.
  - **La base de données NE DOIT PAS être altérée** par des opérations partielles ou non transactionnelles (ne jamais supprimer, réassigner à moitié ou dégrader les données).
  - **AUCUNE DONNÉE NE DOIT ÊTRE PERDUE**.

## 2. AFFICHAGE DIRECT ET EXPLICITE DES ERREURS
- Toute erreur DOIT être immédiatement et clairement visible pour l'utilisateur :
  - **Bannière d'erreur rouge explicite** dans la modale ou sur l'écran en cours.
  - **Modale d'erreur dédiée / pop-up bloquante** si nécessaire avec le message d'erreur précis (code erreur SQL, message d'exception).
  - Bouton pour fermer ou réessayer, mais **interdiction formelle** de faire comme si de rien n'était.

## 3. APPLICATION STRICTE AUX FUSIONS ET TRANSACTIONS
- Pour les fusions (clients, matériels, interventions) ou les suppressions :
  - Seule la fonction serveur / RPC validée doit s'exécuter.
  - En cas d'erreur de la RPC, l'erreur est levée immédiatement (`throw new Error(...)`), la modale reste ouverte en affichant l'erreur en rouge vif et aucune modification n'est enregistrée.
