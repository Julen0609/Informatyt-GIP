"use client";

import { supabase } from "@/lib/supabase";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(val: string | null | undefined): boolean {
  return Boolean(val && UUID_REGEX.test(val.trim()));
}

export function resolveIdRef(val: string | null | undefined, refMap?: Map<string, any>): string {
  const raw = (val || "").trim();
  if (!raw) return "";
  if (raw.startsWith("temp:") && refMap) {
    const resolved = refMap.get(raw);
    if (typeof resolved === "string" && resolved) return resolved;
  }
  return raw;
}

export function validationError(message: string): Error {
  const err = new Error(message);
  (err as any).isValidationError = true;
  return err;
}

export function emitRadiation(
  targetType: string,
  targetId: string,
  title: string,
  toolName: string,
  parameters: Record<string, any>
) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent("nemesia-radiation", {
      detail: {
        targetType,
        targetId,
        title,
        action: { toolName, parameters },
      },
    })
  );
}

export function normalizeSearchText(str: string): string {
  return (str || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’`\-_.,/\\()]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const dp: number[] = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = i - 1;
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[b.length];
}

export function scoreEntityMatch(query: string, fields: Array<string | null | undefined>): number {
  const normQuery = normalizeSearchText(query);
  if (!normQuery) return 0;
  const compactQuery = normQuery.replace(/\s+/g, "");

  const cleanFields = fields.map((f) => normalizeSearchText(f || "")).filter(Boolean);
  if (cleanFields.length === 0) return 0;

  const combinedText = cleanFields.join(" ");
  const combinedCompact = combinedText.replace(/\s+/g, "");

  for (const field of cleanFields) {
    const fCompact = field.replace(/\s+/g, "");
    if (fCompact === compactQuery) return 1.0;
    if (fCompact.length >= 4 && (fCompact.includes(compactQuery) || compactQuery.includes(fCompact))) {
      return 0.92;
    }
  }
  if (combinedCompact.includes(compactQuery)) return 0.9;

  const rawTokens = normQuery.split(" ").filter(Boolean);
  const qTokens: string[] = [];
  for (let i = 0; i < rawTokens.length; i++) {
    if (rawTokens[i].length <= 2 && i + 1 < rawTokens.length) {
      qTokens.push(rawTokens[i] + rawTokens[i + 1]);
      i += 1;
    } else {
      qTokens.push(rawTokens[i]);
    }
  }

  const targetTokens = combinedText.split(" ").filter(Boolean);
  if (qTokens.length === 0 || targetTokens.length === 0) return 0;

  let totalTokenScore = 0;
  for (const qt of qTokens) {
    let bestToken = 0;
    for (const tt of targetTokens) {
      if (tt === qt) {
        bestToken = 1.0;
        break;
      }
      if (tt.startsWith(qt) || qt.startsWith(tt)) {
        bestToken = Math.max(bestToken, 0.88);
        continue;
      }
      if (tt.includes(qt) || qt.includes(tt)) {
        bestToken = Math.max(bestToken, 0.8);
        continue;
      }
      const maxLen = Math.max(qt.length, tt.length);
      if (maxLen >= 3) {
        const dist = levenshteinDistance(qt, tt);
        const sim = 1 - dist / maxLen;
        if (sim >= 0.55) {
          bestToken = Math.max(bestToken, sim);
        }
      }
    }
    totalTokenScore += bestToken;
  }

  return totalTokenScore / qTokens.length;
}

export function findBestEntityMatch<T>(
  query: string,
  items: T[],
  getFields: (item: T) => Array<string | null | undefined>,
  threshold = 0.45
): { best: T | null; bestScore: number; topCandidates: Array<{ item: T; score: number }> } {
  const scored = items
    .map((item) => ({ item, score: scoreEntityMatch(query, getFields(item)) }))
    .sort((a, b) => b.score - a.score);

  const best = scored[0] && scored[0].score >= threshold ? scored[0].item : null;
  return {
    best,
    bestScore: scored[0]?.score ?? 0,
    topCandidates: scored.filter((s) => s.score >= 0.2).slice(0, 5),
  };
}

export function formatClientDisplayName(c: any): string {
  const fullName = [c?.prenom, c?.nom].filter(Boolean).join(" ").trim();
  if (c?.societe && fullName) return `${c.societe} (${fullName})`;
  return c?.societe || fullName || c?.email || c?.id || "Client";
}

export async function resolveClient(idOrQuery: string, refMap?: Map<string, any>) {
  const resolved = resolveIdRef(idOrQuery, refMap);
  if (!resolved) throw validationError("Veuillez préciser un identifiant ou un nom de client.");

  if (isUuid(resolved)) {
    const { data, error } = await supabase
      .from("clients" as any)
      .select("*, telephones_client(*)")
      .eq("id", resolved)
      .maybeSingle();
    if (error) throw error;
    if (!data) throw validationError(`Aucun client trouvé avec l'identifiant "${resolved}".`);
    return data as any;
  }

  const { data: allClients, error } = await supabase
    .from("clients" as any)
    .select("id, nom, prenom, societe, email, ville, code_postal, is_archived, telephones_client(numero, titre, nom, prenom)")
    .limit(1000);
  if (error) throw error;

  const list = ((allClients as any[]) || []).filter((c) => !c.is_archived);
  const { best, topCandidates } = findBestEntityMatch(resolved, list, (c) => [
    c.societe,
    c.nom,
    c.prenom,
    `${c.prenom || ""} ${c.nom || ""}`,
    c.email,
    c.ville,
    ...(c.telephones_client || []).map((t: any) => t.numero),
  ]);

  if (!best) {
    const suggestions = topCandidates
      .map((s) => `- ${formatClientDisplayName(s.item)} (id: ${s.item.id})`)
      .join("\n");
    throw validationError(
      suggestions
        ? `Aucun client exact trouvé pour "${idOrQuery}". Candidats proches :\n${suggestions}`
        : `Aucun client trouvé correspondant à "${idOrQuery}".`
    );
  }
  return best;
}

