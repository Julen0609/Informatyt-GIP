/**
 * Moteur d'extraction déterministe 2D et mathématique pour factures PDF sans XML
 * Implémente l'architecture 2D (Niveau 2 & 3) basée sur pdfjs-dist
 * Conforme au guide-extraction-factures-pdf-sans-ia-v2.md
 */

import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import path from 'path';
import { pathToFileURL } from 'url';

function ensurePdfjsWorker() {
  try {
    if (!pdfjsLib.GlobalWorkerOptions.workerSrc || pdfjsLib.GlobalWorkerOptions.workerSrc.startsWith('.')) {
      const workerPath = path.resolve(process.cwd(), 'node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs');
      pdfjsLib.GlobalWorkerOptions.workerSrc = pathToFileURL(workerPath).href;
    }
  } catch {
    // Ignore fallback
  }
}

export interface SpatialBox {
  x0: number;
  x1: number;
  top: number;
  bottom: number;
  isBold: boolean;
  text: string;
}

export interface ExtractedClientData {
  nom_client_complet: string | null;
  prenom: string;
  nom: string;
  societe: string | null;
  is_pro: boolean;
  email: string | null;
  numero_telephone: string | null;
  adresse: string | null;
  code_postal: string | null;
  ville: string | null;
  pays: string;
  siren: string | null;
}

export interface ExtractedItemData {
  designation: string;
  quantite: number;
  cout_ht_unitaire: number;
  total_ht: number;
  reference?: string;
  nom?: string;
  description?: string;
  remise_pct?: number;
  taux_tva?: number;
  total_ttc?: number;
  details_techniques?: {
    numeros_serie: string[];
    references_internes: string[];
    garantie: string | null;
  };
}

export interface ExtractedSpatialInvoice {
  methode_extraction: 'NIVEAU_2_3_SPATIAL_2D';
  num_facture: string | null;
  date_emission: string | null;
  iban?: string | null;
  bic?: string | null;
  statut?: string;
  client: ExtractedClientData;
  emetteur?: {
    nom: string;
    siret_siren: string;
    tva_intracom: string;
    adresse: string;
    code_postal: string;
    ville: string;
    pays: string;
    telephone: string;
    email: string;
  };
  produits_et_prestations: ExtractedItemData[];
  totaux?: {
    total_ht: number;
    total_tva: number;
    total_ttc: number;
  };
}

/**
 * Convertit '1 134,00 €', '2 unités' ou '20%' en nombre flottant
 */
export function parseFrFloat(valStr: string | null | undefined): number | null {
  if (!valStr) return null;
  const cleaned = valStr
    .replace(/€/g, '')
    .replace(/%/g, '')
    .replace(/\u00a0/g, '')
    .replace(/\s+/g, '')
    .replace(/,/g, '.')
    .trim();

  if (cleaned === '-' || cleaned === '') return 0.0;
  const m = cleaned.match(/[-+]?\d+(?:\.\d+)?/);
  return m ? parseFloat(m[0]) : null;
}

/**
 * Extrait les numéros de série, références internes et garanties depuis la description
 */
export function extractTechnicalDetails(description: string) {
  const serials: string[] = [];
  const serialRegex = /N°\s*de\s*Série\s*:\s*([A-Za-z0-9\-]+)/gi;
  let sMatch;
  while ((sMatch = serialRegex.exec(description)) !== null) {
    if (sMatch[1]) serials.push(sMatch[1]);
  }

  const internalRefs: string[] = [];
  const refRegex = /Réf\s*interne\s*:?\s*\(?([A-Za-z0-9\-_]+)\)?/gi;
  let rMatch;
  while ((rMatch = refRegex.exec(description)) !== null) {
    if (rMatch[1]) internalRefs.push(rMatch[1]);
  }

  const warrantyMatch = description.match(/(Garantie\s+[^\n\r]+)/i);

  return {
    numeros_serie: serials,
    references_internes: internalRefs,
    garantie: warrantyMatch ? warrantyMatch[1].trim() : null,
  };
}

