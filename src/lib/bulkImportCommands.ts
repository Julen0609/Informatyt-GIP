import { Command } from "./history";
import { supabase } from "./supabase";

export interface BulkImportCreationSnapshot {
  batchId: string;
  fileName: string;
  createdInterventionIds: string[];
  createdClientIds: string[];
  totalTtc: number;
  totalHt: number;
}

export class BulkImportInterventionsCommand implements Command {
  label: string;

  constructor(
    private snapshot: BulkImportCreationSnapshot,
    private onReload: () => Promise<void> | void = () => {}
  ) {
    this.label = `Import de groupe Excel "${snapshot.fileName}" (${snapshot.createdInterventionIds.length} factures)`;
  }

  async execute() {
    // Already executed on creation by BulkExcelImportModal
    await this.onReload();
  }

  async undo() {
    const interIds = this.snapshot.createdInterventionIds;

    try {
      if (interIds.length > 0) {
        // 1. Cascade delete all related sub-tables
        await supabase.from("interventions_materiels" as any).delete().in("intervention_id", interIds);
        await supabase.from("interventions_lignes_sur_site" as any).delete().in("intervention_id", interIds);
        await supabase.from("produits_intervention" as any).delete().in("intervention_sur_site_id", interIds);
        await supabase.from("inter_presta" as any).delete().in("intervention_sur_site_id", interIds);
        await supabase.from("paiement_interventions" as any).delete().in("intervention_id", interIds);
        await supabase.from("intervention_tasks" as any).delete().in("intervention_id", interIds);
        await supabase.from("magic_tickets" as any).update({ intervention_id: null }).in("intervention_id", interIds);
        await supabase.from("abonnements" as any).update({ intervention_id: null }).in("intervention_id", interIds);

        // 2. Delete the interventions themselves
        const { error: interErr } = await supabase
          .from("interventions_sur_site" as any)
          .delete()
          .in("id", interIds);

        if (interErr) {
          console.error("Error deleting bulk imported interventions during undo:", interErr);
          throw interErr;
        }
      }

      // 3. Delete any clients that were specifically created during this batch
      if (this.snapshot.createdClientIds.length > 0) {
        // Safe check: only delete clients who have zero remaining interventions
        for (const clientId of this.snapshot.createdClientIds) {
          const { data: remainingInterventions } = await supabase
            .from("interventions_sur_site" as any)
            .select("id")
            .eq("client_id", clientId);

          if (!remainingInterventions || remainingInterventions.length === 0) {
            await supabase.from("clients" as any).delete().eq("id", clientId);
          }
        }
      }

      await this.onReload();
    } catch (err: any) {
      console.error("Error in BulkImportInterventionsCommand.undo:", err);
      throw err;
    }
  }
}