export async function resolveTechnicien(idOrQuery: string, refMap?: Map<string, any>) {
  const resolved = resolveIdRef(idOrQuery, refMap);
  if (!resolved) throw validationError("Veuillez préciser un technicien.");

  if (isUuid(resolved)) {
    const { data, error } = await supabase.from("techniciens" as any).select("*").eq("id", resolved).maybeSingle();
    if (error) throw error;
    if (!data) throw validationError(`Aucun technicien trouvé avec l'ID "${resolved}".`);
    return data as any;
  }

  const { data: techs, error } = await supabase.from("techniciens" as any).select("*");
  if (error) throw error;
  const list = (techs as any[]) || [];
  const { best, topCandidates } = findBestEntityMatch(resolved, list, (t) => [
    t.prenom,
    t.nom,
    `${t.prenom || ""} ${t.nom || ""}`,
    t.email,
  ]);
  if (!best) {
    const suggestions = topCandidates
      .map((s) => `- ${[s.item.prenom, s.item.nom].filter(Boolean).join(" ")} (id: ${s.item.id})`)
      .join("\n");
    throw validationError(
      suggestions
        ? `Aucun technicien exact trouvé pour "${idOrQuery}". Candidats proches :\n${suggestions}`
        : `Aucun technicien trouvé pour "${idOrQuery}".`
    );
  }
  return best;
}

export async function resolveProduitType(idOrQuery: string, refMap?: Map<string, any>) {
  const resolved = resolveIdRef(idOrQuery, refMap);
  if (!resolved) throw validationError("Veuillez préciser un produit du catalogue.");

  if (isUuid(resolved)) {
    const { data, error } = await supabase.from("produits_types" as any).select("*").eq("id", resolved).maybeSingle();
    if (error) throw error;
    if (!data) throw validationError(`Aucun produit catalogue trouvé avec l'ID "${resolved}".`);
    return data as any;
  }

  const { data: items, error } = await supabase.from("produits_types" as any).select("*");
  if (error) throw error;
  const { best, topCandidates } = findBestEntityMatch(resolved, (items as any[]) || [], (p) => [p.nom, p.description]);
  if (!best) {
    const suggestions = topCandidates.map((s) => `- ${s.item.nom} (${s.item.prix_vente_ht}€ HT, id: ${s.item.id})`).join("\n");
    throw validationError(
      suggestions
        ? `Produit "${idOrQuery}" introuvable. Candidats proches :\n${suggestions}`
        : `Aucun produit trouvé pour "${idOrQuery}".`
    );
  }
  return best;
}