/**
 * Extrait Nom, SIRET/SIREN, TVA, Adresse, CP, Ville, Téléphone et Email d'un bloc de lignes
 */
export function parseContactBlock(lines: string[]): {
  nom: string;
  siret_siren: string;
  tva_intracom: string;
  adresse: string;
  code_postal: string;
  ville: string;
  pays: string;
  telephone: string;
  email: string;
} {
  const info = {
    nom: '',
    siret_siren: '',
    tva_intracom: '',
    adresse: '',
    code_postal: '',
    ville: '',
    pays: 'France',
    telephone: '',
    email: '',
  };

  const addrCandidates: string[] = [];
  const nomParts: string[] = [];

  for (const line of lines) {
    const lClean = line.trim();
    if (!lClean || /^(FRANCE|CLIENT OU CLIENTE|ÉMETTEUR OU ÉMETTRICE|DESTINATAIRE|ÉMETTEUR)$/i.test(lClean)) {
      continue;
    }

    // Email
    const emailMatch = lClean.match(/[\w.-]+@[\w.-]+\.\w+/);
    if (emailMatch && !info.email) {
      info.email = emailMatch[0];
      continue;
    }

    // TVA Intracommunautaire (ex: FR75428616734)
    const tvaMatch = lClean.match(/\b([A-Z]{2}\s*[0-9A-Z]{2}\s*\d{9})\b/);
    if (tvaMatch && !info.tva_intracom) {
      info.tva_intracom = tvaMatch[1].replace(/\s+/g, '');
      continue;
    }

    // SIRET (14 chiffres) ou SIREN (9 chiffres)
    const rawDigits = lClean.replace(/\s+/g, '').replace(/\./g, '');
    const siretMatch = rawDigits.match(/\b(\d{14}|\d{9})\b/);
    if (siretMatch && !info.siret_siren && (
      /siret/i.test(lClean) ||
      /siren/i.test(lClean) ||
      /^\d{9,14}$/.test(rawDigits)
    )) {
      info.siret_siren = siretMatch[1];
      continue;
    }

    // Téléphone (+33 ou 0X)
    const telMatch = lClean.match(/((?:\+33\s*[1-9]|0[1-9])(?:[\s.-]?\d{2}){4})/);
    if (telMatch && !info.telephone) {
      info.telephone = telMatch[1].replace(/[\s.-]/g, '');
      continue;
    }

    // Code postal (5 chiffres) + Ville
    const cpMatch = lClean.match(/\b(\d{5})\s+([A-ZÀ-Ÿa-zà-ÿ\-\s]+)/);
    if (cpMatch && !info.code_postal) {
      info.code_postal = cpMatch[1];
      info.ville = cpMatch[2].replace(/\s*-?\s*france$/i, '').trim();
      continue;
    }

    // Rue vs Nom
    const isStreet = /^\d+/.test(lClean) || /(?:rue|allée|allee|avenue|av\.|bd|boulevard|impasse|chemin|place|route|za|zi)\b/i.test(lClean);
    if (isStreet) {
      addrCandidates.push(lClean);
    } else {
      if (addrCandidates.length === 0) {
        nomParts.push(lClean);
      } else {
        addrCandidates.push(lClean);
      }
    }
  }

  info.nom = nomParts.join(' ').trim();
  info.adresse = addrCandidates.join(', ').trim();
  return info;
}

/**
 * Découpe les éléments de page en boîtes atomiques (avec gap > 8 pt scindé)
 */
