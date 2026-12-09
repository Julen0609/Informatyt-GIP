/**
 * Client search and "en_lien_avec" tags utility.
 * Handles weighted client search across the entire application:
 * - Priority 1 (High): Direct match on name, prenom, societe, email, phone, address/city.
 * - Priority 2 (Low): Secondary match inside "en_lien_avec" tag list.
 * 
 * If a custom sort filter is active (e.g., sort by interventions, date),
 * the existing sort order is strictly preserved.
 */

/**
 * Normalizes the `en_lien_avec` jsonb column into a clean array of strings.
 */
export function normalizeEnLienAvec(val: any): string[] {
  if (!val) return [];
  
  if (Array.isArray(val)) {
    return val
      .map(item => {
        if (typeof item === "string") return item.trim();
        if (item && typeof item === "object") {
          return (item.nom || item.name || item.val || item.label || JSON.stringify(item)).trim();
        }
        return String(item).trim();
      })
      .filter(item => item.length > 0);
  }

  if (typeof val === "string") {
    try {
      const parsed = JSON.parse(val);
      if (Array.isArray(parsed)) return normalizeEnLienAvec(parsed);
    } catch {
      // Comma or semicolon separated fallback
      return val
        .split(/[,;]/)
        .map(s => s.trim())
        .filter(s => s.length > 0);
    }
  }

  return [];
}

/**
 * Merges two lists of tags into a unified list without duplicates (case-insensitive).
 */
export function mergeEnLienAvecArrays(tagsA: any, tagsB: any): string[] {
  const normA = normalizeEnLienAvec(tagsA);
  const normB = normalizeEnLienAvec(tagsB);
  const seen = new Set<string>();
  const result: string[] = [];

  for (const tag of [...normA, ...normB]) {
    const lower = tag.toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      result.push(tag);
    }
  }

  return result;
}

export interface ClientMatchResult {
  matches: boolean;
  priority: number; // 1 = Direct (high priority), 2 = Tag match (lower priority), 0 = No match
  matchedTag?: string;
}

/**
 * Strips accents and converts string to lowercase for resilient comparisons.
 */
export function stripAccents(str?: string | null): string {
  if (!str) return "";
  return String(str)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/**
 * Normalizes phone numbers into searchable variants (+33, 06, raw digits).
 */
export function normalizePhoneForSearch(phone?: string | null): string[] {
  if (!phone) return [];
  const digits = String(phone).replace(/\D/g, "");
  if (!digits) return [];

  const variants = new Set<string>();
  variants.add(digits);

  // If starts with 33 (e.g. 33612345678 -> 0612345678 and 612345678)
  if (digits.startsWith("33") && digits.length >= 3) {
    variants.add("0" + digits.slice(2));
    variants.add(digits.slice(2));
  } else if (digits.startsWith("0") && digits.length >= 2) {
    variants.add("33" + digits.slice(1));
    variants.add(digits.slice(1));
  }

  return Array.from(variants);
}

/**
 * Checks whether a phone number matches a raw search query across formats.
 */
export function matchPhoneNumber(clientPhone?: string | null, rawQuery?: string | null): boolean {
  if (!clientPhone || !rawQuery) return false;
  const qDigits = String(rawQuery).replace(/\D/g, "");
  if (!qDigits || qDigits.length < 2) return false;

  const clientVariants = normalizePhoneForSearch(clientPhone);
  const queryVariants = normalizePhoneForSearch(rawQuery);

  for (const qv of queryVariants) {
    for (const cv of clientVariants) {
      if (cv.includes(qv)) return true;
    }
  }
  return false;
}

/**
 * Evaluates whether a client matches the query and determines the matching priority.
 */
export function matchClientWithPriority(client: any, rawQuery: string): ClientMatchResult {
  if (!rawQuery || !rawQuery.trim()) {
    return { matches: true, priority: 1 };
  }

  const q = rawQuery.toLowerCase().trim();
  const qNorm = stripAccents(rawQuery);

  // 1. Direct fields match (Priority 1)
  const nom = stripAccents(client.nom);
  const prenom = stripAccents(client.prenom);
  const societe = stripAccents(client.societe);
  const email = (client.email || "").toLowerCase();
  const ville = stripAccents(client.ville);
  const cp = (client.code_postal || "").toLowerCase();
  const adresse = stripAccents(client.adresse);

  const directFullName1 = `${prenom} ${nom}`.trim();
  const directFullName2 = `${nom} ${prenom}`.trim();

  const phoneMatch = matchPhoneNumber(client.phone, rawQuery) || (client.phone && client.phone.toLowerCase().includes(q));

  const telArray = client.telephones_client || [];
  const telsMatch = Array.isArray(telArray) && telArray.some((t: any) => {
    const num = (t.numero || "").toLowerCase().replace(/[\s.-]/g, "");
    const qClean = q.replace(/[\s.-]/g, "");
    const nomPart = stripAccents(t.nom);
    const prenomPart = stripAccents(t.prenom);
    const subPhoneMatch = matchPhoneNumber(t.numero, rawQuery);
    return (
      subPhoneMatch ||
      (num && qClean && num.includes(qClean)) ||
      (t.numero && t.numero.toLowerCase().includes(q)) ||
      (nomPart && nomPart.includes(qNorm)) ||
      (prenomPart && prenomPart.includes(qNorm))
    );
  });

  const directMatch =
    nom.includes(qNorm) ||
    prenom.includes(qNorm) ||
    societe.includes(qNorm) ||
    directFullName1.includes(qNorm) ||
    directFullName2.includes(qNorm) ||
    email.includes(q) ||
    adresse.includes(qNorm) ||
    ville.includes(qNorm) ||
    cp.includes(q) ||
    phoneMatch ||
    telsMatch;

  if (directMatch) {
    return { matches: true, priority: 1 };
  }

  // 2. Tag "en_lien_avec" match (Priority 2)
  const tags = normalizeEnLienAvec(client.en_lien_avec);
  const matchedTag = tags.find(tag => stripAccents(tag).includes(qNorm));

  if (matchedTag) {
    return { matches: true, priority: 2, matchedTag };
  }

  return { matches: false, priority: 0 };
}

/**
 * Searches and sorts a client array.
 * If hasCustomSort is true, existing ordering is preserved.
 * Otherwise, priority 1 matches come first, followed by priority 2 matches.
 */
export function searchAndSortClients<T extends any>(
  clients: T[],
  rawQuery: string,
  options?: {
    hasCustomSort?: boolean;
    secondarySort?: (a: T, b: T) => number;
  }
): T[] {
  if (!rawQuery || !rawQuery.trim()) {
    return clients;
  }

  const matchedItems: { client: T; priority: number; matchedTag?: string }[] = [];

  for (const client of clients) {
    const match = matchClientWithPriority(client, rawQuery);
    if (match.matches) {
      matchedItems.push({ client, priority: match.priority, matchedTag: match.matchedTag });
    }
  }

  // If a custom sort order filter is active, do not change relative ordering
  if (options?.hasCustomSort) {
    return matchedItems.map(item => item.client);
  }

  // Sort by priority (1 first, then 2)
  matchedItems.sort((a, b) => {
    if (a.priority !== b.priority) {
      return a.priority - b.priority;
    }
    if (options?.secondarySort) {
      return options.secondarySort(a.client, b.client);
    }
    return 0;
  });

  return matchedItems.map(item => item.client);
}
