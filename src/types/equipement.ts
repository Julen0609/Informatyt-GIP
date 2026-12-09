export type EquipementEtat = "Fonctionnel" | "A tester" | "HS";

export interface EquipementClientInfo {
  id: string;
  nom: string | null;
  prenom: string | null;
  societe?: string | null;
  email?: string | null;
  telephones_client?: { numero: string }[];
}

export interface Equipement {
  id: string;
  type: string;
  nom: string;
  etat: EquipementEtat;
  client_id: string | null;
  date_equipement: string;
  notes: string | null;
  created_at?: string;
  updated_at?: string;
  clients?: EquipementClientInfo | null;
}

export const COMMON_EQUIPEMENT_TYPES = [
  "Processeur (CPU)",
  "Carte Graphique (GPU)",
  "Mémoire RAM",
  "Carte Mère",
  "Disque Dur / SSD",
  "Alimentation (PSU)",
  "Refroidissement / Ventirad",
  "Boîtier PC",
  "Écran / Moniteur",
  "Clavier / Souris",
  "Imprimante / Scanner",
  "Réseau / Switch / Routeur",
  "Onduleur",
  "Câble / Adaptateur",
  "Autre"
];

export const ETAT_CONFIG: Record<
  EquipementEtat,
  { label: string; bg: string; text: string; border: string; dot: string }
> = {
  Fonctionnel: {
    label: "Fonctionnel",
    bg: "bg-emerald-500/10",
    text: "text-emerald-400",
    border: "border-emerald-500/30",
    dot: "bg-emerald-400"
  },
  "A tester": {
    label: "À tester",
    bg: "bg-amber-500/10",
    text: "text-amber-400",
    border: "border-amber-500/30",
    dot: "bg-amber-400"
  },
  HS: {
    label: "HS",
    bg: "bg-red-500/10",
    text: "text-red-400",
    border: "border-red-500/30",
    dot: "bg-red-400"
  }
};