function splitTextItemToBoxes(item: any, pageHeight: number, fontMap: Record<string, any>): SpatialBox[] {
  const text = item.str || '';
  if (!text.trim()) return [];

  const x0 = Math.round(item.transform[4] * 100) / 100;
  const yBottom = item.transform[5];
  const top = Math.round((pageHeight - yBottom) * 100) / 100;
  const totalWidth = item.width || 0;
  const bottom = Math.round((top + (item.height || 10)) * 100) / 100;
  const fontName = item.fontName || '';
  const isBold = /bold|semibold/i.test(fontName) || /bold|semibold/i.test(fontMap[fontName]?.fontFamily || '');

  // Découpage atomique si deux colonnes sont collées dans le même item (gap > 8 pt ou 2+ espaces)
  const segments = text.split(/(\s{2,}|\t+)/);
  if (segments.length <= 1) {
    return [{
      x0,
      x1: Math.round((x0 + totalWidth) * 100) / 100,
      top,
      bottom,
      isBold,
      text: text.trim(),
    }];
  }

  const result: SpatialBox[] = [];
  let currentOffsetChar = 0;
  const totalChars = Math.max(1, text.length);

  for (const part of segments) {
    const partLen = part.length;
    const startRatio = currentOffsetChar / totalChars;
    const endRatio = (currentOffsetChar + partLen) / totalChars;
    const segX0 = Math.round((x0 + startRatio * totalWidth) * 100) / 100;
    const segX1 = Math.round((x0 + endRatio * totalWidth) * 100) / 100;

    if (part.trim().length > 0) {
      result.push({
        x0: segX0,
        x1: segX1,
        top,
        bottom,
        isBold,
        text: part.trim(),
      });
    }
    currentOffsetChar += partLen;
  }

  return result;
}

/**
 * Extrait une facture PDF par géométrie 2D, ancres comptables mathématiques et Y-Slicing
 */
