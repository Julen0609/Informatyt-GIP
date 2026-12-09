import { supabase } from "@/lib/supabase";
import { PaymentInstallmentLine, PaymentMethod, PaymentStatus, getChronologicalRankMap } from "@/components/PaymentInstallmentsDrawer";

/**
 * Synchronize payment installments for a given intervention in `paiement_interventions` table
 */
export async function syncInterventionPayments(
  interventionId: string,
  installments: PaymentInstallmentLine[],
  defaultDate?: string,
  defaultTotalTtc?: number,
  defaultTotalHt?: number,
  isPaye?: boolean,
  defaultNumeroFacture?: string | null
) {
  // If no installments provided, or if only 1 installment (comptant), ensure its amount matches the intervention total
  let linesToSync: PaymentInstallmentLine[] = (installments && installments.length > 0)
    ? installments.map(i => ({ ...i }))
    : [];

  if (linesToSync.length === 0) {
    linesToSync = [
      {
        date_paiement: defaultDate || new Date().toISOString(),
        montant_ttc: defaultTotalTtc || 0,
        montant_ht: defaultTotalHt || 0,
        statut: (isPaye ? "paye" : "en_attente") as PaymentStatus,
        notes: "Échéance 1/1",
        numero_facture: defaultNumeroFacture && defaultNumeroFacture.trim() !== "F-" ? defaultNumeroFacture.trim() : null
      }
    ];
  } else if (linesToSync.length === 1) {
    // Single payment line: always synchronize amounts with the intervention total, but preserve explicit date_paiement
    const effectiveDate = linesToSync[0].date_paiement || defaultDate || new Date().toISOString();

    linesToSync[0] = {
      ...linesToSync[0],
      date_paiement: effectiveDate,
      montant_ttc: defaultTotalTtc !== undefined ? defaultTotalTtc : linesToSync[0].montant_ttc,
      montant_ht: defaultTotalHt !== undefined ? defaultTotalHt : linesToSync[0].montant_ht,
      statut: isPaye !== undefined ? (isPaye ? "paye" : "en_attente") : (linesToSync[0].statut || "en_attente"),
      notes: linesToSync[0].notes || "Échéance 1/1",
      numero_facture: (linesToSync[0].numero_facture && linesToSync[0].numero_facture.trim() !== "F-")
        ? linesToSync[0].numero_facture.trim()
        : (defaultNumeroFacture && defaultNumeroFacture.trim() !== "F-" ? defaultNumeroFacture.trim() : null)
    };
  }

  // Fallback: If no installment has an invoice number, attribute default/header invoice number to the 1st installment
  const hasAnyInvoice = linesToSync.some(l => l.numero_facture && l.numero_facture.trim() && l.numero_facture.trim() !== "F-");
  if (!hasAnyInvoice && defaultNumeroFacture && defaultNumeroFacture.trim() && defaultNumeroFacture.trim() !== "F-") {
    linesToSync[0].numero_facture = defaultNumeroFacture.trim();
  }

  // 1. Exact amount validation: installments total MUST match intervention total exactly
  const sumTtc = Math.round(linesToSync.reduce((sum, inst) => sum + (Number(inst.montant_ttc) || 0), 0) * 100) / 100;
  const expectedTotalTtc = defaultTotalTtc !== undefined ? Math.round(defaultTotalTtc * 100) / 100 : sumTtc;
  if (Math.abs(sumTtc - expectedTotalTtc) > 0.05) {
    throw new Error(
      `Le montant total des échéances (${sumTtc.toFixed(2)} €) ne correspond pas exactement au montant de l'intervention (${expectedTotalTtc.toFixed(2)} €).`
    );
  }

  // 2. Prepare payloads with chronological Échéance X/Y naming and accurate HT computation
  const rankMap = getChronologicalRankMap(linesToSync);
  const totalHtTarget = defaultTotalHt !== undefined ? defaultTotalHt : (defaultTotalTtc ? defaultTotalTtc / 1.20 : 0);
  const ratioHt = (expectedTotalTtc > 0 && totalHtTarget > 0) ? (totalHtTarget / expectedTotalTtc) : (1 / 1.20);

  let accumulatedHt = 0;
  const payloads = linesToSync.map((inst, index) => {
    const rank = rankMap.get(index) || (index + 1);
    const defaultLabel = `Échéance ${rank}/${linesToSync.length}`;
    const amountTtc = Math.round((Number(inst.montant_ttc) || 0) * 100) / 100;

    // Accurate HT distribution matching totalHtTarget on the last item
    let amountHt: number;
    if (linesToSync.length === 1 && defaultTotalHt !== undefined) {
      amountHt = Math.round(defaultTotalHt * 100) / 100;
    } else if (index === linesToSync.length - 1 && defaultTotalHt !== undefined) {
      amountHt = Math.max(0, Math.round((totalHtTarget - accumulatedHt) * 100) / 100);
    } else if (inst.montant_ht !== undefined && inst.montant_ht > 0) {
      amountHt = Math.round(Number(inst.montant_ht) * 100) / 100;
    } else {
      amountHt = Math.round(amountTtc * ratioHt * 100) / 100;
    }
    accumulatedHt += amountHt;

    return {
      intervention_id: interventionId,
      date_paiement: inst.date_paiement ? new Date(inst.date_paiement).toISOString() : new Date().toISOString(),
      montant_ttc: amountTtc,
      montant_ht: amountHt,
      statut: inst.statut || "en_attente",
      notes: inst.notes || defaultLabel,
      compter_date_intervention: !!inst.compter_date_intervention,
      numero_facture: inst.numero_facture && inst.numero_facture.trim() !== "F-" ? inst.numero_facture.trim() : null,
      updated_at: new Date().toISOString()
    };
  });

  // 3. Delete existing payments for this intervention (clean slate to avoid trigger collision & ghost sums)
  const { error: delErr } = await supabase
    .from("paiement_interventions" as any)
    .delete()
    .eq("intervention_id", interventionId);

  if (delErr) {
    console.error("Error deleting old paiement_interventions:", delErr);
    throw new Error(`Erreur lors de la réinitialisation des paiements : ${delErr.message}`);
  }

  // 4. Insert all clean installments (with graceful schema fallback if column does not exist yet)
  if (payloads.length > 0) {
    let { error: insErr } = await supabase
      .from("paiement_interventions" as any)
      .insert(payloads);

    if (insErr && (insErr.code === "42703" || insErr.message?.includes("numero_facture"))) {
      const fallbackPayloads = payloads.map(p => {
        const { numero_facture, ...rest } = p;
        return rest;
      });
      const { error: fallbackErr } = await supabase
        .from("paiement_interventions" as any)
        .insert(fallbackPayloads);

      if (fallbackErr) {
        console.error("Error inserting fallback paiement_interventions:", fallbackErr);
        throw new Error(`Erreur lors de l'enregistrement des échéances : ${fallbackErr.message}`);
      }
    } else if (insErr) {
      console.error("Error inserting new paiement_interventions:", insErr);
      throw new Error(`Erreur lors de l'enregistrement des échéances : ${insErr.message}`);
    }
  }



  // 5. Synchronize linked Antivirus (abonnements) and Tickets status based on full payment
  const allPaid = payloads.length > 0 && payloads.every(p => p.statut === "paye");
  await syncPaymentRelatedStatuses(interventionId, allPaid);
}

