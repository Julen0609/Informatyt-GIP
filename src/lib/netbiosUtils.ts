export interface MaterielTypeOption {
  code: string;
  label: string;
  marque?: string;
  modele?: string;
  description?: string;
}

export const MATERIEL_TYPES: MaterielTypeOption[] = [
  { code: "PC", label: "PC", marque: "", modele: "", description: "PC Windows" },
  { code: "LAP", label: "LAP", marque: "", modele: "", description: "Laptop" },
  { code: "DESK", label: "DESK", marque: "", modele: "", description: "Desktop" },
  { code: "MBA", label: "MBA", marque: "Apple", modele: "Macbook Air" },
  { code: "MBP", label: "MBP", marque: "Apple", modele: "Macbook Pro" },
  { code: "IMAC", label: "IMAC", marque: "Apple", modele: "iMac" },
  { code: "IPH", label: "IPH", marque: "Apple", modele: "Iphone" },
  { code: "IPA", label: "IPA", marque: "Apple", modele: "Ipad" },
  { code: "AND", label: "AND", marque: "", modele: "", description: "Android" }
];

/**
 * Nettoie et valide une chaîne pour respecter le format de référence/Netbios :
 * - Uniquement lettres A-Z, chiffres 0-9 et tiret '-'
 * - Pas d'espaces
 * - En majuscules
 * - Pas de restriction arbitraire de longueur
 */
export function sanitizeNetbios(value: string): string {
  if (!value) return "";
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // suppression des accents
    .toUpperCase()
    .replace(/\s+/g, "") // pas d'espaces
    .replace(/[^A-Z0-9-]/g, ""); // uniquement A-Z, 0-9 et '-'
}

/**
 * Extrait la base client pour la référence selon la nomenclature :
 * - Nom de famille - première lettre du prénom (ex: GIACOMONI-J)
 * - Si raison sociale seule : nom de la société nettoyé (ex: INFORMATYT)
 * - Si nom seul : nom de famille (ex: GIACOMONI)
 * - Fallback si vide : "CLIENT"
 */
export function extractClientBase(client: {
  nom?: string | null;
  prenom?: string | null;
  societe?: string | null;
  clientName?: string | null;
}): string {
  let nom = (client.nom || "").trim();
  let prenom = (client.prenom || "").trim();
  const societe = (client.societe || "").trim();

  // Si ni nom ni prénom, essayer de parser clientName ou utiliser societe
  if (!nom && !prenom) {
    if (client.clientName && client.clientName.trim()) {
      let cn = client.clientName.trim();
      if (cn.includes("(") && cn.includes(")")) {
        const match = cn.match(/^(.*?)\s*\((.*?)\)$/);
        if (match && match[2].trim()) {
          cn = match[2].trim();
        }
      }
      const parts = cn.split(/\s+/).filter(Boolean);
      if (parts.length >= 2) {
        nom = parts[0];
        prenom = parts.slice(1).join(" ");
      } else if (parts.length === 1) {
        nom = parts[0];
      }
    } else if (societe) {
      const cleanSociete = societe
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, "");
      return cleanSociete || "CLIENT";
    }
  }

  const cleanNom = nom
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");

  const cleanPrenom = prenom
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");

  if (cleanNom && cleanPrenom) {
    return `${cleanNom}-${cleanPrenom.charAt(0)}`;
  }
  if (cleanNom) {
    return cleanNom;
  }
  if (cleanPrenom) {
    return cleanPrenom;
  }
  if (societe) {
    const cleanSociete = societe
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "");
    if (cleanSociete) return cleanSociete;
  }

  return "CLIENT";
}

// Alias de rétrocompatibilité
export const extractClientLastName = extractClientBase;

/**
 * Détecte si une marque est Apple
 */
export function isAppleBrand(marque?: string | null): boolean {
  if (!marque) return false;
  const m = marque.trim().toLowerCase();
  return m === "apple" || m.startsWith("apple");
}

/**
 * Calcule le prochain numéro de matériel d'un client (démarre à 1 -> "01", "02", etc.)
 * en scannant les références / Netbios existants du client.
 */
