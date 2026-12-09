"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  X,
  FileSpreadsheet,
  Database,
  Link2,
  PlusCircle,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Calendar,
  DollarSign,
  User,
  Layers,
  Search,
  Sparkles,
  ArrowRight,
  RefreshCw,
  Plus,
  ChevronRight,
  ExternalLink,
  ShieldCheck,
  Building,
  Phone,
  Mail
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { formatParisDate } from "@/lib/dateUtils";
import { normalizeString, stringSimilarity } from "@/lib/matchingUtils";
import { BulkMatchedInvoice } from "@/components/BulkExcelImportModal";

interface CandidateInterventionDetails {
  id: string;
  date_du_bon: string | null;
  created_at: string;
  total_ca_ht: number;
  ca_prestations_ht?: number;
  ca_produits_ht?: number;
  numero_facture?: string | null;
  notes?: string | null;
  is_termine?: boolean;
  client?: {
    id: string;
    nom?: string | null;
    prenom?: string | null;
    societe?: string | null;
    email?: string | null;
    phone?: string | null;
    adresse?: string | null;
  } | null;
  paiements?: Array<{
    id: string;
    numero_facture?: string | null;
    montant_ht?: number;
    montant_ttc?: number;
    statut?: string | null;
    date_paiement?: string | null;
  }>;
  serviceLines?: Array<{
    id: string;
    nom_prestation: string;
    prix_ht: number;
    quantite: number;
  }>;
  productLines?: Array<{
    id: string;
    nom_produit: string;
    prix_unitaire: number;
    quantite: number;
  }>;
}

interface InvoiceReconciliationModalProps {
  isOpen: boolean;
  onClose: () => void;
  invoice: BulkMatchedInvoice | null;
  allClients?: any[];
  onLinkToExisting: (invoiceId: string, candidateInterventionId: string, numeroFacture: string) => Promise<void>;
  onCreateAsNew: (invoice: BulkMatchedInvoice) => void;
  customZIndex?: string;
}