/**
 * Synchronize Antivirus and Tickets statuses when an intervention is fully paid or non-paid
 * - When Fully Paid: Antivirus with status ordre < 4 switch to 'Payé' (and pre-payment status is stored)
 * - When Non-Paid: Antivirus revert to their stored pre-payment status
 * - Tickets switch is_paid to match isFullyPaid
 */
export async function syncPaymentRelatedStatuses(interventionId: string, isFullyPaid: boolean) {
  if (!interventionId) return;

  try {
    // 1. Synchronize magic_tickets
    await supabase
      .from("magic_tickets" as any)
      .update({ is_paid: isFullyPaid })
      .eq("intervention_id", interventionId);

    // 2. Synchronize abonnements (Antivirus)
    const { data: statusRows } = await supabase
      .from("abonnement_status" as any)
      .select("id, libelle, ordre");

    const allStatuses = (statusRows as any[]) || [];
    const payeStatus = allStatuses.find(s => s.ordre === 5 || s.libelle?.toLowerCase() === "payé" || s.libelle?.toLowerCase() === "paye");
    const payeStatusId = payeStatus?.id || "cabcc2ca-1d4c-4ccb-bb24-a7aeaa900720";

    const { data: linkedAbos } = await supabase
      .from("abonnements" as any)
      .select("id, status_id, status_hors_paiement, note, slot_index")
      .eq("intervention_id", interventionId);

    const abos = (linkedAbos as any[]) || [];

    for (const abo of abos) {
      const currentStatus = allStatuses.find(s => s.id === abo.status_id);
      const currentOrdre = currentStatus?.ordre ?? 0;
      const noteStr = abo.note || "";
      const match = noteStr.match(/\[PRE_PAY_STATUS:([a-f0-9-]+)\]/i);
      const savedPrePayStatusId = abo.status_hors_paiement || (match ? match[1] : null);

      if (isFullyPaid) {
        // Only change status if current status has ordre < 4 (0: A appeler, 1: Prévenu, 2: Validé, 3: Installé)
        if (currentOrdre < 4) {
          const cleanNote = noteStr.replace(/\[PRE_PAY_STATUS:[a-f0-9-]+\]\s*/gi, "").trim();

          const updatePayload: any = {
            status_id: payeStatusId,
            status_hors_paiement: abo.status_id,
            note: cleanNote || null
          };

          await supabase
            .from("abonnements" as any)
            .update(updatePayload)
            .eq("id", abo.id);
        }
      } else {
        // Reverting from Paid to Non-Paid
        if (abo.status_id === payeStatusId || currentOrdre === 5) {
          let targetStatusId = savedPrePayStatusId;
          if (!targetStatusId || !allStatuses.some(s => s.id === targetStatusId)) {
            const fallback = allStatuses.find(s => s.ordre === 3) || allStatuses.find(s => s.ordre === 2) || allStatuses[0];
            targetStatusId = fallback?.id || abo.status_id;
          }

          const cleanNote = noteStr.replace(/\[PRE_PAY_STATUS:[a-f0-9-]+\]\s*/gi, "").trim();

          const revertPayload: any = {
            status_id: targetStatusId,
            status_hors_paiement: null,
            note: cleanNote || null
          };

          await supabase
            .from("abonnements" as any)
            .update(revertPayload)
            .eq("id", abo.id);
        }
      }
    }
  } catch (err) {
    console.error("Error in syncPaymentRelatedStatuses:", err);
  }
}

