import { PennylaneInvoice } from "./pennylaneExcelParser";

export type ReconciliationMatchLevel = "perfect" | "partial" | "erroneous" | "unlinked";

export interface GipInvoiceItem {
  id: string; // payment installment id
  interventionId: string;
  numeroFacture?: string | null;
  datePaiement: string; // ISO
  dateDuBon?: string | null;
  montantTTC: number;
  montantHT: number;
  statut: string; // paye, en_attente, etc.
  notes?: string | null;
  client: {
    id?: string;
    nom: string;
    prenom?: string | null;
    societe?: string | null;
    email?: string | null;
    phone?: string | null;
  };
}

export interface ReconciledPair {
  id: string;
  level: ReconciliationMatchLevel;
  pennylaneInvoice?: PennylaneInvoice | null;
  gipInvoice?: GipInvoiceItem | null;
  
  // Multi-piece / split matching support
  splitType?: "pennylane_split" | "gip_split";
  groupedPennylaneInvoices?: PennylaneInvoice[];
  groupedGipInvoices?: GipInvoiceItem[];

  // Discrepancy details
  clientSimilarity: number; // 0 to 1
  priceDiffTTC: number; // pennylane - gip
  priceDiffHT: number;
  dateDiffDays: number; // absolute days difference
  invoiceNumberMatch: boolean;
  matchReasons: string[];
  discrepancies: string[];
}

export interface ReconciliationReport {
  pairs: ReconciledPair[];
  summary: {
    totalPennylane: number;
    totalGip: number;
    perfectCount: number;
    partialCount: number;
    erroneousCount: number;
    unlinkedPennylaneCount: number;
    unlinkedGipCount: number;
    totalAmountPennylaneTTC: number;
    totalAmountGipTTC: number;
  };
}

/**
 * Normalize client string (removes accents, punctuation, common legal abbreviations)
 */
export function normalizeClientName(name: string | null | undefined): string {
  if (!name) return "";
  const clean = name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // remove accents
    .replace(/\b(st)\b/gi, "saint")
    .replace(/\b(ste)\b/gi, "sainte")
    .replace(/\b(cie)\b/gi, "compagnie")
    .replace(/\b(ets)\b/gi, "etablissements")
    .replace(/\b(sarl|sas|sasu|sci|eurl|sa|snc|me|mme|mr|monsieur|madame|docteur|dr)\b/gi, "")
    .replace(/[^a-z0-9]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  // Deduplicate repeated or consecutive identical tokens (e.g. "NAPALI SAS NAPALI SAS" -> "napali")
  const tokens = clean.split(" ").filter(t => t.length > 0);
  const uniqueTokens: string[] = [];
  const seen = new Set<string>();
  for (const t of tokens) {
    if (!seen.has(t)) {
      seen.add(t);
      uniqueTokens.push(t);
    }
  }
  return uniqueTokens.join(" ");
}

/**
 * Levenshtein distance between two strings
 */
export function levenshteinDistance(s1: string, s2: string): number {
  const m = s1.length;
  const n = s2.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (s1[i - 1] === s2[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1];
      } else {
        dp[i][j] = 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
      }
    }
  }
  return dp[m][n];
}

/**
 * Levenshtein similarity between two strings (0 to 1)
 */
export function levenshteinSimilarity(s1: string, s2: string): number {
  if (!s1 && !s2) return 1.0;
  if (!s1 || !s2) return 0;
  const maxLen = Math.max(s1.length, s2.length);
  if (maxLen === 0) return 1.0;
  return 1 - (levenshteinDistance(s1, s2) / maxLen);
}

const STOP_WORDS = new Set([
  "le", "la", "les", "de", "du", "des", "d", "l", "un", "une", "et", "en", "au", "aux", "a"
]);

export function getSignificantTokens(norm: string): string[] {
  return norm
    .split(" ")
    .filter(t => t.length > 1 && !STOP_WORDS.has(t));
}

export interface ClientComparison {
  similarity: number; // 0 to 1
  isExact: boolean; // strictly identical after legal word removal
  matchType: "exact" | "compact_identical" | "token_subset" | "token_jaccard" | "fuzzy_levenshtein" | "none";
  details: string;
}

/**
 * Multi-strategy client name comparator:
 * 1. Exact normalized match
 * 2. Token permutation equality (Prénom Nom vs Nom Prénom)
 * 3. Compact match (ignoring spaces: "NA PALI" vs "NAPALI")
 * 4. Significant token containment & keyword overlap
 * 5. Direct containment
 * 6. Fuzzy Levenshtein
 */
