# FeedbackWidget — Commandes Personnalisées (Custom Commands)

Le FeedbackWidget permet de recevoir et d'exécuter des commandes à distance depuis le **Project Tracker**. Cela est très utile pour activer/désactiver des modes de débogage, forcer une maintenance, ou déclencher des actions spécifiques dans l'application cliente sans avoir à redéployer.

---

## 1. Définition d'une Commande

Une commande personnalisée implémente l'interface `CustomCommand` :

```typescript
export interface CustomCommand {
  name: string                 // Nom unique de la commande (ex: "maintenance_mode")
  description?: string         // Description affichée dans l'interface du tracker
  defaultValue?: boolean       // Valeur par défaut à la création
  isOneTime?: boolean          // Si true, se désactive automatiquement après exécution
  callback: (isActive: boolean) => void | Promise<void> // Fonction exécutée au changement d'état
}
```

---

## 2. Intégration dans l'Application Cliente

Passez la liste de vos commandes au composant via la prop `customCommands`. 

### Exemple d'implémentation (App Router)

Dans votre layout ou un composant wrapper (ex: `src/components/Providers.tsx`) :

```tsx
'use client'

import FeedbackWidget, { CustomCommand } from '@/components/FeedbackWidget'

export default function AppProviders({ children }: { children: React.ReactNode }) {
  
  const myCommands: CustomCommand[] = [
    {
      name: "Mode Maintenance",
      description: "Active ou désactive l'écran de maintenance pour tous les utilisateurs",
      defaultValue: false,
      isOneTime: false,
      callback: (isActive) => {
        if (isActive) {
          console.log("🛠️ Mode maintenance activé !");
          // Logique pour bloquer l'UI
        } else {
          console.log("✅ Mode maintenance désactivé.");
          // Logique pour libérer l'UI
        }
      }
    },
    {
      name: "Vider le Cache Local",
      description: "Vide le localStorage du client (exécuté une seule fois)",
      defaultValue: false,
      isOneTime: true, // Se désactivera automatiquement après exécution
      callback: async (isActive) => {
        if (isActive) {
          console.log("🧹 Nettoyage du localStorage...");
          localStorage.clear();
        }
      }
    }
  ]

  return (
    <>
      {children}
      <FeedbackWidget customCommands={myCommands} />
    </>
  )
}
```

---

## 3. Fonctionnement Technique

1. **Enregistrement automatique** : Au chargement du widget dans l'application cliente, celui-ci envoie (upsert) la liste des commandes définies localement dans la table `custom_commands` du Project Tracker.
2. **Synchronisation** : Toutes les 10 secondes (ou lors d'actions spécifiques), le widget vérifie l'état de ces commandes dans la base de données.
3. **Exécution des Callbacks** : Si le statut `is_active` d'une commande change ou est actif, la fonction `callback` associée est exécutée.
4. **Commandes à usage unique (`isOneTime`)** : Si la commande est marquée `isOneTime: true`, le widget réinitialise automatiquement son statut à `false` dans Supabase juste après avoir exécuté le callback.