export async function resolvePrestationType(idOrQuery: string, refMap?: Map<string, any>) {
  const resolved = resolveIdRef(idOrQuery, refMap);
  if (!resolved) throw validationError("Veuillez préciser un service du catalogue.");

  if (isUuid(resolved)) {
    const { data, error } = await supabase
      .from("interventions_types_sur_site" as any)
      .select("*")
      .eq("id", resolved)
      .maybeSingle();
    if (error) throw error;
    if (!data) throw validationError(`Aucun service catalogue trouvé avec l'ID "${resolved}".`);
    return data as any;
  }

  const { data: items, error } = await supabase.from("interventions_types_sur_site" as any).select("*");
  if (error) throw error;
  const { best, topCandidates } = findBestEntityMatch(resolved, (items as any[]) || [], (p) => [p.nom, p.description]);
  if (!best) {
    const suggestions = topCandidates.map((s) => `- ${s.item.nom} (${s.item.prix_ht}€ HT, id: ${s.item.id})`).join("\n");
    throw validationError(
      suggestions
        ? `Service "${idOrQuery}" introuvable. Candidats proches :\n${suggestions}`
        : `Aucun service trouvé pour "${idOrQuery}".`
    );
  }
  return best;
}

export async function resolveCatalogueGroup(idOrQuery: string, refMap?: Map<string, any>) {
  const resolved = resolveIdRef(idOrQuery, refMap);
  if (!resolved) throw validationError("Veuillez préciser un groupe de catalogue.");

  if (isUuid(resolved)) {
    const { data, error } = await supabase.from("catalogue_groupes" as any).select("*").eq("id", resolved).maybeSingle();
    if (error) throw error;
    if (!data) throw validationError(`Aucun groupe de catalogue trouvé avec l'ID "${resolved}".`);
    return data as any;
  }

  const { data: items, error } = await supabase.from("catalogue_groupes" as any).select("*");
  if (error) throw error;
  const { best, topCandidates } = findBestEntityMatch(resolved, (items as any[]) || [], (g) => [g.nom]);
  if (!best) {
    const suggestions = topCandidates.map((s) => `- ${s.item.nom} (id: ${s.item.id})`).join("\n");
    throw validationError(
      suggestions
        ? `Groupe "${idOrQuery}" introuvable. Candidats proches :\n${suggestions}`
        : `Aucun groupe de catalogue trouvé pour "${idOrQuery}".`
    );
  }
  return best;
}

export async function resolveMateriel(idOrQuery: string, clientId?: string, refMap?: Map<string, any>) {
  const resolved = resolveIdRef(idOrQuery, refMap);
  if (!resolved) throw validationError("Veuillez préciser un appareil/matériel.");

  if (isUuid(resolved)) {
    const { data, error } = await supabase.from("materiels" as any).select("*").eq("id", resolved).maybeSingle();
    if (error) throw error;
    if (!data) throw validationError(`Aucun matériel trouvé avec l'ID "${resolved}".`);
    return data as any;
  }

  let q = supabase.from("materiels" as any).select("*");
  if (clientId) q = q.eq("client_id", clientId);
  const { data: items, error } = await q.limit(500);
  if (error) throw error;
  const { best, topCandidates } = findBestEntityMatch(resolved, (items as any[]) || [], (m) => [
    m.marque,
    m.modele,
    m.reference,
    m.numero_serie,
    m.emc,
  ]);
  if (!best) {
    const suggestions = topCandidates
      .map((s) => `- ${[s.item.marque, s.item.modele, s.item.reference].filter(Boolean).join(" ")} (id: ${s.item.id})`)
      .join("\n");
    throw validationError(
      suggestions
        ? `Matériel "${idOrQuery}" introuvable. Candidats proches :\n${suggestions}`
        : `Aucun matériel trouvé pour "${idOrQuery}".`
    );
  }
  return best;
}