export function compareClientNames(nameA: string, nameB: string): ClientComparison {
  const normA = normalizeClientName(nameA);
  const normB = normalizeClientName(nameB);

  if (!normA || !normB) {
    return { similarity: 0, isExact: false, matchType: "none", details: "" };
  }

  // 1. Strict normalized equality
  if (normA === normB) {
    return { similarity: 1.0, isExact: true, matchType: "exact", details: "Nom strictement identique" };
  }

  // 1b. Token order permutation equality (e.g. "Claude COQUET" vs "COQUET Claude", "Xabi LARREGLE" vs "LARREGLE Xabi")
  const tokensListA = normA.split(" ").filter(t => t.length > 0).sort();
  const tokensListB = normB.split(" ").filter(t => t.length > 0).sort();

  if (tokensListA.join(" ") === tokensListB.join(" ")) {
    return {
      similarity: 1.0,
      isExact: true,
      matchType: "exact",
      details: "Nom et prénom identiques (ordre inversé)"
    };
  }

  // 2. Compact match (spaces stripped: handles "NA PALI" vs "NAPALI")
  const compactA = normA.replace(/\s+/g, "");
  const compactB = normB.replace(/\s+/g, "");

  if (compactA === compactB) {
    return {
      similarity: 0.90,
      isExact: false,
      matchType: "compact_identical",
      details: `Nom identique aux espaces près ("${normA}" vs "${normB}")`
    };
  }

  // 3. Significant tokens analysis (excluding stop words)
  const sigA = getSignificantTokens(normA);
  const sigB = getSignificantTokens(normB);
  const setSigA = new Set(sigA);
  const setSigB = new Set(sigB);

  const commonSig = sigA.filter(t => setSigB.has(t));
  const unionSig = new Set([...sigA, ...sigB]).size;
  const jaccardSig = unionSig > 0 ? commonSig.length / unionSig : 0;

  // 3a. Full significant token containment (e.g. "LE CERCLE AILLAS" in "CERCLE COMMERCIAL D AILLAS")
  if (sigA.length > 0 && sigB.length > 0) {
    const minSig = Math.min(sigA.length, sigB.length);
    if (commonSig.length === minSig && minSig >= 1) {
      return {
        similarity: 0.85,
        isExact: false,
        matchType: "token_subset",
        details: `Mots-clés inclus (${commonSig.join(", ")})`
      };
    }
  }

  // 4. Normalized direct containment
  if (normA.includes(normB) || normB.includes(normA)) {
    const minLen = Math.min(normA.length, normB.length);
    const maxLen = Math.max(normA.length, normB.length);
    const sim = minLen / maxLen >= 0.5 ? 0.85 : 0.75;
    return {
      similarity: sim,
      isExact: false,
      matchType: "token_subset",
      details: "Nom inclus dans l'autre"
    };
  }

  // 4b. Compact containment
  if (compactA.includes(compactB) || compactB.includes(compactA)) {
    const minLen = Math.min(compactA.length, compactB.length);
    const maxLen = Math.max(compactA.length, compactB.length);
    const sim = minLen / maxLen >= 0.5 ? 0.80 : 0.65;
    return {
      similarity: sim,
      isExact: false,
      matchType: "token_subset",
      details: "Nom inclus aux espaces près"
    };
  }

  // 5. Significant tokens overlap (at least 2 tokens, or 1 distinctive word of length >= 4)
  if (commonSig.length >= 2) {
    return {
      similarity: 0.80,
      isExact: false,
      matchType: "token_jaccard",
      details: `Mots-clés communs (${commonSig.join(", ")})`
    };
  }

  const hasLongCommon = commonSig.some(t => t.length >= 4);
  if (hasLongCommon) {
    return {
      similarity: 0.70,
      isExact: false,
      matchType: "token_jaccard",
      details: `Mot-clé distinctif partagé (${commonSig.join(", ")})`
    };
  }

  // 6. Fuzzy token typo check (e.g. "Josianne" vs "Josiane" when "Bernadet" matches)
  if (sigA.length >= 2 && sigB.length >= 2) {
    let exactMatches = 0;
    let typoMatches = 0;
    for (const tA of sigA) {
      if (setSigB.has(tA)) {
        exactMatches++;
      } else {
        for (const tB of sigB) {
          if (levenshteinDistance(tA, tB) <= 1 && Math.min(tA.length, tB.length) >= 4) {
            typoMatches++;
            break;
          }
        }
      }
    }
    if (exactMatches >= 1 && exactMatches + typoMatches >= Math.min(sigA.length, sigB.length)) {
      return {
        similarity: 0.85,
        isExact: false,
        matchType: "fuzzy_levenshtein",
        details: "Nom concordant avec variation d'orthographe"
      };
    }
  }

  // 7. Compact Levenshtein
  const levSim = levenshteinSimilarity(compactA, compactB);
  if (levSim >= 0.70) {
    return {
      similarity: Math.round(levSim * 0.85 * 100) / 100,
      isExact: false,
      matchType: "fuzzy_levenshtein",
      details: `Orthographe très proche (${Math.round(levSim * 100)}% de similarité)`
    };
  }

  if (jaccardSig >= 0.25) {
    return {
      similarity: jaccardSig,
      isExact: false,
      matchType: "token_jaccard",
      details: `Mots similaires (Jaccard: ${(jaccardSig * 100).toFixed(0)}%)`
    };
  }

  return { similarity: 0, isExact: false, matchType: "none", details: "" };
}

