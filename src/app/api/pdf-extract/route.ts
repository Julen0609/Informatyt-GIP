import { NextResponse } from 'next/server';
import zlib from 'zlib';
import { XMLParser } from 'fast-xml-parser';
import { extractFromSpatial2D } from '@/lib/pdfSpatialExtractor';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Extrait le flux XML Factur-X / ZUGFeRD / UBL embarqué dans les streams du buffer PDF
 */
function extractXmlFromPdfBuffer(buffer: Buffer): string | null {
  const streamMarker = Buffer.from('stream');
  const endMarker = Buffer.from('endstream');
  let pos = 0;

  while ((pos = buffer.indexOf(streamMarker, pos)) !== -1) {
    let start = pos + 6;
    if (buffer[start] === 0x0d && buffer[start + 1] === 0x0a) {
      start += 2;
    } else if (buffer[start] === 0x0a || buffer[start] === 0x0d) {
      start += 1;
    }

    const end = buffer.indexOf(endMarker, start);
    if (end === -1) break;

    let streamEnd = end;
    if (streamEnd > start && (buffer[streamEnd - 1] === 0x0a || buffer[streamEnd - 1] === 0x0d)) {
      streamEnd--;
      if (streamEnd > start && buffer[streamEnd - 1] === 0x0d) {
        streamEnd--;
      }
    }

    const chunk = buffer.subarray(start, streamEnd);

    // 1. Essai direct (stream non compressé)
    const rawStr = chunk.toString('utf8');
    if (
      rawStr.includes('CrossIndustryInvoice') ||
      rawStr.includes('urn:un:unece:uncefact') ||
      (rawStr.includes('<?xml') && (rawStr.includes('Invoice') || rawStr.includes('Factur-X')))
    ) {
      return rawStr;
    }

    // 2. Essai décompression zlib standard (FlateDecode standard)
    try {
      const decompressed = zlib.inflateSync(chunk).toString('utf8');
      if (
        decompressed.includes('CrossIndustryInvoice') ||
        decompressed.includes('urn:un:unece:uncefact') ||
        (decompressed.includes('<?xml') && (decompressed.includes('Invoice') || decompressed.includes('Factur-X')))
      ) {
        return decompressed;
      }
    } catch {
      // Ignorer l'échec de décompression pour les streams non zlib
    }

    // 3. Essai décompression zlib raw (FlateDecode sans header zlib)
    try {
      const decompressed = zlib.inflateRawSync(chunk).toString('utf8');
      if (
        decompressed.includes('CrossIndustryInvoice') ||
        decompressed.includes('urn:un:unece:uncefact') ||
        (decompressed.includes('<?xml') && (decompressed.includes('Invoice') || decompressed.includes('Factur-X')))
      ) {
        return decompressed;
      }
    } catch {
      // Ignorer
    }

    pos = end + 9;
  }

  return null;
}

/**
 * Décode les entités XML et HTML (&amp;, &#39;, &apos;, &quot;, &#x..., etc.)
 */
