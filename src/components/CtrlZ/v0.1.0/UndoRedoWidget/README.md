# Module Undo/Redo (CTRL+Z / CTRL+Y) — Guide d'intégration

Ce module générique et autonome permet d'intégrer rapidement un système robuste d'annulation (Undo) et de rétablissement (Redo) par raccourcis clavier (`Ctrl+Z`, `Ctrl+Y`, `Ctrl+Shift+Z`) et/ou via une interface visuelle flottante.

---

## 💡 Comprendre les 2 modes d'annulation

Avant d'intégrer le module, déterminez de quel type d'annulation votre logiciel a besoin :

### 1. Mode Local (Snapshotting) — Idéal pour les Modales, Formulaires et Éditeurs
* **Principe :** On enregistre une copie complète de l'état mémoire (un "snapshot") à chaque modification.
* **Annulation :** On remplace l'état actuel par le snapshot précédent.
* **Avantage :** Ultra simple, 100% automatique, aucun besoin de fonctions inverses.
* **Usage type :** Un formulaire de contact complexe, un éditeur de texte en ligne, une modale de création d'entité.

### 2. Mode Transactionnel (Command Pattern) — Obligatoire pour la Base de Données et API
* **Principe :** Chaque action utilisateur déclenche une transaction en base de données. On enregistre un objet "Commande" contenant l'action et sa stricte action inverse (ex: l'inverse de "Ajouter 10€" est "Soustraire 10€").
* **Annulation :** Le gestionnaire dépile la dernière commande et exécute son action inverse.
* **Avantage :** Évite de sauvegarder l'intégralité d'une base de données distante, idéal pour le travail collaboratif ou les actions persistées.
* **Usage type :** Déplacement de cartes dans un Kanban, suppression d'un élément d'une liste persistée, mise à jour d'un statut en base de données.

---

## 📁 Structure du dossier à copier

Copiez le dossier `UndoRedoWidget/` dans le répertoire des composants de votre projet :
```
votre-projet/
└── src/
    └── components/
        └── UndoRedoWidget/
            ├── useHistory.ts             # Hook d'état local (Snapshotting)
            ├── HistoryShortcuts.tsx      # Intercepteur de touches clavier global
            ├── HistoryFloatingButtons.tsx # Barre d'outils visuelle premium (flottante)
            ├── HistoryFloatingButtons.module.css # Styles CSS de l'UI
            ├── index.ts                  # Point d'entrée d'exportation
            └── README.md                 # Ce document guide
```

**Prérequis npm :**
Si vous utilisez la barre d'outils flottante visuelle, installez `lucide-react` pour les icônes :
```bash
npm install lucide-react
```

---

## 🛠️ Guide d'intégration : Mode Local (Snapshotting)

Ce mode s'intègre en 2 minutes sur n'importe quel état React.

### Exemple de code :
```tsx
import React, { useState } from 'react';
import { useHistory, HistoryShortcuts, HistoryFloatingButtons } from '@/components/UndoRedoWidget';

export default function FormulaireClient() {
  // 1. Définir votre état initial
  const [formData, setFormData] = useState({ nom: '', prenom: '', email: '' });

  // 2. Initialiser le hook d'historique
  const { undo, redo, canUndo, canRedo, pushState } = useHistory(formData, setFormData);

  const handleChange = (field: string, value: string) => {
    const nextState = { ...formData, [field]: value };
    
    // 3. Enregistrer l'état actuel dans l'historique (avec un debounce automatique pour la frappe clavier)
    pushState(nextState, false); // false = applique un délai (debounce) de 500ms avant de valider le snapshot
    setFormData(nextState);
  };

  return (
    <div style={{ padding: '20px' }}>
      {/* 4. Activer les raccourcis CTRL+Z / CTRL+Y (désactivés automatiquement quand l'utilisateur écrit dans un input) */}
      <HistoryShortcuts undo={undo} redo={redo} />

      <form>
        <input 
          type="text" 
          value={formData.nom} 
          onChange={(e) => handleChange('nom', e.target.value)} 
          placeholder="Nom" 
        />
        <input 
          type="text" 
          value={formData.prenom} 
          onChange={(e) => handleChange('prenom', e.target.value)} 
          placeholder="Prénom" 
        />
      </form>

      {/* 5. Optionnel : Afficher les boutons flottants en bas d'écran */}
      <HistoryFloatingButtons 
        undo={undo} 
        redo={redo} 
        canUndo={canUndo} 
        canRedo={canRedo} 
      />
    </div>
  );
}
```