export interface PennylaneGipClientComparisonResult {
  comp: ClientComparison;
  matchedVariant: string;
  displayGipClient: string;
}

/**
 * Compare Pennylane client name against GIP client using multi-field variants
 * (société, contact nom/prénom, combined) to maximize match accuracy.
 */
export function comparePennylaneWithGipClient(
  pClient: string,
  gipClient: { societe?: string | null; nom?: string | null; prenom?: string | null }
): PennylaneGipClientComparisonResult {
  const societe = (gipClient.societe || "").trim();
  const nom = (gipClient.nom || "").trim();
  const prenom = (gipClient.prenom || "").trim();

  const displayGipClient = [societe, nom, prenom].filter(Boolean).join(" ") || "Client Inconnu";

  const variants: { text: string; role: string }[] = [];

  // 1. Société alone (essential for B2B company matching)
  if (societe) {
    variants.push({ text: societe, role: "societe" });
  }

  // 2. Person name alone (both orders: Prénom Nom & Nom Prénom)
  if (nom && prenom) {
    variants.push({ text: `${prenom} ${nom}`, role: "prenom_nom" });
    variants.push({ text: `${nom} ${prenom}`, role: "nom_prenom" });
  } else if (nom) {
    variants.push({ text: nom, role: "nom" });
  }

  // 3. Combined Société + Person
  if (societe && nom) {
    variants.push({ text: `${societe} ${nom} ${prenom}`.trim(), role: "full_soc_nom" });
    variants.push({ text: `${societe} ${prenom} ${nom}`.trim(), role: "full_soc_prenom" });
  }

  if (variants.length === 0) {
    variants.push({ text: nom || "Client Inconnu", role: "default" });
  }

  let bestComp: ClientComparison = { similarity: 0, isExact: false, matchType: "none", details: "" };
  let bestVariant = variants[0].text;

  for (const v of variants) {
    const comp = compareClientNames(pClient, v.text);
    if (comp.isExact) {
      return { comp, matchedVariant: v.text, displayGipClient };
    }
    if (comp.similarity > bestComp.similarity) {
      bestComp = comp;
      bestVariant = v.text;
    }
  }

  return { comp: bestComp, matchedVariant: bestVariant, displayGipClient };
}

/**
 * Token-based similarity for client names
 */
export function computeClientSimilarity(nameA: string, nameB: string): number {
  return compareClientNames(nameA, nameB).similarity;
}

/**
 * Difference in days between two ISO date strings
 */
function getDaysDifference(dateStrA: string, dateStrB: string): number {
  try {
    const tA = new Date(dateStrA.split("T")[0]).getTime();
    const tB = new Date(dateStrB.split("T")[0]).getTime();
    if (isNaN(tA) || isNaN(tB)) return 9999;
    return Math.abs(Math.round((tA - tB) / (1000 * 60 * 60 * 24)));
  } catch {
    return 9999;
  }
}

/**
 * Clean invoice number for comparison (strips non-alphanumeric, case-insensitive)
 */
