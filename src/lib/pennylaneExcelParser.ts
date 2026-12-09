import * as XLSX from "xlsx";

export interface PennylaneInvoiceLine {
  identifiantFacture: string;
  numeroFacture?: string | null;
  codeProduit?: string | null;
  referenceProduit?: string | null;
  libelleProduit: string;
  descriptionProduit?: string | null;
  quantite: number;
  unite?: string | null;
  prixUnitaireHT: number;
  montantHT: number;
  tauxTVA: number;
  tva: number;
  montantTTC: number;
  compteComptable?: string | null;
}

export interface PennylaneInvoice {
  identifiantFacture: string;
  numeroFacture?: string | null;
  date: string; // ISO String (YYYY-MM-DD)
  dateRaw: string; // Formatted date string (JJ/MM/AAAA)
  echeance?: string | null;
  datePaiement?: string | null;
  tiers: string;
  identifiantTiers?: string | null;
  sirenTiers?: string | null;
  totalHT: number;
  totalTVA: number;
  totalTTC: number;
  devise: string;
  statut: string;
  isBrouillon: boolean;
  montantPayeTTC: number;
  montantRestantTTC: number;
  modeReglement?: string | null;
  fichier?: string | null;
  lignes: PennylaneInvoiceLine[];
}

export interface PennylaneParseResult {
  invoices: PennylaneInvoice[];
  draftCountExcluded: number;
  cancelledCount: number;
  totalRowsRead: number;
  fileName: string;
}

/**
 * Normalise a date from various Excel representations (Date object, timestamp, or DD/MM/YYYY)
 */
function parseExcelDate(val: any): { iso: string; raw: string } | null {
  if (val === null || val === undefined || val === "") return null;

  if (val instanceof Date && !isNaN(val.getTime())) {
    const yyyy = val.getFullYear();
    const mm = String(val.getMonth() + 1).padStart(2, "0");
    const dd = String(val.getDate()).padStart(2, "0");
    return {
      iso: `${yyyy}-${mm}-${dd}`,
      raw: `${dd}/${mm}/${yyyy}`
    };
  }

  // If number (Excel serial date)
  if (typeof val === "number") {
    const parsedDate = XLSX.SSF.parse_date_code(val);
    if (parsedDate) {
      const yyyy = parsedDate.y;
      const mm = String(parsedDate.m).padStart(2, "0");
      const dd = String(parsedDate.d).padStart(2, "0");
      return {
        iso: `${yyyy}-${mm}-${dd}`,
        raw: `${dd}/${mm}/${yyyy}`
      };
    }
  }

  // String format (e.g. DD/MM/YYYY or YYYY-MM-DD)
  const str = String(val).trim();
  if (!str) return null;

  const ddmmyyyyMatch = str.match(/^(\d{1,2})[\/\.-](\d{1,2})[\/\.-](\d{4})/);
  if (ddmmyyyyMatch) {
    const dd = ddmmyyyyMatch[1].padStart(2, "0");
    const mm = ddmmyyyyMatch[2].padStart(2, "0");
    const yyyy = ddmmyyyyMatch[3];
    return {
      iso: `${yyyy}-${mm}-${dd}`,
      raw: `${dd}/${mm}/${yyyy}`
    };
  }

  const yyyymmddMatch = str.match(/^(\d{4})[\/\.-](\d{1,2})[\/\.-](\d{1,2})/);
  if (yyyymmddMatch) {
    const yyyy = yyyymmddMatch[1];
    const mm = yyyymmddMatch[2].padStart(2, "0");
    const dd = yyyymmddMatch[3].padStart(2, "0");
    return {
      iso: `${yyyy}-${mm}-${dd}`,
      raw: `${dd}/${mm}/${yyyy}`
    };
  }

  return { iso: str, raw: str };
}

/**
 * Clean floating point currency numbers from Excel strings
 */
function parseExcelNumber(val: any): number {
  if (typeof val === "number") return isNaN(val) ? 0 : Math.round(val * 100) / 100;
  if (!val) return 0;
  const cleaned = String(val)
    .replace(/\s+/g, "")
    .replace(/[€$£]/g, "")
    .replace(",", ".");
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : Math.round(num * 100) / 100;
}

/**
 * Check boolean value for Brouillon column
 */
function parseExcelBoolean(val: any): boolean {
  if (typeof val === "boolean") return val;
  if (typeof val === "number") return val === 1;
  if (typeof val === "string") {
    const lower = val.trim().toLowerCase();
    return lower === "true" || lower === "vrai" || lower === "1" || lower === "oui";
  }
  return false;
}

/**
 * Parse a Pennylane export Excel workbook
 */
