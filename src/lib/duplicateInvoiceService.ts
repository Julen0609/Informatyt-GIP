import { supabase } from "@/lib/supabase";

export interface ExistingInvoiceMatch {
  id: string;
  numero_facture: string;
  date_du_bon: string | null;
  total_ca_ht: number;
  clientName?: string;
  client?: {
    nom?: string | null;
    prenom?: string | null;
    societe?: string | null;
  } | null;
}

/**
 * Checks if an intervention with the same invoice number (case-insensitive) already exists in the database.
 * Returns information about the existing match if found.
 */
export async function checkDuplicateInvoice(
  numeroFacture: string | null | undefined,
  currentInterventionId?: string | null
): Promise<{ isDuplicate: boolean; match: ExistingInvoiceMatch | null }> {
  if (!numeroFacture) return { isDuplicate: false, match: null };

  const trimmed = numeroFacture.trim();
  // Ignore empty or placeholder strings like "F-" or single characters
  if (!trimmed || trimmed === "F-" || trimmed === "F" || trimmed.length < 2) {
    return { isDuplicate: false, match: null };
  }

  try {
    let payQ = supabase
      .from("paiement_interventions" as any)
      .select(`
        id,
        numero_facture,
        intervention_id,
        interventions_sur_site (
          id,
          date_du_bon,
          created_at,
          total_ca_ht,
          clients (nom, prenom, societe)
        )
      `)
      .ilike("numero_facture", trimmed);

    if (currentInterventionId) {
      payQ = payQ.neq("intervention_id", currentInterventionId);
    }

    const { data: payMatch, error: payErr } = await payQ.limit(1).maybeSingle();
    if (!payErr && payMatch && (payMatch as any).interventions_sur_site) {
      const row = (payMatch as any).interventions_sur_site;
      const clientData = Array.isArray(row.clients) ? row.clients[0] : row.clients;
      let clientName = "Client inconnu";
      if (clientData) {
        if (clientData.societe && clientData.societe.trim()) {
          clientName = clientData.societe.trim();
          const contact = `${clientData.prenom || ""} ${clientData.nom || ""}`.trim();
          if (contact) clientName += ` (${contact})`;
        } else {
          const contact = `${clientData.prenom || ""} ${clientData.nom || ""}`.trim();
          if (contact) clientName = contact;
        }
      }
      return {
        isDuplicate: true,
        match: {
          id: row.id,
          numero_facture: (payMatch as any).numero_facture,
          date_du_bon: row.date_du_bon || row.created_at,
          total_ca_ht: Number(row.total_ca_ht) || 0,
          clientName,
          client: clientData
        }
      };
    }

    return { isDuplicate: false, match: null };
  } catch (err) {
    console.error("Error checking duplicate invoice:", err);
    return { isDuplicate: false, match: null };
  }
}