function cleanInvoiceNumber(num: string | null | undefined): string {
  if (!num) return "";
  return num.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

interface SubsetResult<T> {
  items: T[];
  originalIndices: number[];
  sumTTC: number;
  sumHT: number;
  diffTTC: number;
  avgDateDiffDays: number;
}

/**
 * Find the best subset of 2 or 3 items whose sum matches a target TTC amount
 */
function findBestSubsetMatch<
  TItem extends { totalTTC?: number; montantTTC?: number; totalHT?: number; montantHT?: number; date?: string; datePaiement?: string | null }
>(
  targetTTC: number,
  targetDate: string,
  candidates: { item: TItem; originalIndex: number }[],
  maxDiffTTC: number = 0.05
): SubsetResult<TItem> | null {
  const getItemTTC = (it: TItem) => Number(it.totalTTC ?? it.montantTTC ?? 0);
  const getItemHT = (it: TItem) => Number(it.totalHT ?? it.montantHT ?? 0);
  const getItemDate = (it: TItem) => it.date || it.datePaiement || "";

  let bestMatch: SubsetResult<TItem> | null = null;
  const n = candidates.length;
  if (n < 2) return null;

  // 1. Check pairs (size 2)
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const c1 = candidates[i];
      const c2 = candidates[j];
      const sumTTC = Math.round((getItemTTC(c1.item) + getItemTTC(c2.item)) * 100) / 100;
      const diffTTC = Math.abs(sumTTC - targetTTC);

      if (diffTTC <= maxDiffTTC) {
        const d1 = getDaysDifference(getItemDate(c1.item), targetDate);
        const d2 = getDaysDifference(getItemDate(c2.item), targetDate);
        const avgDate = Math.round((d1 + d2) / 2);

        if (d1 <= 60 && d2 <= 60) {
          if (!bestMatch || diffTTC < bestMatch.diffTTC || (diffTTC === bestMatch.diffTTC && avgDate < bestMatch.avgDateDiffDays)) {
            bestMatch = {
              items: [c1.item, c2.item],
              originalIndices: [c1.originalIndex, c2.originalIndex],
              sumTTC,
              sumHT: Math.round((getItemHT(c1.item) + getItemHT(c2.item)) * 100) / 100,
              diffTTC: sumTTC - targetTTC,
              avgDateDiffDays: avgDate
            };
          }
        }
      }
    }
  }

  if (bestMatch && Math.abs(bestMatch.diffTTC) < 0.05) {
    return bestMatch;
  }

  // 2. Check triplets (size 3)
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      for (let k = j + 1; k < n; k++) {
        const c1 = candidates[i];
        const c2 = candidates[j];
        const c3 = candidates[k];
        const sumTTC = Math.round((getItemTTC(c1.item) + getItemTTC(c2.item) + getItemTTC(c3.item)) * 100) / 100;
        const diffTTC = Math.abs(sumTTC - targetTTC);

        if (diffTTC <= maxDiffTTC) {
          const d1 = getDaysDifference(getItemDate(c1.item), targetDate);
          const d2 = getDaysDifference(getItemDate(c2.item), targetDate);
          const d3 = getDaysDifference(getItemDate(c3.item), targetDate);
          const avgDate = Math.round((d1 + d2 + d3) / 3);

          if (d1 <= 60 && d2 <= 60 && d3 <= 60) {
            if (!bestMatch || diffTTC < bestMatch.diffTTC || (diffTTC === bestMatch.diffTTC && avgDate < bestMatch.avgDateDiffDays)) {
              bestMatch = {
                items: [c1.item, c2.item, c3.item],
                originalIndices: [c1.originalIndex, c2.originalIndex, c3.originalIndex],
                sumTTC,
                sumHT: Math.round((getItemHT(c1.item) + getItemHT(c2.item) + getItemHT(c3.item)) * 100) / 100,
                diffTTC: sumTTC - targetTTC,
                avgDateDiffDays: avgDate
              };
            }
          }
        }
      }
    }
  }

  return bestMatch;
}

/**
 * Run multi-level reconciliation between Pennylane Excel invoices and GIP invoices
 */