---

## 🛠️ Guide d'intégration : Mode Transactionnel (Command Pattern)

Pour annuler des écritures en base de données, vous devez créer un orchestrateur global (comme une classe `HistoryManager`).

### Étape 1 : Définir l'interface d'une Commande
Créez un fichier `src/lib/history.ts` dans votre projet :
```typescript
export interface Command {
  execute(): Promise<void>;
  undo(): Promise<void>;
  label: string; // Nom convivial pour l'affichage (ex: "Déplacement de carte")
}
```

### Étape 2 : Créer le gestionnaire d'historique global
```typescript
import toast from 'react-hot-toast'; // Optionnel pour les retours utilisateur
import { Command } from './history';

class HistoryManager {
  private undoStack: Command[] = [];
  private redoStack: Command[] = [];
  private listeners: (() => void)[] = [];

  subscribe(listener: () => void) {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
    };
  }

  private notify() {
    this.listeners.forEach(l => l());
  }

  async execute(command: Command) {
    try {
      await command.execute();
      this.undoStack.push(command);
      if (this.undoStack.length > 50) this.undoStack.shift();
      this.redoStack = []; // Réinitialise le Redo
      this.notify();
    } catch (err) {
      console.error(err);
      toast.error(`Échec de l'action : ${command.label}`);
    }
  }

  async undo() {
    const command = this.undoStack.pop();
    if (!command) return;
    try {
      await command.undo();
      this.redoStack.push(command);
      toast.success(`Annulé : ${command.label}`);
      this.notify();
    } catch (err) {
      this.undoStack.push(command); // Remet en pile en cas d'erreur
      toast.error(`Erreur d'annulation : ${command.label}`);
      this.notify();
    }
  }

  async redo() {
    const command = this.redoStack.pop();
    if (!command) return;
    try {
      await command.execute();
      this.undoStack.push(command);
      toast.success(`Rétabli : ${command.label}`);
      this.notify();
    } catch (err) {
      this.redoStack.push(command);
      toast.error(`Erreur de rétablissement : ${command.label}`);
      this.notify();
    }
  }

  canUndo() { return this.undoStack.length > 0; }
  canRedo() { return this.redoStack.length > 0; }
}

export const dbHistoryManager = new HistoryManager();
```

### Étape 3 : Créer une commande personnalisée (Exemple d'update DB)
```typescript
import { Command } from './history';
import { supabase } from './supabase'; // Votre client API/DB

export class UpdateProjectTitleCommand implements Command {
  label = "Renommer le projet";

  constructor(
    private projectId: string,
    private oldTitle: string,
    private newTitle: string,
    private onCompleted: () => void // Callback pour rafraîchir l'UI
  ) {}

  // Appliquer le changement
  async execute() {
    const { error } = await supabase.from('projects').update({ title: this.newTitle }).eq('id', this.projectId);
    if (error) throw error;
    this.onCompleted();
  }

  // Action inverse (Annuler)
  async undo() {
    const { error } = await supabase.from('projects').update({ title: this.oldTitle }).eq('id', this.projectId);
    if (error) throw error;
    this.onCompleted();
  }
}
```

---

## 🤖 Prompt d'instruction pour IA (Copier-Coller)

Si vous travaillez avec un agent IA pour intégrer le système d'annulation sur votre propre logiciel, copiez-collez ce prompt d'instruction :

> **Prompt d'intégration pour l'IA :**
> "Je souhaite implémenter un système d'annulation (CTRL+Z/CTRL+Y) dans mon application. J'ai déjà un module d'annulation réutilisable situé dans `src/components/UndoRedoWidget/`.
> 
> Voici les fichiers clés du module à disposition :
> - Un hook `useHistory.ts` pour sauvegarder des snapshots d'états locaux (idéal pour les formulaires).
> - Un composant `HistoryShortcuts.tsx` pour intercepter les CTRL+Z et CTRL+Y clavier.
> - Un widget flottant `HistoryFloatingButtons.tsx` pour l'interface utilisateur.
> 
> Travail à réaliser :
> 1. Analyse mes composants et pages actuels pour identifier où l'état local (formulaires/modales) et les écritures base de données (mouvements, éditions) sont déclenchés.
> 2. Propose un plan pour brancher le hook d'état local sur mes formulaires existants.
> 3. S'il y a des écritures DB, aide-moi à mettre en place le `Command Pattern` (création d'un manager d'historique et des classes de commandes avec leurs fonctions `execute()` et `undo()` inverses) pour annuler proprement les mutations SQL/API."
