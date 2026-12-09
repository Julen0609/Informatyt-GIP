import { Command, dbHistoryManager } from "./history";
import { supabase } from "./supabase";

export class ArchiveClientCommand implements Command {
  label: string;

  constructor(
    private clientId: string,
    private clientName: string,
    private onReload: () => Promise<void> | void
  ) {
    this.label = `Archivage du client "${clientName}"`;
  }

  async execute() {
    const { error } = await supabase
      .from("clients")
      .update({ is_archived: true } as any)
      .eq("id", this.clientId);
    if (error) throw error;
    await this.onReload();
  }

  async undo() {
    const { error } = await supabase
      .from("clients")
      .update({ is_archived: false } as any)
      .eq("id", this.clientId);
    if (error) throw error;
    await this.onReload();
  }
}

export class RestoreClientCommand implements Command {
  label: string;

  constructor(
    private clientId: string,
    private clientName: string,
    private onReload: () => Promise<void> | void
  ) {
    this.label = `Restauration du client "${clientName}"`;
  }

  async execute() {
    const { error } = await supabase
      .from("clients")
      .update({ is_archived: false } as any)
      .eq("id", this.clientId);
    if (error) throw error;
    await this.onReload();
  }

  async undo() {
    const { error } = await supabase
      .from("clients")
      .update({ is_archived: true } as any)
      .eq("id", this.clientId);
    if (error) throw error;
    await this.onReload();
  }
}

export const VALID_CLIENT_COLUMNS = new Set([
  "id",
  "groupe",
  "total_minutes_achetees",
  "total_minutes_consommees",
  "solde_restant_minutes",
  "ca_total",
  "nombre_interventions",
  "duree_moyenne_intervention",
  "created_at",
  "ajoute_par",
  "nom",
  "prenom",
  "date_acquisition",
  "group_id",
  "is_archived",
  "email",
  "note",
  "societe",
  "point_de_vente_id",
  "siren",
  "siret",
  "adresse",
  "code_postal",
  "ville",
  "date_anniversaire",
  "pass",
  "pays",
  "numero_tva",
  "last_lock_id",
  "catalogue_group_id",
  "memo_pass",
  "en_lien_avec"
]);

export function cleanClientForDb(clientObj: any): Record<string, any> {
  if (!clientObj || typeof clientObj !== "object") return clientObj;
  const cleaned: Record<string, any> = {};
  for (const [key, value] of Object.entries(clientObj)) {
    if (VALID_CLIENT_COLUMNS.has(key)) {
      cleaned[key] = value;
    }
  }
  return cleaned;
}

export class DeleteClientCommand implements Command {
  label: string;

  constructor(
    private clientData: any,
    private onReload: () => Promise<void> | void
  ) {
    const name = clientData.societe || [clientData.prenom, clientData.nom].filter(Boolean).join(" ") || "Client";
    this.label = `Suppression du client "${name}"`;
  }

  async execute() {
    const { error } = await supabase
      .from("clients")
      .delete()
      .eq("id", this.clientData.id);
    if (error) throw error;
    await this.onReload();
  }

  async undo() {
    const cleanClient = cleanClientForDb(this.clientData);
    const { error } = await supabase
      .from("clients" as any)
      .insert([cleanClient]);
    if (error) throw error;

    if (this.clientData.telephones_client && this.clientData.telephones_client.length > 0) {
      await supabase.from("telephones_client" as any).delete().eq("client_id", this.clientData.id);
      const telPayloads = this.clientData.telephones_client.map((t: any) => ({
        client_id: this.clientData.id,
        titre: t.titre || "Principal",
        numero: t.numero ? String(t.numero).trim() : "",
        nom: t.nom ? String(t.nom).trim() : null,
        prenom: t.prenom ? String(t.prenom).trim() : null
      }));
      await supabase.from("telephones_client" as any).insert(telPayloads);
    }

    await this.onReload();
  }
}

export interface ClientMergeSnapshot {
  sourceClient: any;
  targetClientPrevious: any;
  targetClientUpdated: any;
  reassignedInterventionIds: string[];
  reassignedMaterielIds: string[];
  reassignedEquipementIds?: string[];
  reassignedMagicTicketIds: string[];
  reassignedAbonnementIds: string[];
  reassignedMagicInterventionIds?: string[];
  sourceTelephones?: any[];
  targetTelephones?: any[];
  sourceComptes?: any[];
  targetComptes?: any[];
}

export class MergeClientsCommand implements Command {
  label: string;

  constructor(
    private snapshot: ClientMergeSnapshot,
    private onReload: () => Promise<void> | void
  ) {
    const srcName = snapshot.sourceClient.societe || [snapshot.sourceClient.prenom, snapshot.sourceClient.nom].filter(Boolean).join(" ") || "Source";
    const tgtName = snapshot.targetClientPrevious.societe || [snapshot.targetClientPrevious.prenom, snapshot.targetClientPrevious.nom].filter(Boolean).join(" ") || "Cible";
    this.label = `Fusion du client "${srcName}" vers "${tgtName}"`;
  }

