---
cssclasses:
  - hide-doc-metadata
MetaDataBase:
  domain: Intervention
  related_domains: []
  features: []
  doc_type: spec_tech
  doc_format: note
---

# Spécification Technique : Système de Prestataires et Partenaires

## 1. Vue d'Ensemble & Terminologie

Le système de sous-traitance permet d'associer **un ou plusieurs prestataires extérieurs (multi-prestations)** à un seul et même bon d'intervention sur site.

### Distinguer Prestataires et Partenaires
- **Base de données / Code** : Le terme technique est **`prestataire`** (table annuaire) et **`inter_presta`** (table de sous-traitance).
- **Interface Utilisateur (UX)** : Sur l'ensemble des écrans visibles par l'utilisateur, le terme métier et valorisant **"Partenaire"** (ex: *"Intervention Partenaire"*, *"Partenaire extérieur"*, *"Liste des partenaires sollicités"*) est exclusivement utilisé.

---

## 2. Cardinalité Multi-Prestations (1 à N)

Une intervention sur site (`interventions_sur_site`) n'est pas limitée à un seul partenaire :
- **Relation 1-à-N (One-to-Many)** : Une seule intervention peut comporter plusieurs enregistrements dans `inter_presta`.
- **Gestion Multi-Partenaires dans l'UI** :
  - L'opérateur peut cliquer sur **"Ajouter un partenaire"** pour confier différentes tâches (ex: Récupération de données à un sous-traitant A + Réparation carte mère à un sous-traitant B) sur le même appareil/bon d'intervention.
  - Chaque prestation possède son propre suivi, son propre statut, ses propres consignes et son propre historique d'édition.

---

## 3. Modèle de Données & Schéma Supabase

Le système s'articule autour de deux tables principales dans Supabase :

### A. Table `prestataire` (Annuaire des partenaires)
Contient la liste des prestataires enregistrés dans le système.
- `id` (UUID, PK) : Identifiant unique du partenaire.
- `nom` (TEXT) : Nom de l'entreprise ou du prestataire.
- `specialite` (TEXT, optionnel) : Domaine d'expertise (ex: Récupération de données, Micro-soudure).
- `created_at` (TIMESTAMPTZ) : Date de création.

### B. Table `inter_presta` (Liaison sous-traitance)
Contient chaque prestation déléguée pour un bon d'intervention donné (`interventions_sur_site`).
- `id` (UUID, PK) : Identifiant unique de la prestation sous-traitée.
- `intervention_sur_site_id` (UUID, FK) : Référence du bon d'intervention sur site.
- `prestataire_id` (UUID, FK) : Référence du partenaire assigné.
- `titre_intervention` (TEXT) : Intitulé résumé de la prestation sous-traitée.
- `motif` (TEXT) : Consignes particulières et explications rédigées par l'entreprise pour le partenaire.
- `session` (BOOLEAN) : Indicateur d'autorisation permettant au partenaire de consulter les accès matériels (sessions / mots de passe navigateurs).
- `date_depot_presta` (TIMESTAMPTZ) : Date de dépôt du matériel chez le partenaire.
- `date_recup_presta` (TIMESTAMPTZ) : Date de récupération prévue ou effective.
- `cout_prestation` (NUMERIC) : Coût financier facturé par le partenaire.
- `devis` (TEXT) : Statut ou référence du devis partenaire.
- `date_recup_estimee` (TIMESTAMPTZ) : Date estimée de fin de prestation renseignée par le partenaire.
- `status` (TEXT) : État d'avancement de la sous-traitance (ex: En cours, Terminé, Attente devis).

#### Champs de Traçabilité et Notifications ("Last Edit")
- `date_derniere_modif` (TIMESTAMPTZ) : Horodatage ISO de la dernière modification de la fiche prestation.
- `derniere_modif_by` (TEXT) : Acteur ayant effectué la dernière modification (ex: `"entreprise"` ou `"prestataire"`).
- `last_seen_by_other` (TIMESTAMPTZ) : Horodatage ISO au moment où **l'autre acteur** a ouvert ou consulté la fiche de sous-traitance.

---

## 4. Séparation des Droits d'Édition (Partie Entreprise vs Partie Prestataire)

L'interface garantit un cloisonnement strict des responsabilités de saisie. Chaque acteur ne peut modifier **que les champs qui lui sont réservés**.

```
┌────────────────────────────────────────────────────────────────────────┐
│                        FICHE SOUS-TRAITANCE                            │
├────────────────────────────────────────────────────────────────────────┤
│ 🟢 MODIFIABLE PAR L'ENTREPRISE (Lecture Seule pour le Prestataire)    │
│  • Choix du Partenaire (prestataire_id)                                │
│  • Titre de la prestation (titre_intervention)                         │
│  • Consignes / Motif (motif)                                           │
│  • Autorisation Mots de passe & Session (session: true/false)          │
│  • Date de dépôt chez le prestataire (date_depot_presta)               │
│  • Date de récupération souhaitée (date_recup_presta)                  │
├────────────────────────────────────────────────────────────────────────┤
│ 🔒 VERROUILLÉ EN LECTURE SEULE POUR L'ENTREPRISE                       │
│ 🟢 (Modifiable uniquement par le Prestataire)                           │
│  • Coût de la prestation (€ HT) (cout_prestation)                      │
│  • Statut de la prestation (status)                                    │
│  • Date de récupération estimée (date_recup_estimee)                   │
│  • Devis / Proposition financière (devis)                              │
└────────────────────────────────────────────────────────────────────────┘
```

