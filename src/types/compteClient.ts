export type CompteClientType = "Google" | "Apple" | "Mail";

export interface CompteClient {
  id?: string;
  client_id?: string;
  type: CompteClientType;
  nom_boite?: string | null;
  email: string;
  password?: string | null;
  created_at?: string;
}

export const COMPTE_CLIENT_TYPE_OPTIONS = [
  { value: "Google", label: "Google", color: "#ea4335" },
  { value: "Apple", label: "Apple", color: "#a2aaad" },
  { value: "Mail", label: "Mail", color: "#3b82f6" },
];