  async execute() {
    // Re-apply merge
    const {
      sourceClient,
      targetClientUpdated,
      reassignedInterventionIds,
      reassignedMaterielIds,
      reassignedEquipementIds,
      reassignedMagicTicketIds,
      reassignedAbonnementIds,
      reassignedMagicInterventionIds
    } = this.snapshot;

    const cleanTarget = cleanClientForDb(targetClientUpdated);
    const { error: updErr } = await supabase.from("clients" as any).update(cleanTarget).eq("id", targetClientUpdated.id);
    if (updErr) throw updErr;

    if (reassignedInterventionIds && reassignedInterventionIds.length > 0) {
      await supabase.from("interventions_sur_site" as any).update({ client_id: targetClientUpdated.id }).in("id", reassignedInterventionIds);
    }
    if (reassignedMaterielIds && reassignedMaterielIds.length > 0) {
      await supabase.from("materiels" as any).update({ client_id: targetClientUpdated.id }).in("id", reassignedMaterielIds);
    }
    if (reassignedEquipementIds && reassignedEquipementIds.length > 0) {
      await supabase.from("equipements" as any).update({ client_id: targetClientUpdated.id }).in("id", reassignedEquipementIds);
    }
    if (reassignedMagicTicketIds && reassignedMagicTicketIds.length > 0) {
      await supabase.from("magic_tickets" as any).update({ client_id: targetClientUpdated.id }).in("id", reassignedMagicTicketIds);
    }
    if (reassignedAbonnementIds && reassignedAbonnementIds.length > 0) {
      await supabase.from("abonnements" as any).update({ client_id: targetClientUpdated.id }).in("id", reassignedAbonnementIds);
    }
    if (reassignedMagicInterventionIds && reassignedMagicInterventionIds.length > 0) {
      await supabase.from("magic_interventions" as any).update({ client_id: targetClientUpdated.id }).in("id", reassignedMagicInterventionIds);
    }

    await supabase.from("telephones_client" as any).delete().eq("client_id", sourceClient.id);
    await supabase.from("comptes_client" as any).delete().eq("client_id", sourceClient.id);
    await supabase.from("clients").delete().eq("id", sourceClient.id);
    await this.onReload();
  }

  async undo() {
    const {
      sourceClient,
      targetClientPrevious,
      reassignedInterventionIds,
      reassignedMaterielIds,
      reassignedEquipementIds,
      reassignedMagicTicketIds,
      reassignedAbonnementIds,
      reassignedMagicInterventionIds,
      sourceTelephones,
      targetTelephones,
      sourceComptes,
      targetComptes
    } = this.snapshot;
    
    // 1. Re-insert source client with strictly cleaned database columns
    const cleanSource = cleanClientForDb(sourceClient);
    const { error: insErr } = await supabase.from("clients" as any).insert([cleanSource]);
    if (insErr) throw insErr;

    // 2. Revert target client fields with strictly cleaned database columns
    const cleanTarget = cleanClientForDb(targetClientPrevious);
    const { error: tgtErr } = await supabase.from("clients" as any).update(cleanTarget).eq("id", targetClientPrevious.id);
    if (tgtErr) throw tgtErr;

    // 3. Reassign back foreign keys to source client
    if (reassignedInterventionIds && reassignedInterventionIds.length > 0) {
      await supabase.from("interventions_sur_site" as any).update({ client_id: sourceClient.id }).in("id", reassignedInterventionIds);
    }
    if (reassignedMaterielIds && reassignedMaterielIds.length > 0) {
      await supabase.from("materiels" as any).update({ client_id: sourceClient.id }).in("id", reassignedMaterielIds);
    }
    if (reassignedEquipementIds && reassignedEquipementIds.length > 0) {
      await supabase.from("equipements" as any).update({ client_id: sourceClient.id }).in("id", reassignedEquipementIds);
    }
    if (reassignedMagicTicketIds && reassignedMagicTicketIds.length > 0) {
      await supabase.from("magic_tickets" as any).update({ client_id: sourceClient.id }).in("id", reassignedMagicTicketIds);
    }
    if (reassignedAbonnementIds && reassignedAbonnementIds.length > 0) {
      await supabase.from("abonnements" as any).update({ client_id: sourceClient.id }).in("id", reassignedAbonnementIds);
    }
    if (reassignedMagicInterventionIds && reassignedMagicInterventionIds.length > 0) {
      await supabase.from("magic_interventions" as any).update({ client_id: sourceClient.id }).in("id", reassignedMagicInterventionIds);
    }

    // 4. Restore telephones_client for source and target
    const sTels = sourceTelephones || sourceClient?.telephones_client || [];
    if (sTels.length > 0) {
      await supabase.from("telephones_client" as any).delete().eq("client_id", sourceClient.id);
      const validSourcePayloads = sTels
        .filter((t: any) => t && t.numero && String(t.numero).trim() !== "")
        .map((t: any) => ({
          client_id: sourceClient.id,
          titre: t.titre || "Principal",
          numero: String(t.numero).trim(),
          nom: t.nom ? String(t.nom).trim() : null,
          prenom: t.prenom ? String(t.prenom).trim() : null
        }));
      if (validSourcePayloads.length > 0) {
        await supabase.from("telephones_client" as any).insert(validSourcePayloads);
      }
    }

    const tTels = targetTelephones || targetClientPrevious?.telephones_client;
    if (Array.isArray(tTels)) {
      await supabase.from("telephones_client" as any).delete().eq("client_id", targetClientPrevious.id);
      const validTargetPayloads = tTels
        .filter((t: any) => t && t.numero && String(t.numero).trim() !== "")
        .map((t: any) => ({
          client_id: targetClientPrevious.id,
          titre: t.titre || "Principal",
          numero: String(t.numero).trim(),
          nom: t.nom ? String(t.nom).trim() : null,
          prenom: t.prenom ? String(t.prenom).trim() : null
        }));
      if (validTargetPayloads.length > 0) {
        await supabase.from("telephones_client" as any).insert(validTargetPayloads);
      }
    }

    // 5. Restore comptes_client for source and target
    if (sourceComptes && sourceComptes.length > 0) {
      await supabase.from("comptes_client" as any).delete().eq("client_id", sourceClient.id);
      const cpPayloads = sourceComptes.map((c: any) => ({
        client_id: sourceClient.id,
        type: c.type,
        nom_boite: c.nom_boite,
        email: c.email,
        password: c.password
      }));
      await supabase.from("comptes_client" as any).insert(cpPayloads);
    }
    if (Array.isArray(targetComptes)) {
      await supabase.from("comptes_client" as any).delete().eq("client_id", targetClientPrevious.id);
      if (targetComptes.length > 0) {
        const cpPayloads = targetComptes.map((c: any) => ({
          client_id: targetClientPrevious.id,
          type: c.type,
          nom_boite: c.nom_boite,
          email: c.email,
          password: c.password
        }));
        await supabase.from("comptes_client" as any).insert(cpPayloads);
      }
    }

    await this.onReload();
  }
}

