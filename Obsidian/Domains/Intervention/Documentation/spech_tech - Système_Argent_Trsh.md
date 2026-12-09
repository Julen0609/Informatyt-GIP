---
cssclasses:
  - hide-doc-metadata
MetaDataBase:
  domain: Analytics
  related_domains:
    - Tickets
    - UI
    - Team
  features:
    - Trsh Mode
    - Secret Dashboard
    - Split Revenue Tracking
  doc_type: spec_tech
  doc_format: note
---

# Spécification Technique - Système Trsh (Comptabilité Parallèle & Graphiques Masqués)

## 1. Vue d'ensemble & Concept

Le système **Trsh** (ou *Trash*) est une fonctionnalité de comptabilité cloisonnée intégrée à GIC IFT. Il permet de marquer certains packs d'heures / tickets d'intervention comme appartenant à la catégorie "Trsh".

### Objectifs Principaux
1. **Traçabilité & Repérage des Tickets** : Pouvoir marquer n'importe quel ticket avec le flag `is_trsh` pour conserver un classement précis en base de données.
2. **Totalisé par défaut (Vue Unifiée)** : Dans le tableau de bord standard, toutes les données (Normal + Trsh) sont **fusionnées** au sein d'une seule et même métrique unifiée (`ca_total` / `revenue`). Rien n'est masqué du total financier global.
3. **Ventilation Cachée (Secret Dashboard)** : Offrir un mode discret (activé par double-clic) qui **décompose et décompile** cette donnée unifiée pour révéler séparément la part **CA Normal** et la part **CA Trsh**, avec des cartes dédiées et des graphiques comparatifs/empilés.


---

## 2. Déclaration et Attribution sur un Ticket (Front-end)

Un ticket peut être identifié comme "Trsh" au moment de sa vente/création ou lors d'une modification ultérieure.

