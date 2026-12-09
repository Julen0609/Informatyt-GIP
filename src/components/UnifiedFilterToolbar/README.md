# 🎛️ UnifiedFilterToolbar — Composant Universel de Filtrage & Fenêtre Temporelle

Composant React autonome, modulaire et hautement exportable conçu pour centraliser la sélection de fenêtres temporelles, la recherche plein texte, les filtres déroulants, les boutons d'état (state machines) et la pagination dans vos applications SaaS.

---

## 🚀 Pourquoi ce composant ?

Dans de nombreuses applications (tableaux d'interventions, tableaux de bord de statistiques, CRM, reporting financier), on retrouve toujours le même besoin :
1. Définir une **fenêtre temporelle** (en 1 clic, par mois/année ou avec un calendrier précis).
2. Filtrer des données via des **menus déroulants** et une **barre de recherche**.
3. Basculer entre des **états exclusifs** (ex: En cours / Terminées / Toutes) sans utiliser de simples cases à cocher.
4. Gérer la **pagination** (100, 200, 300...).

`UnifiedFilterToolbar` réunit tous ces besoins dans un conteneur entièrement modulaire : **chaque module peut être activé ou désactivé indépendamment**. Le layout s'adapte automatiquement (centrage, masquage des blocs vides, redimensionnement dynamique de la barre de recherche).

---

## 📦 Exportation vers un autre projet

Le dossier `UnifiedFilterToolbar/` est **100 % autonome** (aucun contrôle natif du navigateur, tous les menus et calendriers sont des composants React stylisés) :
```text
src/components/UnifiedFilterToolbar/
├── UnifiedFilterToolbar.tsx       # Composant conteneur principal
├── CustomSelect.tsx               # Menu déroulant popover stylisé (zéro select natif)
├── CustomDateRangePicker.tsx      # Calendrier interactif en 2 clics (autonome)
├── index.ts                       # Export propre des composants et types
└── README.md                      # Cette documentation
```

### 1. Copier le dossier
Copiez simplement l'intégralité du dossier `UnifiedFilterToolbar/` dans le dossier `components/` de votre nouvelle application (ex: `src/components/UnifiedFilterToolbar/`).

### 2. Dépendances requises
Le composant ne dépend que de deux bibliothèques standards :
- **React** (`react`, `react-dom`)
- **Lucide React** (`lucide-react`) pour les icônes vectorielles :
  ```bash
  npm install lucide-react
  ```
- **Tailwind CSS** (ou vos variables CSS) : le composant utilise les classes utilitaires standards avec la palette sombre (`bg-[#0d1117]`, `bg-[#161b22]`, `border-[#30363d]`, etc.).

---

## 🧩 Architecture & Disposition des Modules

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ [Reset défaut] ↺ (Optionnel)         [Fast Presets] | [Mois ▾] [Année ▾] | [Calendrier 2 clics] │
│ (Si Reset désactivé -> le bloc date se centre automatiquement sur la ligne)            │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ [Menus déroulants ▾]       [ 🔍 Barre de recherche (70-80% si isolée) ]      [State Machines]  │
│                                                                        AFFICHER : [100|200|300]│
│ (Si aucun élément de cette ligne n'est activé -> la ligne inférieure disparaît)        │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

### Règle de centrage automatique (Ligne 1)
- Si le bouton **Reset défaut** est activé, il se place à gauche et le bloc temporel s'aligne à droite (`ml-auto`).
- Si le bouton **Reset défaut** est désactivé ou absent, le bloc temporel **se centre automatiquement** (`justify-center`) pour offrir un rendu visuel équilibré.

### Règle d'effacement automatique (Ligne 2)
- Si la recherche, les menus déroulants, les state machines et la pagination sont désactivés (comme sur une page d'analytics épurée), **la ligne 2 est totalement masquée** (aucun espace vide résiduel).

### Règle de largeur dynamique de la recherche
- Si les menus déroulants et les state machines sont absents, la barre de recherche s'élargit pour occuper **70 à 80 % de la largeur disponible** (`max-w-[75%]`), sans s'étaler à 100 % de façon disproportionnée.

---

## 📖 Référence des Props (`UnifiedFilterToolbarProps`)

| Prop | Type | Description |
| :--- | :--- | :--- |
| `className` | `string` | Classes CSS additionnelles pour le conteneur racine. |
| `defaultReset` | `object` | `{ enabled?: boolean; label?: string; sectionTitle?: string; onReset: () => void }` — Bouton de réinitialisation. |
| `fastSelector` | `object` | `{ enabled?: boolean; activePreset?: string; presets: FastSelectorPreset[]; onSelect: (id) => void }` — Boutons 1-clic. |
| `monthlySelector` | `object` | `{ enabled?: boolean; month: string; year: number; monthsList?: []; yearsList?: []; onChange: (m, y) => void }` — Dropdowns Mois & Année. |
| `preciseSelector` | `object` | `{ enabled?: boolean; startDate: string; endDate: string; onChange: (start, end) => void }` — Calendrier interactif 2-clics. |
| `dropdowns` | `object` | `{ enabled?: boolean; items: DropdownFilterItem[] }` — Menus déroulants (gauche). |
| `searchBar` | `object` | `{ enabled?: boolean; value: string; placeholder?: string; onChange: (val) => void; onSearch?: (val) => void }` — Barre de recherche centrale. |
| `stateMachines` | `object` | `{ enabled?: boolean; items: StateMachineItem[] }` — Boutons segmentés (droite, min. 2 états). |
| `pagination` | `object` | `{ enabled?: boolean; pageSize: number; options: number[]; onChange: (size) => void; label?: string }` — Boutons de pagination (bas droite). |

---

## 💻 Exemples de Code

### Exemple 1 : Mode Minimal Centré (Idéal Dashboard / Statistiques)
Active uniquement les 3 modules de dates (Fast Selector, Sélecteur de mois/année et Calendrier précis). Le reset et la ligne inférieure étant absents, la barre temporelle se centre automatiquement :

```tsx
import React, { useState } from "react";
import UnifiedFilterToolbar from "@/components/UnifiedFilterToolbar";

export function StatsFilterBar() {
  const [activePreset, setActivePreset] = useState<string | null>("this-month");
  const [selectedMonth, setSelectedMonth] = useState("9"); // Octobre (0-indexed)
  const [selectedYear, setSelectedYear] = useState(2026);
  const [dateFrom, setDateFrom] = useState("2026-10-01");
  const [dateTo, setDateTo] = useState("2026-10-31");

  return (
    <UnifiedFilterToolbar
      fastSelector={{
        activePreset: activePreset,
        presets: [
          { id: "today", label: "Aujourd'hui" },
          { id: "this-week", label: "Cette semaine" },
          { id: "this-month", label: "Ce mois" },
          { id: "this-year", label: "Cette année" }
        ],
        onSelect: (presetId) => {
          setActivePreset(presetId);
          // Mettre à jour les dates selon le preset...
        }
      }}
      monthlySelector={{
        month: selectedMonth,
        year: selectedYear,
        onChange: (m, y) => {
          setSelectedMonth(m);
          setSelectedYear(y);
          // Calculer le 1er et dernier jour du mois...
        }
      }}
      preciseSelector={{
        startDate: dateFrom,
        endDate: dateTo,
        onChange: (start, end) => {
          setDateFrom(start);
          setDateTo(end);
          setActivePreset(null);
        }
      }}
    />
  );
}
```

---

### Exemple 2 : Mode Complet (Idéal Tableaux de Données / Interventions)
Active le Reset défaut, les contrôles temporels, les menus déroulants avec icônes, la barre de recherche avec touche Entrée, 3 State Machines (statut, paiement, type) et la pagination :

```tsx
import React, { useState } from "react";
import { Store, Wrench } from "lucide-react";
import UnifiedFilterToolbar from "@/components/UnifiedFilterToolbar";

export function InterventionsFilterBar() {
  const [activePreset, setActivePreset] = useState<string | null>("month");
  const [month, setMonth] = useState("9");
  const [year, setYear] = useState(2026);
  const [dateFrom, setDateFrom] = useState("2026-10-01");
  const [dateTo, setDateTo] = useState("2026-10-31");

  const [vendeur, setVendeur] = useState("");
  const [beneficiaire, setBeneficiaire] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [payment, setPayment] = useState("all");
  const [pageSize, setPageSize] = useState(100);

  return (
    <UnifiedFilterToolbar
      defaultReset={{
        sectionTitle: "FILTRES DE RECHERCHE",
        label: "Reset défaut",
        onReset: () => {
          setVendeur("");
          setBeneficiaire("");
          setSearch("");
          setStatus("all");
          setPayment("all");
          setActivePreset("month");
        }
      }}
      fastSelector={{
        activePreset: activePreset,
        presets: [
          { id: "last_month", label: "Mois dernier" },
          { id: "week", label: "Cette semaine" },
          { id: "month", label: "Ce mois" },
          { id: "next_month", label: "Mois suivant" },
          { id: "year", label: "Cette année" }
        ],
        onSelect: (id) => setActivePreset(id)
      }}
      monthlySelector={{
        month: month,
        year: year,
        onChange: (m, y) => {
          setMonth(m);
          setYear(y);
        }
      }}
      preciseSelector={{
        startDate: dateFrom,
        endDate: dateTo,
        onChange: (start, end) => {
          setDateFrom(start);
          setDateTo(end);
        }
      }}
      dropdowns={{
        items: [
          {
            id: "vendeur",
            value: vendeur,
            placeholder: "Tous les vendeurs",
            icon: <Store className="w-4 h-4" />,
            iconBgClass: "bg-purple-950/60",
            iconBorderClass: "border-purple-800/60",
            iconColorClass: "text-purple-400",
            options: [
              { value: "tech-1", label: "Christophe" },
              { value: "tech-2", label: "Thomas" }
            ],
            onChange: setVendeur
          },
          {
            id: "beneficiaire",
            value: beneficiaire,
            placeholder: "Tous les bénéficiaires",
            icon: <Wrench className="w-4 h-4" />,
            iconBgClass: "bg-blue-950/60",
            iconBorderClass: "border-blue-800/60",
            iconColorClass: "text-blue-400",
            options: [
              { value: "tech-1", label: "Christophe" },
              { value: "tech-2", label: "Thomas" }
            ],
            onChange: setBeneficiaire
          }
        ]
      }}
      searchBar={{
        value: search,
        placeholder: "Rechercher client, tél, n° facture... (Entrée pour valider)",
        onChange: setSearch,
        onSearch: (val) => console.log("Lancer la recherche :", val)
      }}
      stateMachines={{
        items: [
          {
            id: "status",
            value: status,
            options: [
              { value: "pending", label: "En cours", colorClass: "bg-amber-600" },
              { value: "completed", label: "Terminées", colorClass: "bg-emerald-600" },
              { value: "all", label: "Toutes", colorClass: "bg-blue-600" }
            ],
            onChange: setStatus
          },
          {
            id: "payment",
            value: payment,
            options: [
              { value: "unpaid", label: "En attente", colorClass: "bg-amber-600" },
              { value: "paid", label: "Payés", colorClass: "bg-emerald-600" },
              { value: "all", label: "Tous", colorClass: "bg-blue-600" }
            ],
            onChange: setPayment
          }
        ]
      }}
      pagination={{
        pageSize: pageSize,
        options: [100, 200, 300],
        onChange: setPageSize
      }}
    />
  );
}
```

---

## 🎨 Personnalisation Graphique & Thème

- **Thème sombre par défaut** : Conçu pour s'intégrer harmonieusement avec les fonds sombres (`#0d1117`, `#161b22`) et bordures fines (`#30363d`).
- **Couleurs d'accentuation** :
  - `colorClass` sur les presets (`fastSelector`) et options de boutons (`stateMachines`) pour spécifier vos couleurs Tailwind (`bg-blue-600`, `bg-emerald-600`, `bg-purple-600`, etc.).
  - `iconBgClass`, `iconBorderClass` et `iconColorClass` sur chaque dropdown pour personnaliser individuellement les badges d'icônes.
- **Accessibilité & UX** :
  - Déclencheur clair avec boutons d'effacement rapide `(×)`.
  - Pas de boîtes de dialogue natives ni de contrôles natifs du navigateur.
  - Retour visuel immédiat lors des sélections interactives.