export class CreateClientCommand implements Command {
  label: string;

  constructor(
    private clientData: any,
    private telephones: any[] = [],
    private onReload: () => Promise<void> | void
  ) {
    const name = clientData.societe || [clientData.prenom, clientData.nom].filter(Boolean).join(" ") || "Client";
    this.label = `Création du client "${name}"`;
  }

  async execute() {
    const cleanClient = cleanClientForDb(this.clientData);
    const { error: clientErr } = await supabase
      .from("clients" as any)
      .insert([cleanClient]);
    if (clientErr) throw clientErr;

    if (this.telephones && this.telephones.length > 0) {
      const telPayloads = this.telephones
        .filter((t: any) => t && t.numero && String(t.numero).trim() !== "")
        .map((t: any) => ({
          client_id: this.clientData.id,
          titre: t.titre || "Portable",
          numero: String(t.numero).trim(),
          nom: t.nom ? String(t.nom).trim() : null,
          prenom: t.prenom ? String(t.prenom).trim() : null
        }));
      if (telPayloads.length > 0) {
        await supabase.from("telephones_client" as any).insert(telPayloads);
      }
    }
    await this.onReload();
  }

  async undo() {
    await supabase
      .from("telephones_client" as any)
      .delete()
      .eq("client_id", this.clientData.id);

    const { error } = await supabase
      .from("clients")
      .delete()
      .eq("id", this.clientData.id);
    if (error) throw error;
    await this.onReload();
  }
}

// ==============================================================================
// HOT-PATCH LIVE IN-MEMORY COMMANDS FOR ACTIVE SESSIONS
// Permet de réparer instantanément les commandes MergeClientsCommand déjà en mémoire
// dans l'undoStack de HistoryManager sans nécessiter de rafraîchir la page (ce qui viderait l'historique).
// ==============================================================================
if (typeof window !== "undefined") {
  (window as any).dbHistoryManager = dbHistoryManager;
  (window as any).MergeClientsCommand = MergeClientsCommand;
  (window as any).cleanClientForDb = cleanClientForDb;

  const patchActiveHistory = () => {
    try {
      const stack = (dbHistoryManager as any)?.undoStack;
      if (Array.isArray(stack)) {
        stack.forEach((cmd: any) => {
          if (cmd && (cmd.label?.includes("Fusion du client") || cmd.constructor?.name === "MergeClientsCommand" || cmd.snapshot?.sourceClient)) {
            Object.setPrototypeOf(cmd, MergeClientsCommand.prototype);
            cmd.undo = MergeClientsCommand.prototype.undo;
            cmd.execute = MergeClientsCommand.prototype.execute;
          }
        });
        console.log("[HotPatch] Live undoStack patched successfully, pending commands:", stack.length);
      }
    } catch (e) {
      console.warn("[HotPatch] Error patching undoStack:", e);
    }
  };

  // Exécuter immédiatement
  patchActiveHistory();

  // Exposer une fonction manuelle de secours pour la console
  (window as any).forceUndoMerge = async () => {
    patchActiveHistory();
    return dbHistoryManager.undo();
  };
}