export async function parsePennylaneExcelFile(file: File): Promise<PennylaneParseResult> {
  const arrayBuffer = await file.arrayBuffer();
  const workbook = XLSX.read(arrayBuffer, { type: "array", cellDates: true });

  // 1. Identify sheets
  const sheetNames = workbook.SheetNames;
  const facturesSheetName = sheetNames.find(s => s.toLowerCase().includes("facture") && !s.toLowerCase().includes("ligne")) || sheetNames[0];
  const lignesSheetName = sheetNames.find(s => s.toLowerCase().includes("ligne"));

  const facturesSheet = workbook.Sheets[facturesSheetName];
  if (!facturesSheet) {
    throw new Error(`L'onglet 'Factures' est introuvable dans le fichier Excel. Feuilles détectées : ${sheetNames.join(", ")}`);
  }

  // 2. Read Factures rows
  const rawFacturesRows: any[] = XLSX.utils.sheet_to_json(facturesSheet, { defval: "" });

  // 3. Read Lignes rows if sheet exists
  const rawLignesRows: any[] = lignesSheetName && workbook.Sheets[lignesSheetName]
    ? XLSX.utils.sheet_to_json(workbook.Sheets[lignesSheetName], { defval: "" })
    : [];

  // Group lines by Identifiant facture
  const linesByInvoiceId = new Map<string, PennylaneInvoiceLine[]>();
  for (const row of rawLignesRows) {
    const idFacture = String(
      row["Identifiant facture"] ||
      row["identifiant_facture"] ||
      row["Invoice ID"] ||
      ""
    ).trim();

    if (!idFacture) continue;

    const line: PennylaneInvoiceLine = {
      identifiantFacture: idFacture,
      numeroFacture: row["Numéro de facture"] ? String(row["Numéro de facture"]).trim() : null,
      codeProduit: row["Code produit"] ? String(row["Code produit"]).trim() : null,
      referenceProduit: row["Référence produit"] ? String(row["Référence produit"]).trim() : null,
      libelleProduit: String(row["Libellé produit"] || row["Nom produit"] || row["Description"] || "Article").trim(),
      descriptionProduit: row["Description produit"] ? String(row["Description produit"]).trim() : null,
      quantite: parseExcelNumber(row["Quantité"] || 1),
      unite: row["Unité"] ? String(row["Unité"]).trim() : null,
      prixUnitaireHT: parseExcelNumber(row["Prix unitaire HT"]),
      montantHT: parseExcelNumber(row["Montant HT"]),
      tauxTVA: parseExcelNumber(row["Taux de TVA"]),
      tva: parseExcelNumber(row["TVA"]),
      montantTTC: parseExcelNumber(row["Montant TTC"]),
      compteComptable: row["Compte comptable"] ? String(row["Compte comptable"]).trim() : null
    };

    if (!linesByInvoiceId.has(idFacture)) {
      linesByInvoiceId.set(idFacture, []);
    }
    linesByInvoiceId.get(idFacture)!.push(line);
  }

  // 4. Parse invoices
  let draftCount = 0;
  let cancelledCount = 0;
  const invoices: PennylaneInvoice[] = [];

  for (const row of rawFacturesRows) {
    // Check primary key
    const idFacture = String(
      row["Identifiant facture"] ||
      row["identifiant_facture"] ||
      row["Invoice ID"] ||
      row["ID"] ||
      ""
    ).trim();

    if (!idFacture) continue;

    // Check Brouillon
    const isBrouillon = parseExcelBoolean(
      row["Brouillon"] !== undefined ? row["Brouillon"] : (row["Statut"] === "Brouillon")
    );

    if (isBrouillon) {
      draftCount++;
      continue; // Strictly exclude drafts
    }

    const statut = String(row["Statut"] || "Validée").trim();
    if (statut.toLowerCase() === "annulée" || statut.toLowerCase() === "annulee") {
      cancelledCount++;
    }

    const dateParsed = parseExcelDate(row["Date"] || row["Date d'émission"]);
    const echeanceParsed = parseExcelDate(row["Échéance"] || row["Date d'échéance"]);
    const datePaiementParsed = parseExcelDate(row["Date de paiement"]);

    const invoice: PennylaneInvoice = {
      identifiantFacture: idFacture,
      numeroFacture: row["Numéro de facture"] ? String(row["Numéro de facture"]).trim() : null,
      date: dateParsed?.iso || new Date().toISOString().split("T")[0],
      dateRaw: dateParsed?.raw || "",
      echeance: echeanceParsed?.iso || null,
      datePaiement: datePaiementParsed?.iso || null,
      tiers: String(row["Tiers"] || row["Client"] || row["Nom client"] || "Client Inconnu").trim(),
      identifiantTiers: row["Identifiant tiers"] ? String(row["Identifiant tiers"]).trim() : null,
      sirenTiers: row["Siren tiers"] ? String(row["Siren tiers"]).trim() : null,
      totalHT: parseExcelNumber(row["Total HT"]),
      totalTVA: parseExcelNumber(row["Total TVA"]),
      totalTTC: parseExcelNumber(row["Total TTC"]),
      devise: String(row["Devise"] || "€").trim(),
      statut,
      isBrouillon: false,
      montantPayeTTC: parseExcelNumber(row["Montant payé (TTC)"] || row["Montant payé"]),
      montantRestantTTC: parseExcelNumber(row["Montant restant (TTC)"] || row["Montant restant"]),
      modeReglement: row["Mode de règlement"] ? String(row["Mode de règlement"]).trim() : null,
      fichier: row["Fichier"] ? String(row["Fichier"]).trim() : null,
      lignes: linesByInvoiceId.get(idFacture) || []
    };

    invoices.push(invoice);
  }

  return {
    invoices,
    draftCountExcluded: draftCount,
    cancelledCount,
    totalRowsRead: rawFacturesRows.length,
    fileName: file.name
  };
}
