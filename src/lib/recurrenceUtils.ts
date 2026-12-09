// ==============================================================================
// Recurrence calculation and formatting utilities
// ==============================================================================

import { supabase } from "@/lib/supabase";
import { syncInterventionPayments } from "@/lib/paymentService";
import { saveInterventionTasks } from "@/lib/taskService";

export type RecurrenceFrequencyType = 
  | "day_of_week" 
  | "day_of_month" 
  | "day_of_year" 
  | "daily" 
  | "custom_days";

export interface RecurrenceConfig {
  enabled: boolean;
  frequencyType: RecurrenceFrequencyType;
  customDaysInterval?: number;
  endDate: string; // YYYY-MM-DD
}

const DAYS_FR = ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];
const MONTHS_FR = [
  "Janvier", "Février", "Mars", "Avril", "Mai", "Juin",
  "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"
];

export function getRecurrenceFrequencyLabels(baseDateIso: string) {
  const d = new Date(baseDateIso || new Date());
  const safeDate = isNaN(d.getTime()) ? new Date() : d;

  const dayOfWeekName = DAYS_FR[safeDate.getDay()];
  const dayOfMonth = safeDate.getDate();
  const monthName = MONTHS_FR[safeDate.getMonth()];

  return {
    dayOfWeekLabel: `Chaque ${dayOfWeekName}`,
    dayOfMonthLabel: `Chaque ${dayOfMonth} du mois`,
    dayOfYearLabel: `Chaque année le ${dayOfMonth} ${monthName}`,
    dailyLabel: "Chaque jour",
    customDaysLabel: "Tous les X jours (intervalle personnalisé)"
  };
}

/**
 * Calculates all recurrence dates (including the base date or subsequent dates)
 */
export function calculateRecurringDates(
  baseDateIso: string,
  config: RecurrenceConfig,
  includeBaseDate: boolean = false
): Date[] {
  if (!config.enabled || !config.endDate) return [];

  const start = new Date(baseDateIso || new Date());
  if (isNaN(start.getTime())) return [];

  const end = new Date(config.endDate + "T23:59:59.999Z");
  if (isNaN(end.getTime()) || end < start) return [];

  const dates: Date[] = [];
  if (includeBaseDate) {
    dates.push(new Date(start));
  }

  let current = new Date(start);
  const MAX_OCCURRENCES = 365; // Safety bound
  let count = 0;

  while (count < MAX_OCCURRENCES) {
    count++;
    const next = new Date(current);

    switch (config.frequencyType) {
      case "daily":
        next.setDate(next.getDate() + 1);
        break;

      case "day_of_week":
        next.setDate(next.getDate() + 7);
        break;

      case "day_of_month": {
        const targetDay = start.getDate();
        next.setMonth(next.getMonth() + 1);
        // Handle month end overflow (e.g. 31st on a 30-day month)
        if (next.getDate() !== targetDay) {
          next.setDate(0); // Last day of previous month
        }
        break;
      }

      case "day_of_year": {
        const targetMonth = start.getMonth();
        const targetDay = start.getDate();
        next.setFullYear(next.getFullYear() + 1);
        next.setMonth(targetMonth);
        next.setDate(targetDay);
        break;
      }

      case "custom_days": {
        const interval = Math.max(1, config.customDaysInterval || 1);
        next.setDate(next.getDate() + interval);
        break;
      }
    }

    if (next > end) break;
    dates.push(new Date(next));
    current = next;
  }

  return dates;
}

export interface ProcessRecurrenceParams {
  interventionId: string;
  data: any;
  headerPayload?: any;
  nowIso?: string;
}

/**
 * Deletes interventions and all their associated child entities.
 */
export async function deleteInterventionsByIds(ids: string[]): Promise<void> {
  if (!ids || ids.length === 0) return;
  await Promise.all([
    supabase.from("interventions_materiels" as any).delete().in("intervention_id", ids),
    supabase.from("interventions_lignes_sur_site" as any).delete().in("intervention_id", ids),
    supabase.from("produits_intervention" as any).delete().in("intervention_sur_site_id", ids),
    supabase.from("abonnements_vente_intervention" as any).delete().in("intervention_sur_site_id", ids),
    supabase.from("inter_presta" as any).delete().in("intervention_sur_site_id", ids),
    supabase.from("paiement_interventions" as any).delete().in("intervention_id", ids),
    supabase.from("intervention_taches" as any).delete().in("intervention_id", ids),
    supabase.from("interventions_taches" as any).delete().in("intervention_id", ids),
    supabase.from("magic_tickets" as any).update({ intervention_id: null }).in("intervention_id", ids),
    supabase.from("abonnements" as any).update({ intervention_id: null }).in("intervention_id", ids)
  ]);
  await supabase.from("interventions_sur_site" as any).delete().in("id", ids);
}

