import { Command } from "./history";
import { supabase } from "./supabase";

export interface InterventionCreationSnapshot {
  interventionId: string;
  headerPayload: any;
  assignedMaterials?: any[];
  prestationsList?: any[];
  produitsList?: any[];
  abonnementsList?: any[];
  ticketsList?: any[];
  magicInterventionsList?: any[];
  partenairesList?: any[];
  tasksList?: any[];
  createdRecurringIds?: string[];
}

export class CreateInterventionCommand implements Command {
  label: string;

  constructor(
    private snapshot: InterventionCreationSnapshot,
    private onReload: () => Promise<void> | void = () => {}
  ) {
    const num =
      snapshot.headerPayload?.numero_facture ||
      snapshot.headerPayload?.numero_devis ||
      snapshot.interventionId.slice(0, 8);
    this.label = `Création de l'intervention "${num}"`;
  }

  async execute() {
    const {
      interventionId,
      headerPayload,
      assignedMaterials,
      prestationsList,
      produitsList,
      abonnementsList,
      ticketsList,
      tasksList
    } = this.snapshot;

    // 1. Header
    const fullHeader = { ...headerPayload, id: interventionId };
    const { error: headErr } = await supabase
      .from("interventions_sur_site" as any)
      .insert([fullHeader]);
    if (headErr) throw headErr;

    // 2. Assigned Materials
    if (assignedMaterials && assignedMaterials.length > 0) {
      const matPayloads = assignedMaterials
        .filter((m: any) => m && m.id)
        .map((m: any) => ({
          intervention_id: interventionId,
          materiel_id: m.id
        }));
      if (matPayloads.length > 0) {
        await supabase.from("interventions_materiels" as any).insert(matPayloads);
      }
    }

    // 3. Prestations
    if (prestationsList && prestationsList.length > 0) {
      const linesPayloads = prestationsList.map((line: any) => ({
        intervention_id: interventionId,
        inter_type_id: line.typeId && !line.typeId.startsWith("temp_") ? line.typeId : null,
        nom_prestation: line.nom?.trim() || line.nom_prestation || "Prestation",
        description: line.description ? line.description.trim() : null,
        prix_ht: line.is_offert ? 0 : Number(line.prix_ht) || 0,
        quantite: Number(line.quantite_heures) || Number(line.quantite) || 1,
        duree_minutes: line.is_hourly ? (Number(line.quantite_heures) * 60) : (Number(line.duree_minutes) || 0),
        is_hourly: !!line.is_hourly,
        is_aligned: !!line.is_aligned,
        is_offert: !!line.is_offert,
        remise: Number(line.remise) || 0
      }));
      await supabase.from("interventions_lignes_sur_site" as any).insert(linesPayloads);
    }

    // 4. Products
    if (produitsList && produitsList.length > 0) {
      const prodPayloads = produitsList.map((p: any) => ({
        intervention_sur_site_id: interventionId,
        nom_produit: (p.nom_produit || p.nom || "").trim(),
        description: p.description ? p.description.trim() : null,
        type_transaction: p.type_transaction || "vente",
        prix_unitaire: Number(p.prix_unitaire) || 0,
        quantite: Number(p.quantite) || 1,
        remise: Number(p.remise) || 0,
        prix_achat: Number(p.prix_achat) || 0,
        produit_type_id: p.produit_type_id || null,
        is_offert: !!p.is_offert,
        is_aligned: !!p.is_aligned
      }));
      await supabase.from("produits_intervention" as any).insert(prodPayloads);
    }

    // 5. Tasks
    if (tasksList && tasksList.length > 0) {
      const taskPayloads = tasksList.map((t: any) => ({
        intervention_id: interventionId,
        task_id: t.task_id || t.id,
        nom: t.nom || t.title || "Tâche",
        description: t.description || null,
        is_done: !!t.is_done,
        position: t.position !== undefined ? t.position : 0
      }));
      await supabase.from("intervention_tasks" as any).insert(taskPayloads);
    }

    // 6. Relink Abonnements & Tickets
    if (abonnementsList && abonnementsList.length > 0) {
      const aboIds = abonnementsList.filter((a: any) => a && a.id).map((a: any) => a.id);
      if (aboIds.length > 0) {
        await supabase.from("abonnements" as any).update({ intervention_id: interventionId }).in("id", aboIds);
      }
    }
    if (ticketsList && ticketsList.length > 0) {
      const ticketIds = ticketsList.filter((t: any) => t && t.id).map((t: any) => t.id);
      if (ticketIds.length > 0) {
        await supabase.from("magic_tickets" as any).update({ intervention_id: interventionId }).in("id", ticketIds);
      }
    }

    await this.onReload();
  }

  async undo() {
    const ids = [this.snapshot.interventionId, ...(this.snapshot.createdRecurringIds || [])];

    // Cascade delete sub-records
    await supabase.from("interventions_materiels" as any).delete().in("intervention_id", ids);
    await supabase.from("interventions_lignes_sur_site" as any).delete().in("intervention_id", ids);
    await supabase.from("produits_intervention" as any).delete().in("intervention_sur_site_id", ids);
    await supabase.from("inter_presta" as any).delete().in("intervention_sur_site_id", ids);
    await supabase.from("paiement_interventions" as any).delete().in("intervention_id", ids);
    await supabase.from("intervention_tasks" as any).delete().in("intervention_id", ids);
    await supabase.from("magic_tickets" as any).update({ intervention_id: null }).in("intervention_id", ids);
    await supabase.from("abonnements" as any).update({ intervention_id: null }).in("intervention_id", ids);

    // Delete intervention records
    const { error } = await supabase.from("interventions_sur_site" as any).delete().in("id", ids);
    if (error) throw error;

    await this.onReload();
  }
}
