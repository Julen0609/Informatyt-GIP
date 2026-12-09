import { Command } from "./history";
import { supabase } from "./supabase";

export class DeleteMaterielCommand implements Command {
  label: string;

  constructor(
    private materialData: any,
    private linkedInterventions: any[],
    private linkedSessions: any[],
    private onReload: () => Promise<void> | void
  ) {
    this.label = `Suppression de l'appareil "${materialData.reference}"`;
  }

  async execute() {
    await supabase.from("interventions_materiels" as any).delete().eq("materiel_id", this.materialData.id);
    await supabase.from("sessions_materiel" as any).delete().eq("materiel_id", this.materialData.id);
    const { error } = await supabase.from("materiels" as any).delete().eq("id", this.materialData.id);
    if (error) throw error;
    await this.onReload();
  }

  async undo() {
    // 1. Re-insert material record
    const { clients, ...matPayload } = this.materialData;
    const { error } = await supabase.from("materiels" as any).insert([matPayload]);
    if (error) throw error;

    // 2. Re-insert links
    if (this.linkedInterventions.length > 0) {
      await supabase.from("interventions_materiels" as any).insert(this.linkedInterventions);
    }
    if (this.linkedSessions.length > 0) {
      await supabase.from("sessions_materiel" as any).insert(this.linkedSessions);
    }

    await this.onReload();
  }
}

export class DeleteEquipementCommand implements Command {
  label: string;

  constructor(
    private equipementData: any,
    private onReload: () => Promise<void> | void
  ) {
    this.label = `Suppression de l'équipement "${equipementData.type} ${equipementData.modele || ''}"`;
  }

  async execute() {
    const { error } = await supabase.from("equipements").delete().eq("id", this.equipementData.id);
    if (error) throw error;
    await this.onReload();
  }

  async undo() {
    const { client, ...equipPayload } = this.equipementData;
    const { error } = await supabase.from("equipements").insert([equipPayload]);
    if (error) throw error;
    await this.onReload();
  }
}

export interface MaterialMergeSnapshot {
  sourceMaterial: any;
  targetMaterialPrevious: any;
  targetMaterialUpdated: any;
  reassignedInterventionIds: string[];
  reassignedSessionIds: string[];
  reassignedNavigateurIds?: string[];
  reassignedMailIds?: string[];
}

export class MergeMaterielsCommand implements Command {
  label: string;

  constructor(
    private snapshot: MaterialMergeSnapshot,
    private onReload: () => Promise<void> | void
  ) {
    this.label = `Fusion de l'appareil "${snapshot.sourceMaterial.reference}" vers "${snapshot.targetMaterialPrevious.reference}"`;
  }

  async execute() {
    const { sourceMaterial, targetMaterialUpdated, reassignedInterventionIds, reassignedSessionIds } = this.snapshot;
    await supabase.from("materiels" as any).update(targetMaterialUpdated).eq("id", targetMaterialUpdated.id);
    for (const interId of reassignedInterventionIds) {
      await supabase.from("interventions_materiels" as any).upsert({
        intervention_id: interId,
        materiel_id: targetMaterialUpdated.id
      }, { onConflict: "intervention_id,materiel_id" });
    }
    if (reassignedSessionIds.length > 0) {
      await supabase.from("sessions_materiel" as any).update({ materiel_id: targetMaterialUpdated.id }).in("id", reassignedSessionIds);
    }
    await supabase.from("materiels" as any).delete().eq("id", sourceMaterial.id);
    await this.onReload();
  }

  async undo() {
    const { sourceMaterial, targetMaterialPrevious, reassignedInterventionIds, reassignedSessionIds } = this.snapshot;
    
    // 1. Re-insert source material
    const { clients, ...matPayload } = sourceMaterial;
    const { error: insErr } = await supabase.from("materiels" as any).insert([matPayload]);
    if (insErr) throw insErr;

    // 2. Revert target material fields
    const { clients: tClients, ...targetPayload } = targetMaterialPrevious;
    const { error: tgtErr } = await supabase.from("materiels" as any).update(targetPayload).eq("id", targetMaterialPrevious.id);
    if (tgtErr) throw tgtErr;

    // 3. Reassign back relationships
    for (const interId of reassignedInterventionIds) {
      await supabase.from("interventions_materiels" as any).upsert({
        intervention_id: interId,
        materiel_id: sourceMaterial.id
      }, { onConflict: "intervention_id,materiel_id" });
    }
    if (reassignedSessionIds.length > 0) {
      await supabase.from("sessions_materiel" as any).update({ materiel_id: sourceMaterial.id }).in("id", reassignedSessionIds);
    }

    await this.onReload();
  }
}

export class CreateMaterielCommand implements Command {
  label: string;

  constructor(
    private materialData: any,
    private linkedSessions: any[] = [],
    private onReload: () => Promise<void> | void = () => {}
  ) {
    this.label = `Création de l'appareil "${materialData.reference || 'Matériel'}"`;
  }

  async execute() {
    const { clients, sessions_materiel, ...matPayload } = this.materialData;
    const { error } = await supabase.from("materiels" as any).insert([matPayload]);
    if (error) throw error;

    if (this.linkedSessions && this.linkedSessions.length > 0) {
      await supabase.from("sessions_materiel" as any).insert(this.linkedSessions);
    }
    await this.onReload();
  }

  async undo() {
    await supabase.from("interventions_materiels" as any).delete().eq("materiel_id", this.materialData.id);
    await supabase.from("sessions_materiel" as any).delete().eq("materiel_id", this.materialData.id);
    const { error } = await supabase.from("materiels" as any).delete().eq("id", this.materialData.id);
    if (error) throw error;
    await this.onReload();
  }
}

export class CreateEquipementCommand implements Command {
  label: string;

  constructor(
    private equipementData: any,
    private onReload: () => Promise<void> | void = () => {}
  ) {
    const name = [equipementData.type, equipementData.nom || equipementData.modele].filter(Boolean).join(" ") || "Équipement";
    this.label = `Création de l'équipement "${name}"`;
  }

  async execute() {
    const { clients, client, ...equipPayload } = this.equipementData;
    const { error } = await supabase.from("equipements").insert([equipPayload]);
    if (error) throw error;
    await this.onReload();
  }

  async undo() {
    const { error } = await supabase.from("equipements").delete().eq("id", this.equipementData.id);
    if (error) throw error;
    await this.onReload();
  }
}