### Mécanisme dans l'UI :
- Dans la modale d'intervention de l'entreprise, le bloc des informations partenaire est clairement identifié par une icône cadenas 🔒 et l'intitulé *"Informations renseignées par le prestataire"*.
- Les champs réservés au partenaire ont la propriété `readOnly`.
- Si un utilisateur de l'entreprise clique sur ces champs verrouillés, un toast d'information apparaît : *"Ces informations sont à modifier par le prestataire."*

---

## 5. Chargement et Sélection de la Liste des Prestataires

1. **Alimentation Dynamique** : Lors du chargement des vues (`src/app/page.tsx` et `src/app/interventions/page.tsx`), la liste complète des prestataires est lue via Supabase :
   ```typescript
   const { data: prestasData } = await supabase.from("prestataire").select("*");
   ```
2. **Affichage UI** : La liste est stockée en état local et alimente les menus déroulants (`<select>`) avec le nom des partenaires disponibles.

---

## 6. Workflow d'Assignation et de Gestion

### A. Onglet "Nouvelle Intervention" (`src/app/page.tsx`)
- Un accordéon dépliable intitulé **"Intervention Partenaire"** permet de déclarer une ou plusieurs prestations.
- Si 2 partenaires sont sollicités, la liste `partenairesList` contient 2 objets.
- À l'enregistrement du bon d'intervention, Supabase insère chaque prestation dans la table `inter_presta` avec :
  - `date_derniere_modif` = heure courante
  - `derniere_modif_by` = `"entreprise"`

### B. Modale d'Édition / Gestion d'Intervention (`src/app/interventions/page.tsx`)
- Permet de consulter l'ensemble des sous-traitances rattachées, d'en ajouter de nouvelles, ou d'éditer les champs réservés à l'entreprise.

---

## 7. Système de Notifications & "Last Edit" (Pastille Rouge)

Pour assurer le suivi des échanges entre l'entreprise et le prestataire extérieur sans rater de modification, un système binaire de notification avec **pastille rouge** est en place.

### Algorithme de Calcul de la Pastille Rouge
La fonction `hasUnreadPrestaNotification(presta, currentUser)` évalue si une pastille rouge doit être affichée :
1. **Auteur de la modification** : Si `derniere_modif_by` est égal à `currentUser` (ex: `"entreprise"`), l'utilisateur courant est l'auteur, donc **aucune notification**.
2. **Absence de lecture** : Si `last_seen_by_other` est `null`, la notification est **active**.
3. **Comparaison d'horodatage** : Si `date_derniere_modif` est supérieur ou égal à `last_seen_by_other`, la notification est **active**.

```typescript
const hasUnreadPrestaNotification = (presta?: InterPresta | null, currentUser = "entreprise") => {
  if (!presta || !presta.derniere_modif_by) return false;
  const isOtherAuthor = presta.derniere_modif_by.toLowerCase().trim() !== currentUser.toLowerCase().trim();
  if (!isOtherAuthor) return false;
  if (!presta.last_seen_by_other) return true;
  return new Date(presta.date_derniere_modif || 0).getTime() >= new Date(presta.last_seen_by_other).getTime();
};
```

### Acquittement Automatique (Mise à jour du `last_seen_by_other`)
- Lorsque l'autre acteur ouvre la modale ou la fiche d'intervention sous-traitée, une requête de mise à jour s'exécute automatiquement :
  ```typescript
  await supabase
    .from("inter_presta")
    .update({ last_seen_by_other: nowIso })
    .eq("id", existing.id);
  ```
- L'horodatage `last_seen_by_other` prend la valeur `nowIso`, ce qui éteint immédiatement la pastille rouge pour cet utilisateur.

---

## 8. Emplacements Visibles de la Mention "Partenaires" dans l'UI

1. **Page Nouvelle Intervention (`src/app/page.tsx`)** :
   - En-tête de section : *"Intervention Partenaire"*
   - Badge dynamique : *"X partenaire(s)"* lorsque des partenaires sont sélectionnés.
   - Boutons d'action : *"Ouvrir partenaires"* / *"Masquer partenaires"*, *"Ajouter un partenaire"*.
   - Libellés : *"Partenaire extérieur"*, *"Motif / Consignes pour le partenaire"*.
2. **Page Gestion des Interventions (`src/app/interventions/page.tsx`)** :
   - Section modale : *"SECTION PARTENAIRES DANS LA MODALE D'ÉDITION"*.
   - Badge de notification visuelle avec pastille rouge si des modifications sont non lues.
   - Information d'habilitation : *"Autoriser le prestataire à consulter les identifiants navigateur/session"*.
