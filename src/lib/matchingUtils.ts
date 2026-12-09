/**
 * Utilitaires de matching intelligent pour l'import de factures PDF
 */

export interface ExtractedClientData {
  nom_client_complet?: string | null;
  prenom?: string | null;
  nom?: string | null;
  email?: string | null;
  numero_telephone?: string | null;
  adresse?: string | null;
}

export interface ExtractedItemData {
  designation: string;
  quantite: number;
  cout_ht_unitaire: number;
  total_ht: number;
}

export interface ClientMatchResult {
  matchedClient: any | null;
  confidenceScore: number; // 0 à 100
  matchReason: string;
  isStrongMatch: boolean;
}

export interface ItemMatchResult {
  matchType: "prestation" | "produit" | "ticket" | "antivirus" | "custom";
  matchedItem: any | null;
  confidenceScore: number; // 0 à 100
  designation: string;
  prix_ht: number;
  quantite: number;
  durationMinutes?: number;
}

/**
 * Nettoie une chaîne de caractères pour comparaison (minuscules, sans accents, sans caractères spéciaux)
 */
export function normalizeString(str?: string | null): string {
  if (!str) return "";
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Calcule la distance de Levenshtein entre deux chaînes avec O(min(m,n)) mémoire
 * et zéro allocation de tableau 2D d'objets.
 */
function levenshteinDistance(s1: string, s2: string): number {
  if (s1 === s2) return 0;
  let m = s1.length;
  let n = s2.length;
  if (m === 0) return n;
  if (n === 0) return m;

  // Optimisation : s2 doit être la chaîne la plus courte pour minimiser la mémoire allouée
  let strA = s1;
  let strB = s2;
  if (m < n) {
    strA = s2;
    strB = s1;
    m = strA.length;
    n = strB.length;
  }

  // Bounded buffer réutilisable de taille (n + 1)
  let prevRow = new Int32Array(n + 1);
  let currRow = new Int32Array(n + 1);

  for (let j = 0; j <= n; j++) prevRow[j] = j;

  for (let i = 1; i <= m; i++) {
    currRow[0] = i;
    const c1 = strA.charCodeAt(i - 1);
    for (let j = 1; j <= n; j++) {
      const cost = c1 === strB.charCodeAt(j - 1) ? 0 : 1;
      currRow[j] = Math.min(
        prevRow[j] + 1,       // suppression
        currRow[j - 1] + 1,   // insertion
        prevRow[j - 1] + cost // substitution
      );
    }
    const temp = prevRow;
    prevRow = currRow;
    currRow = temp;
  }
  return prevRow[n];
}

/**
 * Normalise un numéro de téléphone français ou international vers son format canonique (9 derniers chiffres ou chiffres purs)
 */
export function normalizePhone(phone?: string | null): string {
  if (!phone) return "";
  const digits = String(phone).replace(/\D/g, "");
  if (digits.startsWith("33") && digits.length >= 11) {
    return digits.substring(2);
  }
  if (digits.startsWith("0") && digits.length === 10) {
    return digits.substring(1);
  }
  return digits;
}

/**
 * Retire les civilités et formes juridiques courantes d'un nom pour faciliter le matching
 */
export function stripCivilities(str?: string | null): string {
  if (!str) return "";
  return str
    .replace(/\b(?:monsieur|madame|mademoiselle|m\.|mme|mlle|mr|docteur|dr|maitre|me)\b/gi, " ")
    .replace(/\b(?:sarl|sas|sasu|eurl|eirl|sci|snc|sa|association|ets|ets\.)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Score de similarité ultra-rapide entre 0 et 100
 */
export function stringSimilarity(str1?: string | null, str2?: string | null): number {
  if (!str1 || !str2) return 0;
  const s1 = normalizeString(stripCivilities(str1));
  const s2 = normalizeString(stripCivilities(str2));

  if (!s1 || !s2) return 0;
  if (s1 === s2) return 100;

  const len1 = s1.length;
  const len2 = s2.length;
  const maxLen = Math.max(len1, len2);
  const minLen = Math.min(len1, len2);

  // Inclusions partielles directes
  if (s1.includes(s2) || s2.includes(s1)) {
    const ratio = minLen / maxLen;
    return Math.round(80 + ratio * 20);
  }

  // Similarité basée sur les mots / tokens
  const words1 = s1.split(" ").filter(w => w.length > 1);
  const words2 = s2.split(" ").filter(w => w.length > 1);
  const commonWords = words1.filter(w => words2.includes(w));

  // Score de Dice
  let tokenScore = 0;
  if (words1.length > 0 && words2.length > 0 && commonWords.length > 0) {
    tokenScore = (commonWords.length * 2) / (words1.length + words2.length);
  }

  // Containment score pondéré par le ratio de nombre de mots (évite qu'un mot unique donne 90% sur un nom de 3 mots)
  const wordRatio = Math.min(words1.length, words2.length) / Math.max(words1.length, words2.length);
  let containment = 0;
  if (words1.length > 0 && words2.length > 0 && commonWords.length > 0) {
    containment = (commonWords.length / Math.min(words1.length, words2.length)) * wordRatio;
  }

  // Si le score de mots/tokens est déjà très net, éviter le calcul lourd de Levenshtein
  if (tokenScore >= 0.85) {
    return Math.min(100, Math.round(tokenScore * 100));
  }

  // Si aucune racine commune et grande différence de longueur (>8 car et ratio < 40%), similarité quasi-nulle
  if (commonWords.length === 0 && Math.abs(len1 - len2) > 8 && (minLen / maxLen) < 0.4) {
    return 0;
  }

  // Ne pas faire de Levenshtein coûteux sur des chaînes démesurées (> 100 caractères)
  if (maxLen > 100) {
    return Math.min(100, Math.round(Math.max(containment * 0.9, tokenScore) * 100));
  }

  const dist = levenshteinDistance(s1, s2);
  const levScore = Math.max(0, (1 - dist / maxLen));

  const bestScore = Math.max(containment * 0.9, tokenScore, levScore);
  return Math.min(100, Math.round(bestScore * 100));
}

/**
 * Parse une date d'émission (format français ou ISO) vers YYYY-MM-DD
 */
export function parseFrenchDateToIso(dateStr?: string | null): string {
  if (!dateStr) return new Date().toISOString().substring(0, 10);
  const raw = dateStr.trim();

  // Format JJ/MM/AAAA ou JJ-MM-AAAA
  const dmyMatch = raw.match(/(\d{1,2})[\/\.-](\d{1,2})[\/\.-](\d{4})/);
  if (dmyMatch) {
    const day = dmyMatch[1].padStart(2, "0");
    const month = dmyMatch[2].padStart(2, "0");
    const year = dmyMatch[3];
    return `${year}-${month}-${day}`;
  }

  // Format texte français (ex: "02 fév. 2026", "24 juil. 2026", "30 août 2026")
  const textMatch = raw.match(/(\d{1,2})\s+([a-zA-Z\u00C0-\u00FF.]+)\s+(\d{4})/);
  if (textMatch) {
    const day = textMatch[1].padStart(2, "0");
    const m = textMatch[2]
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z]/g, "");

    let month = "01";
    if (m.startsWith("jan")) month = "01";
    else if (m.startsWith("fev")) month = "02";
    else if (m.startsWith("mar")) month = "03";
    else if (m.startsWith("avr") || m.startsWith("apr")) month = "04";
    else if (m.startsWith("mai") || m.startsWith("may")) month = "05";
    else if (m === "juin" || m === "jun") month = "06";
    else if (m.startsWith("juil") || m.startsWith("jul") || m === "jui") month = "07";
    else if (m.startsWith("aou") || m.startsWith("aug")) month = "08";
    else if (m.startsWith("sep")) month = "09";
    else if (m.startsWith("oct")) month = "10";
    else if (m.startsWith("nov")) month = "11";
    else if (m.startsWith("dec")) month = "12";

    const year = textMatch[3];
    return `${year}-${month}-${day}`;
  }

  // Format ISO YYYY-MM-DD
  const isoMatch = raw.match(/(\d{4})[\/\.-](\d{1,2})[\/\.-](\d{1,2})/);
  if (isoMatch) {
    const year = isoMatch[1];
    const month = isoMatch[2].padStart(2, "0");
    const day = isoMatch[3].padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  return new Date().toISOString().substring(0, 10);
}

/**
 * Trouve la meilleure correspondance client dans la base Supabase
 */
export function findBestClientMatch(
  extracted: ExtractedClientData,
  allClients: any[]
): ClientMatchResult {
  if (!allClients || allClients.length === 0) {
    return { matchedClient: null, confidenceScore: 0, matchReason: "Aucun client existant", isStrongMatch: false };
  }

  const cleanEmail = (extracted.email || "").trim().toLowerCase();
  const cleanPhone = normalizePhone(extracted.numero_telephone);

  const rawFullName = extracted.nom_client_complet || `${extracted.nom || ""} ${extracted.prenom || ""}`.trim();
  const cleanExtractedName = stripCivilities(rawFullName);
  const normExtracted = normalizeString(cleanExtractedName);
  const extractedWords = normExtracted.split(" ").filter(w => w.length > 1);

  let bestClient: any = null;
  let bestScore = 0;
  let bestReason = "";

  for (const client of allClients) {
    let score = 0;
    const reasons: string[] = [];

    // 1. Email exact (score très fort)
    const clientEmail = (client.email || "").trim().toLowerCase();
    if (cleanEmail && clientEmail && cleanEmail === clientEmail) {
      score += 95;
      reasons.push("Email identique");
    }

    // 2. Téléphone exact (vérifie tous les numéros du client, que ce soit phones[] ou telephones_client[])
    const clientPhones: string[] = Array.isArray(client.phones)
      ? client.phones.map((p: any) => normalizePhone(p))
      : (Array.isArray(client.telephones_client)
          ? client.telephones_client.map((t: any) => normalizePhone(t.numero))
          : [normalizePhone(client.phone)]);

    if (cleanPhone && cleanPhone.length >= 8 && clientPhones.some(p => p && (p === cleanPhone || (p.length >= 9 && cleanPhone.length >= 9 && (p.endsWith(cleanPhone) || cleanPhone.endsWith(p)))))) {
      score += 90;
      reasons.push("Téléphone identique");
    }

    // Si on a déjà un match quasi-certain par email ou téléphone (>= 90), on court-circuite les calculs de similarité coûteux
    if (score >= 90) {
      if (score > bestScore) {
        bestScore = score;
        bestClient = client;
        bestReason = reasons.join(", ");
      }
      continue;
    }

    // 3. Comparaison Nom, Prénom, Société
    const clientNom = normalizeString(stripCivilities(client.nom || ""));
    const clientPrenom = normalizeString(stripCivilities(client.prenom || ""));
    const clientSociete = normalizeString(stripCivilities(client.societe || ""));

    // Filtre rapide : si le client n'a ni nom, ni prénom, ni société, passer au suivant
    if (!clientNom && !clientPrenom && !clientSociete) continue;

    const clientNomWords = clientNom.split(" ").filter(w => w.length > 1);
    const clientPrenomWords = clientPrenom.split(" ").filter(w => w.length > 1);

    const hasNomMatch = clientNom && clientNom.length >= 3 && (
      extractedWords.includes(clientNom) ||
      (clientNomWords.length > 0 && clientNomWords.every(w => extractedWords.includes(w)))
    );

    const hasPrenomMatch = clientPrenom && clientPrenom.length >= 3 && (
      extractedWords.includes(clientPrenom) ||
      (clientPrenomWords.length > 0 && clientPrenomWords.every(w => extractedWords.includes(w)))
    );

    const hasSocMatch = clientSociete && clientSociete.length >= 3 && (
      normExtracted.includes(clientSociete) ||
      clientSociete.includes(normExtracted)
    );

    if (hasNomMatch && hasPrenomMatch) {
      score += 95;
      reasons.push("Nom et prénom identiques");
    } else if (hasSocMatch) {
      score += 90;
      reasons.push("Société identique");
    } else if (hasNomMatch) {
      score += 75;
      reasons.push("Nom de famille identique");
    } else if (hasPrenomMatch) {
      score += 40;
      reasons.push("Prénom identique");
    } else {
      // Calcul fuzzy ciblé uniquement s'il y a au moins un token en commun ou une similarité évidente
      const clientFullName = normalizeString(`${client.nom || ""} ${client.prenom || ""}`);
      const clientInverseName = normalizeString(`${client.prenom || ""} ${client.nom || ""}`);

      const hasPotentialMatch = hasNomMatch || hasPrenomMatch || hasSocMatch ||
        extractedWords.some(w => clientFullName.includes(w) || (clientSociete && clientSociete.includes(w)));

      if (hasPotentialMatch) {
        const simFull1 = stringSimilarity(cleanExtractedName, clientFullName);
        const simFull2 = stringSimilarity(cleanExtractedName, clientInverseName);
        const simSoc = clientSociete ? stringSimilarity(cleanExtractedName, client.societe) : 0;
        const simNom = clientNom ? stringSimilarity(cleanExtractedName, client.nom) : 0;
        const maxNameScore = Math.max(simFull1, simFull2, simSoc, simNom);

        if (maxNameScore >= 85) {
          score += 85;
          reasons.push("Nom/Prénom correspondant");
        } else if (maxNameScore >= 65) {
          score += 65;
          reasons.push("Nom proche");
        } else if (maxNameScore >= 45) {
          score += 35;
          reasons.push("Nom partiellement similaire");
        }
      }
    }

    // 4. Correspondance Adresse & Ville
    if (extracted.adresse) {
      const extAddrNorm = normalizeString(extracted.adresse);
      const clientCp = (client.code_postal || "").trim();
      const clientVille = normalizeString(client.ville || "");
      const clientAdresse = normalizeString(client.adresse || "");

      const hasCp = clientCp && clientCp.length === 5 && extAddrNorm.includes(clientCp);
      const hasVille = clientVille && clientVille.length >= 3 && extAddrNorm.includes(clientVille);
      const hasStreet = clientAdresse && clientAdresse.length >= 6 && extAddrNorm.includes(clientAdresse);

      if (hasStreet) {
        score += 20;
        reasons.push("Adresse identique");
      } else if (hasCp && hasVille) {
        score += 15;
        reasons.push("Ville/CP identiques");
      } else if (hasVille || hasCp) {
        score += 5;
      }
    }

    // 5. En lien avec (tags / contacts associés)
    if (Array.isArray(client.en_lien_avec) && client.en_lien_avec.length > 0) {
      for (const tag of client.en_lien_avec) {
        const normTag = normalizeString(String(tag));
        if (normTag && normTag.length >= 3 && (normExtracted.includes(normTag) || normTag.includes(normExtracted))) {
          score += 20;
          reasons.push(`En lien avec (${tag})`);
          break;
        }
      }
    }

    // Normalisation du score final sur 100
    const finalScore = Math.min(100, score);
    if (finalScore > bestScore) {
      bestScore = finalScore;
      bestClient = client;
      bestReason = reasons.join(" + ") || "Correspondance générale";
    }
  }

  return {
    matchedClient: bestScore >= 55 ? bestClient : null,
    confidenceScore: bestScore,
    matchReason: bestReason || (bestScore < 55 ? "Aucune correspondance probante" : "Correspondance trouvée"),
    isStrongMatch: bestScore >= 75
  };
}

/**
 * Extrait la durée en minutes d'un intitulé de ticket (ex: '2h', '132 min', '30 min', '1h30')
 */
export function extractTicketMinutes(str?: string | null): number {
  if (!str) return 60;
  const s = str.toLowerCase();

  // 1. Minutes explicites (ex: '= 132 min', '132 min', '132min', '45 minutes')
  const minMatch = s.match(/(?:=\s*|\b)(\d+)\s*min(?:utes?)?\b/);
  if (minMatch) {
    return parseInt(minMatch[1], 10);
  }

  // 2. Format '1h30' ou '2h15'
  const hMinMatch = s.match(/(\d+)\s*h\s*(\d{1,2})\b/);
  if (hMinMatch) {
    return parseInt(hMinMatch[1], 10) * 60 + parseInt(hMinMatch[2], 10);
  }

  // 3. Format '2h', '2 h', '2.5h'
  const hMatch = s.match(/(\d+(?:[.,]\d+)?)\s*h(?:eures?)?\b/);
  if (hMatch) {
    const hours = parseFloat(hMatch[1].replace(",", "."));
    return Math.round(hours * 60);
  }

  // 4. Fallback: recherche de nombre isolé avant 'm'
  const anyMin = s.match(/(\d+)\s*m\b/);
  if (anyMin) return parseInt(anyMin[1], 10);

  return 60;
}

/**
 * Détecte si un intitulé correspond à un Ticket de temps
 */
export function isTicketDesignation(str?: string | null): boolean {
  if (!str) return false;
  const s = str.toLowerCase();
  return (
    s.includes("ticket") ||
    s.includes("carnet") ||
    s.includes("forfait heure") ||
    s.includes("forfait temps") ||
    s.includes("pack heure")
  );
}

/**
 * Détecte si un intitulé correspond à un Antivirus ou Abonnement
 */
export function isAntivirusDesignation(str?: string | null): boolean {
  if (!str) return false;
  const s = str.toLowerCase();
  return (
    s.includes("antivirus") ||
    s.includes("anti-virus") ||
    s.includes("bitdefender") ||
    s.includes("kaspersky") ||
    s.includes("eset") ||
    s.includes("norton") ||
    s.includes("pack secu") ||
    s.includes("pack sécurité") ||
    s.includes("pack securite")
  );
}

/**
 * Trouve la meilleure correspondance pour une ligne extraite (Ticket, Antivirus, Prestation ou Catalogue)
 */
export function findBestItemMatch(
  extracted: ExtractedItemData,
  allInterTypes: any[],
  allArticles: any[] = []
): ItemMatchResult {
  const text = extracted.designation || "";

  // 1. Détection prioritaire Ticket Temps
  if (isTicketDesignation(text)) {
    const duration = extractTicketMinutes(text);
    return {
      matchType: "ticket",
      matchedItem: null,
      confidenceScore: 100,
      designation: extracted.designation,
      prix_ht: extracted.cout_ht_unitaire,
      quantite: extracted.quantite || 1,
      durationMinutes: duration
    };
  }

  // 2. Détection prioritaire Antivirus / Abonnement
  if (isAntivirusDesignation(text)) {
    return {
      matchType: "antivirus",
      matchedItem: null,
      confidenceScore: 100,
      designation: extracted.designation,
      prix_ht: extracted.cout_ht_unitaire,
      quantite: extracted.quantite || 1
    };
  }

  let bestItem: any = null;
  let bestScore = 0;
  let matchType: "prestation" | "produit" | "custom" = "custom";

  // 3. Chercher dans les types de prestations (interventions_types_sur_site)
  for (const t of allInterTypes) {
    const sim = stringSimilarity(extracted.designation, t.nom);
    // Bonus si prix similaire
    const priceDiff = Math.abs((Number(t.prix_ht) || 0) - extracted.cout_ht_unitaire);
    const priceBonus = priceDiff === 0 ? 10 : (priceDiff < 5 ? 5 : 0);
    const totalSim = Math.min(100, sim + priceBonus);

    if (totalSim > bestScore) {
      bestScore = totalSim;
      bestItem = t;
      matchType = "prestation";
    }
  }

  // 4. Chercher dans le catalogue d'articles si pertinent
  for (const art of allArticles) {
    const sim = stringSimilarity(extracted.designation, art.nom || art.designation);
    const priceDiff = Math.abs((Number(art.prix_vente_ht || art.prix_ht) || 0) - extracted.cout_ht_unitaire);
    const priceBonus = priceDiff === 0 ? 10 : (priceDiff < 5 ? 5 : 0);
    const totalSim = Math.min(100, sim + priceBonus);

    if (totalSim > bestScore) {
      bestScore = totalSim;
      bestItem = art;
      matchType = "produit";
    }
  }

  // Si aucun élément dans les deux listes, fallback ligne personnalisée
  if (!bestItem) {
    return {
      matchType: "custom",
      matchedItem: null,
      confidenceScore: 0,
      designation: extracted.designation,
      prix_ht: extracted.cout_ht_unitaire,
      quantite: extracted.quantite || 1
    };
  }

  // Assigner systématiquement au meilleur candidat trouvé
  return {
    matchType,
    matchedItem: bestItem,
    confidenceScore: bestScore,
    designation: extracted.designation,
    prix_ht: extracted.cout_ht_unitaire,
    quantite: extracted.quantite || 1
  };
}
