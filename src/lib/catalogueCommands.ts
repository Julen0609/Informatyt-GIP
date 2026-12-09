import { Command } from "./history";
import { supabase } from "./supabase";

function getCatalogueTable(type: "produit" | "prestation" | "abonnement_vente") {
  if (type === "produit") return "produits_types";
  if (type === "abonnement_vente") return "abonnements_vente_types";
  return "interventions_types_sur_site";
}

function getCatalogueTypeLabel(type: "produit" | "prestation" | "abonnement_vente") {
  if (type === "produit") return "produit";
  if (type === "abonnement_vente") return "vente abonnement";
  return "service";
}

export class DuplicateCatalogueItemCommand implements Command {
  label: string;

  constructor(
    private type: "produit" | "prestation" | "abonnement_vente",
    private duplicatedItem: any,
    private onReload: () => Promise<void>
  ) {
    this.label = `Duplication de ${getCatalogueTypeLabel(type)} "${duplicatedItem.nom}"`;
  }

  async execute() {
    const table = getCatalogueTable(this.type);
    const { error } = await supabase.from(table as any).insert([this.duplicatedItem]);
    if (error) throw error;
    await this.onReload();
  }

  async undo() {
    const table = getCatalogueTable(this.type);
    const { error } = await supabase.from(table as any).delete().eq("id", this.duplicatedItem.id);
    if (error) throw error;
    await this.onReload();
  }
}

export class DeleteCatalogueItemCommand implements Command {
  label: string;

  constructor(
    private type: "produit" | "prestation" | "abonnement_vente",
    private deletedItem: any,
    private onReload: () => Promise<void>
  ) {
    this.label = `Suppression de ${getCatalogueTypeLabel(type)} "${deletedItem.nom}"`;
  }

  async execute() {
    const table = getCatalogueTable(this.type);
    const { error } = await supabase.from(table as any).delete().eq("id", this.deletedItem.id);
    if (error) throw error;
    await this.onReload();
  }

  async undo() {
    const table = getCatalogueTable(this.type);
    const { error } = await supabase.from(table as any).insert([this.deletedItem]);
    if (error) throw error;
    await this.onReload();
  }
}

export class EditCatalogueItemCommand implements Command {
  label: string;

  constructor(
    private type: "produit" | "prestation" | "abonnement_vente",
    private id: string,
    private previousData: any,
    private newData: any,
    private onReload: () => Promise<void>
  ) {
    this.label = `Modification de ${getCatalogueTypeLabel(type)} "${newData.nom}"`;
  }

  async execute() {
    const table = getCatalogueTable(this.type);
    const { error } = await supabase.from(table as any).update(this.newData).eq("id", this.id);
    if (error) throw error;
    await this.onReload();
  }

  async undo() {
    const table = getCatalogueTable(this.type);
    const { error } = await supabase.from(table as any).update(this.previousData).eq("id", this.id);
    if (error) throw error;
    await this.onReload();
  }
}
