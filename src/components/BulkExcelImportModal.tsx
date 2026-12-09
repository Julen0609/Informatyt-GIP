"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  X,
  FileSpreadsheet,
  Upload,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Trash2,
  ArrowRight,
  User,
  Check,
  Search,
  Edit3,
  Sparkles,
  DollarSign,
  Calendar,
  Layers,
  Database,
  ShieldCheck,
  Package
} from "lucide-react";
import { parsePennylaneExcelFile, PennylaneInvoice, PennylaneInvoiceLine, PennylaneParseResult } from "@/lib/pennylaneExcelParser";
import {
  findBestClientMatch,
  findBestItemMatch,
  ExtractedClientData,
  ExtractedItemData,
  ClientMatchResult,
  normalizeString,
  stringSimilarity
} from "@/lib/matchingUtils";
import { supabase } from "@/lib/supabase";
import { formatParisDate } from "@/lib/dateUtils";
import PdfImportModal, { ExtractedPdfPayload, ImportedPdfFormData } from "@/components/PdfImportModal";
import InvoiceReconciliationModal from "@/components/InvoiceReconciliationModal";

export interface BulkMatchedLine {
  id: string;
  rawLine: PennylaneInvoiceLine;
  matchType: "prestation" | "produit" | "ticket" | "antivirus" | "custom";
  typeId: string | null;
  nom: string;
  prix_ht: number;
  quantite: number;
  remise: number;
  is_offert: boolean;
  confidenceScore: number;
  durationMinutes?: number;
}

export interface BulkMatchedInvoice {
  id: string; // Internal temporary ID
  pennylaneInvoice: PennylaneInvoice;
  // Client matching
  clientMatch: ClientMatchResult;
  selectedClient: any | null;
  clientMode: "match" | "create";
  newClientData: {
    nom: string;
    prenom: string;
    societe: string;
    email: string;
    phone: string;
    adresse: string;
    code_postal: string;
    ville: string;
    siren: string;
  };
  // Matched items
  lines: BulkMatchedLine[];
  // Technicians
  vendeurId: string | null;
  beneficiaireId: string | null;
  // Dates & Invoicing
  dateDuBon: string;
  numeroFacture: string;
  isPaye: boolean;
  totalHT: number;
  totalTTC: number;
  notes: string;
  // Global confidence score based on the weakest element (lowest score among client and all lines)
  globalConfidenceScore: number;
  weakestElementReason: string;
  // Database Duplicate / Already Entered Detection
  existingMatchScore: number; // 0 to 100% (le pourcentage d'interventions déjà rentrées ou non rentrées)
  isAlreadyEntered: boolean;  // true if already in DB
  existingMatchReason: string;
  existingInterventionId?: string | null;
  // State
  isValidatedByUser: boolean;
  isExcluded: boolean;
}

interface BulkExcelImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialClients?: any[];
  initialInterTypes?: any[];
  initialArticles?: any[];
  initialTechniciens?: any[];
  onSuccess?: (createdCount: number) => void;
}

