import { supabase } from "./supabase";
import { normalizeString, stringSimilarity } from "./matchingUtils";

export interface DuplicateCheckParams {
  clientId: string;
  targetDate: string | Date;
  totalHT: number;
  totalTTC?: number;
  currentInterventionId?: string | null;
  lines?: Array<{
    nom?: string;
    nom_prestation?: string;
    nom_produit?: string;
    nom_abonnement?: string;
    prix_ht?: number;
    prix_client?: number;
    quantite?: number;
  }>;
}

export interface CandidateInterventionMatch {
  id: string;
  date_du_bon: string | null;
  created_at: string;
  total_ca_ht: number;
  numero_facture: string | null;
  notes: string | null;
  is_sans_tva: boolean;
  is_termine: boolean;
  beneficiaire_nom?: string;
  vendeur_nom?: string;
  linesSummary: string[];
}

export interface DuplicateCheckResult {
  isDuplicateLikely: boolean;
  similarityScore: number; // 0 to 100
  bestMatch: CandidateInterventionMatch | null;
  reasons: string[];
  allCandidatesEvaluatedCount: number;
}

/**
 * Compare une intervention en cours de création avec les interventions existantes du client
 * dans un rayon de ±15 jours (hors interventions en séries / récurrentes).
 */
export async function checkForDuplicateIntervention(
  params: DuplicateCheckParams
): Promise<DuplicateCheckResult> {
  const {
    clientId,
    targetDate,
    totalHT,
    currentInterventionId,
    lines = []
  } = params;

  if (!clientId) {
    return {
      isDuplicateLikely: false,
      similarityScore: 0,
      bestMatch: null,
      reasons: [],
      allCandidatesEvaluatedCount: 0
    };
  }

  try {
    // 1. Détermination de la date cible
    const targetDateObj = targetDate
      ? (typeof targetDate === "string" ? new Date(targetDate) : targetDate)
      : new Date();
    
    if (isNaN(targetDateObj.getTime())) {
      return {
        isDuplicateLikely: false,
        similarityScore: 0,
        bestMatch: null,
        reasons: [],
        allCandidatesEvaluatedCount: 0
      };
    }

    // Intervalle ±15 jours
    const minDate = new Date(targetDateObj.getTime() - 16 * 24 * 60 * 60 * 1000).toISOString();
    const maxDate = new Date(targetDateObj.getTime() + 16 * 24 * 60 * 60 * 1000).toISOString();

    // 2. Requête Supabase pour récupérer les interventions du client
    const { data: rawCandidates, error } = await supabase
      .from("interventions_sur_site" as any)
      .select(`
        id,
        date_du_bon,
        created_at,
        total_ca_ht,
        ca_prestations_ht,
        notes,
        is_sans_tva,
        is_termine,
        beneficiaire_id,
        vendeur_id,
        technicien_id,
        recurring_group_id,
        paiement_interventions ( id, numero_facture ),
        interventions_lignes_sur_site ( id, nom_prestation, prix_ht, quantite ),
        produits_intervention ( id, nom_produit, prix_unitaire, quantite ),
        abonnements_vente_intervention ( id, nom_abonnement, prix_unitaire, quantite ),
        abonnements ( id, nom_abonnement, prix_client ),
        magic_tickets ( id, minutes_achetees, prix )
      `)
      .eq("client_id", clientId);

    if (error) {
      console.warn("Error querying existing interventions for duplicate check:", error);
      return {
        isDuplicateLikely: false,
        similarityScore: 0,
        bestMatch: null,
        reasons: [],
        allCandidatesEvaluatedCount: 0
      };
    }

    if (!rawCandidates || rawCandidates.length === 0) {
      return {
        isDuplicateLikely: false,
        similarityScore: 0,
        bestMatch: null,
        reasons: [],
        allCandidatesEvaluatedCount: 0
      };
    }

    // 3. Normalisation des noms des lignes en cours
    const targetItemNames = lines
      .map(l => l.nom || l.nom_prestation || l.nom_produit || l.nom_abonnement || "")
      .filter(Boolean)
      .map(n => normalizeString(n));

    let highestScore = 0;
    let bestCandidate: CandidateInterventionMatch | null = null;
    let bestReasons: string[] = [];
    let evaluatedCount = 0;

    for (const cand of rawCandidates as any[]) {
      // Ignorer l'intervention en cours si ID fourni
      if (currentInterventionId && cand.id === currentInterventionId) continue;

      // Ignorer les interventions en séries / récurrentes
      if (cand.recurring_group_id) continue;

      // Déterminer la date de l'intervention existante
      const candDateStr = cand.date_du_bon || cand.created_at;
      if (!candDateStr) continue;
      const candDateObj = new Date(candDateStr);
      if (isNaN(candDateObj.getTime())) continue;

      // Vérifier la fenêtre de 15 jours
      const diffMs = Math.abs(candDateObj.getTime() - targetDateObj.getTime());
      const diffDays = diffMs / (1000 * 60 * 60 * 24);

      if (diffDays > 15.5) continue;

      evaluatedCount++;

      // 4. Calcul du score

      // A. Score Date (0 à 40)
      let dateScore = 0;
      let dateReason = "";
      if (diffDays <= 0.5) {
        dateScore = 40;
        dateReason = "Date identique (même jour)";
      } else if (diffDays <= 1.5) {
        dateScore = 35;
        dateReason = "Écart de 1 jour seulement";
      } else if (diffDays <= 3.5) {
        dateScore = 30;
        dateReason = `Écart de ${Math.round(diffDays)} jours`;
      } else if (diffDays <= 7.5) {
        dateScore = 20;
        dateReason = `Écart de ${Math.round(diffDays)} jours (moins d'une semaine)`;
      } else if (diffDays <= 15.5) {
        dateScore = 10;
        dateReason = `Écart de ${Math.round(diffDays)} jours`;
      }

      // B. Score Montant (0 à 40)
      let amountScore = 0;
      let amountReason = "";
      const candTotalHT = Number(cand.total_ca_ht) || 0;
      const targetHT = Number(totalHT) || 0;
      const diffHT = Math.abs(candTotalHT - targetHT);

      if (diffHT < 0.01) {
        amountScore = 40;
        amountReason = `Montant HT strictement identique (${targetHT.toFixed(2)} €)`;
      } else if (diffHT <= 5 || (targetHT > 0 && diffHT / targetHT <= 0.05)) {
        amountScore = 25;
        amountReason = `Montant très proche (${candTotalHT.toFixed(2)} € vs ${targetHT.toFixed(2)} €)`;
      } else if (targetHT > 0 && diffHT / targetHT <= 0.15) {
        amountScore = 15;
        amountReason = `Montant similaire (${candTotalHT.toFixed(2)} € vs ${targetHT.toFixed(2)} €)`;
      }

      // C. Score Éléments en commun (0 à 40)
      const candLines: string[] = [];
      if (Array.isArray(cand.interventions_lignes_sur_site)) {
        cand.interventions_lignes_sur_site.forEach((s: any) => s.nom_prestation && candLines.push(s.nom_prestation));
      }
      if (Array.isArray(cand.produits_intervention)) {
        cand.produits_intervention.forEach((p: any) => p.nom_produit && candLines.push(p.nom_produit));
      }
      if (Array.isArray(cand.abonnements_vente_intervention)) {
        cand.abonnements_vente_intervention.forEach((av: any) => av.nom_abonnement && candLines.push(av.nom_abonnement));
      }
      if (Array.isArray(cand.abonnements)) {
        cand.abonnements.forEach((a: any) => a.nom_abonnement && candLines.push(a.nom_abonnement));
      }
      if (Array.isArray(cand.magic_tickets)) {
        cand.magic_tickets.forEach((t: any) => candLines.push(t.nom || (t.minutes_achetees ? `Ticket ${t.minutes_achetees} min` : "Ticket")));
      }

      const candItemNames = candLines.map(n => normalizeString(n)).filter(Boolean);

      let itemsScore = 0;
      let itemsReason = "";
      const commonMatches: string[] = [];

      if (targetItemNames.length > 0 && candItemNames.length > 0) {
        for (const tName of targetItemNames) {
          const match = candItemNames.find(cName => cName === tName || stringSimilarity(cName, tName) >= 0.85);
          if (match) {
            commonMatches.push(tName);
          }
        }

        const totalItemsCount = Math.max(targetItemNames.length, candItemNames.length);
        const overlapRatio = commonMatches.length / totalItemsCount;

        if (overlapRatio >= 0.9) {
          itemsScore = 40;
          itemsReason = "Lignes / Prestations 100% identiques";
        } else if (overlapRatio >= 0.5) {
          itemsScore = 30;
          itemsReason = `${commonMatches.length} élément(s) en commun (majorité)`;
        } else if (commonMatches.length >= 1) {
          itemsScore = 15;
          itemsReason = `${commonMatches.length} élément(s) en commun (${commonMatches.slice(0, 2).join(", ")})`;
        }
      }

      // Calcul du score global avec règles de boost
      let totalCandidateScore = dateScore + amountScore + itemsScore;

      // Règle spécifique : si montant identique et date proche (<= 7 jours), score boosté
      if (amountScore === 40 && dateScore >= 20) {
        totalCandidateScore = Math.max(totalCandidateScore, 75);
      }
      // Règle spécifique : si même jour et montant identique
      if (amountScore === 40 && dateScore >= 35) {
        totalCandidateScore = Math.max(totalCandidateScore, 85);
      }
      // Règle spécifique : si mêmes lignes et date proche
      if (itemsScore >= 35 && dateScore >= 20) {
        totalCandidateScore = Math.max(totalCandidateScore, 75);
      }

      totalCandidateScore = Math.min(100, totalCandidateScore);

      if (totalCandidateScore > highestScore) {
        highestScore = totalCandidateScore;
        const currentReasons: string[] = [];
        if (amountReason) currentReasons.push(amountReason);
        if (dateReason) currentReasons.push(dateReason);
        if (itemsReason) currentReasons.push(itemsReason);

        bestReasons = currentReasons;
        const candInvoices = ((cand.paiement_interventions || []) as any[])
          .map(p => p.numero_facture)
          .filter((n): n is string => Boolean(n && n.trim() && n.trim() !== "F-"));
        const candNumFacture = candInvoices.length > 0 ? candInvoices.join(", ") : (cand.numero_facture || null);

        bestCandidate = {
          id: cand.id,
          date_du_bon: cand.date_du_bon,
          created_at: cand.created_at,
          total_ca_ht: candTotalHT,
          numero_facture: candNumFacture,
          notes: cand.notes,
          is_sans_tva: cand.is_sans_tva,
          is_termine: cand.is_termine,
          linesSummary: candLines.slice(0, 6)
        };
      }
    }

    const isDuplicateLikely = highestScore >= 60;

    return {
      isDuplicateLikely,
      similarityScore: Math.round(highestScore),
      bestMatch: bestCandidate,
      reasons: bestReasons,
      allCandidatesEvaluatedCount: evaluatedCount
    };
  } catch (err) {
    console.error("Error in checkForDuplicateIntervention:", err);
    return {
      isDuplicateLikely: false,
      similarityScore: 0,
      bestMatch: null,
      reasons: [],
      allCandidatesEvaluatedCount: 0
    };
  }
}