export default function InvoiceReconciliationModal({
  isOpen,
  onClose,
  invoice,
  allClients = [],
  onLinkToExisting,
  onCreateAsNew,
  customZIndex = "z-[110]"
}: InvoiceReconciliationModalProps) {
  // Candidate Intervention currently displayed on the right
  const [candidate, setCandidate] = useState<CandidateInterventionDetails | null>(null);
  const [isLoadingCandidate, setIsLoadingCandidate] = useState<boolean>(false);

  // Manual Intervention Search / Selection State
  const [isSearchingManually, setIsSearchingManually] = useState<boolean>(false);
  const [selectedClientId, setSelectedClientId] = useState<string>("");
  const [clientSearchQuery, setClientSearchQuery] = useState<string>("");
  const [clientInterventions, setClientInterventions] = useState<any[]>([]);
  const [isLoadingInterventions, setIsLoadingInterventions] = useState<boolean>(false);
  const [interSearchQuery, setInterSearchQuery] = useState<string>("");

  // Action status
  const [isLinking, setIsLinking] = useState<boolean>(false);
  const [linkError, setLinkError] = useState<string | null>(null);

  // 1. Initial Load of Candidate if existingInterventionId is present
  useEffect(() => {
    if (!isOpen || !invoice) {
      setCandidate(null);
      setIsSearchingManually(false);
      setSelectedClientId("");
      setClientInterventions([]);
      return;
    }

    // Pre-populate client if detected
    const preselectedId = invoice.selectedClient?.id || "";
    setSelectedClientId(preselectedId);

    if (invoice.existingInterventionId) {
      loadFullCandidate(invoice.existingInterventionId);
    } else {
      setCandidate(null);
      setIsSearchingManually(true);
      if (preselectedId) {
        loadClientInterventions(preselectedId);
      }
    }
  }, [isOpen, invoice]);

  // Load detailed intervention by ID
  const loadFullCandidate = async (interId: string) => {
    setIsLoadingCandidate(true);
    try {
      const { data, error } = await supabase
        .from("interventions_sur_site" as any)
        .select(`
          id,
          date_du_bon,
          created_at,
          total_ca_ht,
          ca_prestations_ht,
          ca_produits_ht,
          numero_facture,
          notes,
          is_termine,
          clients ( id, nom, prenom, societe, email, adresse, code_postal, ville ),
          paiement_interventions ( id, numero_facture, montant_ht, montant_ttc, statut, date_paiement ),
          interventions_lignes_sur_site ( id, nom_prestation, prix_ht, quantite ),
          produits_intervention ( id, nom_produit, prix_unitaire, quantite )
        `)
        .eq("id", interId)
        .single();

      if (error) throw error;

      if (data) {
        const raw = data as any;
        const clientData = Array.isArray(raw.clients) ? raw.clients[0] : raw.clients;
        const candDetails: CandidateInterventionDetails = {
          id: raw.id,
          date_du_bon: raw.date_du_bon || raw.created_at,
          created_at: raw.created_at,
          total_ca_ht: Number(raw.total_ca_ht) || 0,
          ca_prestations_ht: Number(raw.ca_prestations_ht) || 0,
          ca_produits_ht: Number(raw.ca_produits_ht) || 0,
          numero_facture: raw.numero_facture || (raw.paiement_interventions?.[0]?.numero_facture || null),
          notes: raw.notes,
          is_termine: raw.is_termine,
          client: clientData ? {
            ...clientData,
            adresse: [clientData.adresse, clientData.code_postal, clientData.ville].filter(Boolean).join(" ")
          } : null,
          paiements: raw.paiement_interventions || [],
          serviceLines: raw.interventions_lignes_sur_site || [],
          productLines: raw.produits_intervention || []
        };
        setCandidate(candDetails);
        setIsSearchingManually(false);
      }
    } catch (err: any) {
      console.error("Error loading candidate intervention:", err);
      setIsSearchingManually(true);
      const cId = invoice?.selectedClient?.id || selectedClientId;
      if (cId) {
        loadClientInterventions(cId);
      }
    } finally {
      setIsLoadingCandidate(false);
    }
  };

  // Load interventions list for manual selection
  const loadClientInterventions = async (clientId: string) => {
    if (!clientId) {
      setClientInterventions([]);
      return;
    }
    setIsLoadingInterventions(true);
    try {
      const { data, error } = await supabase
        .from("interventions_sur_site" as any)
        .select(`
          id,
          date_du_bon,
          created_at,
          total_ca_ht,
          numero_facture,
          notes,
          paiement_interventions ( id, numero_facture, statut, montant_ht ),
          interventions_lignes_sur_site ( id, nom_prestation ),
          produits_intervention ( id, nom_produit )
        `)
        .eq("client_id", clientId)
        .order("date_du_bon", { ascending: false })
        .limit(100);

      if (error) throw error;
      const list = data || [];
      setClientInterventions(list);

      // If no candidate was loaded yet, auto-match the best intervention if date and amount match!
      if (!candidate && list.length > 0 && invoice) {
        const exactMatch = list.find((cand: any) => {
          const isSameDate = cand.date_du_bon?.slice(0, 10) === invoice.dateDuBon?.slice(0, 10);
          const isSameAmount = Math.abs(Number(cand.total_ca_ht) - invoice.totalHT) < 0.01;
          return isSameDate && isSameAmount;
        });
        if (exactMatch) {
          loadFullCandidate((exactMatch as any).id);
        }
      }
    } catch (err) {
      console.error("Error loading client interventions:", err);
    } finally {
      setIsLoadingInterventions(false);
    }
  };

  // Switch client in manual search
  const handleSelectClient = (clientId: string) => {
    setSelectedClientId(clientId);
    setClientSearchQuery("");
    loadClientInterventions(clientId);
  };

  // Select an intervention from manual list
  const handleSelectCandidateIntervention = (interId: string) => {
    loadFullCandidate(interId);
  };

  // Dynamic similarity score calculation between Pennylane invoice and selected candidate
  const dynamicSimilarity = useMemo(() => {
    if (!invoice || !candidate) return { score: 0, reasons: [] };

    let dateScore = 0;
    let dateReason = "";
    if (invoice.dateDuBon && candidate.date_du_bon) {
      const tDate = new Date(invoice.dateDuBon).getTime();
      const cDate = new Date(candidate.date_du_bon).getTime();
      const diffDays = Math.abs(tDate - cDate) / (1000 * 60 * 60 * 24);

      if (diffDays <= 0.5) {
        dateScore = 40;
        dateReason = "Même jour (" + formatParisDate(candidate.date_du_bon) + ")";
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
    }

    let amountScore = 0;
    let amountReason = "";
    const tHT = Number(invoice.totalHT) || 0;
    const cHT = Number(candidate.total_ca_ht) || 0;
    const diffHT = Math.abs(tHT - cHT);

    if (diffHT < 0.01) {
      amountScore = 40;
      amountReason = `Montant HT identique (${tHT.toFixed(2)} €)`;
    } else if (diffHT <= 5 || (tHT > 0 && diffHT / tHT <= 0.05)) {
      amountScore = 25;
      amountReason = `Montant très proche (${cHT.toFixed(2)} € vs ${tHT.toFixed(2)} €)`;
    } else if (tHT > 0 && diffHT / tHT <= 0.15) {
      amountScore = 15;
      amountReason = `Montant proche (${cHT.toFixed(2)} €)`;
    }

    // Line items similarity
    let itemsScore = 0;
    let itemsReason = "";
    const targetNames = invoice.lines.map(l => normalizeString(l.nom)).filter(Boolean);
    const candidateNames = [
      ...(candidate.serviceLines || []).map(s => normalizeString(s.nom_prestation)),
      ...(candidate.productLines || []).map(p => normalizeString(p.nom_produit))
    ].filter(Boolean);

    if (targetNames.length > 0 && candidateNames.length > 0) {
      let matches = 0;
      for (const tName of targetNames) {
        if (candidateNames.some(cName => cName === tName || stringSimilarity(cName, tName) >= 0.85)) {
          matches++;
        }
      }
      const ratio = matches / Math.max(targetNames.length, candidateNames.length);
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

    let totalScore = dateScore + amountScore + itemsScore;
    if (amountScore === 40 && dateScore >= 35) totalScore = Math.max(totalScore, 95);
    else if (amountScore === 40 && dateScore >= 20) totalScore = Math.max(totalScore, 85);
    else if (itemsScore >= 12 && dateScore >= 20) totalScore = Math.max(totalScore, 75);

    // If invoice number is already identical in candidate
    if (
      candidate.numero_facture &&
      invoice.numeroFacture &&
      candidate.numero_facture.trim().toLowerCase() === invoice.numeroFacture.trim().toLowerCase()
    ) {
      totalScore = 100;
      amountReason = "Numéro de facture déjà strictement identique";
    }

    totalScore = Math.min(100, Math.round(totalScore));

    const reasons: string[] = [];
    if (amountReason) reasons.push(amountReason);
    if (dateReason) reasons.push(dateReason);
    if (itemsReason) reasons.push(itemsReason);

    return { score: totalScore, reasons };
  }, [invoice, candidate]);

  // Handle Link confirmation
  const handleConfirmLink = async () => {
    if (!invoice || !candidate) return;

    setIsLinking(true);
    setLinkError(null);
    try {
      await onLinkToExisting(invoice.id, candidate.id, invoice.numeroFacture);
      onClose();
    } catch (err: any) {
      console.error("Error linking invoice to intervention:", err);
      setLinkError(err.message || "Erreur lors de la liaison de l'intervention.");
    } finally {
      setIsLinking(false);
    }
  };

  // Filter clients for autocomplete search
  const filteredClients = useMemo(() => {
    if (!clientSearchQuery.trim()) return [];
    const q = normalizeString(clientSearchQuery);
    return allClients
      .filter(c => {
        const nom = normalizeString(c.nom || "");
        const prenom = normalizeString(c.prenom || "");
        const soc = normalizeString(c.societe || "");
        const siren = (c.siren || "").replace(/\D/g, "");
        return nom.includes(q) || prenom.includes(q) || soc.includes(q) || siren.includes(q);
      })
      .slice(0, 8);
  }, [allClients, clientSearchQuery]);

  // Current client label
  const selectedClientObject = useMemo(() => {
    return allClients.find(c => c.id === selectedClientId) || invoice?.selectedClient || null;
  }, [allClients, selectedClientId, invoice]);

  if (!isOpen || !invoice) return null;

  return (
    <div className={`fixed inset-0 ${customZIndex} flex items-center justify-center bg-black/85 backdrop-blur-md p-4 animate-in fade-in duration-200`}>
      <div className="bg-[#161b22] border border-[#30363d] rounded-2xl w-full max-w-6xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden ring-1 ring-white/10">
        
        {/* HEADER */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#30363d] bg-[#0d1117]/90 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700 flex items-center justify-center text-white shadow-lg shadow-blue-950/50 border border-blue-500/40">
              <Link2 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold text-white tracking-wide">
                  Rapprochement Facture & Intervention
                </h2>
                <span className="font-mono text-xs font-bold text-blue-400 bg-blue-950/60 px-2 py-0.5 rounded border border-blue-800/60">
                  {invoice.numeroFacture || "Facture"}
                </span>
                {candidate ? (
                  <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border flex items-center gap-1 ${
                    dynamicSimilarity.score >= 75
                      ? "bg-emerald-950/90 text-emerald-300 border-emerald-700/80"
                      : dynamicSimilarity.score >= 40
                        ? "bg-amber-950/90 text-amber-300 border-amber-700/80"
                        : "bg-rose-950/90 text-rose-300 border-rose-700/80"
                  }`}>
                    <Sparkles className="w-3 h-3" />
                    <span>Liaison probable ({dynamicSimilarity.score}%)</span>
                  </span>
                ) : (
                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                    Non liée (0%)
                  </span>
                )}
              </div>
              <p className="text-xs text-[#8b949e] mt-0.5">
                Vérifiez la correspondance face-à-face, liez à un bon existant ou créez une nouvelle intervention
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

        {/* ERROR NOTIFICATION */}
        {linkError && (
          <div className="bg-rose-950/50 border-b border-rose-800/60 px-6 py-3 flex items-center gap-3 text-rose-300 text-xs">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
            <span>{linkError}</span>
          </div>
        )}

        {/* BODY: SIDE-BY-SIDE FACE-À-FACE COMPARISON */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 custom-scrollbar space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            
            {/* ======================================================== */}
            {/* LEFT PANEL: FACTURE PENNYLANE IMPORTÉE                  */}
            {/* ======================================================== */}
            <div className="rounded-2xl bg-[#0d1117] border border-blue-500/30 p-5 space-y-4 shadow-lg shadow-blue-950/20">
              <div className="flex items-center justify-between pb-3 border-b border-[#30363d]/80">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-blue-400" />
                  <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                    Facture Pennylane importée
                  </h3>
                </div>
                <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-blue-950 text-blue-300 border border-blue-800">
                  Source Excel
                </span>
              </div>

              {/* Identity & Totals */}
              <div className="grid grid-cols-2 gap-3 bg-[#161b22] border border-[#30363d] p-3.5 rounded-xl">
                <div>
                  <span className="text-[10px] text-[#8b949e] uppercase font-bold block">Numéro & Date</span>
                  <div className="text-sm font-bold font-mono text-white mt-0.5 flex items-center gap-1.5">
                    <span>{invoice.numeroFacture || "Sans numéro"}</span>
                  </div>
                  <div className="text-xs text-[#8b949e] font-mono flex items-center gap-1 mt-1">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>{formatParisDate(invoice.dateDuBon)}</span>
                  </div>
                </div>

                <div className="text-right">
                  <span className="text-[10px] text-[#8b949e] uppercase font-bold block">Montant Facture</span>
                  <div className="text-base font-black font-mono text-emerald-400 mt-0.5">
                    {invoice.totalHT.toFixed(2)} € HT
                  </div>
                  <div className="text-xs font-mono text-[#8b949e]">
                    ({invoice.totalTTC.toFixed(2)} € TTC)
                  </div>
                </div>
              </div>

              {/* Client Info */}
              <div className="bg-[#161b22] border border-[#30363d] p-3.5 rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-[#8b949e] uppercase font-bold flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-blue-400" /> Client détecté
                  </span>
                  {invoice.pennylaneInvoice.sirenTiers && (
                    <span className="text-[10px] font-mono text-[#8b949e] bg-[#21262d] px-2 py-0.5 rounded border border-[#30363d]">
                      SIREN {invoice.pennylaneInvoice.sirenTiers}
                    </span>
                  )}
                </div>
                <div className="text-sm font-bold text-white">
                  {invoice.pennylaneInvoice.tiers || invoice.newClientData.nom || "Client non spécifié"}
                </div>
                {invoice.newClientData.adresse && (
                  <div className="text-xs text-[#8b949e]">
                    {invoice.newClientData.adresse}
                  </div>
                )}
              </div>

              {/* Lignes d'articles Pennylane */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-[#8b949e]">
                  <span className="font-bold flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-purple-400" /> Lignes de la facture ({invoice.lines.length})
                  </span>
                  <span>Prix unitaire HT</span>
                </div>

                <div className="space-y-1.5 max-h-[220px] overflow-y-auto custom-scrollbar pr-1">
                  {invoice.lines.map((line, idx) => (
                    <div
                      key={line.id || idx}
                      className="p-2.5 rounded-xl bg-[#161b22] border border-[#30363d] flex items-center justify-between text-xs"
                    >
                      <div className="min-w-0 pr-2">
                        <div className="font-semibold text-white truncate">
                          <span className="text-purple-300 font-mono mr-1.5">{line.quantite}x</span>
                          {line.nom}
                        </div>
                        {line.rawLine?.descriptionProduit && line.rawLine.descriptionProduit !== line.nom && (
                          <div className="text-[11px] text-[#8b949e] truncate mt-0.5">
                            {line.rawLine.descriptionProduit}
                          </div>
                        )}
                      </div>
                      <div className="text-right shrink-0 font-mono text-emerald-400 font-bold">
                        {line.prix_ht.toFixed(2)} €
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* ======================================================== */}
            {/* RIGHT PANEL: INTERVENTION EXISTANTE DANS GIP            */}
            {/* ======================================================== */}
            <div className="rounded-2xl bg-[#0d1117] border border-emerald-500/30 p-5 space-y-4 shadow-lg shadow-emerald-950/20">
              <div className="flex items-center justify-between pb-3 border-b border-[#30363d]/80">
                <div className="flex items-center gap-2">
                  <Database className="w-4 h-4 text-emerald-400" />
                  <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                    Intervention existante dans GIP
                  </h3>
                </div>
                {candidate && (
                  <button
                    type="button"
                    onClick={() => setIsSearchingManually(true)}
                    className="text-[11px] text-blue-400 hover:text-blue-300 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Search className="w-3 h-3" />
                    <span>Changer d'intervention</span>
                  </button>
                )}
              </div>

              {/* CANDIDATE CASE: An intervention is linked / matched */}
              {candidate && !isSearchingManually ? (
                <div className="space-y-4 animate-in fade-in duration-200">
                  {/* Similarity Pill & Reasons */}
                  <div className="p-3 bg-emerald-950/40 border border-emerald-800/60 rounded-xl space-y-1.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
                        <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>Correspondance calculée</span>
                      </div>
                      <span className="font-mono font-bold text-emerald-400 text-sm">
                        {dynamicSimilarity.score}%
                      </span>
                    </div>
                    {dynamicSimilarity.reasons.length > 0 && (
                      <div className="text-[11px] text-emerald-400/90 font-medium pt-1 border-t border-emerald-800/40">
                        {dynamicSimilarity.reasons.join(" • ")}
                      </div>
                    )}
                  </div>

                  {/* Candidate Identity & Totals */}
                  <div className="grid grid-cols-2 gap-3 bg-[#161b22] border border-[#30363d] p-3.5 rounded-xl">
                    <div>
                      <span className="text-[10px] text-[#8b949e] uppercase font-bold block">Bon d'intervention</span>
                      <div className="text-sm font-bold font-mono text-white mt-0.5">
                        #{candidate.id.slice(0, 8)}
                      </div>
                      <div className="text-xs text-[#8b949e] font-mono flex items-center gap-1 mt-1">
                        <Calendar className="w-3.5 h-3.5" />
                        <span>{formatParisDate(candidate.date_du_bon)}</span>
                      </div>
                    </div>

                    <div className="text-right">
                      <span className="text-[10px] text-[#8b949e] uppercase font-bold block">Total CA HT GIP</span>
                      <div className="text-base font-black font-mono text-emerald-400 mt-0.5">
                        {candidate.total_ca_ht.toFixed(2)} € HT
                      </div>
                      <div className="text-[11px] font-mono mt-0.5">
                        {candidate.numero_facture ? (
                          <span className="text-blue-300 font-bold bg-blue-950/80 px-2 py-0.5 rounded border border-blue-800/60">
                            Facture: {candidate.numero_facture}
                          </span>
                        ) : (
                          <span className="text-amber-400 font-medium">
                            Aucune facture associée
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Candidate Client Info */}
                  <div className="bg-[#161b22] border border-[#30363d] p-3.5 rounded-xl space-y-1.5">
                    <span className="text-[10px] text-[#8b949e] uppercase font-bold flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5 text-emerald-400" /> Client dans GIP
                    </span>
                    <div className="text-sm font-bold text-white">
                      {candidate.client?.societe
                        ? `${candidate.client.societe} (${[candidate.client.nom?.toUpperCase(), candidate.client.prenom].filter(Boolean).join(" ")})`
                        : [candidate.client?.nom?.toUpperCase(), candidate.client?.prenom].filter(Boolean).join(" ") || "Client GIP"}
                    </div>
                    {candidate.client?.email && (
                      <div className="text-xs text-[#8b949e] flex items-center gap-1.5 font-mono">
                        <Mail className="w-3 h-3 text-[#8b949e]" /> {candidate.client.email}
                      </div>
                    )}
                    {candidate.client?.adresse && (
                      <div className="text-xs text-[#8b949e] flex items-center gap-1.5">
                        <Building className="w-3 h-3 text-[#8b949e]" /> {candidate.client.adresse}
                      </div>
                    )}
                  </div>

                  {/* Candidate Lines Overview */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-[#8b949e]">
                      <span className="font-bold flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-emerald-400" />
                        Lignes de l'intervention ({(candidate.serviceLines?.length || 0) + (candidate.productLines?.length || 0)})
                      </span>
                      <span>Montant HT</span>
                    </div>

                    <div className="space-y-1.5 max-h-[220px] overflow-y-auto custom-scrollbar pr-1">
                      {candidate.serviceLines?.map((srv) => (
                        <div
                          key={srv.id}
                          className="p-2.5 rounded-xl bg-[#161b22] border border-[#30363d] flex items-center justify-between text-xs"
                        >
                          <div className="truncate pr-2">
                            <span className="text-purple-300 font-mono mr-1.5">{srv.quantite}x</span>
                            <span className="text-white font-medium">{srv.nom_prestation}</span>
                          </div>
                          <div className="text-right shrink-0 font-mono text-emerald-400 font-bold">
                            {(srv.prix_ht * srv.quantite).toFixed(2)} €
                          </div>
                        </div>
                      ))}

                      {candidate.productLines?.map((prd) => (
                        <div
                          key={prd.id}
                          className="p-2.5 rounded-xl bg-[#161b22] border border-[#30363d] flex items-center justify-between text-xs"
                        >
                          <div className="truncate pr-2">
                            <span className="text-cyan-300 font-mono mr-1.5">{prd.quantite}x</span>
                            <span className="text-white font-medium">{prd.nom_produit}</span>
                          </div>
                          <div className="text-right shrink-0 font-mono text-cyan-400 font-bold">
                            {(prd.prix_unitaire * prd.quantite).toFixed(2)} €
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                /* EMPTY / MANUAL SEARCH STATE (0% OR MANUAL ATTACH) */
                <div className="space-y-4 animate-in fade-in duration-200">
                  <div className="p-4 rounded-xl bg-[#161b22] border border-dashed border-[#30363d] text-center space-y-3">
                    <div className="w-12 h-12 rounded-2xl bg-[#0d1117] border border-[#30363d] text-blue-400 mx-auto flex items-center justify-center shadow-inner">
                      <Plus className="w-6 h-6" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-white">
                        Sélectionnez manuellement l'intervention existante
                      </h4>
                      <p className="text-xs text-[#8b949e] mt-1 max-w-sm mx-auto">
                        Recherchez le client puis sélectionnez l'intervention correspondante par date pour la lier.
                      </p>
                    </div>
                  </div>

                  {/* Client Selector / Autocomplete */}
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-[#8b949e] uppercase block">
                      Client GIP
                    </label>

                    {selectedClientObject ? (
                      <div className="p-3 bg-[#161b22] border border-blue-500/50 rounded-xl flex items-center justify-between">
                        <div className="flex items-center gap-2 truncate">
                          <User className="w-4 h-4 text-blue-400 shrink-0" />
                          <span className="font-bold text-white text-xs truncate">
                            {selectedClientObject.societe
                              ? `${selectedClientObject.societe} (${[selectedClientObject.nom?.toUpperCase(), selectedClientObject.prenom].filter(Boolean).join(" ")})`
                              : [selectedClientObject.nom?.toUpperCase(), selectedClientObject.prenom].filter(Boolean).join(" ") || "Client"}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedClientId("");
                            setClientInterventions([]);
                          }}
                          className="text-[11px] text-blue-300 hover:text-white px-2 py-0.5 bg-blue-900/40 rounded border border-blue-700/50 cursor-pointer"
                        >
                          Changer
                        </button>
                      </div>
                    ) : (
                      <div className="relative">
                        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#8b949e]" />
                        <input
                          type="text"
                          value={clientSearchQuery}
                          onChange={(e) => setClientSearchQuery(e.target.value)}
                          placeholder="Rechercher par nom, société ou SIREN..."
                          className="w-full bg-[#161b22] border border-[#30363d] focus:border-blue-500 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-[#8b949e] focus:outline-none"
                        />

                        {/* Search Dropdown */}
                        {filteredClients.length > 0 && (
                          <div className="absolute top-full left-0 right-0 mt-1 bg-[#161b22] border border-[#30363d] rounded-xl shadow-2xl z-30 overflow-hidden divide-y divide-[#30363d]/50 max-h-56 overflow-y-auto">
                            {filteredClients.map(c => (
                              <button
                                key={c.id}
                                type="button"
                                onClick={() => handleSelectClient(c.id)}
                                className="w-full p-2.5 text-left hover:bg-[#21262d] transition-colors flex items-center justify-between text-xs cursor-pointer"
                              >
                                <span className="font-bold text-white truncate">
                                  {c.societe ? `${c.societe} (${[c.nom?.toUpperCase(), c.prenom].filter(Boolean).join(" ")})` : [c.nom?.toUpperCase(), c.prenom].filter(Boolean).join(" ")}
                                </span>
                                {c.siren && (
                                  <span className="text-[10px] font-mono text-[#8b949e]">SIREN {c.siren}</span>
                                )}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Interventions list of this client */}
                  {selectedClientId && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs text-[#8b949e]">
                        <span className="font-bold uppercase tracking-wider">
                          Interventions du client ({clientInterventions.length})
                        </span>
                        {isLoadingInterventions && (
                          <div className="flex items-center gap-1.5 text-[11px] text-blue-400">
                            <RefreshCw className="w-3 h-3 animate-spin" />
                            <span>Chargement...</span>
                          </div>
                        )}
                      </div>

                      <div className="space-y-1.5 max-h-[220px] overflow-y-auto custom-scrollbar pr-1">
                        {clientInterventions.length === 0 && !isLoadingInterventions ? (
                          <div className="p-4 text-center text-xs text-[#8b949e] bg-[#161b22] rounded-xl border border-[#30363d]">
                            Aucune intervention trouvée pour ce client.
                          </div>
                        ) : (
                          clientInterventions.map(inter => {
                            const isSameDate = inter.date_du_bon === invoice.dateDuBon;
                            const isSameAmount = Math.abs(Number(inter.total_ca_ht) - invoice.totalHT) < 0.01;

                            return (
                              <div
                                key={inter.id}
                                onClick={() => handleSelectCandidateIntervention(inter.id)}
                                className={`p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between text-xs hover:border-emerald-500 hover:bg-[#21262d] ${
                                  isSameDate && isSameAmount
                                    ? "bg-emerald-950/30 border-emerald-700/60"
                                    : "bg-[#161b22] border-[#30363d]"
                                }`}
                              >
                                <div className="space-y-0.5 min-w-0 pr-2">
                                  <div className="flex items-center gap-2 font-mono">
                                    <span className="font-bold text-white">#{inter.id.slice(0, 8)}</span>
                                    <span className="text-[#8b949e] flex items-center gap-1">
                                      <Calendar className="w-3 h-3" />
                                      {formatParisDate(inter.date_du_bon)}
                                    </span>
                                  </div>
                                  <div className="text-[11px] text-[#8b949e] truncate">
                                    {inter.interventions_lignes_sur_site?.map((s: any) => s.nom_prestation).join(", ") || "Intervention"}
                                  </div>
                                </div>

                                <div className="text-right shrink-0">
                                  <div className="font-mono font-bold text-emerald-400">
                                    {Number(inter.total_ca_ht || 0).toFixed(2)} €
                                  </div>
                                  <span className="text-[10px] text-blue-300 font-semibold block mt-0.5">
                                    Choisir →
                                  </span>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

          </div>
        </div>

        {/* MODAL FOOTER WITH 3 EXPLICIT DECISION ACTIONS */}
        <div className="px-6 py-4 border-t border-[#30363d] bg-[#0d1117] flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={isLinking}
            className="w-full sm:w-auto px-4 py-2.5 bg-[#21262d] hover:bg-[#30363d] text-gray-300 hover:text-white rounded-xl text-xs font-semibold transition-all cursor-pointer border border-[#30363d]"
          >
            Annuler
          </button>

          <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto justify-end">
            {/* ACTION 1: CRÉER COMME NOUVELLE INTERVENTION (PDF IMPORT MODAL) */}
            <button
              type="button"
              disabled={isLinking}
              onClick={() => {
                onClose();
                onCreateAsNew(invoice);
              }}
              className="px-4 py-2.5 rounded-xl font-bold text-xs bg-[#161b22] hover:bg-[#21262d] text-blue-300 hover:text-white border border-blue-500/40 hover:border-blue-400 transition-all cursor-pointer flex items-center gap-2 shadow-sm"
              title="Lancer l'assistant complet de matching catalogue et création (comme sur le PDF)"
            >
              <PlusCircle className="w-4 h-4 text-blue-400" />
              <span>Créer comme nouvelle intervention</span>
            </button>

            {/* ACTION 2: LIER À CETTE INTERVENTION EXISTANTE */}
            <button
              type="button"
              disabled={isLinking || !candidate}
              onClick={handleConfirmLink}
              className="px-5 py-2.5 rounded-xl font-bold text-xs bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-lg shadow-emerald-950/60 border border-emerald-400/40 transition-all cursor-pointer flex items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
              title={
                candidate
                  ? `Renseigner le numéro de facture ${invoice.numeroFacture || ""} sur le bon #${candidate.id.slice(0, 8)}`
                  : "Sélectionnez une intervention à droite pour pouvoir la lier"
              }
            >
              {isLinking ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Liaison en cours...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {candidate
                      ? `Lier à l'intervention #${candidate.id.slice(0, 8)}`
                      : "Lier à une intervention existante"}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