export function reconcilePennylaneWithGip(
  pennylaneInvoices: PennylaneInvoice[],
  gipInvoices: GipInvoiceItem[]
): ReconciliationReport {
  // Score matrix candidate
  interface Candidate {
    pIndex: number;
    gIndex: number;
    score: number;
    clientSim: number;
    isExactClient: boolean;
    clientComp: ClientComparison;
    matchedVariant: string;
    displayGipClient: string;
    priceDiffTTC: number;
    priceDiffHT: number;
    dateDiffDays: number;
    invoiceNumMatch: boolean;
  }

  const candidates: Candidate[] = [];

  for (let pIdx = 0; pIdx < pennylaneInvoices.length; pIdx++) {
    const pInv = pennylaneInvoices[pIdx];
    const pClient = pInv.tiers;
    const pPriceTTC = pInv.totalTTC;
    const pPriceHT = pInv.totalHT;
    const pNum = cleanInvoiceNumber(pInv.numeroFacture);

    for (let gIdx = 0; gIdx < gipInvoices.length; gIdx++) {
      const gInv = gipInvoices[gIdx];
      const { comp: clientComp, matchedVariant, displayGipClient } = comparePennylaneWithGipClient(pClient, gInv.client);
      const clientSim = clientComp.similarity;
      const isExactClient = clientComp.isExact;

      const gPriceTTC = gInv.montantTTC;
      const gPriceHT = gInv.montantHT;
      const gNum = cleanInvoiceNumber(gInv.numeroFacture);

      const priceDiffTTC = Math.round((pPriceTTC - gPriceTTC) * 100) / 100;
      const priceDiffHT = Math.round((pPriceHT - gPriceHT) * 100) / 100;
      const absPriceDiffTTC = Math.abs(priceDiffTTC);

      const daysDiffPaiement = getDaysDifference(pInv.date, gInv.datePaiement);
      const daysDiffBon = gInv.dateDuBon ? getDaysDifference(pInv.date, gInv.dateDuBon) : 9999;
      const minDateDiff = Math.min(daysDiffPaiement, daysDiffBon);

      const invoiceNumMatch = Boolean(pNum && gNum && (pNum === gNum || pNum.includes(gNum) || gNum.includes(pNum)));

      // Candidate filter:
      // Accept if:
      // 1. invoice number matches
      // 2. OR client similarity is >= 0.30
      // 3. OR exact price match (< 0.05 €) and close date (<= 45 days) and (clientSim >= 0.20 || clientComp.matchType !== "none")
      // 4. OR close price (<= 15 € or <= 10%) and close date (<= 15 days) and clientSim >= 0.25
      const isPriceMatch = absPriceDiffTTC < 0.05;
      const isClosePrice = absPriceDiffTTC <= 15.0 || (pPriceTTC > 0 && absPriceDiffTTC / pPriceTTC <= 0.10);

      if (
        !invoiceNumMatch &&
        clientSim < 0.30 &&
        !(isPriceMatch && minDateDiff <= 45 && (clientSim >= 0.20 || clientComp.matchType !== "none")) &&
        !(isClosePrice && minDateDiff <= 15 && clientSim >= 0.25)
      ) {
        continue;
      }

      // Scoring formula (higher is better)
      let score = 0;
      if (invoiceNumMatch) score += 50;
      score += clientSim * 45;

      // Price score
      if (absPriceDiffTTC < 0.05) {
        score += 40;
      } else if (absPriceDiffTTC <= 2.0) {
        score += 25;
      } else if (absPriceDiffTTC <= 10.0 || (pPriceTTC > 0 && absPriceDiffTTC / pPriceTTC <= 0.1)) {
        score += 15;
      } else {
        score -= 15;
      }

      // Date score
      if (minDateDiff <= 1) {
        score += 25;
      } else if (minDateDiff <= 7) {
        score += 15;
      } else if (minDateDiff <= 30) {
        score += 5;
      } else if (minDateDiff > 60) {
        score -= 10;
      }

      candidates.push({
        pIndex: pIdx,
        gIndex: gIdx,
        score,
        clientSim,
        isExactClient,
        clientComp,
        matchedVariant,
        displayGipClient,
        priceDiffTTC,
        priceDiffHT,
        dateDiffDays: minDateDiff,
        invoiceNumMatch
      });
    }
  }

  // Sort candidates by score descending (greedy stable bipartite matching)
  candidates.sort((a, b) => b.score - a.score);

  const matchedP = new Set<number>();
  const matchedG = new Set<number>();
  const reconciledPairs: ReconciledPair[] = [];

  for (const cand of candidates) {
    if (matchedP.has(cand.pIndex) || matchedG.has(cand.gIndex)) continue;

    const pInv = pennylaneInvoices[cand.pIndex];
    const gInv = gipInvoices[cand.gIndex];

    const absPriceDiff = Math.abs(cand.priceDiffTTC);
    const dateDays = cand.dateDiffDays;
    const clientSim = cand.clientSim;
    const isExactClient = cand.isExactClient;
    const numMatch = cand.invoiceNumMatch;

    let level: ReconciliationMatchLevel = "unlinked";
    const matchReasons: string[] = [];
    const discrepancies: string[] = [];

    // 1. Liaison parfaite:
    // Nom client STRICTEMENT identique (ou ordre inversé) + Prix match (<0.05) + Date match (<=1 jour)
    // OU N° Facture identique + Prix identique + Date match (<=1 jour)
    if (
      (numMatch && absPriceDiff < 0.05 && dateDays <= 1) ||
      (isExactClient && absPriceDiff < 0.05 && dateDays <= 1)
    ) {
      level = "perfect";
      matchReasons.push("Nom du client identique");
      matchReasons.push("Montant exact (écart 0,00 €)");
      matchReasons.push(dateDays === 0 ? "Même date" : "Date concordante (1 jour d'écart)");
      if (numMatch) matchReasons.push(`Numéro de facture concordant (${pInv.numeroFacture})`);
    }
    // 2. Liaison partielle:
    // Nom du client STRICTEMENT identique + Prix correspond (<0.05€), mais date différente (> 1 jour)
    else if (isExactClient && absPriceDiff < 0.05) {
      level = "partial";
      matchReasons.push("Nom du client et montant concordants");
      discrepancies.push(`Écart de date : ${dateDays} jour(s) d'intervalle`);
    }
    // 3. Liaison erronée:
    // A) Montant exact (<0.05) avec client approchant (mot-clé partagé, inclusion raison sociale, typo) et date raisonnable (<= 45 jours)
    else if (
      absPriceDiff < 0.05 &&
      (clientSim >= 0.30 || cand.clientComp.matchType !== "none") &&
      dateDays <= 45
    ) {
      level = "erroneous";
      matchReasons.push("Montant exact (0,00 € d'écart)");
      if (dateDays <= 1) {
        matchReasons.push(dateDays === 0 ? "Même date" : "Date concordante (1 jour d'écart)");
      } else {
        discrepancies.push(`Écart de date : ${dateDays} jour(s) d'intervalle`);
      }
      matchReasons.push(`Client / Raison sociale concordante (${(clientSim * 100).toFixed(0)}%)`);
      if (cand.clientComp.details) {
        discrepancies.push(cand.clientComp.details);
      }
      discrepancies.push(`Divergence client : "${pInv.tiers}" vs "${cand.displayGipClient}"`);
      if (numMatch) matchReasons.push(`Même N° Facture (${pInv.numeroFacture})`);
    }
    // B) Nom du client approchant (ex: "NA PALI" vs "NAPALI SAS", espaces ou orthographe différente)
    //    avec montant concordant (<0.05 ou proche) et date raisonnable (<= 45 jours)
    else if (
      !isExactClient &&
      clientSim >= 0.45 &&
      (absPriceDiff <= 15 || (pInv.totalTTC > 0 && absPriceDiff / pInv.totalTTC <= 0.10)) &&
      dateDays <= 45
    ) {
      level = "erroneous";
      if (absPriceDiff < 0.05) {
        matchReasons.push("Montant exact (0,00 € d'écart)");
      } else {
        discrepancies.push(`Écart de montant : ${cand.priceDiffTTC > 0 ? "+" : ""}${cand.priceDiffTTC.toFixed(2)} € TTC`);
      }

      if (dateDays <= 1) {
        matchReasons.push(dateDays === 0 ? "Même date" : "Date concordante (1 jour d'écart)");
      } else {
        discrepancies.push(`Écart de date : ${dateDays} jour(s) d'intervalle`);
      }

      matchReasons.push(`Client approchant (${(clientSim * 100).toFixed(0)}% de similarité)`);
      if (cand.clientComp.details) {
        discrepancies.push(cand.clientComp.details);
      }
      discrepancies.push(`Divergence client : "${pInv.tiers}" vs "${cand.displayGipClient}"`);
      if (numMatch) matchReasons.push(`Même N° Facture (${pInv.numeroFacture})`);
    }
    // C) Nom du client exact ou très proche, mais écart de montant ou date
    else if (
      (clientSim >= 0.65 && (absPriceDiff <= 15 || (pInv.totalTTC > 0 && absPriceDiff / pInv.totalTTC <= 0.15)) && dateDays <= 45) ||
      (numMatch && (absPriceDiff > 0.05 || dateDays > 1))
    ) {
      level = "erroneous";
      if (clientSim >= 0.65) matchReasons.push("Client identifié");
      if (numMatch) matchReasons.push(`Même N° Facture (${pInv.numeroFacture})`);
      if (absPriceDiff > 0.05) {
        discrepancies.push(`Écart de montant : ${cand.priceDiffTTC > 0 ? "+" : ""}${cand.priceDiffTTC.toFixed(2)} € TTC`);
      }
      if (dateDays > 1) {
        discrepancies.push(`Écart de date : ${dateDays} jour(s) de différence`);
      }
    }

    if (level !== "unlinked") {
      matchedP.add(cand.pIndex);
      matchedG.add(cand.gIndex);

      reconciledPairs.push({
        id: `match_${cand.pIndex}_${cand.gIndex}`,
        level,
        pennylaneInvoice: pInv,
        gipInvoice: gInv,
        clientSimilarity: clientSim,
        priceDiffTTC: cand.priceDiffTTC,
        priceDiffHT: cand.priceDiffHT,
        dateDiffDays: dateDays,
        invoiceNumberMatch: numMatch,
        matchReasons,
        discrepancies
      });
    }
  }

  // =========================================================================
  // MULTI-MATCHING FOR SPLIT BILLING (N-to-1 or 1-to-N)
  // =========================================================================

  // 1. Phase A: N Pennylane invoices = 1 GIP invoice
  for (let gIdx = 0; gIdx < gipInvoices.length; gIdx++) {
    if (matchedG.has(gIdx)) continue;
    const gInv = gipInvoices[gIdx];
    const gClientName = [gInv.client.societe, gInv.client.nom, gInv.client.prenom].filter(Boolean).join(" ");
    const gTargetTTC = Number(gInv.montantTTC || 0);
    const gDate = gInv.datePaiement || gInv.dateDuBon || "";

    // Candidate Pennylane invoices that are unmatched and have matching client
    const candPennylane: { item: PennylaneInvoice; originalIndex: number }[] = [];
    for (let pIdx = 0; pIdx < pennylaneInvoices.length; pIdx++) {
      if (matchedP.has(pIdx)) continue;
      const pInv = pennylaneInvoices[pIdx];
      const { comp: clientComp } = comparePennylaneWithGipClient(pInv.tiers, gInv.client);
      if (clientComp.similarity >= 0.40) {
        candPennylane.push({ item: pInv, originalIndex: pIdx });
      }
    }

    if (candPennylane.length >= 2) {
      // Try exact sum first, then close sum
      let match = findBestSubsetMatch<PennylaneInvoice>(gTargetTTC, gDate, candPennylane, 0.05);
      if (!match) {
        match = findBestSubsetMatch<PennylaneInvoice>(gTargetTTC, gDate, candPennylane, Math.min(15, gTargetTTC * 0.08));
      }

      if (match) {
        match.originalIndices.forEach(idx => matchedP.add(idx));
        matchedG.add(gIdx);

        const numInv = match.items.length;
        const sumFormatted = match.sumTTC.toFixed(2);
        const gipFormatted = gTargetTTC.toFixed(2);
        const amountsStr = match.items.map(it => `${it.totalTTC.toFixed(2)} €`).join(" + ");
        const numsStr = match.items.map(it => it.numeroFacture || "Sans N°").join(", ");
        const avgSim = match.items.reduce((acc, it) => acc + comparePennylaneWithGipClient(it.tiers, gInv.client).comp.similarity, 0) / numInv;

        const matchReasons = [
          `Même client identifié : "${match.items[0].tiers}"`,
          `Montant cumulé concordant : Les ${numInv} factures Pennylane réunies (${amountsStr} = ${sumFormatted} € TTC) font le montant GIP (${gipFormatted} € TTC)`
        ];

        const discrepancies = [
          `Facturation divisée (${numInv} factures Pennylane : ${numsStr}) pour 1 facture/échéance GIP (${amountsStr} = ${sumFormatted} € TTC)`
        ];
        if (match.avgDateDiffDays > 1) {
          discrepancies.push(`Écart de date moyen : ${match.avgDateDiffDays} jour(s)`);
        }
        if (Math.abs(match.diffTTC) > 0.05) {
          discrepancies.push(`Écart sur le total cumulé : ${match.diffTTC > 0 ? "+" : ""}${match.diffTTC.toFixed(2)} € TTC`);
        }

        reconciledPairs.push({
          id: `split_pennylane_${gIdx}_${match.originalIndices.join("_")}`,
          level: "erroneous",
          splitType: "pennylane_split",
          pennylaneInvoice: match.items[0],
          groupedPennylaneInvoices: match.items,
          gipInvoice: gInv,
          clientSimilarity: avgSim,
          priceDiffTTC: match.diffTTC,
          priceDiffHT: Math.round((match.sumHT - gInv.montantHT) * 100) / 100,
          dateDiffDays: match.avgDateDiffDays,
          invoiceNumberMatch: false,
          matchReasons,
          discrepancies
        });
      }
    }
  }

  // 2. Phase B: 1 Pennylane invoice = N GIP invoices/échéances
  for (let pIdx = 0; pIdx < pennylaneInvoices.length; pIdx++) {
    if (matchedP.has(pIdx)) continue;
    const pInv = pennylaneInvoices[pIdx];
    const pTargetTTC = Number(pInv.totalTTC || 0);
    const pDate = pInv.date || "";

    // Candidate GIP invoices that are unmatched and have matching client
    const candGip: { item: GipInvoiceItem; originalIndex: number }[] = [];
    for (let gIdx = 0; gIdx < gipInvoices.length; gIdx++) {
      if (matchedG.has(gIdx)) continue;
      const gInv = gipInvoices[gIdx];
      const { comp: clientComp } = comparePennylaneWithGipClient(pInv.tiers, gInv.client);
      if (clientComp.similarity >= 0.40) {
        candGip.push({ item: gInv, originalIndex: gIdx });
      }
    }

    if (candGip.length >= 2) {
      let match = findBestSubsetMatch<GipInvoiceItem>(pTargetTTC, pDate, candGip, 0.05);
      if (!match) {
        match = findBestSubsetMatch<GipInvoiceItem>(pTargetTTC, pDate, candGip, Math.min(15, pTargetTTC * 0.08));
      }

      if (match) {
        match.originalIndices.forEach(idx => matchedG.add(idx));
        matchedP.add(pIdx);

        const numGip = match.items.length;
        const sumFormatted = match.sumTTC.toFixed(2);
        const penFormatted = pTargetTTC.toFixed(2);
        const amountsStr = match.items.map(it => `${it.montantTTC.toFixed(2)} €`).join(" + ");
        const numsStr = match.items.map(it => it.numeroFacture || "Sans N°").join(", ");
        const avgSim = match.items.reduce((acc, it) => acc + comparePennylaneWithGipClient(pInv.tiers, it.client).comp.similarity, 0) / numGip;

        const matchReasons = [
          `Même client : "${pInv.tiers}"`,
          `Montant cumulé concordant : Les ${numGip} échéances GIP réunies (${amountsStr} = ${sumFormatted} € TTC) font le montant Pennylane (${penFormatted} € TTC)`
        ];

        const discrepancies = [
          `Règlement fractionné : 1 facture Pennylane (${pInv.numeroFacture || "Sans N°"}) regroupe ${numGip} pièces/échéances GIP (${amountsStr} = ${sumFormatted} € TTC)`
        ];
        if (match.avgDateDiffDays > 1) {
          discrepancies.push(`Écart de date moyen : ${match.avgDateDiffDays} jour(s)`);
        }
        if (Math.abs(match.diffTTC) > 0.05) {
          discrepancies.push(`Écart sur le total cumulé : ${match.diffTTC > 0 ? "+" : ""}${match.diffTTC.toFixed(2)} € TTC`);
        }

        reconciledPairs.push({
          id: `split_gip_${pIdx}_${match.originalIndices.join("_")}`,
          level: "erroneous",
          splitType: "gip_split",
          pennylaneInvoice: pInv,
          gipInvoice: match.items[0],
          groupedGipInvoices: match.items,
          clientSimilarity: avgSim,
          priceDiffTTC: -match.diffTTC,
          priceDiffHT: Math.round((pInv.totalHT - match.sumHT) * 100) / 100,
          dateDiffDays: match.avgDateDiffDays,
          invoiceNumberMatch: false,
          matchReasons,
          discrepancies
        });
      }
    }
  }

  // Add unlinked Pennylane invoices (Missing in GIP)
  for (let pIdx = 0; pIdx < pennylaneInvoices.length; pIdx++) {
    if (!matchedP.has(pIdx)) {
      const pInv = pennylaneInvoices[pIdx];
      reconciledPairs.push({
        id: `unlinked_pennylane_${pIdx}`,
        level: "unlinked",
        pennylaneInvoice: pInv,
        gipInvoice: null,
        clientSimilarity: 0,
        priceDiffTTC: pInv.totalTTC,
        priceDiffHT: pInv.totalHT,
        dateDiffDays: 0,
        invoiceNumberMatch: false,
        matchReasons: [],
        discrepancies: ["Facture présente dans Pennylane mais absente dans le logiciel GIP"]
      });
    }
  }

  // Add unlinked GIP invoices (Missing in Pennylane)
  for (let gIdx = 0; gIdx < gipInvoices.length; gIdx++) {
    if (!matchedG.has(gIdx)) {
      const gInv = gipInvoices[gIdx];
      reconciledPairs.push({
        id: `unlinked_gip_${gIdx}`,
        level: "unlinked",
        pennylaneInvoice: null,
        gipInvoice: gInv,
        clientSimilarity: 0,
        priceDiffTTC: -gInv.montantTTC,
        priceDiffHT: -gInv.montantHT,
        dateDiffDays: 0,
        invoiceNumberMatch: false,
        matchReasons: [],
        discrepancies: ["Facture / échéance enregistrée dans GIP mais absente de l'export Pennylane"]
      });
    }
  }

  const perfectCount = reconciledPairs.filter(r => r.level === "perfect").length;
  const partialCount = reconciledPairs.filter(r => r.level === "partial").length;
  const erroneousCount = reconciledPairs.filter(r => r.level === "erroneous").length;
  const unlinkedPennylaneCount = reconciledPairs.filter(r => r.level === "unlinked" && r.pennylaneInvoice && !r.gipInvoice).length;
  const unlinkedGipCount = reconciledPairs.filter(r => r.level === "unlinked" && !r.pennylaneInvoice && r.gipInvoice).length;

  const totalAmountPennylaneTTC = Math.round(pennylaneInvoices.reduce((acc, p) => acc + (p.totalTTC || 0), 0) * 100) / 100;
  const totalAmountGipTTC = Math.round(gipInvoices.reduce((acc, g) => acc + (g.montantTTC || 0), 0) * 100) / 100;

  return {
    pairs: reconciledPairs,
    summary: {
      totalPennylane: pennylaneInvoices.length,
      totalGip: gipInvoices.length,
      perfectCount,
      partialCount,
      erroneousCount,
      unlinkedPennylaneCount,
      unlinkedGipCount,
      totalAmountPennylaneTTC,
      totalAmountGipTTC
    }
  };
}