export function getNextDeviceNumber(existingRefs: (string | null | undefined)[]): number {
  let maxNum = 0;

  for (const ref of existingRefs) {
    if (!ref) continue;
    // Cherche un nombre en fin de référence, ex: GIACOMONI-J-AND01, GIACOMONI-01, PC-02
    const match = ref.trim().match(/(\d+)$/);
    if (match) {
      const num = parseInt(match[1], 10);
      if (!isNaN(num) && num > maxNum) {
        maxNum = num;
      }
    }
  }

  return maxNum + 1; // Au minimum 1 si aucune référence existante (ou si max était 0)
}

/**
 * Génère le Netbios complet selon le standard {NOMFAMILLE}-{PRENOM_INITIALE}-{TYPEMAT}{NUM}
 * (ou {SOCIETE}-{TYPEMAT}{NUM}) sans restriction arbitraire de longueur.
 */
export function generateNetbios(
  client: {
    nom?: string | null;
    prenom?: string | null;
    societe?: string | null;
    clientName?: string | null;
  },
  existingRefs: (string | null | undefined)[] = [],
  typeCode: string = "PC"
): string {
  const nextNum = getNextDeviceNumber(existingRefs);
  const numStr = nextNum.toString().padStart(2, "0"); // "01", "02", ...
  const typeStr = (typeCode || "PC").toUpperCase();
  const suffix = `-${typeStr}${numStr}`; // ex: "-LAP01"

  const baseName = extractClientBase(client);

  return sanitizeNetbios(`${baseName}${suffix}`);
}

/**
 * Vérifie si une référence respecte la nomenclature standard du système :
 * {BASE}-{TYPE}{NUM}
 * - BASE : lettres majuscules, chiffres et tirets (ex: GIACOMONI-J, GIACOMONI, DUPONT)
 * - TYPE : un parmi PC, LAP, DESK, MBA, MBP, IMAC, IPH, IPA, AND
 * - NUM : au moins 2 chiffres (01, 02, etc.)
 */
export function isStandardNetbios(ref?: string | null): boolean {
  if (!ref) return false;
  const clean = ref.trim().toUpperCase();
  return /^[A-Z0-9]+(?:-[A-Z0-9]+)*-(PC|LAP|DESK|MBA|MBP|IMAC|IPH|IPA|AND)\d+$/.test(clean);
}

/**
 * Extrait le type standard (PC, LAP, DESK, MBA, MBP, IMAC, IPH, IPA, AND) d'un Netbios standard.
 * Retourne null si la référence ne respecte pas la nomenclature.
 */
export function getStandardNetbiosType(ref?: string | null): string | null {
  if (!ref) return null;
  const clean = ref.trim().toUpperCase();
  const match = clean.match(/-(PC|LAP|DESK|MBA|MBP|IMAC|IPH|IPA|AND)\d+$/);
  return match ? match[1] : null;
}

/**
 * Met à jour le type d'un Netbios existant sans altérer le nom du client ni son numéro de matériel.
 * Ex: "GIACOMONI-J-PC01" + "MBA" -> "GIACOMONI-J-MBA01"
 * Si le Netbios actuel n'est pas standard, recrée une référence standard avec le clientFallback.
 */
export function changeNetbiosType(
  currentNetbios: string,
  newType: string,
  clientFallback?: {
    nom?: string | null;
    prenom?: string | null;
    societe?: string | null;
    clientName?: string | null;
  }
): string {
  const targetType = (newType || "PC").toUpperCase().replace(/-+$/, "");
  const sanitized = sanitizeNetbios(currentNetbios);

  // 1. Extraire ou déterminer le numéro de l'appareil (ex: 01, 02)
  let numStr = "01";
  const numMatch = sanitized.match(/(\d+)$/);
  if (numMatch) {
    const parsed = parseInt(numMatch[1], 10);
    numStr = (parsed > 0 ? parsed : 1).toString().padStart(2, "0");
  }

  // 2. Déterminer la base du client
  let base = "";
  // Priorité absolue au clientFallback si disponible (nom, prénom, société) pour garantir {NOM}-{INITIALE}
  if (clientFallback && (clientFallback.nom || clientFallback.prenom || clientFallback.societe || (clientFallback.clientName && clientFallback.clientName !== "Client"))) {
    base = extractClientBase(clientFallback);
  }

  // Si pas de clientFallback valide, extraire la base depuis le Netbios actuel
  if (!base || base === "CLIENT") {
    const standardMatch = sanitized.match(/^(.*?)-(PC|LAP|DESK|MBA|MBP|IMAC|IPH|IPA|AND)(\d*)$/);
    if (standardMatch && standardMatch[1]) {
      base = standardMatch[1];
    } else {
      const dashMatch = sanitized.match(/^(.*?)-/);
      if (dashMatch && dashMatch[1]) {
        base = dashMatch[1];
      } else {
        base = "CLIENT";
      }
    }
  }

  return `${base}-${targetType}${numStr}`;
}