export default function BulkExcelImportModal({
  isOpen,
  onClose,
  initialClients,
  initialInterTypes,
  initialArticles,
  initialTechniciens,
  onSuccess
}: BulkExcelImportModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [isParsing, setIsParsing] = useState<boolean>(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [parseResult, setParseResult] = useState<PennylaneParseResult | null>(null);
  const [invoices, setInvoices] = useState<BulkMatchedInvoice[]>([]);

  // Metadata caches
  const [allClients, setAllClients] = useState<any[]>(() => initialClients || []);
  const [allInterTypes, setAllInterTypes] = useState<any[]>(() => initialInterTypes || []);
  const [allArticles, setAllArticles] = useState<any[]>(() => initialArticles || []);
  const [techniciens, setTechniciens] = useState<any[]>(() => initialTechniciens || []);
  const [isLoadingMeta, setIsLoadingMeta] = useState<boolean>(false);

  // Filters & Search
  const [activeTab, setActiveTab] = useState<"all" | "new" | "duplicate" | "high" | "medium" | "low">("all");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Target Invoice for PDF Matching Modal (PdfImportModal)
  const [editingPdfPayload, setEditingPdfPayload] = useState<ExtractedPdfPayload | null>(null);
  const [editingInvoiceId, setEditingInvoiceId] = useState<string | null>(null);

  // Reconciliation Face-à-Face Modal
  const [reconcilingInvoice, setReconcilingInvoice] = useState<BulkMatchedInvoice | null>(null);

  // Batch import progress
  const [isImporting, setIsImporting] = useState<boolean>(false);
  const [importProgress, setImportProgress] = useState<{ current: number; total: number }>({ current: 0, total: 0 });

  const fileInputRef = useRef<HTMLInputElement>(null);

  // 1. Fetch metadata on mount if not provided
  useEffect(() => {
    if (!isOpen) return;

    const loadMeta = async () => {
      setIsLoadingMeta(true);
      try {
        const [cRes, tRes, aRes, techRes] = await Promise.all([
          allClients.length === 0 ? supabase.from("clients" as any).select("*").order("nom") : Promise.resolve({ data: allClients }),
          allInterTypes.length === 0 ? supabase.from("interventions_types_sur_site" as any).select("*").order("nom") : Promise.resolve({ data: allInterTypes }),
          allArticles.length === 0 ? supabase.from("produits_types" as any).select("*").order("nom") : Promise.resolve({ data: allArticles }),
          techniciens.length === 0 ? supabase.from("techniciens" as any).select("*").order("nom") : Promise.resolve({ data: techniciens })
        ]);

        if (cRes.data) setAllClients(cRes.data);
        if (tRes.data) setAllInterTypes(tRes.data);
        if (aRes.data) setAllArticles(aRes.data);
        if (techRes.data) setTechniciens(techRes.data);
      } catch (err: any) {
        console.error("Error loading bulk import metadata:", err);
      } finally {
        setIsLoadingMeta(false);
      }
    };

    loadMeta();
  }, [isOpen]);

  // 2. Process file selection & Intelligent Matching Engine
  const handleFileChange = async (selectedFile: File) => {
    if (!selectedFile.name.endsWith(".xlsx") && !selectedFile.name.endsWith(".xls")) {
      setParseError("Veuillez sélectionner un fichier Excel valide (.xlsx ou .xls).");
      return;
    }

    setFile(selectedFile);
    setIsParsing(true);
    setParseError(null);

    try {
      const result = await parsePennylaneExcelFile(selectedFile);
      setParseResult(result);

      // Perform initial matching on each invoice
      const initialMatched: BulkMatchedInvoice[] = result.invoices.map((inv, idx) => {
        // A. Match Client
        const cleanSiren = (inv.sirenTiers || "").replace(/\D/g, "");
        let clientMatch: ClientMatchResult;

        // Priority SIREN match if present
        const sirenMatchedClient = cleanSiren && cleanSiren.length >= 9
          ? allClients.find(c => (c.siren || "").replace(/\D/g, "") === cleanSiren)
          : null;

        if (sirenMatchedClient) {
          clientMatch = {
            matchedClient: sirenMatchedClient,
            confidenceScore: 100,
            matchReason: `SIREN identique (${cleanSiren})`,
            isStrongMatch: true
          };
        } else {
          const extClient: ExtractedClientData = {
            nom_client_complet: inv.tiers,
            email: null,
            numero_telephone: null,
            adresse: null
          };
          clientMatch = findBestClientMatch(extClient, allClients);
        }

        // B. Match Lines / Articles
        const matchedLines: BulkMatchedLine[] = (inv.lignes || []).map((line, lIdx) => {
          const extItem: ExtractedItemData = {
            designation: [line.libelleProduit, line.descriptionProduit].filter(Boolean).join(" - "),
            quantite: line.quantite || 1,
            cout_ht_unitaire: line.prixUnitaireHT || (line.quantite ? line.montantHT / line.quantite : line.montantHT),
            total_ht: line.montantHT
          };

          const itemMatch = findBestItemMatch(extItem, allInterTypes, allArticles);

          return {
            id: `line_${idx}_${lIdx}`,
            rawLine: line,
            matchType: itemMatch.matchType,
            typeId: itemMatch.matchedItem?.id || null,
            nom: itemMatch.matchedItem?.nom || itemMatch.matchedItem?.designation || line.libelleProduit,
            prix_ht: extItem.cout_ht_unitaire,
            quantite: line.quantite || 1,
            remise: 0,
            is_offert: false,
            confidenceScore: itemMatch.confidenceScore,
            durationMinutes: itemMatch.durationMinutes
          };
        });

        // C. Calculate Global Confidence Score (Weakest link rule)
        let globalScore = clientMatch.confidenceScore;
        let weakestReason = `Client (${clientMatch.confidenceScore}%) : ${clientMatch.matchReason}`;

        if (matchedLines.length > 0) {
          for (const line of matchedLines) {
            if (line.confidenceScore < globalScore) {
              globalScore = line.confidenceScore;
              weakestReason = `Article "${line.nom}" (${line.confidenceScore}%)`;
            }
          }
        }

        const isPaye = (inv.statut || "").toLowerCase().includes("pay") || (inv.montantRestantTTC === 0 && inv.totalTTC > 0);

        return {
          id: `inv_${idx}_${inv.identifiantFacture || Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          pennylaneInvoice: inv,
          clientMatch,
          selectedClient: clientMatch.matchedClient,
          clientMode: clientMatch.matchedClient ? ("match" as const) : ("create" as const),
          newClientData: {
            nom: inv.tiers || "Nouveau client",
            prenom: "",
            societe: inv.sirenTiers ? inv.tiers : "",
            email: "",
            phone: "",
            adresse: "",
            code_postal: "",
            ville: "",
            siren: inv.sirenTiers || ""
          },
          lines: matchedLines,
          vendeurId: techniciens[0]?.id || null,
          beneficiaireId: techniciens[0]?.id || null,
          dateDuBon: inv.date || new Date().toISOString().slice(0, 10),
          numeroFacture: inv.numeroFacture || "",
          isPaye,
          totalHT: inv.totalHT,
          totalTTC: inv.totalTTC,
          notes: `Importé depuis Pennylane (${inv.numeroFacture || inv.identifiantFacture})`,
          globalConfidenceScore: Math.round(globalScore),
          weakestElementReason: weakestReason,
          existingMatchScore: 0,
          isAlreadyEntered: false,
          existingMatchReason: "Analyse en cours...",
          isValidatedByUser: globalScore >= 80,
          isExcluded: false
        };
      });

      // D. Batch Detection: Check if Interventions are already entered in DB
      const allInvoiceNumbers = Array.from(new Set(initialMatched.map(m => m.numeroFacture?.trim()).filter(Boolean))) as string[];
      const matchedClientIds = Array.from(new Set(initialMatched.map(m => m.selectedClient?.id).filter(Boolean))) as string[];

      // Query existing invoices in payments table
      const { data: existingPayList } = allInvoiceNumbers.length > 0
        ? await supabase
            .from("paiement_interventions" as any)
            .select(`
              id,
              numero_facture,
              intervention_id,
              interventions_sur_site (
                id,
                date_du_bon,
                created_at,
                total_ca_ht,
                client_id
              )
            `)
            .in("numero_facture", allInvoiceNumbers)
        : { data: [] };

      // Query existing interventions for these matched clients
      const { data: existingInterList } = matchedClientIds.length > 0
        ? await supabase
            .from("interventions_sur_site" as any)
            .select(`
              id,
              client_id,
              date_du_bon,
              created_at,
              total_ca_ht,
              paiement_interventions ( numero_facture ),
              interventions_lignes_sur_site ( nom_prestation ),
              produits_intervention ( nom_produit )
            `)
            .in("client_id", matchedClientIds)
        : { data: [] };

      // Evaluate each invoice for duplicate / already entered status
      const finalMatchedWithDuplicates = initialMatched.map(inv => {
        const cleanInvNum = (inv.numeroFacture || "").trim().toLowerCase();

        // 1. Exact Invoice Number Match (100% duplicate)
        if (cleanInvNum && cleanInvNum !== "f-" && cleanInvNum.length >= 2) {
          const payMatch = (existingPayList || []).find((p: any) =>
            p.numero_facture && p.numero_facture.trim().toLowerCase() === cleanInvNum
          );
          if (payMatch) {
            return {
              ...inv,
              existingMatchScore: 100,
              isAlreadyEntered: true,
              existingMatchReason: `Facture N° ${inv.numeroFacture} déjà enregistrée en base`,
              existingInterventionId: (payMatch as any).intervention_id
            };
          }
        }

        // 2. Similarity Match with Existing Interventions for this Client
        if (inv.selectedClient?.id && existingInterList && existingInterList.length > 0) {
          const clientCandidates = (existingInterList as any[]).filter(c => c.client_id === inv.selectedClient.id);

          if (clientCandidates.length > 0) {
            const targetDateObj = new Date(inv.dateDuBon);
            const targetHT = Number(inv.totalHT) || 0;
            const targetItemNames = inv.lines.map(l => normalizeString(l.nom)).filter(Boolean);

            let highestCandidateScore = 0;
            let bestReasons: string[] = [];
            let bestCandidateId: string | null = null;

            for (const cand of clientCandidates) {
              const candDateStr = cand.date_du_bon || cand.created_at;
              if (!candDateStr) continue;
              const candDateObj = new Date(candDateStr);
              if (isNaN(candDateObj.getTime())) continue;

              const diffMs = Math.abs(candDateObj.getTime() - targetDateObj.getTime());
              const diffDays = diffMs / (1000 * 60 * 60 * 24);

              // Ignore if more than 16 days apart
              if (diffDays > 16) continue;

              // Date score (0 to 40)
              let dateScore = 0;
              let dateReason = "";
              if (diffDays <= 0.5) {
                dateScore = 40;
                dateReason = "Date identique (même jour)";
              } else if (diffDays <= 1.5) {
                dateScore = 35;
                dateReason = "Écart de 1 jour";
              } else if (diffDays <= 3.5) {
                dateScore = 30;
                dateReason = `Écart de ${Math.round(diffDays)} jours`;
              } else if (diffDays <= 7.5) {
                dateScore = 20;
                dateReason = `Écart de ${Math.round(diffDays)} jours`;
              } else {
                dateScore = 10;
                dateReason = `Écart de ${Math.round(diffDays)} jours`;
              }

              // Amount score (0 to 40)
              let amountScore = 0;
              let amountReason = "";
              const candHT = Number(cand.total_ca_ht) || 0;
              const diffHT = Math.abs(candHT - targetHT);

              if (diffHT < 0.01) {
                amountScore = 40;
                amountReason = `Montant HT identique (${targetHT.toFixed(2)} €)`;
              } else if (diffHT <= 5 || (targetHT > 0 && diffHT / targetHT <= 0.05)) {
                amountScore = 25;
                amountReason = `Montant très proche (${candHT.toFixed(2)} €)`;
              } else if (targetHT > 0 && diffHT / targetHT <= 0.15) {
                amountScore = 15;
                amountReason = `Montant proche (${candHT.toFixed(2)} €)`;
              }

              // Items score (0 to 20)
              const candLines: string[] = [];
              if (Array.isArray(cand.interventions_lignes_sur_site)) {
                cand.interventions_lignes_sur_site.forEach((s: any) => s.nom_prestation && candLines.push(s.nom_prestation));
              }
              if (Array.isArray(cand.produits_intervention)) {
                cand.produits_intervention.forEach((p: any) => p.nom_produit && candLines.push(p.nom_produit));
              }
              const candItemNames = candLines.map(n => normalizeString(n)).filter(Boolean);

              let itemsScore = 0;
              let itemsReason = "";
              if (targetItemNames.length > 0 && candItemNames.length > 0) {
                let matches = 0;
                for (const tName of targetItemNames) {
                  if (candItemNames.some(cName => cName === tName || stringSimilarity(cName, tName) >= 0.85)) {
                    matches++;
                  }
                }
                const ratio = matches / Math.max(targetItemNames.length, candItemNames.length);
                if (ratio >= 0.8) {
                  itemsScore = 20;
                  itemsReason = "Lignes d'articles identiques";
                } else if (ratio >= 0.4) {
                  itemsScore = 12;
                  itemsReason = `${matches} article(s) en commun`;
                } else if (matches >= 1) {
                  itemsScore = 6;
                  itemsReason = "Article similaire détecté";
                }
              }

              let candidateTotalScore = dateScore + amountScore + itemsScore;

              // Boost rules
              if (amountScore === 40 && dateScore >= 35) {
                candidateTotalScore = Math.max(candidateTotalScore, 90);
              } else if (amountScore === 40 && dateScore >= 20) {
                candidateTotalScore = Math.max(candidateTotalScore, 80);
              } else if (itemsScore >= 12 && dateScore >= 20) {
                candidateTotalScore = Math.max(candidateTotalScore, 75);
              }

              candidateTotalScore = Math.min(100, candidateTotalScore);

              if (candidateTotalScore > highestCandidateScore) {
                highestCandidateScore = candidateTotalScore;
                bestCandidateId = cand.id;
                const r: string[] = [];
                if (amountReason) r.push(amountReason);
                if (dateReason) r.push(dateReason);
                if (itemsReason) r.push(itemsReason);
                bestReasons = r;
              }
            }

            if (highestCandidateScore >= 40) {
              return {
                ...inv,
                existingMatchScore: Math.round(highestCandidateScore),
                isAlreadyEntered: highestCandidateScore >= 75,
                existingMatchReason: bestReasons.join(" • ") || "Intervention similaire détectée",
                existingInterventionId: bestCandidateId
              };
            }
          }
        }

        // 3. Not entered in database (0%)
        return {
          ...inv,
          existingMatchScore: 0,
          isAlreadyEntered: false,
          existingMatchReason: "Non présente en base (0%)",
          existingInterventionId: null
        };
      });

      setInvoices(finalMatchedWithDuplicates);
    } catch (err: any) {
      console.error("Error parsing bulk Pennylane file:", err);
      setParseError(err.message || "Erreur lors de la lecture du fichier Excel.");
    } finally {
      setIsParsing(false);
    }
  };

  // 3. Filtered Invoices
  const filteredInvoices = useMemo(() => {
    return invoices.filter(inv => {
      // Tab filter
      if (activeTab === "new" && inv.isAlreadyEntered) return false;
      if (activeTab === "duplicate" && !inv.isAlreadyEntered) return false;
      if (activeTab === "high" && inv.globalConfidenceScore < 75) return false;
      if (activeTab === "medium" && (inv.globalConfidenceScore < 50 || inv.globalConfidenceScore >= 75)) return false;
      if (activeTab === "low" && inv.globalConfidenceScore >= 50) return false;

      // Search query
      if (searchQuery.trim()) {
        const q = normalizeString(searchQuery);
        const matchNum = normalizeString(inv.numeroFacture).includes(q);
        const matchTiers = normalizeString(inv.pennylaneInvoice.tiers).includes(q);
        const matchClient = inv.selectedClient ? normalizeString(inv.selectedClient.nom || inv.selectedClient.societe).includes(q) : false;
        const matchLines = inv.lines.some(l => normalizeString(l.nom).includes(q));
        if (!matchNum && !matchTiers && !matchClient && !matchLines) return false;
      }

      return true;
    });
  }, [invoices, activeTab, searchQuery]);

  // Statistics
  const stats = useMemo(() => {
    const total = invoices.length;
    const included = invoices.filter(i => !i.isExcluded).length;
    const dejaRentrees = invoices.filter(i => i.isAlreadyEntered).length;
    const nonRentrees = total - dejaRentrees;
    const high = invoices.filter(i => i.globalConfidenceScore >= 75).length;
    const medium = invoices.filter(i => i.globalConfidenceScore >= 50 && i.globalConfidenceScore < 75).length;
    const low = invoices.filter(i => i.globalConfidenceScore < 50).length;
    const totalHT = invoices.filter(i => !i.isExcluded).reduce((acc, i) => acc + i.totalHT, 0);
    const totalTTC = invoices.filter(i => !i.isExcluded).reduce((acc, i) => acc + i.totalTTC, 0);
    const totalLines = invoices.filter(i => !i.isExcluded).reduce((acc, i) => acc + i.lines.length, 0);

    return { total, included, dejaRentrees, nonRentrees, high, medium, low, totalHT, totalTTC, totalLines };
  }, [invoices]);

  // Open the EXACT SAME PAGE as PDF Import (PdfImportModal)
  const handleOpenPdfModalForInvoice = (inv: BulkMatchedInvoice) => {
    const payload: ExtractedPdfPayload = {
      num_facture: inv.numeroFacture || inv.pennylaneInvoice.numeroFacture || null,
      date_emission: inv.dateDuBon || inv.pennylaneInvoice.date || null,
      client: {
        nom_client_complet: inv.pennylaneInvoice.tiers || (inv.selectedClient ? `${inv.selectedClient.nom || ""} ${inv.selectedClient.prenom || ""}`.trim() : ""),
        nom: inv.newClientData.nom || inv.selectedClient?.nom || undefined,
        prenom: inv.newClientData.prenom || inv.selectedClient?.prenom || undefined,
        adresse: inv.newClientData.adresse || inv.selectedClient?.adresse || undefined,
        email: inv.newClientData.email || inv.selectedClient?.email || undefined,
        numero_telephone: inv.newClientData.phone || inv.selectedClient?.phone || undefined,
      },
      produits_et_prestations: inv.lines.map(line => ({
        designation: [line.rawLine?.libelleProduit, line.rawLine?.descriptionProduit].filter(Boolean).join(" - ") || line.nom,
        quantite: line.quantite || 1,
        cout_ht_unitaire: line.prix_ht,
        total_ht: (line.quantite || 1) * line.prix_ht
      }))
    };

    setEditingInvoiceId(inv.id);
    setEditingPdfPayload(payload);
  };

  // Link invoice directly to an existing intervention in DB
  const handleLinkToExisting = async (invoiceId: string, candidateInterventionId: string, numeroFacture: string) => {
    const inv = invoices.find(i => i.id === invoiceId);
    if (!inv) return;

    const nowIso = new Date().toISOString();

    // 1. Update or create in paiement_interventions
    const { data: existingPayments, error: payFetchErr } = await supabase
      .from("paiement_interventions" as any)
      .select("id, numero_facture, statut")
      .eq("intervention_id", candidateInterventionId);

    if (payFetchErr) console.warn("Error checking existing payment:", payFetchErr);

    const paymentsList = (existingPayments as any[]) || [];
    if (paymentsList.length > 0) {
      const updateData: any = {
        numero_facture: numeroFacture || inv.numeroFacture || null
      };
      if (inv.isPaye) {
        updateData.statut = "paye";
      }
      const { error: payUpdErr } = await supabase
        .from("paiement_interventions" as any)
        .update(updateData)
        .eq("id", paymentsList[0].id);

      if (payUpdErr) throw payUpdErr;
    } else {
      const { error: payInsErr } = await supabase
        .from("paiement_interventions" as any)
        .insert([{
          intervention_id: candidateInterventionId,
          date_paiement: inv.dateDuBon,
          montant_ht: inv.totalHT,
          montant_ttc: inv.totalTTC,
          statut: inv.isPaye ? "paye" : "en_attente",
          numero_facture: numeroFacture || inv.numeroFacture || null,
          notes: "Rapproché depuis l'import Pennylane",
          created_at: nowIso
        }]);

      if (payInsErr) throw payInsErr;
    }

    // 2. Update interventions_sur_site numero_facture
    const { error: interUpdErr } = await supabase
      .from("interventions_sur_site" as any)
      .update({ numero_facture: numeroFacture || inv.numeroFacture || null })
      .eq("id", candidateInterventionId);

    if (interUpdErr) throw interUpdErr;

    // 3. Update invoice in local state (mark entered, 100% duplicate, and exclude from new creation)
    setInvoices(prev => prev.map(item => {
      if (item.id !== invoiceId) return item;
      return {
        ...item,
        isAlreadyEntered: true,
        existingMatchScore: 100,
        existingMatchReason: `Liée avec succès au bon #${candidateInterventionId.slice(0, 8)}`,
        existingInterventionId: candidateInterventionId,
        isExcluded: true, // Excluded from creation so batch commit won't create a duplicate
        isValidatedByUser: true
      };
    }));

    setReconcilingInvoice(null);
  };

  // Launch PDF Import Modal if user chooses to create as new
  const handleCreateAsNew = (inv: BulkMatchedInvoice) => {
    setReconcilingInvoice(null);
    handleOpenPdfModalForInvoice(inv);
  };

  // Toggle invoice exclusion
  const handleToggleExclude = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setInvoices(prev => prev.map(inv => inv.id === id ? { ...inv, isExcluded: !inv.isExcluded } : inv));
  };

  // 4. Batch Import to Supabase
  const handleExecuteBatchImport = async () => {
    const toImport = invoices.filter(i => !i.isExcluded);
    if (toImport.length === 0) return;

    setIsImporting(true);
    setImportProgress({ current: 0, total: toImport.length });

    const createdInterventionIds: string[] = [];

    try {
      const nowIso = new Date().toISOString();

      for (let i = 0; i < toImport.length; i++) {
        const item = toImport[i];
        setImportProgress({ current: i + 1, total: toImport.length });

        // Step A: Client Resolution
        let finalClientId = item.selectedClient?.id;

        if (item.clientMode === "create" || !finalClientId) {
          const { data: newClient, error: clientErr } = await supabase
            .from("clients" as any)
            .insert([{
              nom: item.newClientData.nom || item.pennylaneInvoice.tiers || "Client",
              prenom: item.newClientData.prenom || null,
              societe: item.newClientData.societe || (item.pennylaneInvoice.sirenTiers ? item.pennylaneInvoice.tiers : null),
              email: item.newClientData.email || null,
              phone: item.newClientData.phone || null,
              adresse: item.newClientData.adresse || null,
              code_postal: item.newClientData.code_postal || null,
              ville: item.newClientData.ville || null,
              siren: item.newClientData.siren || item.pennylaneInvoice.sirenTiers || null,
              is_pro: !!(item.newClientData.societe || item.pennylaneInvoice.sirenTiers),
              created_at: nowIso
            }])
            .select("id")
            .single();

          if (clientErr) throw clientErr;
          finalClientId = (newClient as any).id;
        }

        // Step B: Calculate amounts
        const serviceLines = item.lines.filter(l => l.matchType !== "produit");
        const productLines = item.lines.filter(l => l.matchType === "produit");

        const caPrestations = serviceLines.reduce((acc, l) => acc + (l.is_offert ? 0 : (l.prix_ht - l.remise) * l.quantite), 0);
        const caProduits = productLines.reduce((acc, l) => acc + (l.is_offert ? 0 : (l.prix_ht - l.remise) * l.quantite), 0);

        // Step C: Insert Intervention
        const { data: createdInter, error: interErr } = await supabase
          .from("interventions_sur_site" as any)
          .insert([{
            client_id: finalClientId,
            beneficiaire_id: item.beneficiaireId || null,
            vendeur_id: item.vendeurId || null,
            date_du_bon: item.dateDuBon,
            numero_facture: item.numeroFacture || null,
            notes: item.notes || null,
            is_sans_tva: false,
            is_trsh: false,
            is_termine: true,
            total_ca_ht: item.totalHT,
            ca_prestations_ht: caPrestations,
            ca_produits_ht: caProduits,
            created_at: nowIso
          }])
          .select("id")
          .single();

        if (interErr) throw interErr;
        const interId = (createdInter as any).id;
        createdInterventionIds.push(interId);

        // Step D: Insert Service Lines
        if (serviceLines.length > 0) {
          const linesPayload = serviceLines.map(l => ({
            intervention_id: interId,
            inter_type_id: l.typeId && !l.typeId.startsWith("temp_") ? l.typeId : null,
            nom_prestation: l.nom || "Prestation",
            prix_ht: l.is_offert ? 0 : Number(l.prix_ht) || 0,
            quantite: Number(l.quantite) || 1,
            duree_minutes: l.durationMinutes || 0,
            is_hourly: false,
            is_offert: !!l.is_offert,
            remise: Number(l.remise) || 0,
            created_at: nowIso
          }));

          const { error: srvErr } = await supabase.from("interventions_lignes_sur_site" as any).insert(linesPayload);
          if (srvErr) console.error("Error inserting service lines:", srvErr);
        }

        // Step E: Insert Product Lines
        if (productLines.length > 0) {
          const prodPayload = productLines.map(p => ({
            intervention_sur_site_id: interId,
            nom_produit: p.nom || "Article",
            type_transaction: "vente",
            prix_unitaire: Number(p.prix_ht) || 0,
            quantite: Number(p.quantite) || 1,
            remise: Number(p.remise) || 0,
            is_offert: !!p.is_offert,
            produit_type_id: p.typeId || null,
            created_at: nowIso
          }));

          const { error: prdErr } = await supabase.from("produits_intervention" as any).insert(prodPayload);
          if (prdErr) console.error("Error inserting product lines:", prdErr);
        }

        // Step F: Insert Payment (paiement_interventions)
        await supabase.from("paiement_interventions" as any).insert([{
          intervention_id: interId,
          date_paiement: item.dateDuBon,
          montant_ttc: item.totalTTC,
          montant_ht: item.totalHT,
          statut: item.isPaye ? "paye" : "en_attente",
          notes: "Échéance 1/1 (Import Pennylane)",
          numero_facture: item.numeroFacture || null,
          created_at: nowIso
        }]);
      }

      // Notify and close
      window.dispatchEvent(new CustomEvent("reload-interventions"));
      if (onSuccess) onSuccess(createdInterventionIds.length);
      onClose();
    } catch (err: any) {
      console.error("Error executing bulk import:", err);
      alert("Erreur lors de l'import : " + (err.message || err));
    } finally {
      setIsImporting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 backdrop-blur-md p-4 animate-in fade-in duration-200">
      <div className="bg-[#161b22] border border-[#30363d] rounded-2xl w-full max-w-6xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden ring-1 ring-white/10">
        
        {/* MODAL HEADER */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#30363d] bg-[#0d1117]/80">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 flex items-center justify-center shadow-lg shadow-emerald-950/50 border border-emerald-500/40">
              <FileSpreadsheet className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-white tracking-wide">
                  Import de groupe (Pennylane Excel)
                </h2>
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-950 text-emerald-300 border border-emerald-800">
                  Bulk Matching
                </span>
                {invoices.length > 0 && (
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-blue-950 text-blue-300 border border-blue-800">
                    {invoices.length} factures analysées
                  </span>
                )}
              </div>
              <p className="text-xs text-[#8b949e] mt-0.5">
                Rapprochement automatique de masse avec détection des doublons en base et prévisualisation complète
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 text-[#8b949e] hover:text-white rounded-lg hover:bg-[#21262d] transition-all cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* MODAL BODY */}
        <div className="flex-1 overflow-y-auto p-6 custom-scrollbar space-y-6">
          
          {/* 1. UPLOAD SCREEN (IF NO INVOICES YET) */}
          {invoices.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 px-4 text-center max-w-xl mx-auto space-y-6">
              <div
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const dropped = e.dataTransfer.files?.[0];
                  if (dropped) handleFileChange(dropped);
                }}
                className="w-full border-2 border-dashed border-[#30363d] hover:border-emerald-500/60 bg-[#0d1117]/60 hover:bg-[#0d1117] rounded-3xl p-10 flex flex-col items-center justify-center gap-4 cursor-pointer transition-all group shadow-inner"
              >
                <div className="w-16 h-16 rounded-2xl bg-[#161b22] border border-[#30363d] group-hover:border-emerald-500/40 flex items-center justify-center text-emerald-400 group-hover:scale-105 transition-all shadow-lg">
                  <Upload className="w-8 h-8" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white group-hover:text-emerald-300 transition-colors">
                    Glissez-déposez votre export Excel Pennylane
                  </h3>
                  <p className="text-xs text-[#8b949e] mt-1">
                    Fichiers .xlsx ou .xls avec les onglets "Factures" et "Lignes"
                  </p>
                </div>
                <button
                  type="button"
                  className="px-4 py-2 rounded-xl bg-[#21262d] group-hover:bg-emerald-600 group-hover:text-white text-xs font-semibold text-gray-300 transition-colors pointer-events-none"
                >
                  Parcourir mes fichiers
                </button>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx, .xls"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleFileChange(f);
                }}
                className="hidden"
              />

              {isParsing && (
                <div className="flex items-center gap-3 text-xs text-emerald-400 font-mono">
                  <div className="w-4 h-4 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin" />
                  <span>Analyse et matching du classeur Excel en cours...</span>
                </div>
              )}

              {parseError && (
                <div className="p-4 rounded-xl bg-rose-950/40 border border-rose-800/80 text-rose-300 text-xs flex items-center gap-2 text-left">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{parseError}</span>
                </div>
              )}
            </div>
          ) : (
            /* 2. MATCHED INVOICES REVIEW SCREEN */
            <div className="space-y-5">
              
              {/* STATS KPI BAR */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="p-3.5 rounded-xl bg-[#0d1117] border border-[#30363d] flex items-center justify-between">
                  <div>
                    <span className="text-[10px] text-[#8b949e] font-bold uppercase tracking-wider">Factures</span>
                    <div className="text-xl font-bold font-mono text-white mt-0.5">{stats.included} / {stats.total}</div>
                  </div>
                  <FileSpreadsheet className="w-5 h-5 text-blue-400" />
                </div>

                <div className="p-3.5 rounded-xl bg-[#0d1117] border border-[#30363d] flex items-center justify-between">
                  <div>
                    <span className="text-[10px] text-[#8b949e] font-bold uppercase tracking-wider">Détection en Base</span>
                    <div className="flex items-center gap-2 mt-0.5 font-mono text-xs font-bold">
                      <span className="text-emerald-400" title="Non rentrées">{stats.nonRentrees} nouv.</span>
                      <span className="text-[#8b949e]">/</span>
                      <span className="text-rose-400" title="Déjà rentrées">{stats.dejaRentrees} déjà en base</span>
                    </div>
                  </div>
                  <Database className="w-5 h-5 text-indigo-400" />
                </div>

                <div className="p-3.5 rounded-xl bg-[#0d1117] border border-[#30363d] flex items-center justify-between">
                  <div>
                    <span className="text-[10px] text-[#8b949e] font-bold uppercase tracking-wider">Articles & Prestas</span>
                    <div className="text-xl font-bold font-mono text-purple-300 mt-0.5">{stats.totalLines} lignes</div>
                  </div>
                  <Layers className="w-5 h-5 text-purple-400" />
                </div>

                <div className="p-3.5 rounded-xl bg-[#0d1117] border border-[#30363d] flex items-center justify-between">
                  <div>
                    <span className="text-[10px] text-[#8b949e] font-bold uppercase tracking-wider">Montant total</span>
                    <div className="text-xl font-bold font-mono text-emerald-400 mt-0.5">{stats.totalHT.toFixed(2)} € HT</div>
                    <div className="text-[10px] text-[#8b949e] font-mono">({stats.totalTTC.toFixed(2)} € TTC)</div>
                  </div>
                  <DollarSign className="w-5 h-5 text-emerald-400" />
                </div>

                <div className="p-3.5 rounded-xl bg-[#0d1117] border border-[#30363d] flex items-center justify-between col-span-2 sm:col-span-1">
                  <div>
                    <span className="text-[10px] text-[#8b949e] font-bold uppercase tracking-wider">Fiabilité globale</span>
                    <div className="flex items-center gap-1.5 mt-1">
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-950 text-emerald-400 border border-emerald-800" title=">= 75%">
                        {stats.high}
                      </span>
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-950 text-amber-300 border border-amber-800" title="50-74%">
                        {stats.medium}
                      </span>
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-rose-950 text-rose-300 border border-rose-800" title="< 50%">
                        {stats.low}
                      </span>
                    </div>
                  </div>
                  <Sparkles className="w-5 h-5 text-amber-400" />
                </div>
              </div>

              {/* FILTER & SEARCH BAR */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-2 rounded-xl bg-[#0d1117] border border-[#30363d]">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setActiveTab("all")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      activeTab === "all"
                        ? "bg-blue-600 text-white shadow-sm"
                        : "text-[#8b949e] hover:text-white hover:bg-[#21262d]"
                    }`}
                  >
                    Toutes ({stats.total})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("new")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                      activeTab === "new"
                        ? "bg-emerald-600 text-white shadow-sm"
                        : "text-[#8b949e] hover:text-emerald-300 hover:bg-[#21262d]"
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Non rentrées ({stats.nonRentrees})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("duplicate")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                      activeTab === "duplicate"
                        ? "bg-rose-600 text-white shadow-sm"
                        : "text-[#8b949e] hover:text-rose-300 hover:bg-[#21262d]"
                    }`}
                  >
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
                    <span>Déjà rentrées ({stats.dejaRentrees})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("high")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                      activeTab === "high"
                        ? "bg-emerald-800 text-white shadow-sm"
                        : "text-[#8b949e] hover:text-emerald-300 hover:bg-[#21262d]"
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Haute fiabilité ({stats.high})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("low")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                      activeTab === "low"
                        ? "bg-rose-800 text-white shadow-sm"
                        : "text-[#8b949e] hover:text-rose-300 hover:bg-[#21262d]"
                    }`}
                  >
                    <AlertCircle className="w-3.5 h-3.5 text-rose-400" />
                    <span>À vérifier ({stats.low})</span>
                  </button>
                </div>

                <div className="relative min-w-[240px]">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#8b949e]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filtrer client, n° facture, article..."
                    className="w-full bg-[#161b22] border border-[#30363d] focus:border-blue-500 rounded-lg pl-9 pr-3 py-1.5 text-xs text-white placeholder-[#8b949e] focus:outline-none transition-colors"
                  />
                </div>
              </div>

              {/* INVOICE LIST */}
              <div className="space-y-2.5">
                {filteredInvoices.map((inv) => {
                  const clientLabel = inv.clientMode === "match" && inv.selectedClient
                    ? (inv.selectedClient.societe || `${inv.selectedClient.nom?.toUpperCase() || ""} ${inv.selectedClient.prenom || ""}`.trim())
                    : (inv.newClientData.societe || `${inv.newClientData.nom} ${inv.newClientData.prenom}`.trim() || inv.pennylaneInvoice.tiers);

                  const scoreColor = inv.globalConfidenceScore >= 75
                    ? "bg-emerald-950/80 text-emerald-300 border-emerald-700/80"
                    : inv.globalConfidenceScore >= 50
                      ? "bg-amber-950/80 text-amber-300 border-amber-700/80"
                      : "bg-rose-950/80 text-rose-300 border-rose-700/80";

                  return (
                    <div
                      key={inv.id}
                      onClick={() => setReconcilingInvoice(inv)}
                      className={`p-4 rounded-xl border transition-all cursor-pointer group flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                        inv.isExcluded
                          ? "bg-[#161b22]/40 border-[#30363d]/40 opacity-50"
                          : inv.isAlreadyEntered
                            ? "bg-[#0d1117] border-rose-900/40 hover:border-rose-500/60 hover:bg-[#161b22]/90 shadow-md"
                            : "bg-[#0d1117] border-[#30363d] hover:border-blue-500/80 hover:bg-[#161b22]/80 shadow-md"
                      }`}
                    >
                      {/* Left: Invoice Identity & Client */}
                      <div className="space-y-2 min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-xs font-bold text-blue-400 bg-blue-950/60 px-2 py-0.5 rounded border border-blue-800/60">
                            {inv.numeroFacture || "Facture"}
                          </span>

                          <span className="text-xs text-[#8b949e] flex items-center gap-1 font-mono">
                            <Calendar className="w-3.5 h-3.5 text-[#8b949e]" />
                            {formatParisDate(inv.dateDuBon)}
                          </span>

                          {inv.isPaye ? (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-950 text-emerald-400 border border-emerald-800">
                              Payée
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-950 text-amber-400 border border-amber-800">
                              En attente
                            </span>
                          )}

                          {/* POURCENTAGE ET STATUT DÉJÀ RENTRÉE / NON RENTRÉE */}
                          {inv.isAlreadyEntered || inv.existingMatchScore >= 75 ? (
                            <span
                              className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-rose-950/90 text-rose-300 border border-rose-700/80 flex items-center gap-1 shadow-sm"
                              title={inv.existingMatchReason}
                            >
                              <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                              <span>Déjà rentrée ({inv.existingMatchScore}%)</span>
                            </span>
                          ) : inv.existingMatchScore >= 40 ? (
                            <span
                              className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-950/90 text-amber-300 border border-amber-700/80 flex items-center gap-1 shadow-sm"
                              title={inv.existingMatchReason}
                            >
                              <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                              <span>Possiblement rentrée ({inv.existingMatchScore}%)</span>
                            </span>
                          ) : (
                            <span
                              className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-950/70 text-emerald-300 border border-emerald-700/60 flex items-center gap-1 shadow-sm"
                              title={inv.existingMatchReason}
                            >
                              <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                              <span>Non rentrée (0%)</span>
                            </span>
                          )}

                          {inv.isValidatedByUser && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-cyan-950 text-cyan-300 border border-cyan-800 flex items-center gap-1">
                              <Check className="w-3 h-3" /> Vérifiée
                            </span>
                          )}
                        </div>

                        {/* Client details */}
                        <div className="flex items-center gap-2">
                          <User className="w-4 h-4 text-gray-400 shrink-0" />
                          <span className="font-bold text-sm text-white truncate group-hover:text-blue-300 transition-colors">
                            {clientLabel}
                          </span>
                          {inv.clientMode === "match" ? (
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#21262d] text-[#8b949e] border border-[#30363d]">
                              Client existant ({inv.clientMatch.confidenceScore}%)
                            </span>
                          ) : (
                            <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-purple-950 text-purple-300 border border-purple-800">
                              Nouveau client
                            </span>
                          )}
                        </div>

                        {/* Articles overview */}
                        <div className="text-xs text-[#8b949e] flex items-center gap-2 flex-wrap">
                          <Layers className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                          <span>{inv.lines.length} article(s) :</span>
                          <span className="text-gray-300 font-mono truncate max-w-[450px]">
                            {inv.lines.map(l => `${l.quantite}x ${l.nom}`).join(", ") || "Aucune ligne"}
                          </span>
                        </div>
                      </div>

                      {/* Right: Amounts & Confidence Score */}
                      <div className="flex items-center gap-4 shrink-0">
                        <div className="text-right">
                          <div className="font-mono font-black text-sm text-emerald-400">
                            {inv.totalHT.toFixed(2)} € HT
                          </div>
                          <div className="text-[11px] text-[#8b949e] font-mono">
                            ({inv.totalTTC.toFixed(2)} € TTC)
                          </div>
                        </div>

                        {/* WEAKEST-LINK CONFIDENCE PILL */}
                        <div className="flex flex-col items-end">
                          <div
                            className={`px-2.5 py-1 rounded-xl text-xs font-mono font-black border shadow-sm flex items-center gap-1.5 ${scoreColor}`}
                            title={`Maillon le plus faible : ${inv.weakestElementReason}`}
                          >
                            <Sparkles className="w-3.5 h-3.5 shrink-0" />
                            <span>{inv.globalConfidenceScore}%</span>
                          </div>
                          <span className="text-[9px] text-[#8b949e] mt-1 max-w-[130px] truncate text-right" title={inv.weakestElementReason}>
                            {inv.weakestElementReason}
                          </span>
                        </div>

                        {/* Actions */}
                        <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => setReconcilingInvoice(inv)}
                            className="p-2 rounded-xl bg-[#21262d] hover:bg-blue-600 hover:text-white text-[#8b949e] border border-[#30363d] transition-colors cursor-pointer"
                            title="Ouvrir le rapprochement face-à-face"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleToggleExclude(inv.id, e)}
                            className={`p-2 rounded-xl border transition-colors cursor-pointer ${
                              inv.isExcluded
                                ? "bg-amber-950/80 text-amber-300 border-amber-800 hover:bg-amber-900"
                                : "bg-[#21262d] text-[#8b949e] border-[#30363d] hover:text-rose-400 hover:border-rose-800 hover:bg-rose-950/40"
                            }`}
                            title={inv.isExcluded ? "Réintégrer cette facture" : "Exclure de l'import"}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* MODAL FOOTER */}
        {invoices.length > 0 && (
          <div className="px-6 py-4 border-t border-[#30363d] bg-[#0d1117] flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                setInvoices([]);
                setFile(null);
              }}
              disabled={isImporting}
              className="px-3.5 py-2 rounded-xl bg-[#21262d] hover:bg-[#30363d] text-[#8b949e] hover:text-white text-xs font-semibold border border-[#30363d] transition-all cursor-pointer"
            >
              Changer de fichier Excel
            </button>

            <div className="flex items-center gap-3">
              {isImporting && (
                <div className="flex items-center gap-2 text-xs text-emerald-400 font-mono">
                  <div className="w-3.5 h-3.5 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin" />
                  <span>Importation {importProgress.current} / {importProgress.total}...</span>
                </div>
              )}

              <button
                type="button"
                onClick={handleExecuteBatchImport}
                disabled={isImporting || stats.included === 0}
                className="px-5 py-2.5 rounded-xl font-bold text-xs bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-lg shadow-emerald-950/60 border border-emerald-400/40 transition-all cursor-pointer flex items-center gap-2 disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Valider et tout importer ({stats.included} factures)</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

      </div>

      {/* 1. RECONCILIATION MODAL (FACE-À-FACE COMPARISON & LINKING) */}
      {reconcilingInvoice && (
        <InvoiceReconciliationModal
          isOpen={!!reconcilingInvoice}
          customZIndex="z-[110]"
          onClose={() => setReconcilingInvoice(null)}
          invoice={reconcilingInvoice}
          allClients={allClients}
          onLinkToExisting={handleLinkToExisting}
          onCreateAsNew={handleCreateAsNew}
        />
      )}

      {/* 2. OPEN THE EXACT SAME MATCHING PAGE AS PDF (PdfImportModal) */}
      {editingPdfPayload && (
        <PdfImportModal
          isOpen={!!editingPdfPayload}
          customZIndex="z-[110]"
          onClose={() => {
            setEditingPdfPayload(null);
            setEditingInvoiceId(null);
          }}
          extractedData={editingPdfPayload}
          initialClients={allClients}
          initialInterTypes={allInterTypes}
          initialArticles={allArticles}
          initialTechniciens={techniciens}
          onSuccess={(createdInterId) => {
            if (editingInvoiceId) {
              setInvoices(prev => prev.map(inv => {
                if (inv.id !== editingInvoiceId) return inv;
                return {
                  ...inv,
                  isAlreadyEntered: true,
                  existingMatchScore: 100,
                  existingMatchReason: `Créée depuis l'assistant (ID #${createdInterId.slice(0, 8)})`,
                  existingInterventionId: createdInterId,
                  isValidatedByUser: true
                };
              }));
            }
            setEditingPdfPayload(null);
            setEditingInvoiceId(null);
          }}
          onApplyToForm={(formData: ImportedPdfFormData) => {
            if (editingInvoiceId) {
              setInvoices(prev => prev.map(inv => {
                if (inv.id !== editingInvoiceId) return inv;

                const updatedLines: BulkMatchedLine[] = [
                  ...(formData.prestationsList || []).map((p: any, pIdx: number) => ({
                    id: `presta_${pIdx}_${Date.now()}`,
                    rawLine: inv.lines[pIdx]?.rawLine,
                    matchType: "prestation" as const,
                    typeId: p.type_id || p.id,
                    nom: p.nom || p.nom_prestation,
                    prix_ht: p.prix_client_ht || p.prix_ht || 0,
                    quantite: p.quantite || 1,
                    remise: 0,
                    is_offert: false,
                    confidenceScore: 100
                  })),
                  ...(formData.produitsList || []).map((p: any, pIdx: number) => ({
                    id: `prod_${pIdx}_${Date.now()}`,
                    rawLine: inv.lines[pIdx]?.rawLine,
                    matchType: "produit" as const,
                    typeId: p.produit_id || p.id,
                    nom: p.nom || p.nom_produit,
                    prix_ht: p.prix_unitaire || p.prix_ht || 0,
                    quantite: p.quantite || 1,
                    remise: 0,
                    is_offert: false,
                    confidenceScore: 100
                  }))
                ];

                return {
                  ...inv,
                  selectedClient: formData.client || inv.selectedClient,
                  clientMode: formData.client?.id ? "match" : "create",
                  newClientData: !formData.client?.id ? {
                    ...inv.newClientData,
                    nom: formData.client?.nom || inv.newClientData.nom,
                    prenom: formData.client?.prenom || inv.newClientData.prenom,
                    societe: formData.client?.societe || inv.newClientData.societe
                  } : inv.newClientData,
                  lines: updatedLines.length > 0 ? updatedLines : inv.lines,
                  dateDuBon: formData.dateDuBon || inv.dateDuBon,
                  numeroFacture: formData.numeroFacture || inv.numeroFacture,
                  vendeurId: formData.vendeurId || inv.vendeurId,
                  beneficiaireId: formData.beneficiaireId || inv.beneficiaireId,
                  globalConfidenceScore: 100,
                  weakestElementReason: "Ajusté et validé via l'assistant",
                  isValidatedByUser: true
                };
              }));
            }
            setEditingPdfPayload(null);
            setEditingInvoiceId(null);
          }}
        />
      )}
    </div>
  );
}