/**
 * Creates, updates or synchronizes recurring interventions linked to the recurring group.
 * Guarantees that recurrence parameters (startDate, endDate, frequency) remain common across the entire series,
 * and dynamically generates missing future dates or cleans up out-of-bounds occurrences.
 */
export async function processInterventionRecurrence({
  interventionId,
  data,
  headerPayload,
  nowIso
}: ProcessRecurrenceParams): Promise<{ recurringGroupId: string | null; generatedCount: number; deletedCount?: number }> {
  if (!data?.recurrenceConfig?.enabled) {
    return { recurringGroupId: null, generatedCount: 0 };
  }

  const now = nowIso || new Date().toISOString();
  const ruleStr = JSON.stringify(data.recurrenceConfig);

  // 1. Check existing recurring_group_id on the base intervention
  const { data: currentInter } = await supabase
    .from("interventions_sur_site" as any)
    .select("recurring_group_id, client_id, date_du_bon, total_ca_ht")
    .eq("id", interventionId)
    .single();

  let recurringGroupId = (currentInter as any)?.recurring_group_id;
  const isFirstTimeEnabling = !recurringGroupId;

  if (!recurringGroupId) {
    recurringGroupId = crypto.randomUUID();
  }

  // Update current intervention
  await supabase.from("interventions_sur_site" as any).update({
    recurring_group_id: recurringGroupId,
    recurring_rule: ruleStr,
    total_ca_ht: Number(data.totalHT) || 0
  }).eq("id", interventionId);

  // Propagate recurrence parameters to ALL members of the series
  await supabase.from("interventions_sur_site" as any).update({
    recurring_rule: ruleStr
  }).eq("recurring_group_id", recurringGroupId);

  const effectiveClientId = data.client_id || headerPayload?.client_id || (currentInter as any)?.client_id || null;
  const primaryMatId = (data.assignedMaterials && data.assignedMaterials.length > 0)
    ? (typeof data.assignedMaterials[0] === "string" ? data.assignedMaterials[0] : data.assignedMaterials[0].id)
    : null;

  const assignedMatIds: string[] = (data.assignedMaterials || [])
    .map((m: any) => typeof m === "string" ? m : m.id)
    .filter(Boolean);

  const prestasListToClone = (data.prestationsList && data.prestationsList.length > 0)
    ? data.prestationsList
    : (data.lines || []);

  const insertInterventionsForDates = async (dates: Date[]) => {
    if (dates.length === 0) return 0;

    const generatedItems = dates.map(futureDate => {
      const futureId = crypto.randomUUID();
      const futureDateIso = futureDate.toISOString();
      const header: any = {
        id: futureId,
        client_id: effectiveClientId,
        notes: data.notes || data.diagnostic_inft || headerPayload?.notes || null,
        date_du_bon: futureDateIso,
        date_retour_estimee: null,
        beneficiaire_id: data.beneficiaire_id || headerPayload?.beneficiaire_id || null,
        vendeur_id: data.vendeur_id || headerPayload?.vendeur_id || null,
        technicien_id: data.technicien_id || headerPayload?.technicien_id || null,
        numero_facture: null,
        is_trsh: !!(data.is_trsh ?? headerPayload?.is_trsh),
        is_termine: false,
        is_sans_tva: !!(data.is_sans_tva ?? headerPayload?.is_sans_tva),
        is_urgent: !!(data.is_urgent ?? headerPayload?.is_urgent),
        chargeur: !!(data.chargeur ?? headerPayload?.chargeur),
        prediagnostic_client: data.prediagnostic_client || headerPayload?.prediagnostic_client || null,
        diagnostic_inft: data.diagnostic_inft || headerPayload?.diagnostic_inft || null,
        devis_envoye: false,
        numero_devis: null,
        signature_depot: null,
        signataire_depot: null,
        date_depot: null,
        signature_retrait: null,
        signataire_retrait: null,
        date_retrait: null,
        recurring_group_id: recurringGroupId,
        recurring_rule: ruleStr,
        total_ca_ht: Number(data.totalHT) || 0,
        created_at: now
      };
      return { futureId, futureDateIso, header };
    });

    const { error: batchHeaderErr } = await supabase
      .from("interventions_sur_site" as any)
      .insert(generatedItems.map(g => g.header));

    if (batchHeaderErr) {
      console.error("Error bulk inserting recurring intervention headers:", batchHeaderErr);
      throw batchHeaderErr;
    }

    const allMaterialsToInsert = generatedItems.flatMap(g =>
      assignedMatIds.map((mid: string) => ({
        intervention_id: g.futureId,
        materiel_id: mid
      }))
    );

    const allLinesToInsert = generatedItems.flatMap(g =>
      prestasListToClone.map((line: any) => ({
        intervention_id: g.futureId,
        inter_type_id: line.typeId && !line.typeId.startsWith("temp_") ? line.typeId : null,
        nom_prestation: (line.nom || line.nom_prestation || "Prestation").trim(),
        prix_ht: line.is_offert ? 0 : Number(line.prix_ht) || 0,
        quantite: Number(line.quantite_heures) || 1,
        duree_minutes: line.is_hourly ? (Number(line.quantite_heures) * 60) : (line.hours ? (Number(line.hours) * 60 + Number(line.minutes || 0)) : 0),
        is_hourly: !!line.is_hourly,
        is_aligned: !!line.is_aligned,
        is_offert: !!line.is_offert,
        remise: Number(line.remise) || 0,
        created_at: now
      }))
    );

    const allProductsToInsert = generatedItems.flatMap(g =>
      (data.produitsList || []).map((p: any) => ({
        intervention_sur_site_id: g.futureId,
        nom_produit: (p.nom_produit || "").trim(),
        type_transaction: p.type_transaction || "vente",
        prix_unitaire: Number(p.prix_unitaire) || 0,
        quantite: Number(p.quantite) || 1,
        materiel_id: p.materiel_id || primaryMatId || null,
        remise: Number(p.remise) || 0,
        prix_achat: Number(p.prix_achat) || 0,
        produit_type_id: p.produit_type_id || null,
        is_offert: !!p.is_offert,
        is_aligned: !!p.is_aligned,
        created_at: now
      }))
    );

    const allPrestasToInsert = generatedItems.flatMap(g =>
      (data.partenairesList || []).filter((p: any) => p.prestataire_id).map((p: any) => ({
        intervention_sur_site_id: g.futureId,
        prestataire_id: p.prestataire_id,
        titre_intervention: (p.titre || p.titre_intervention || "").trim() || null,
        motif: p.motif || null,
        session: p.session || false,
        date_depot_presta: p.date_depot_presta ? new Date(p.date_depot_presta).toISOString() : null,
        date_recup_presta: p.date_recup_presta ? new Date(p.date_recup_presta).toISOString() : null,
        status: p.status || "En attente",
        cout_prestation: Number(p.cout) || 0,
        prix_vente: Number((p as any).tarif_ht !== undefined ? (p as any).tarif_ht : ((p as any).prix_vente !== undefined ? (p as any).prix_vente : p.cout)) || 0,
        remise: Number(p.remise) || 0,
        is_offert: !!p.is_offert,
        devis: p.devis || null,
        date_recup_estimee: p.date_recup_estimee || null,
        date_derniere_modif: now,
        derniere_modif_by: "entreprise",
        created_at: now
      }))
    );

    const allTasksToInsert = generatedItems.flatMap(g =>
      (data.tasksList || []).map((t: any, idx: number) => {
        let description = t.description?.trim() || null;
        const imageUrl = t.image_url?.trim() || null;
        if (imageUrl && !description?.includes(imageUrl)) {
          description = description ? `${description}\n![image](${imageUrl})` : `![image](${imageUrl})`;
        }
        return {
          intervention_id: g.futureId,
          nom: (t.nom || "").trim(),
          description,
          lien: t.lien?.trim() || null,
          ordre: idx,
          is_completed: false,
          completed_at: null,
          technicien_id: t.technicien_id || null
        };
      })
    );

    const allVenteAbosToInsert = generatedItems.flatMap(g =>
      (data.ventesAbonnementsList || []).map((av: any) => ({
        intervention_sur_site_id: g.futureId,
        abonnement_vente_type_id: av.abonnement_vente_type_id || null,
        nom_abonnement: (av.nom_abonnement || "").trim(),
        description: av.description ? av.description.trim() : null,
        prix_unitaire: Number(av.prix_unitaire) || 0,
        prix_achat: Number(av.prix_achat) || 0,
        quantite: Number(av.quantite) || 1,
        remise: Number(av.remise) || 0,
        frequence: av.frequence === "mensuel" ? "mensuel" : "annuel",
        date_debut: av.date_debut,
        date_fin: av.date_fin,
        is_offert: !!av.is_offert,
        is_aligned: !!av.is_aligned,
        created_at: now
      }))
    );

    const allPaymentsToInsert = generatedItems.map(g => ({
      intervention_id: g.futureId,
      date_paiement: g.futureDateIso,
      montant_ttc: Number(data.totalTTC) || 0,
      montant_ht: Number(data.totalHT) || 0,
      statut: "en_attente",
      notes: "Échéance 1/1"
    }));

    await Promise.all([
      allMaterialsToInsert.length > 0 ? supabase.from("interventions_materiels" as any).insert(allMaterialsToInsert) : Promise.resolve(),
      allLinesToInsert.length > 0 ? supabase.from("interventions_lignes_sur_site" as any).insert(allLinesToInsert) : Promise.resolve(),
      allProductsToInsert.length > 0 ? supabase.from("produits_intervention" as any).insert(allProductsToInsert) : Promise.resolve(),
      allVenteAbosToInsert.length > 0 ? supabase.from("abonnements_vente_intervention" as any).insert(allVenteAbosToInsert) : Promise.resolve(),
      allPrestasToInsert.length > 0 ? supabase.from("inter_presta" as any).insert(allPrestasToInsert) : Promise.resolve(),
      allTasksToInsert.length > 0 ? supabase.from("intervention_taches" as any).insert(allTasksToInsert) : Promise.resolve(),
      allPaymentsToInsert.length > 0 ? supabase.from("paiement_interventions" as any).insert(allPaymentsToInsert) : Promise.resolve()
    ]);

    return generatedItems.length;
  };

  // Case 1: First time enabling recurrence
  if (isFirstTimeEnabling) {
    const baseDate = data.date_du_bon || headerPayload?.date_du_bon || (currentInter as any)?.date_du_bon || now;
    const futureDates = calculateRecurringDates(baseDate, data.recurrenceConfig, false);
    const count = await insertInterventionsForDates(futureDates);
    return { recurringGroupId, generatedCount: count };
  }

  // Case 2: Series already exists -> Synchronize all occurrences according to the new parameters
  const { data: groupInters } = await supabase
    .from("interventions_sur_site" as any)
    .select("id, date_du_bon, is_termine")
    .eq("recurring_group_id", recurringGroupId)
    .order("date_du_bon", { ascending: true });

  const existingInters = (groupInters as any[]) || [];
  const baseInter = existingInters[0] || currentInter;
  const baseDate = baseInter?.id === interventionId && data.date_du_bon
    ? data.date_du_bon
    : (baseInter?.date_du_bon || data.date_du_bon || now);

  const expectedDates = calculateRecurringDates(baseDate, data.recurrenceConfig, false);
  const expectedDaySet = new Set(expectedDates.map(d => d.toISOString().slice(0, 10)));

  // Identify uncompleted occurrences outside the new recurrence schedule
  const toDeleteIds: string[] = [];
  for (const item of existingInters) {
    if (item.id === baseInter?.id) continue;
    if (item.is_termine) continue; // never delete completed interventions

    const itemDay = item.date_du_bon ? item.date_du_bon.slice(0, 10) : "";
    if (!expectedDaySet.has(itemDay)) {
      toDeleteIds.push(item.id);
    }
  }

  if (toDeleteIds.length > 0) {
    await deleteInterventionsByIds(toDeleteIds);
  }

  // Identify missing target dates that don't have an intervention yet
  const remainingDays = new Set(
    existingInters
      .filter(i => !toDeleteIds.includes(i.id))
      .map(i => (i.date_du_bon ? i.date_du_bon.slice(0, 10) : ""))
  );

  const datesToCreate = expectedDates.filter(d => !remainingDays.has(d.toISOString().slice(0, 10)));
  const createdCount = await insertInterventionsForDates(datesToCreate);

  return { recurringGroupId, generatedCount: createdCount, deletedCount: toDeleteIds.length };
}