export interface NetbiosLogoInfo {
  type: "windows" | "apple" | "google";
  src: string;
  alt: string;
  isApple: boolean;
}

/**
 * Retourne le logo associé à un type de matériel, à une référence Netbios ou à une marque :
 * - AND -> Google
 * - PC -> Windows
 * - Le reste (MBA, MBP, IPH, IPA, Apple) -> Apple
 */
export function getNetbiosLogo(typeOrNetbios?: string | null, marque?: string | null): NetbiosLogoInfo | null {
  // 1. Vérification par la marque explicite si renseignée
  const cleanMarque = (marque || "").trim().toLowerCase();
  if (isAppleBrand(cleanMarque) || cleanMarque.includes("apple") || cleanMarque.includes("mac")) {
    return {
      type: "apple",
      src: "/logos/apple.svg",
      alt: "Apple",
      isApple: true
    };
  }
  if (cleanMarque.includes("windows") || cleanMarque.includes("microsoft")) {
    return {
      type: "windows",
      src: "/logos/windows.webp",
      alt: "Windows",
      isApple: false
    };
  }
  if (cleanMarque.includes("android") || cleanMarque.includes("google")) {
    return {
      type: "google",
      src: "/logos/google.webp",
      alt: "Google (Android)",
      isApple: false
    };
  }

  if (!typeOrNetbios) return null;
  const clean = typeOrNetbios.trim().toUpperCase();

  // 2. Code de type direct
  if (clean === "PC" || clean === "LAP" || clean === "DESK") {
    return {
      type: "windows",
      src: "/logos/windows.webp",
      alt: "Windows",
      isApple: false
    };
  }
  if (clean === "AND") {
    return {
      type: "google",
      src: "/logos/google.webp",
      alt: "Google (Android)",
      isApple: false
    };
  }
  if (["MBA", "MBP", "IMAC", "IPH", "IPA"].includes(clean)) {
    return {
      type: "apple",
      src: "/logos/apple.svg",
      alt: "Apple",
      isApple: true
    };
  }

  // 3. Format Netbios avec tiret (ex: DUPONT-PC01, TEST-PC, GIACOMONI-AND01, GIACOMONI-IPH02, TEST-LAP01, TEST-DESK01)
  const matchDash = clean.match(/-(PC|LAP|DESK|MBA|MBP|IMAC|IPH|IPA|AND)(\d*)$/);
  if (matchDash) {
    const code = matchDash[1];
    if (code === "PC" || code === "LAP" || code === "DESK") {
      return {
        type: "windows",
        src: "/logos/windows.webp",
        alt: "Windows",
        isApple: false
      };
    }
    if (code === "AND") {
      return {
        type: "google",
        src: "/logos/google.webp",
        alt: "Google (Android)",
        isApple: false
      };
    }
    return {
      type: "apple",
      src: "/logos/apple.svg",
      alt: "Apple",
      isApple: true
    };
  }

  // 4. Mots-clés de secours dans la référence
  if (
    clean.includes("-PC") || clean.endsWith("PC") || clean.startsWith("PC-") ||
    clean.includes("-LAP") || clean.endsWith("LAP") || clean.startsWith("LAP-") ||
    clean.includes("-DESK") || clean.endsWith("DESK") || clean.startsWith("DESK-")
  ) {
    return {
      type: "windows",
      src: "/logos/windows.webp",
      alt: "Windows",
      isApple: false
    };
  }
  if (clean.includes("-AND") || clean.endsWith("AND") || clean.startsWith("AND-")) {
    return {
      type: "google",
      src: "/logos/google.webp",
      alt: "Google (Android)",
      isApple: false
    };
  }
  if (
    clean.includes("MBA") ||
    clean.includes("MBP") ||
    clean.includes("IMAC") ||
    clean.includes("IPH") ||
    clean.includes("IPA") ||
    clean.includes("MAC") ||
    clean.includes("APPLE")
  ) {
    return {
      type: "apple",
      src: "/logos/apple.svg",
      alt: "Apple",
      isApple: true
    };
  }

  return null;
}