function decodeXmlEntities(str: string): string {
  if (!str) return str;
  return str
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(parseInt(code, 10)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

/**
 * Normalise une valeur XML qui peut être soit une primitive, soit un objet contenant `#text`
 */
function getXmlValue(node: any): string | null {
  if (node === null || node === undefined) return null;
  if (typeof node === 'object') {
    if (node['#text'] !== undefined && node['#text'] !== null) {
      return decodeXmlEntities(String(node['#text']).trim());
    }
    return null;
  }
  const s = String(node).trim();
  return s.length > 0 ? decodeXmlEntities(s) : null;
}

/**
 * Normalise une date Factur-X (souvent format 102: YYYYMMDD ou format ISO YYYY-MM-DD)
 */
function normalizeFacturXDate(dateNode: any): string | null {
  if (!dateNode) return null;
  const raw = typeof dateNode === 'object' ? getXmlValue(dateNode.DateTimeString) || getXmlValue(dateNode) : String(dateNode).trim();
  if (!raw) return null;

  // Format 102 : YYYYMMDD
  if (/^\d{8}$/.test(raw)) {
    const year = raw.substring(0, 4);
    const month = raw.substring(4, 6);
    const day = raw.substring(6, 8);
    return `${year}-${month}-${day}`;
  }

  // Format ISO : YYYY-MM-DD
  const isoMatch = raw.match(/^(\d{4})[-/.](\d{2})[-/.](\d{2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }

  return raw;
}

export async function POST(request: Request) {
  let xmlRaw: string | null = null;
  const partialData: {
    num_facture: string | null;
    date_emission: string | null;
    client: any;
    produits_et_prestations: any[];
  } = {
    num_facture: null,
    date_emission: null,
    client: null,
    produits_et_prestations: [],
  };

  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;

    if (!file) {
      return NextResponse.json({
        success: false,
        error: 'Aucun fichier PDF fourni dans la requête.',
        xml_raw: null,
        partial_data: null
      }, { status: 400 });
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    console.log(`📄 [PDF FACTUR-X] Analyse du PDF "${file.name}" (${buffer.length} octets)...`);

    // 1. Extraction du fichier XML Factur-X / ZUGFeRD embarqué
    xmlRaw = extractXmlFromPdfBuffer(buffer);

    if (!xmlRaw) {
      console.log(`ℹ️ [PDF EXTRACT] Aucun XML Factur-X / ZUGFeRD trouvé dans "${file.name}". Déclenchement du Moteur Géométrique 2D (Niveau 2 & 3)...`);
      try {
        const spatialResult = await extractFromSpatial2D(buffer);
        console.log(`🎉 [PDF SPATIAL 2D] Succès extraction : Facture N° ${spatialResult.num_facture}, Client: ${spatialResult.client?.nom_client_complet}, ${spatialResult.produits_et_prestations.length} ligne(s)`);
        return NextResponse.json({
          success: true,
          methode_extraction: 'NIVEAU_2_3_SPATIAL_2D',
          raw_xml: null,
          num_facture: spatialResult.num_facture,
          date_emission: spatialResult.date_emission,
          client: spatialResult.client,
          emetteur: spatialResult.emetteur,
          produits_et_prestations: spatialResult.produits_et_prestations,
          totaux: spatialResult.totaux,
        });
      } catch (spatialError: any) {
        console.error(`❌ [PDF SPATIAL 2D ERROR] Échec lors de l'analyse géométrique 2D :`, spatialError);
        return NextResponse.json({
          success: false,
          error: `Aucun flux XML Factur-X / ZUGFeRD n'a été trouvé dans le fichier, et l'analyse géométrique 2D déterministe a échoué : ${spatialError?.message || spatialError}`,
          xml_raw: null,
          partial_data: null,
        }, { status: 422 });
      }
    }

    console.log(`✅ [PDF FACTUR-X] Flux XML extrait avec succès (${xmlRaw.length} caractères). Début du parsing...`);

    // 2. Parsing du XML avec fast-xml-parser (sans altération de type)
    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: '@_',
      removeNSPrefix: true, // Nettoie rsm:, ram:, udt:, qdt: pour un accès universel
      trimValues: true,
      parseTagValue: false, // Préserve les chaînes pures (SIREN, zéros de tête, dates)
    });

    const parsed = parser.parse(xmlRaw);

    // Détection de la racine Factur-X (CII) ou UBL
    const ciiInvoice = parsed.CrossIndustryInvoice;
    const ublInvoice = parsed.Invoice;

    if (!ciiInvoice && !ublInvoice) {
      console.warn(`⚠️ [PDF FACTUR-X] Flux XML extrait mais format non reconnu (ni CII ni UBL). Tentative d'analyse géométrique 2D...`);
      try {
        const spatialResult = await extractFromSpatial2D(buffer);
        return NextResponse.json({
          success: true,
          methode_extraction: 'NIVEAU_2_3_SPATIAL_2D',
          raw_xml: xmlRaw,
          num_facture: spatialResult.num_facture,
          date_emission: spatialResult.date_emission,
          client: spatialResult.client,
          emetteur: spatialResult.emetteur,
          produits_et_prestations: spatialResult.produits_et_prestations,
          totaux: spatialResult.totaux,
        });
      } catch (spatialError: any) {
        throw new Error(`Format XML non reconnu (ni CrossIndustryInvoice Factur-X, ni UBL Invoice) et l'analyse géométrique 2D a échoué : ${spatialError?.message || spatialError}`);
      }
    }

    // =========================================================================
    // CAS 1 : Standard Factur-X / ZUGFeRD (CrossIndustryInvoice)
    // =========================================================================
    if (ciiInvoice) {
      // Étape A : Numéro et Date de Facture
      const exchangedDoc = ciiInvoice.ExchangedDocument || {};
      const numFacture = getXmlValue(exchangedDoc.ID) ||
        getXmlValue(ciiInvoice.SupplyChainTradeTransaction?.ApplicableHeaderTradeSettlement?.InvoiceReferencedDocument?.IssuerAssignedID);

      const dateEmission = normalizeFacturXDate(exchangedDoc.IssueDateTime);

      partialData.num_facture = numFacture;
      partialData.date_emission = dateEmission;

      // Étape B : Données Acheteur / Client
      const agreement = ciiInvoice.SupplyChainTradeTransaction?.ApplicableHeaderTradeAgreement || {};
      const buyer = agreement.BuyerTradeParty || {};
      const contact = buyer.DefinedTradeContact || {};
      const address = buyer.PostalTradeAddress || {};
      const legalOrg = buyer.SpecifiedLegalOrganization || {};

      const rawBuyerName = getXmlValue(buyer.Name) || '';
      const contactPerson = getXmlValue(contact.PersonName) || '';
      const email = getXmlValue(contact.EmailURIUniversalCommunication?.URIID) || null;
      const phone = getXmlValue(contact.TelephoneUniversalCommunication?.CompleteNumber) || null;

      const siren = getXmlValue(legalOrg.ID) || null;
      const streetLines = [getXmlValue(address.LineOne), getXmlValue(address.LineTwo), getXmlValue(address.LineThree)]
        .filter(Boolean)
        .join(', ');
      const code_postal = getXmlValue(address.PostcodeCode) || null;
      const ville = getXmlValue(address.CityName) || null;
      let pays = getXmlValue(address.CountryID) || 'France';
      if (pays === 'FR' || pays === 'FRA') pays = 'France';

      // Détection Pro vs Particulier
      const companyKeywordsRegex = /\b(?:SARL|SAS|SASU|EURL|SA|SCI|SNC|SELARL|SCP|GIE|GROUP|GROUPE|HOLDING|LOCATION|AGENCE|BUREAU|STUDIO|ATELIER|SERVICES?|SOLUTIONS?|CONSULTING|CONSEILS?|COMMERCE|DISTRIBUTION|TRANSPORTS?|LOGISTIQUE|INFORMATIQUE|DIGITAL|TECHNOLOG(?:Y|IES)|TECH|SYSTEMS?|SYST[ÈE]MES?|MANAGEMENT|PARTNERS|ASSOCIATION|COOP[ÉE]RATIVE|[ÉE]TS|[ÉE]TABLISSEMENTS?|SOCI[ÉE]T[ÉE]|CIE|COMPAGNIE|FRANCE|EUROPE|INTERNATIONAL|GMBH|LTD|LLC|INC|CORP)\b/i;

      let is_pro = false;
      let societe: string | null = null;
      let prenom = '';
      let nom = '';

      if (siren || companyKeywordsRegex.test(rawBuyerName) || (contactPerson && contactPerson !== rawBuyerName)) {
        is_pro = true;
        societe = rawBuyerName;
        if (contactPerson) {
          const parts = contactPerson.trim().split(/\s+/);
          prenom = parts[0] || '';
          nom = parts.slice(1).join(' ');
        }
      } else {
        const cleanName = rawBuyerName.replace(/^(?:M\.|Mme|Mlle|Monsieur|Madame|Mademoiselle)\s+/i, '').trim();
        const parts = cleanName.split(/\s+/);
        if (parts.length === 1) {
          nom = parts[0];
          prenom = '';
        } else {
          prenom = parts[0];
          nom = parts.slice(1).join(' ');
        }
      }

      partialData.client = {
        nom_client_complet: rawBuyerName || (prenom && nom ? `${prenom} ${nom}` : null),
        prenom,
        nom,
        societe,
        is_pro,
        email,
        numero_telephone: phone ? phone.replace(/[\s.-]/g, '') : null,
        adresse: streetLines || null,
        code_postal,
        ville,
        pays,
        siren,
      };

      // Étape C : Lignes de Facturation (Produits & Prestations)
      const rawLines = ciiInvoice.SupplyChainTradeTransaction?.IncludedSupplyChainTradeLineItem;
      const lineArray = Array.isArray(rawLines) ? rawLines : [rawLines].filter(Boolean);

      const items: Array<{ designation: string; quantite: number; cout_ht_unitaire: number; total_ht: number }> = [];

      for (const line of lineArray) {
        const product = line.SpecifiedTradeProduct || {};
        const delivery = line.SpecifiedLineTradeDelivery || {};
        const priceAgreement = line.SpecifiedLineTradeAgreement || {};
        const settlement = line.SpecifiedLineTradeSettlement || {};

        // Désignation stricte (sans confusion avec des mentions indicatives ou sous-descriptions)
        const designation = getXmlValue(product.Name) || 'Article Factur-X';
        const rawQty = getXmlValue(delivery.BilledQuantity);
        const quantite = rawQty ? Math.max(0.001, parseFloat(rawQty.replace(',', '.')) || 1) : 1;

        // Prix Unitaire HT
        const rawNetPrice = getXmlValue(priceAgreement.NetPriceProductTradePrice?.ChargeAmount);
        const rawGrossPrice = getXmlValue(priceAgreement.GrossPriceProductTradePrice?.ChargeAmount);
        const cout_ht_unitaire = rawNetPrice
          ? parseFloat(rawNetPrice.replace(',', '.')) || 0
          : (rawGrossPrice ? parseFloat(rawGrossPrice.replace(',', '.')) || 0 : 0);

        // Total Ligne HT
        const rawLineTotal = getXmlValue(settlement.SpecifiedTradeSettlementLineMonetarySummation?.LineTotalAmount);
        const total_ht = rawLineTotal
          ? parseFloat(rawLineTotal.replace(',', '.')) || (cout_ht_unitaire * quantite)
          : Math.round(cout_ht_unitaire * quantite * 100) / 100;

        items.push({
          designation,
          quantite,
          cout_ht_unitaire,
          total_ht,
        });
      }

      partialData.produits_et_prestations = items;
    }

    // =========================================================================
    // CAS 2 : Standard UBL (Invoice)
    // =========================================================================
    else if (ublInvoice) {
      const numFacture = getXmlValue(ublInvoice.ID);
      const dateEmission = normalizeFacturXDate(ublInvoice.IssueDate);

      partialData.num_facture = numFacture;
      partialData.date_emission = dateEmission;

      const customerParty = ublInvoice.AccountingCustomerParty?.Party || {};
      const buyerName = getXmlValue(customerParty.PartyName?.Name) || getXmlValue(customerParty.PartyLegalEntity?.RegistrationName) || '';
      const legalId = getXmlValue(customerParty.PartyLegalEntity?.CompanyID) || null;
      const contact = customerParty.Contact || {};
      const address = customerParty.PostalAddress || {};

      partialData.client = {
        nom_client_complet: buyerName,
        prenom: '',
        nom: buyerName,
        societe: legalId ? buyerName : null,
        is_pro: Boolean(legalId),
        email: getXmlValue(contact.ElectronicMail),
        numero_telephone: getXmlValue(contact.Telephone),
        adresse: getXmlValue(address.StreetName),
        code_postal: getXmlValue(address.PostalZone),
        ville: getXmlValue(address.CityName),
        pays: getXmlValue(address.Country?.IdentificationCode) || 'France',
        siren: legalId,
      };

      const rawUblLines = ublInvoice.InvoiceLine;
      const ublLineArray = Array.isArray(rawUblLines) ? rawUblLines : [rawUblLines].filter(Boolean);

      const items: Array<{ designation: string; quantite: number; cout_ht_unitaire: number; total_ht: number }> = [];

      for (const line of ublLineArray) {
        const designation = getXmlValue(line.Item?.Name) || 'Article UBL';
        const rawQty = getXmlValue(line.InvoicedQuantity);
        const quantite = rawQty ? Math.max(0.001, parseFloat(rawQty.replace(',', '.')) || 1) : 1;

        const rawPrice = getXmlValue(line.Price?.PriceAmount);
        const cout_ht_unitaire = rawPrice ? parseFloat(rawPrice.replace(',', '.')) || 0 : 0;

        const rawLineTotal = getXmlValue(line.LineExtensionAmount);
        const total_ht = rawLineTotal ? parseFloat(rawLineTotal.replace(',', '.')) || (cout_ht_unitaire * quantite) : (cout_ht_unitaire * quantite);

        items.push({
          designation,
          quantite,
          cout_ht_unitaire,
          total_ht,
        });
      }

      partialData.produits_et_prestations = items;
    }

    console.log(`🎉 [PDF FACTUR-X] Succès extraction : Facture N° ${partialData.num_facture}, Client: ${partialData.client?.nom_client_complet}, ${partialData.produits_et_prestations.length} ligne(s)`);

    return NextResponse.json({
      success: true,
      methode_extraction: 'NIVEAU_1_FACTURX_XML',
      raw_xml: xmlRaw,
      num_facture: partialData.num_facture,
      date_emission: partialData.date_emission,
      client: partialData.client,
      produits_et_prestations: partialData.produits_et_prestations,
    });
  } catch (error: any) {
    console.error('❌ [PDF FACTUR-X PARSER ERROR] Échec lors du décryptage XML Factur-X :', {
      message: error?.message || error,
      partial_data: partialData,
      xml_raw_preview: xmlRaw ? xmlRaw.substring(0, 500) : null
    });

    return NextResponse.json({
      success: false,
      error: `Erreur lors du décryptage du fichier XML Factur-X : ${error?.message || error}`,
      xml_raw: xmlRaw,
      partial_data: partialData,
    }, { status: 422 });
  }
}