### A. Création d'un Ticket
- **Composant UI** : [MainFormDialog.tsx](file:///d:/Desktop/Projet/Saas/IFT%20GIC/IFT%20GIC/src/components/clients/MainFormDialog.tsx)
- **Logique** : La modale d'ajout d'intervention/ticket contient un commutateur discret (`Switch`) "Ticket Trsh" piloté par l'état `ticketIsTrsh` dans le hook [useTickets.ts](file:///d:/Desktop/Projet/Saas/IFT%20GIC/IFT%20GIC/src/hooks/useTickets.ts).
- **Payload** : À la soumission, la valeur booléenne est envoyée à Supabase sous le champ `is_trsh`.

### B. Édition d'un Ticket Existant
- **Composant UI** : [TicketList.tsx](file:///d:/Desktop/Projet/Saas/IFT%20GIC/IFT%20GIC/src/components/clients/TicketList.tsx)
- **Logique** : La modale d'édition d'un ticket individuel permet de basculer l'état via l'option `editTicketIsTrsh`.
- **Indicateur Visuel** : Dans l'historique des tickets d'un client, un badge ambre "Trsh" signale les tickets ayant `is_trsh = true`.

---

## 3. Stockage en Base de Données & Moteur PL/pgSQL (Back-end Supabase)

L'isolation comptable s'appuie sur une structure en base de données et un pipeline de consolidation en temps réel.

### A. Structure des Tables
1. **Table `public.tickets`** :
   - Colonne `is_trsh BOOLEAN DEFAULT false` (définie dans la migration `supabase/migration_add_ticket_trsh.sql`).
2. **Tables Agrégées L2 (`dashboard_client_stats` & `dashboard_entreprise_stats`)** :
   - Ajout des colonnes de ventilation `ca_normal NUMERIC(10,2)` et `ca_trsh NUMERIC(10,2)` (définies dans la migration `supabase/migration_add_stats_ca_trsh_columns.sql`).

### B. Moteur de Calcul FIFO & Consolidation
Les procédures stockées Supabase gèrent la répartition comptable automatique :
1. **`recalculate_fifo_for_client(UUID)`** :
   - Lors d'une transaction sur un ticket, reconstruit le journal chronologique FIFO du client.
   - Injecte la répartition du chiffre d'affaires généré par date :
     - `ca_normal` : Somme des prix des tickets où `is_trsh IS NOT TRUE`.
     - `ca_trsh` : Somme des prix des tickets où `is_trsh IS TRUE`.
2. **`consolidate_entreprise_stats()`** :
   - Agrège les deltas quotidiens de tous les clients pour construire la série temporelle globale de l'entreprise avec totalisation séparée de `ca_normal` et `ca_trsh`.
3. **Agrégats Techniciens (`migration_rename_magic.sql` & `migration_technicien_revenue.sql`)** :
   - Les vues quotidiennes techniciens ventilent le chiffre d'affaires et la rémunération générée en colonnes distinctes (`magic_ca_normal_jour`, `magic_ca_trsh_jour`, `magic_revenu_tech_normal_jour`, `magic_revenu_tech_trsh_jour`).

---

## 4. Extraction des Données (Hooks React)

Le front-end extrait et structure les données selon la granularité sélectionnée :

1. **[useStats.ts](file:///d:/Desktop/Projet/Saas/IFT%20GIC/IFT%20GIC/src/hooks/useStats.ts)** :
   - Récupère les données pré-calculées depuis Supabase.
   - Calcule le total général du Chiffre d'Affaires Trsh (`totalTrshRevenue`).
   - Groupement par intervalle (Jour, Semaine, Mois, Trimestre, Année) en isolant pour chaque période `caNormal`, `caTrsh`, `cumulativeNormalRevenue` et `cumulativeTrshRevenue`.
2. **[useTeam.ts](file:///d:/Desktop/Projet/Saas/IFT%20GIC/IFT%20GIC/src/hooks/useTeam.ts)** :
   - Récupère les statistiques d'activité par technicien et compile `ca_trsh` et `revenu_trsh`.

---

## 5. Système de Graphique Caché (Secret Dashboard)

Le masquage et l'affichage des graphiques Trsh sont contrôlés par l'état global UI `secretDashboardOpen`.

### A. Déclencheur Secret (UI Trigger)
- **Composant** : [DashboardFilters.tsx](file:///d:/Desktop/Projet/Saas/IFT%20GIC/IFT%20GIC/src/components/dashboard/DashboardFilters.tsx)
- **Mécanisme** : Un écouteur d'évènement `onDoubleClick` est placé sur l'élément `<h1>` de l'en-tête ("Tableau de bord").
- **Effet** : Un double-clic sur le titre bascule le booléen `secretDashboardOpen` (true <-> false).

### B. Affichage en Mode Standard (`secretDashboardOpen === false`)
- **Vue Unifiée Globale** : Le tableau de bord affiche les métriques globales **fusionnées** (`globalStats.revenue` / `ca_total` = `ca_normal` + `ca_trsh`).
- Les revenus Trsh font partie intégrante du total général affiché sur les cartes KPI et graphiques standards (aucune donnée n'est soustraite du total).

### C. Affichage en Mode Secret (`secretDashboardOpen === true`)
- **Ventilation des Métriques (Décomposition)** :
  - **Carte CA Normal** (Indigo) : Affiche la part stricte des tickets standards (`caNormal`).
  - **Carte CA Trsh** (Ambre) : Affiche la part isolée des tickets Trsh (`caTrsh`).
  - **Carte CA Cumulé** : Affiche la somme totale cumulée.
  - **Jauge de Répartition** : Barre visuelle indiquant la proportion exacte (ex: 85% Normal / 15% Trsh).
- **Graphiques Décomposés (`Recharts`)** :
  - **Vue Globale ([page.tsx](file:///d:/Desktop/Projet/Saas/IFT%20GIC/IFT%20GIC/src/app/page.tsx))** : Deux séries/aires distinctes (Indigo pour le CA Normal et Ambre pour le CA Trsh).
  - **Vue Techniciens ([TechCharts.tsx](file:///d:/Desktop/Projet/Saas/IFT%20GIC/IFT%20GIC/src/components/team/TechCharts.tsx))** : Diagrammes en barres empilées décomposant pour chaque technicien la part Normal vs Trsh.


---

## 6. Fichiers & Composants Clés

| Composant / Fichier | Rôle dans le système Trsh |
| :--- | :--- |
| `supabase/migration_add_ticket_trsh.sql` | Migration SQL ajoutant `is_trsh` à la table `tickets`. |
| `supabase/migration_add_stats_ca_trsh_columns.sql` | Moteur PL/pgSQL de consolidation et calcul des deltas `ca_normal` vs `ca_trsh`. |
| `src/hooks/useTickets.ts` | Hook de gestion de l'état `ticketIsTrsh` lors des opérations de ticket. |
| `src/components/clients/MainFormDialog.tsx` | Switch UI "Ticket Trsh" à la création d'intervention/ticket. |
| `src/components/clients/TicketList.tsx` | Switch UI et badge "Trsh" sur l'historique des tickets. |
| `src/components/dashboard/DashboardFilters.tsx` | Contient le déclencheur secret `onDoubleClick` sur le titre `<h1>`. |
| `src/hooks/useStats.ts` & `src/hooks/useTeam.ts` | Extraction et agrégation des séries de données Trsh pour le dashboard. |
| `src/app/page.tsx` | Gestion du state `secretDashboardOpen`, affichage des cartes KPI secrètes et graphiques généraux. |
| `src/components/team/TechCharts.tsx` | Graphiques en barres empilées pour les performances techniciens (Normal vs Trsh). |