export async function extractFromSpatial2D(pdfBuffer: Buffer): Promise<ExtractedSpatialInvoice> {
  ensurePdfjsWorker();
  const data = new Uint8Array(pdfBuffer);
  const loadingTask = pdfjsLib.getDocument({
    data,
    useSystemFonts: true,
  } as any);

  const pdfDoc = await loadingTask.promise;
  const numPages = pdfDoc.numPages;

  const boxesByPage: Record<number, SpatialBox[]> = {};
  let page1Width = 595.28;
  let page1Height = 841.89;

  for (let p = 1; p <= numPages; p++) {
    const page = await pdfDoc.getPage(p);
    const viewport = page.getViewport({ scale: 1.0 });
    const pWidth = viewport.width;
    const pHeight = viewport.height;
    if (p === 1) {
      page1Width = pWidth;
      page1Height = pHeight;
    }

    const textContent = await page.getTextContent({ disableCombineTextItems: true } as any);
    const fontMap = textContent.styles || {};
    const pageBoxes: SpatialBox[] = [];

    for (const item of textContent.items as any[]) {
      if (!item.str || item.str.trim().length === 0) continue;
      const subBoxes = splitTextItemToBoxes(item, pHeight, fontMap);
      pageBoxes.push(...subBoxes);
    }

    // Tri spatial : de haut en bas, puis de gauche à droite
    pageBoxes.sort((a, b) => {
      if (Math.abs(a.top - b.top) <= 3.0) {
        return a.x0 - b.x0;
      }
      return a.top - b.top;
    });

    boxesByPage[p] = pageBoxes;
  }

function cleanHeaderString(str: string): string {
  return str
    .replace(/[ˆ\^]'/g, 'e')
    .replace(/[ˆ\^]/g, 'e')
    .replace(/´/g, '°')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toLowerCase();
}

function isProductHeader(str: string): boolean {
  const c = cleanHeaderString(str);
  return (
    c.includes('produit') ||
    c.includes('designat') ||
    c.includes('dsignat') ||
    c.includes('descript') ||
    c.includes('article')
  );
}

function isQuantityHeader(str: string): boolean {
  const c = cleanHeaderString(str);
  return c.startsWith('qte') || c === 'qt' || c.startsWith('quantit');
}

function isPriceHeader(str: string): boolean {
  const c = cleanHeaderString(str);
  return c.includes('prix') || c.includes('pu') || c.includes('montant') || c.includes('vente') || c.includes('tarif');
}

  const p1 = boxesByPage[1] || [];
  if (p1.length === 0) {
    throw new Error("Le document PDF ne contient aucun texte vectoriel exploitable.");
  }

  const allText = Object.values(boxesByPage).flatMap(boxes => boxes.map(b => b.text)).join('\n');

  // =========================================================================
  // 1. DÉTECTION DE LA BARRE D'EN-TÊTE DU TABLEAU
  // =========================================================================
  let headerY: number | null = null;
  const colX: Record<string, [number, number]> = {};

  for (const s of p1) {
    if (isProductHeader(s.text)) {
      const rowCells = p1.filter(x => Math.abs(x.top - s.top) <= 5.0);
      const hasQte = rowCells.some(x => isQuantityHeader(x.text));
      const hasPrix = rowCells.some(x => isPriceHeader(x.text));

      if (hasQte || hasPrix) {
        headerY = s.top;
        for (const cell of rowCells) {
          const cleanT = cleanHeaderString(cell.text);
          if (cleanT.startsWith('ref') || cleanT.startsWith('code')) {
            colX['reference'] = [cell.x0, cell.x1];
          } else if (isProductHeader(cell.text)) {
            colX['designation'] = [cell.x0, cell.x1];
          } else if (isQuantityHeader(cell.text)) {
            colX['qte'] = [cell.x0, cell.x1];
          } else if (cleanT.includes('pu') || (cleanT.includes('prix') && !cleanT.includes('total'))) {
            colX['pu_ht'] = [cell.x0, cell.x1];
          } else if (cleanT.includes('rem')) {
            colX['remise'] = [cell.x0, cell.x1];
          } else if (cleanT.includes('tva')) {
            colX['tva'] = [cell.x0, cell.x1];
          } else if (cleanT.includes('ht') && (cleanT.includes('total') || cleanT.includes('montant'))) {
            colX['total_ht'] = [cell.x0, cell.x1];
          } else if (cleanT.includes('ttc')) {
            colX['total_ttc'] = [cell.x0, cell.x1];
          } else if (cleanT.includes('image')) {
            colX['image'] = [cell.x0, cell.x1];
          }
        }
        break;
      }
    }
  }

  if (headerY === null) {
    throw new Error("En-tête de tableau d'articles introuvable dans le document PDF.");
  }

  // =========================================================================
  // 2. EXTRACTION DU CLIENT ET DE L'ÉMETTEUR (FENÊTRAGE 2D)
  // =========================================================================
  const headerZone = p1.filter(s => s.top < headerY! - 10);
  const clientLabel = headerZone.find(s => /^(Client|Client ou Cliente|Facturé à|Destinataire)$/i.test(s.text));
  const emetteurLabel = headerZone.find(s => /(Émetteur|Emetteur|Éme\.eur)/i.test(s.text));

  let clientInfoRaw: ReturnType<typeof parseContactBlock>;
  let emetteurInfoRaw: ReturnType<typeof parseContactBlock>;

  if (clientLabel) {
    const cBoxes = headerZone
      .filter(s => s.top > clientLabel.top + 2 && s.top < headerY! - 20 && s.x0 >= clientLabel.x0 - 25)
      .sort((a, b) => (Math.abs(a.top - b.top) <= 3.0 ? a.x0 - b.x0 : a.top - b.top));
    clientInfoRaw = parseContactBlock(cBoxes.map(b => b.text));

    const eBoxes = headerZone
      .filter(s => {
        if (emetteurLabel) {
          return s.top > emetteurLabel.top + 2 && s.top < clientLabel.top - 2 && s.x0 >= emetteurLabel.x0 - 25;
        }
        return s.top < clientLabel.top - 10;
      })
      .sort((a, b) => (Math.abs(a.top - b.top) <= 3.0 ? a.x0 - b.x0 : a.top - b.top));
    emetteurInfoRaw = parseContactBlock(eBoxes.map(b => b.text));
  } else {
    // Cas Henrri / standard fenêtre d'enveloppe
    const factureTitle = headerZone.find(s => /FACTURE\s*(?:N°|Numéro)?/i.test(s.text) && s.top > 100);
    const limitY = factureTitle ? factureTitle.top - 5 : headerY - 15;
    const topBoxes = headerZone.filter(s => s.top < limitY);

    const leftBoxes = topBoxes
      .filter(s => s.x0 < page1Width * 0.45)
      .sort((a, b) => (Math.abs(a.top - b.top) <= 3.0 ? a.x0 - b.x0 : a.top - b.top));

    const rightBoxes = topBoxes
      .filter(s => s.x0 >= page1Width * 0.45)
      .sort((a, b) => (Math.abs(a.top - b.top) <= 3.0 ? a.x0 - b.x0 : a.top - b.top));

    emetteurInfoRaw = parseContactBlock(leftBoxes.map(b => b.text));
    clientInfoRaw = parseContactBlock(rightBoxes.map(b => b.text));
  }

  // Détection Pro vs Particulier pour le client
  const companyKeywordsRegex = /\b(?:SARL|SAS|SASU|EURL|SA|SCI|SNC|SELARL|SCP|GIE|GROUP|GROUPE|HOLDING|LOCATION|AGENCE|BUREAU|STUDIO|ATELIER|SERVICES?|SOLUTIONS?|CONSULTING|CONSEILS?|COMMERCE|DISTRIBUTION|TRANSPORTS?|LOGISTIQUE|INFORMATIQUE|DIGITAL|TECHNOLOG(?:Y|IES)|TECH|SYSTEMS?|SYST[ÈE]MES?|MANAGEMENT|PARTNERS|ASSOCIATION|COOP[ÉE]RATIVE|[ÉE]TS|[ÉE]TABLISSEMENTS?|SOCI[ÉE]T[ÉE]|CIE|COMPAGNIE|FRANCE|EUROPE|INTERNATIONAL|GMBH|LTD|LLC|INC|CORP)\b/i;

  const rawBuyerName = clientInfoRaw.nom;
  const is_pro = Boolean(clientInfoRaw.siret_siren || companyKeywordsRegex.test(rawBuyerName));
  let societe: string | null = null;
  let prenom = '';
  let nom = '';

  if (is_pro) {
    societe = rawBuyerName;
    nom = rawBuyerName;
  } else {
    const cleanName = rawBuyerName.replace(/^(?:M\.|Mme|Mlle|Monsieur|Madame|Mademoiselle)\s+/i, '').trim();
    const parts = cleanName.split(/\s+/);
    if (parts.length === 1) {
      nom = parts[0] || '';
      prenom = '';
    } else {
      prenom = parts[0] || '';
      nom = parts.slice(1).join(' ');
    }
  }

  const clientData: ExtractedClientData = {
    nom_client_complet: rawBuyerName || (prenom && nom ? `${prenom} ${nom}` : null),
    prenom,
    nom,
    societe,
    is_pro,
    email: clientInfoRaw.email || null,
    numero_telephone: clientInfoRaw.telephone || null,
    adresse: clientInfoRaw.adresse || null,
    code_postal: clientInfoRaw.code_postal || null,
    ville: clientInfoRaw.ville || null,
    pays: clientInfoRaw.pays || 'France',
    siren: clientInfoRaw.siret_siren || null,
  };

  // =========================================================================
  // 3. EXTRACTION DES MÉTADONNÉES (N° FACTURE, DATE, IBAN, BIC, STATUT)
  // =========================================================================
  const numMatch = allText.match(/(?:FACTURE\s*(?:N[°o\´'\^]?|Num[ée]ro)?\s*|Facture\s*(?:n[°o\´'\^]?|num[ée]ro)?\s*)([A-Z0-9\-_/]{3,})/i)
    || allText.match(/(?:Facture|FACTURE)\s+([A-Z0-9\-_/]{4,})/i);
  const numFacture = numMatch ? numMatch[1].trim() : null;

  // Date d'émission
  const dateMatch = allText.match(/(?:Date\s*:\s*|Date\s*d['’]émission\s*:\s*|émise\s*le\s*|du\s*)(\d{2}[/.-]\d{2}[/.-]\d{4})/i)
    || allText.match(/\b(\d{2}[/.-]\d{2}[/.-]\d{4})\b/);
  let dateEmission: string | null = null;
  if (dateMatch) {
    const cleanDate = dateMatch[1].replace(/[-.]/g, '/');
    const [d, m, y] = cleanDate.split('/');
    if (d && m && y) {
      dateEmission = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
    }
  }

  const ibanMatch = allText.match(/\b(FR\d{2}[\s\dA-Z]{23,32})\b/);
  const bicMatch = allText.match(/\b([A-Z]{6}[A-Z0-9]{2}(?:[A-Z0-9]{3})?)\b/);
  const isProvisoire = /PROVISOIRE/i.test(allText);

  // =========================================================================
  // 4. ANCRAGE DES LIGNES PAR ÉQUATION COMPTABLE ET CLUSTERING Y
  // =========================================================================
  const footerAnchor = p1.find(
    s => s.top > headerY! + 10 && /^(Détails TVA|Récapitulatif|Total HT|Conditions de paiement|Mode de règlement|Règlement|Net à payer)/i.test(s.text)
  );
  const tableBottomY = footerAnchor ? footerAnchor.top - 5 : page1Height - 50;
  const tableBoxes = p1.filter(s => s.top > headerY! + 5 && s.top < tableBottomY);

  const qteXMin = colX['qte'] ? colX['qte'][0] - 25 : page1Width * 0.45;
  const desigXMin = colX['designation'] ? colX['designation'][0] - 10 : 0;

  const numCells = tableBoxes.filter(
    s => s.x0 >= qteXMin && (!colX['image'] || s.x0 < colX['image'][0] - 5)
  );

  // Regroupement par Y (tolérance ±3.0 pt)
  const yClusters: Array<{ y: number; cells: SpatialBox[] }> = [];
  for (const cell of numCells.sort((a, b) => a.top - b.top)) {
    if (yClusters.length === 0 || Math.abs(yClusters[yClusters.length - 1].y - cell.top) > 3.0) {
      yClusters.push({ y: cell.top, cells: [cell] });
    } else {
      yClusters[yClusters.length - 1].cells.push(cell);
    }
  }

  const numericCols = Object.keys(colX).filter(k => !['reference', 'designation', 'image'].includes(k));
  const validRows: Array<{
    y: number;
    quantite: number;
    prix_unitaire_ht: number;
    remise_pct: number;
    taux_tva: number;
    total_ht: number;
    total_tva: number;
    total_ttc: number;
  }> = [];

  for (const cluster of yClusters) {
    const rowMap: Record<string, string> = {};
    for (const c of cluster.cells) {
      const cx = (c.x0 + c.x1) / 2.0;
      if (numericCols.length > 0) {
        const bestCol = numericCols.reduce((prev, curr) => {
          const prevMid = (colX[prev][0] + colX[prev][1]) / 2.0;
          const currMid = (colX[curr][0] + colX[curr][1]) / 2.0;
          return Math.abs(cx - currMid) < Math.abs(cx - prevMid) ? curr : prev;
        });
        rowMap[bestCol] = (rowMap[bestCol] ? rowMap[bestCol] + ' ' : '') + c.text;
      }
    }

    if (rowMap['qte'] && rowMap['pu_ht'] && rowMap['total_ht']) {
      const q = parseFrFloat(rowMap['qte']);
      const pu = parseFrFloat(rowMap['pu_ht']);
      const rem = parseFrFloat(rowMap['remise']) || 0.0;
      const tva = parseFrFloat(rowMap['tva']) || 0.0;
      const tHt = parseFrFloat(rowMap['total_ht']);
      let tTtc = parseFrFloat(rowMap['total_ttc']);

      if (tTtc === null && tHt !== null) {
        tTtc = Math.round(tHt * (1.0 + tva / 100.0) * 100) / 100;
      }

      if (q !== null && pu !== null && tHt !== null) {
        const expectedHt = q * pu * (1.0 - rem / 100.0);
        const isEquationValid = Math.abs(expectedHt - tHt) <= 0.05 || tHt === 0.0;

        if (isEquationValid) {
          validRows.push({
            y: cluster.y,
            quantite: q,
            prix_unitaire_ht: pu,
            remise_pct: Math.abs(expectedHt - tHt) <= 0.05 ? rem : 100.0,
            taux_tva: tva,
            total_ht: tHt,
            total_tva: Math.round(((tTtc || tHt) - tHt) * 100) / 100,
            total_ttc: tTtc || tHt,
          });
        }
      }
    }
  }

  // =========================================================================
  // 5. DÉCOUPAGE VERTICAL (Y-SLICING) ET SÉPARATION NOM / DESCRIPTION
  // =========================================================================
  const items: ExtractedItemData[] = [];

  for (let i = 0; i < validRows.length; i++) {
    const row = validRows[i];
    const yStart = row.y - 3.0;
    const yEnd = i + 1 < validRows.length ? validRows[i + 1].y - 3.0 : tableBottomY;

    // Collecter les cellules situées à gauche de la colonne quantité pour cette tranche Y
    const rowLeftCells = tableBoxes
      .filter(s => s.top >= yStart && s.top < yEnd && s.x0 < qteXMin)
      .sort((a, b) => (Math.abs(a.top - b.top) <= 2.5 ? a.x0 - b.x0 : a.top - b.top));

    let refStr = '';
    const desigCells: SpatialBox[] = [];

    for (const cell of rowLeftCells) {
      const refMatch = cell.text.match(/^([A-Za-z0-9\-_]{2,25})\s+(.+)$/);
      if (colX['reference'] && refMatch && cell.x0 <= (colX['reference'][1] || 50) + 15) {
        // Détection de référence en tête de cellule combinée
        refStr = (refStr ? refStr + ' ' : '') + refMatch[1];
        desigCells.push({
          ...cell,
          text: refMatch[2],
        });
      } else if (colX['reference'] && cell.x1 <= desigXMin + 8 && !refMatch) {
        // Cellule purement dans la colonne Référence
        refStr = (refStr ? refStr + ' ' : '') + cell.text;
      } else {
        desigCells.push(cell);
      }
    }

    let nom = '';
    let desc = '';

    const hasBold = desigCells.some(c => c.isBold);
    if (hasBold) {
      nom = desigCells.filter(c => c.isBold).map(c => c.text).join(' ').trim();
      desc = desigCells.filter(c => !c.isBold).map(c => c.text).join('\n').trim();
    } else {
      if (desigCells.length > 0) {
        nom = desigCells[0].text.replace(/\s*-\s*$/, '').trim();
        desc = desigCells.slice(1).map(c => c.text).join('\n').trim();
      }
    }

    const fullDesignation = nom ? (desc ? `${nom}\n${desc}` : nom) : (desc || 'Article');

    items.push({
      designation: fullDesignation,
      nom,
      description: desc,
      reference: refStr,
      quantite: row.quantite,
      cout_ht_unitaire: row.prix_unitaire_ht,
      total_ht: row.total_ht,
      remise_pct: row.remise_pct,
      taux_tva: row.taux_tva,
      total_ttc: row.total_ttc,
      details_techniques: extractTechnicalDetails(desc),
    });
  }

  const totalHt = Math.round(items.reduce((acc, it) => acc + it.total_ht, 0) * 100) / 100;
  const totalTtc = Math.round(items.reduce((acc, it) => acc + (it.total_ttc || it.total_ht), 0) * 100) / 100;
  const totalTva = Math.round((totalTtc - totalHt) * 100) / 100;

  return {
    methode_extraction: 'NIVEAU_2_3_SPATIAL_2D',
    num_facture: numFacture,
    date_emission: dateEmission,
    iban: ibanMatch ? ibanMatch[1].replace(/\s+/g, '') : null,
    bic: bicMatch ? bicMatch[1] : null,
    statut: isProvisoire ? 'PROVISOIRE' : 'DEFINITIVE',
    emetteur: emetteurInfoRaw,
    client: clientData,
    produits_et_prestations: items,
    totaux: {
      total_ht: totalHt,
      total_tva: totalTva,
      total_ttc: totalTtc,
    },
  };
}
