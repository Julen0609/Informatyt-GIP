# Règles d'Interface & Composants UI

## 1. Interdiction Absolue des Boîtes de Dialogue et Contrôles Natifs
- **JAMAIS de `window.alert()`, `window.confirm()`, `window.prompt()` ou de composants natifs du navigateur.**
- **JAMAIS de sélecteur de date natif (`<input type="date">`).** Toujours utiliser le composant interne personnalisé `CustomDatePicker` avec thème sombre et sélecteur de date/heure intégré.
- Toute action destructive ou critique (suppression, confirmation, avertissement) **DOIT IMPÉRATIVEMENT** utiliser nos propres composants React modaux stylisés (`ConfirmDeleteModal`, modales custom sombres avec glassmorphism, boutons d'action clairs, icônes Lucide).

## 2. Effet Visuel de Duplication (Rayonnement Orange)
- Lors de la duplication d'un élément (produit catalogue, service, matériel, client, etc.) :
  - L'élément dupliqué doit rayonner d'une **lueur orange vive** (`border-amber-500 ring-4 ring-amber-500/60 shadow-[0_0_35px_rgba(245,158,11,0.75)] animate-pulse`).
  - Un badge visuel d'indication (`✨ Dupliqué`) doit être affiché.
  - Le rayonnement s'éteint dès que l'utilisateur survole l'élément (`onMouseEnter`).

## 3. Cohérence du Design System
- Thème sombre profond (`bg-[#0d1117]`, `bg-[#161b22]`, bordures `border-[#30363d]`).
- Arrondis modernes (`rounded-2xl`, `rounded-3xl` pour les modales).
- Animations fluides d'apparition (`animate-in fade-in zoom-in-95`).
- Toasts et retours utilisateur intégrés et non intrusifs.

## 4. STRICTEMENT AUCUN FALLBACK SILENCIEUX
- **INTERDICTION FORMELLE** d'utiliser des fallbacks silencieux (`console.warn`, dégradations partielles en douce) lorsqu'une RPC, une requête ou une opération critique échoue.
- L'erreur doit stopper net l'action, ne laisser aucune donnée corrompue ou supprimée, et **s'afficher immédiatement de façon explicite et visible** à l'utilisateur (bannière rouge vive d'erreur ou pop-up modale d'erreur bloquante).