export async function recalcAndSyncInterventionHeader(interventionId: string) {
  const { data: inter, error: interErr } = await supabase
    .from("interventions_sur_site" as any)
    .select("*")
    .eq("id", interventionId)
    .single();
  if (interErr || !inter) throw interErr || new Error("Intervention introuvable.");

  const [
    { data: lines, error: lErr },
    { data: prods, error: pErr },
    { data: abos, error: aErr },
    { data: tickets, error: tErr },
    { data: prestas, error: peErr },
  ] = await Promise.all([
    supabase.from("interventions_lignes_sur_site" as any).select("*").eq("intervention_id", interventionId),
    supabase.from("produits_intervention" as any).select("*").eq("intervention_sur_site_id", interventionId),
    supabase.from("abonnements" as any).select("*").eq("intervention_id", interventionId),
    supabase.from("magic_tickets" as any).select("*").eq("intervention_id", interventionId),
    supabase.from("inter_presta" as any).select("*").eq("intervention_sur_site_id", interventionId),
  ]);
  if (lErr) throw lErr;
  if (pErr) throw pErr;
  if (aErr) throw aErr;
  if (tErr) throw tErr;
  if (peErr) throw peErr;

  const caPrestations = ((lines as any[]) || []).reduce((acc, l) => {
    if (l.is_offert) return acc;
    const lineTotal = (Number(l.prix_ht) || 0) * (Number(l.quantite) || 1) - (Number(l.remise) || 0);
    return acc + Math.max(0, lineTotal);
  }, 0) + ((prestas as any[]) || []).reduce((acc, p) => {
    if (p.is_offert) return acc;
    return acc + Math.max(0, (Number(p.prix_vente) || 0) - (Number(p.remise) || 0));
  }, 0);

  const caProduits = ((prods as any[]) || []).reduce((acc, pr) => {
    if (pr.is_offert) return acc;
    const lineTotal = (Number(pr.prix_unitaire) || 0) * (Number(pr.quantite) || 1) - (Number(pr.remise) || 0);
    return acc + lineTotal;
  }, 0);

  const caAntivirus = ((abos as any[]) || []).reduce((acc, ab) => {
    if (ab.is_gift) return acc;
    return acc + Math.max(0, (Number(ab.prix_client) || 0) - (Number(ab.remise) || 0));
  }, 0);

  const caTickets = ((tickets as any[]) || []).reduce((acc, tk) => {
    if (tk.is_offert) return acc;
    return acc + Math.max(0, (Number(tk.prix) || 0) - (Number(tk.remise) || 0));
  }, 0);

  const totalCaHt = Math.round((caPrestations + caProduits + caAntivirus + caTickets) * 100) / 100;
  const chargesPrestations = ((prestas as any[]) || []).reduce((acc, p) => acc + (Number(p.cout_prestation) || 0), 0);
  const chargesMateriel = ((prods as any[]) || []).reduce(
    (acc, pr) => acc + (Number(pr.prix_achat) || 0) * (Number(pr.quantite) || 1),
    0
  );
  const totalChargesHt = Math.round((chargesPrestations + chargesMateriel) * 100) / 100;
  const totalMargeHt = Math.round((totalCaHt - totalChargesHt) * 100) / 100;

  const { error: updErr } = await supabase
    .from("interventions_sur_site" as any)
    .update({
      ca_prestations_ht: Math.round(caPrestations * 100) / 100,
      ca_produits_ht: Math.round(caProduits * 100) / 100,
      ca_antivirus_ht: Math.round(caAntivirus * 100) / 100,
      ca_tickets_ht: Math.round(caTickets * 100) / 100,
      total_ca_ht: totalCaHt,
      charges_prestations_ht: Math.round(chargesPrestations * 100) / 100,
      charges_materiel_ht: Math.round(chargesMateriel * 100) / 100,
      total_charges_ht: totalChargesHt,
      total_marge_ht: totalMargeHt,
    })
    .eq("id", interventionId);
  if (updErr) throw updErr;

  const isSansTva = Boolean((inter as any).is_sans_tva);
  const totalTtc = isSansTva ? totalCaHt : Math.round(totalCaHt * 1.2 * 100) / 100;

  return { inter: inter as any, totalCaHt, totalTtc, isSansTva };
}

