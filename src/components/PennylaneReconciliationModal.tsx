import React, { useState, useMemo, useRef, useEffect } from "react";
import {
  X,
  FileSpreadsheet,
  Upload,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  HelpCircle,
  Filter,
  Search,
  ArrowRight,
  Download,
  ChevronDown,
  ChevronUp,
  Layers,
  Sparkles,
  Calendar,
  DollarSign,
  User,
  FileText,
  RefreshCw,
  ExternalLink,
  Eye,
  EyeOff,
  Columns,
  Table,
  Receipt,
  Edit
} from "lucide-react";
import { parsePennylaneExcelFile, PennylaneInvoice, PennylaneParseResult } from "@/lib/pennylaneExcelParser";
import {
  GipInvoiceItem,
  ReconciledPair,
  ReconciliationMatchLevel,
  ReconciliationReport,
  reconcilePennylaneWithGip
} from "@/lib/pennylaneReconciliationService";

interface PennylaneReconciliationModalProps {
  isOpen: boolean;
  onClose: () => void;
  gipInvoices: GipInvoiceItem[];
  onOpenIntervention?: (interventionId: string, options?: { openPaymentDrawer?: boolean }) => void;
}

const isCancelledStatut = (statut?: string | null): boolean => {
  if (!statut) return false;
  const s = statut.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
  return s === "annulee" || s === "annule" || s === "cancelled" || s === "canceled";
};

const isUnlinkedCancelled = (p: ReconciledPair): boolean => {
  if (p.level !== "unlinked") return false;
  return isCancelledStatut(p.pennylaneInvoice?.statut) || isCancelledStatut(p.gipInvoice?.statut);
};

const formatClientDisplayName = (client?: { societe?: string | null; nom?: string | null; prenom?: string | null } | null): string => {
  if (!client) return "";
  const societe = (client.societe || "").trim();
  const nom = (client.nom || "").trim();
  const prenom = (client.prenom || "").trim();

  if (societe && nom) {
    if (societe.toLowerCase() === nom.toLowerCase()) {
      return prenom ? `${societe} ${prenom}` : societe;
    }
    return [societe, nom, prenom].filter(Boolean).join(" ");
  }
  return [societe, nom, prenom].filter(Boolean).join(" ");
};

export const PennylaneReconciliationModal: React.FC<PennylaneReconciliationModalProps> = ({
  isOpen,
  onClose,
  gipInvoices,
  onOpenIntervention
}) => {
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [parseResult, setParseResult] = useState<PennylaneParseResult | null>(null);
  const [report, setReport] = useState<ReconciliationReport | null>(null);
  const [activeTab, setActiveTab] = useState<"all" | ReconciliationMatchLevel>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [expandedRowId, setExpandedRowId] = useState<string | null>(null);
  const [hideUnlinkedCancelled, setHideUnlinkedCancelled] = useState<boolean>(true);
  const [viewMode, setViewMode] = useState<"two_lists" | "table">("two_lists");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = async (uploadedFile: File) => {
    if (!uploadedFile.name.endsWith(".xlsx") && !uploadedFile.name.endsWith(".xls")) {
      setError("Format de fichier non pris en charge. Veuillez sélectionner un classeur Excel (.xlsx ou .xls).");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      setFile(uploadedFile);
      const parsed = await parsePennylaneExcelFile(uploadedFile);
      setParseResult(parsed);

      const generatedReport = reconcilePennylaneWithGip(parsed.invoices, gipInvoices);
      setReport(generatedReport);
    } catch (err: any) {
      console.error("Error during Pennylane Excel reconciliation:", err);
      setError(err?.message || "Une erreur est survenue lors de l'analyse du fichier Excel.");
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setFile(null);
    setParseResult(null);
    setReport(null);
    setError(null);
    setActiveTab("all");
    setSearchQuery("");
    setHideUnlinkedCancelled(true);
  };

  // Re-run reconciliation automatically when gipInvoices or parseResult changes
  useEffect(() => {
    if (parseResult?.invoices && gipInvoices) {
      const generatedReport = reconcilePennylaneWithGip(parseResult.invoices, gipInvoices);
      setReport(generatedReport);
    }
  }, [parseResult, gipInvoices]);

  // Count of unlinked cancelled invoices
  const unlinkedCancelledCount = useMemo(() => {
    if (!report) return 0;
    return report.pairs.filter(p => isUnlinkedCancelled(p)).length;
  }, [report]);

  const totalPairsCount = useMemo(() => {
    if (!report) return 0;
    return hideUnlinkedCancelled
      ? report.pairs.filter(p => !isUnlinkedCancelled(p)).length
      : report.pairs.length;
  }, [report, hideUnlinkedCancelled]);

  const totalUnlinkedCount = useMemo(() => {
    if (!report) return 0;
    const baseCount = report.summary.unlinkedPennylaneCount + report.summary.unlinkedGipCount;
    return hideUnlinkedCancelled ? Math.max(0, baseCount - unlinkedCancelledCount) : baseCount;
  }, [report, hideUnlinkedCancelled, unlinkedCancelledCount]);

  // Filtered pairs based on tab, search and cancelled status
  const filteredPairs = useMemo(() => {
    if (!report) return [];
    return report.pairs.filter(p => {
      // Hide unlinked cancelled invoices when toggle is active
      if (hideUnlinkedCancelled && isUnlinkedCancelled(p)) return false;

      // Tab filter
      if (activeTab !== "all" && p.level !== activeTab) return false;

      // Search filter
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase().trim();

      const pTiers = [
        p.pennylaneInvoice?.tiers,
        ...(p.groupedPennylaneInvoices?.map(i => i.tiers) || [])
      ].filter(Boolean).join(" ").toLowerCase();

      const pNum = [
        p.pennylaneInvoice?.numeroFacture,
        ...(p.groupedPennylaneInvoices?.map(i => i.numeroFacture) || [])
      ].filter(Boolean).join(" ").toLowerCase();

      const gClient = [
        p.gipInvoice?.client?.societe,
        p.gipInvoice?.client?.nom,
        p.gipInvoice?.client?.prenom,
        ...(p.groupedGipInvoices?.map(g => `${g.client?.societe || ""} ${g.client?.nom || ""} ${g.client?.prenom || ""}`) || [])
      ].filter(Boolean).join(" ").toLowerCase();

      const gNum = [
        p.gipInvoice?.numeroFacture,
        ...(p.groupedGipInvoices?.map(g => g.numeroFacture) || [])
      ].filter(Boolean).join(" ").toLowerCase();

      const amountsStr = [
        p.pennylaneInvoice?.totalTTC,
        p.gipInvoice?.montantTTC,
        ...(p.groupedPennylaneInvoices?.map(i => i.totalTTC) || []),
        ...(p.groupedGipInvoices?.map(g => g.montantTTC) || [])
      ].filter(Boolean).join(" ");

      return (
        pTiers.includes(q) ||
        pNum.includes(q) ||
        gClient.includes(q) ||
        gNum.includes(q) ||
        amountsStr.includes(q)
      );
    });
  }, [report, activeTab, searchQuery, hideUnlinkedCancelled]);

  // Separate unlinked Pennylane and GIP lists for the side-by-side comparative view
  const unlinkedPennylanePairs = useMemo(() => {
    return filteredPairs.filter(p => p.level === "unlinked" && p.pennylaneInvoice && !p.gipInvoice);
  }, [filteredPairs]);

  const unlinkedGipPairs = useMemo(() => {
    return filteredPairs.filter(p => p.level === "unlinked" && !p.pennylaneInvoice && p.gipInvoice);
  }, [filteredPairs]);

  const matchedPairs = useMemo(() => {
    return filteredPairs.filter(p => p.level !== "unlinked");
  }, [filteredPairs]);

  const unlinkedPennylaneTotalTTC = useMemo(() => {
    return unlinkedPennylanePairs.reduce((s, p) => s + (p.pennylaneInvoice?.totalTTC || 0), 0);
  }, [unlinkedPennylanePairs]);

  const unlinkedGipTotalTTC = useMemo(() => {
    return unlinkedGipPairs.reduce((s, p) => s + (p.gipInvoice?.montantTTC || 0), 0);
  }, [unlinkedGipPairs]);

  // Export report to CSV
  const handleExportCsv = () => {
    if (!report) return;
    const headers = [
      "Niveau de liaison",
      "Pennylane N° Facture",
      "Pennylane Date",
      "Pennylane Tiers",
      "Pennylane Total HT",
      "Pennylane Total TTC",
      "Pennylane Statut",
      "GIP N° Facture",
      "GIP Date Paiement",
      "GIP Client",
      "GIP Montant HT",
      "GIP Montant TTC",
      "Écart TTC (€)",
      "Écart Date (Jours)",
      "Anomalies / Écarts"
    ];

    const pairsToExport = hideUnlinkedCancelled
      ? report.pairs.filter(p => !isUnlinkedCancelled(p))
      : report.pairs;

    const rows = pairsToExport.map(p => {
      let pennylaneNum = p.pennylaneInvoice?.numeroFacture || "—";
      let pennylaneTiers = p.pennylaneInvoice?.tiers || "—";
      let pennylaneDate = p.pennylaneInvoice?.dateRaw || p.pennylaneInvoice?.date || "—";
      let pennylaneHT = p.pennylaneInvoice ? p.pennylaneInvoice.totalHT.toFixed(2) : "—";
      let pennylaneTTC = p.pennylaneInvoice ? p.pennylaneInvoice.totalTTC.toFixed(2) : "—";
      let pennylaneStatut = p.pennylaneInvoice?.statut || "—";

      if (p.splitType === "pennylane_split" && p.groupedPennylaneInvoices) {
        pennylaneNum = p.groupedPennylaneInvoices.map(i => i.numeroFacture || "Sans N°").join(" + ");
        pennylaneDate = p.groupedPennylaneInvoices.map(i => i.dateRaw || i.date).join(" / ");
        pennylaneHT = p.groupedPennylaneInvoices.reduce((s, i) => s + i.totalHT, 0).toFixed(2);
        pennylaneTTC = p.groupedPennylaneInvoices.reduce((s, i) => s + i.totalTTC, 0).toFixed(2);
        pennylaneStatut = p.groupedPennylaneInvoices.map(i => i.statut).join(" / ");
      }

      let gClient = p.gipInvoice ? formatClientDisplayName(p.gipInvoice.client) : "";
      let gipNum = p.gipInvoice?.numeroFacture || "—";
      let gipDate = p.gipInvoice?.datePaiement ? p.gipInvoice.datePaiement.split("T")[0] : "—";
      let gipHT = p.gipInvoice ? p.gipInvoice.montantHT.toFixed(2) : "—";
      let gipTTC = p.gipInvoice ? p.gipInvoice.montantTTC.toFixed(2) : "—";

      if (p.splitType === "gip_split" && p.groupedGipInvoices) {
        gipNum = p.groupedGipInvoices.map(g => g.numeroFacture || "Sans N°").join(" + ");
        gipDate = p.groupedGipInvoices.map(g => g.datePaiement ? g.datePaiement.split("T")[0] : "—").join(" / ");
        gipHT = p.groupedGipInvoices.reduce((s, g) => s + g.montantHT, 0).toFixed(2);
        gipTTC = p.groupedGipInvoices.reduce((s, g) => s + g.montantTTC, 0).toFixed(2);
      }

      return [
        p.level.toUpperCase(),
        pennylaneNum,
        pennylaneDate,
        `"${pennylaneTiers.replace(/"/g, '""')}"`,
        pennylaneHT,
        pennylaneTTC,
        pennylaneStatut,
        gipNum,
        gipDate,
        `"${gClient.replace(/"/g, '""')}"`,
        gipHT,
        gipTTC,
        p.priceDiffTTC ? p.priceDiffTTC.toFixed(2) : "0.00",
        p.dateDiffDays !== undefined ? p.dateDiffDays : "0",
        `"${(p.discrepancies || []).join(" | ").replace(/"/g, '""')}"`
      ].join(";");
    });

    const csvContent = "\uFEFF" + [headers.join(";"), ...rows].join("\r\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `rapprochement_pennylane_${new Date().toISOString().split("T")[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const getBadgeStyle = (level: ReconciliationMatchLevel) => {
    switch (level) {
      case "perfect":
        return {
          bg: "bg-emerald-950/80 text-emerald-300 border-emerald-500/40",
          icon: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />,
          label: "Parfaite"
        };
      case "partial":
        return {
          bg: "bg-cyan-950/80 text-cyan-300 border-cyan-500/40",
          icon: <HelpCircle className="w-3.5 h-3.5 text-cyan-400" />,
          label: "Partielle"
        };
      case "erroneous":
        return {
          bg: "bg-amber-950/80 text-amber-300 border-amber-500/40",
          icon: <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />,
          label: "Erronée"
        };
      case "unlinked":
        return {
          bg: "bg-rose-950/80 text-rose-300 border-rose-500/40",
          icon: <XCircle className="w-3.5 h-3.5 text-rose-400" />,
          label: "Non liée"
        };
    }
  };
  // Helper to render Pennylane Invoice Card
  const renderPennylaneInvoiceCard = (
    inv: PennylaneInvoice,
    pairId: string,
    isUnlinked: boolean = false
  ) => {
    const isExpanded = expandedRowId === pairId;
    const hasLines = Boolean(inv.lignes && inv.lignes.length > 0);
    const isCancelled = isCancelledStatut(inv.statut);

    return (
      <div
        className={`p-3.5 rounded-xl border transition-all ${
          isCancelled
            ? "bg-rose-950/20 border-rose-800/40"
            : isUnlinked
            ? "bg-[#161b22] border-rose-500/30 hover:border-rose-400/60"
            : "bg-[#161b22] border-[#30363d] hover:border-emerald-500/40"
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-bold text-white text-[13px] hover:text-emerald-300 transition-colors">
                {inv.tiers}
              </span>
              {inv.sirenTiers && (
                <span className="text-[10px] text-[#8b949e] font-mono px-1.5 py-0.5 rounded bg-[#21262d] border border-[#30363d]">
                  SIREN {inv.sirenTiers}
                </span>
              )}
              {isUnlinked && (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-rose-950/80 text-rose-300 border border-rose-500/40 font-semibold">
                  Non liée
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-[#8b949e]">
              <span className="font-mono font-bold text-emerald-400">
                {inv.numeroFacture || "Sans N°"}
              </span>
              <span>•</span>
              <span className="flex items-center gap-1 font-mono">
                <Calendar className="w-3 h-3 text-[#8b949e]" />
                {inv.dateRaw || inv.date}
              </span>
              <span>•</span>
              <span
                className={`px-1.5 py-0.2 rounded text-[10px] border ${
                  isCancelled
                    ? "bg-rose-950/60 text-rose-300 border-rose-500/40 font-semibold"
                    : "bg-[#21262d] text-gray-300 border-[#30363d]"
                }`}
              >
                {inv.statut}
              </span>
            </div>
          </div>

          <div className="text-right shrink-0">
            <div className="text-sm font-black font-mono text-emerald-300">
              {inv.totalTTC.toFixed(2)} € TTC
            </div>
            <div className="text-[10px] font-mono text-[#8b949e]">
              ({inv.totalHT.toFixed(2)} € HT)
            </div>
            {hasLines && (
              <button
                type="button"
                onClick={() => setExpandedRowId(isExpanded ? null : pairId)}
                className="mt-1 text-[10px] text-blue-400 hover:text-blue-300 inline-flex items-center gap-0.5 cursor-pointer hover:underline"
              >
                <span>{inv.lignes.length} article(s)</span>
                {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              </button>
            )}
          </div>
        </div>

        {/* EXPANDED ARTICLES */}
        {isExpanded && hasLines && (
          <div className="mt-3 pt-3 border-t border-[#30363d] space-y-2">
            <div className="flex items-center justify-between text-[11px] font-bold text-emerald-400">
              <span>Articles et prestations facturés (Pennylane) :</span>
              <span className="text-[#8b949e] font-mono text-[10px]">{inv.lignes.length} ligne(s)</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {inv.lignes.map((line, idx) => (
                <div key={idx} className="p-2 bg-[#0d1117] border border-[#30363d] rounded-lg text-xs space-y-1">
                  <div className="flex items-start justify-between gap-1 font-semibold text-white">
                    <span className="line-clamp-1">{line.libelleProduit}</span>
                    <span className="font-mono text-emerald-400 shrink-0">{line.montantTTC.toFixed(2)} €</span>
                  </div>
                  {line.descriptionProduit && (
                    <p className="text-[10px] text-[#8b949e] line-clamp-2">{line.descriptionProduit}</p>
                  )}
                  <div className="flex items-center justify-between text-[9px] text-[#8b949e] font-mono pt-1 border-t border-[#30363d]/50">
                    <span>Qté : {line.quantite} {line.unite || ""}</span>
                    <span>PU HT : {line.prixUnitaireHT.toFixed(2)} €</span>
                    <span>TVA : {Math.round(line.tauxTVA * 100)}%</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderPennylaneSplitCard = (invoices: PennylaneInvoice[], pairId: string) => {
    const totalTTC = invoices.reduce((s, inv) => s + inv.totalTTC, 0);
    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-purple-950/40 border border-purple-500/40 text-purple-200">
          <div className="flex items-center gap-1.5 text-xs font-bold">
            <Layers className="w-3.5 h-3.5 text-purple-400" />
            <span>{invoices.length} factures groupées</span>
          </div>
          <span className="font-mono font-bold text-xs text-purple-300">
            Total : {totalTTC.toFixed(2)} € TTC
          </span>
        </div>
        <div className="space-y-1.5">
          {invoices.map((inv, idx) => (
            <div key={inv.identifiantFacture || idx}>
              {renderPennylaneInvoiceCard(inv, `${pairId}_sub_${idx}`)}
            </div>
          ))}
        </div>
      </div>
    );
  };

  const renderGipInvoiceCard = (
    inv: GipInvoiceItem,
    isUnlinked: boolean = false
  ) => {
    return (
      <div
        className={`p-3.5 rounded-xl border transition-all ${
          isUnlinked
            ? "bg-[#161b22] border-rose-500/30 hover:border-rose-400/60"
            : "bg-[#161b22] border-[#30363d] hover:border-blue-500/40"
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                onClick={() => onOpenIntervention && inv.interventionId && onOpenIntervention(inv.interventionId, { openPaymentDrawer: false })}
                className="font-bold text-white text-[13px] hover:text-blue-300 transition-colors cursor-pointer"
                title="Modifier l'intervention dans la surmodal"
              >
                {formatClientDisplayName(inv.client)}
              </span>
              {isUnlinked && (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-rose-950/80 text-rose-300 border border-rose-500/40 font-semibold">
                  Non liée
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-[#8b949e]">
              <span
                onClick={() => onOpenIntervention && inv.interventionId && onOpenIntervention(inv.interventionId, { openPaymentDrawer: true })}
                className="font-mono font-bold text-blue-400 hover:text-blue-200 cursor-pointer underline decoration-dotted"
                title="Modifier les factures et échéances dans la surmodal"
              >
                {inv.numeroFacture || "Sans N°"}
              </span>
              <span>•</span>
              <span className="flex items-center gap-1 font-mono">
                <Calendar className="w-3 h-3 text-[#8b949e]" />
                {inv.datePaiement ? inv.datePaiement.split("T")[0] : "—"}
              </span>
              <span>•</span>
              <span className="px-1.5 py-0.2 rounded text-[10px] bg-[#21262d] text-gray-300 border border-[#30363d]">
                {inv.statut === "paye" ? "Payé" : "En attente"}
              </span>
            </div>
          </div>

          <div className="text-right shrink-0">
            <div className="text-sm font-black font-mono text-blue-300">
              {inv.montantTTC.toFixed(2)} € TTC
            </div>
            <div className="text-[10px] font-mono text-[#8b949e]">
              ({inv.montantHT.toFixed(2)} € HT)
            </div>
            {onOpenIntervention && inv.interventionId && (
              <div className="mt-1.5 flex items-center justify-end gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenIntervention(inv.interventionId, { openPaymentDrawer: true });
                  }}
                  className="px-2 py-0.5 text-[10px] font-semibold bg-emerald-950/80 hover:bg-emerald-900 text-emerald-300 hover:text-emerald-100 border border-emerald-600/50 hover:border-emerald-500 rounded-lg inline-flex items-center gap-1 cursor-pointer transition-all shadow-sm active:scale-95"
                  title="Modifier les factures et échéances dans la surmodal"
                >
                  <Receipt className="w-3 h-3 text-emerald-400" />
                  <span>Facture</span>
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenIntervention(inv.interventionId, { openPaymentDrawer: false });
                  }}
                  className="px-2 py-0.5 text-[10px] font-semibold bg-blue-950/80 hover:bg-blue-900 text-blue-300 hover:text-blue-100 border border-blue-600/50 hover:border-blue-500 rounded-lg inline-flex items-center gap-1 cursor-pointer transition-all shadow-sm active:scale-95"
                  title="Modifier l'intervention dans la surmodal"
                >
                  <Edit className="w-3 h-3 text-blue-400" />
                  <span>Intervention</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  const renderGipSplitCard = (invoices: GipInvoiceItem[]) => {
    const totalTTC = invoices.reduce((s, inv) => s + inv.montantTTC, 0);
    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-purple-950/40 border border-purple-500/40 text-purple-200">
          <span className="font-mono font-bold text-xs text-purple-300">
            Total : {totalTTC.toFixed(2)} € TTC
          </span>
          <div className="flex items-center gap-1.5 text-xs font-bold">
            <span>{invoices.length} échéances groupées</span>
            <Layers className="w-3.5 h-3.5 text-purple-400" />
          </div>
        </div>
        <div className="space-y-1.5">
          {invoices.map((inv, idx) => (
            <div key={inv.id || idx}>
              {renderGipInvoiceCard(inv)}
            </div>
          ))}
        </div>
      </div>
    );
  };

  const renderMatchedPairCard = (pair: ReconciledPair) => {
    const badge = getBadgeStyle(pair.level);
    return (
      <div
        key={pair.id}
        className={`rounded-xl border transition-all overflow-hidden bg-[#0d1117] ${
          pair.level === "perfect"
            ? "border-emerald-500/30 hover:border-emerald-500/60 shadow-emerald-950/20"
            : pair.level === "partial"
            ? "border-cyan-500/30 hover:border-cyan-500/60 shadow-cyan-950/20"
            : "border-amber-500/30 hover:border-amber-500/60 shadow-amber-950/20"
        } shadow-lg`}
      >
        {/* MATCH STATUS BAR */}
        <div className="px-4 py-2.5 bg-[#161b22] border-b border-[#30363d] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 flex-wrap">
            {pair.splitType ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-purple-950 text-purple-200 border border-purple-500/60 shadow-sm">
                <Layers className="w-3.5 h-3.5 text-purple-400" />
                <span>
                  {pair.splitType === "pennylane_split"
                    ? `Facturation divisée (${pair.groupedPennylaneInvoices?.length || 2} en 1)`
                    : `Échéances multiples (1 en ${pair.groupedGipInvoices?.length || 2})`}
                </span>
              </span>
            ) : (
              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border ${badge.bg}`}>
                {badge.icon}
                <span>{badge.label}</span>
              </span>
            )}

            {/* Price diff */}
            {pair.splitType ? (
              Math.abs(pair.priceDiffTTC) < 0.05 ? (
                <span className="text-[11px] font-mono font-bold text-emerald-400">
                  Montant cumulé exact
                </span>
              ) : (
                <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-700/60">
                  Écart : {pair.priceDiffTTC > 0 ? "+" : ""}{pair.priceDiffTTC.toFixed(2)} € TTC
                </span>
              )
            ) : Math.abs(pair.priceDiffTTC) > 0.05 ? (
              <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-700/60">
                Écart : {pair.priceDiffTTC > 0 ? "+" : ""}{pair.priceDiffTTC.toFixed(2)} € TTC
              </span>
            ) : (
              <span className="text-[11px] text-emerald-400 font-mono">
                Montant exact
              </span>
            )}

            {/* Date diff */}
            {pair.dateDiffDays > 1 ? (
              <span className="text-[11px] font-mono text-cyan-300">
                {pair.dateDiffDays}j d'intervalle
              </span>
            ) : (
              <span className="text-[11px] text-emerald-400 font-mono">
                Même date
              </span>
            )}
          </div>

          {/* Discrepancies if any */}
          {pair.discrepancies.length > 0 && pair.level !== "perfect" && (
            <div className="text-[11px] text-amber-300/90 font-medium bg-amber-950/40 px-2.5 py-0.5 rounded border border-amber-700/40">
              {pair.discrepancies.join(" • ")}
            </div>
          )}
        </div>

        {/* 2 SIDES: LEFT PENNYLANE, RIGHT GIP */}
        <div className="p-3 grid grid-cols-1 md:grid-cols-2 gap-3 bg-[#0d1117]/80">
          <div>
            <div className="text-[10px] uppercase font-bold text-emerald-400 mb-1.5 flex items-center gap-1">
              <FileSpreadsheet className="w-3 h-3" />
              <span>Pennylane (CSV / Excel)</span>
            </div>
            {pair.splitType === "pennylane_split" && pair.groupedPennylaneInvoices
              ? renderPennylaneSplitCard(pair.groupedPennylaneInvoices, pair.id)
              : pair.pennylaneInvoice
              ? renderPennylaneInvoiceCard(pair.pennylaneInvoice, pair.id)
              : null}
          </div>

          <div>
            <div className="text-[10px] uppercase font-bold text-blue-400 mb-1.5 flex items-center justify-between">
              <div className="flex items-center gap-1">
                <FileText className="w-3 h-3" />
                <span>Logiciel GIP</span>
              </div>
            </div>
            {pair.splitType === "gip_split" && pair.groupedGipInvoices
              ? renderGipSplitCard(pair.groupedGipInvoices)
              : pair.gipInvoice
              ? renderGipInvoiceCard(pair.gipInvoice)
              : null}
          </div>
        </div>
      </div>
    );
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-7xl max-h-[94vh] flex flex-col bg-[#0d1117] border border-[#30363d] rounded-2xl shadow-2xl overflow-hidden">
        
        {/* HEADER */}
        <div className="px-6 py-4 bg-gradient-to-r from-[#161b22] to-[#0d1117] border-b border-[#30363d] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center shadow-inner">
              <FileSpreadsheet className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-white tracking-wide">
                  Rapprochement Factures Excel (Pennylane)
                </h2>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-500/10 border border-blue-500/30 text-blue-300 font-mono font-semibold">
                  ETL Auto
                </span>
              </div>
              <p className="text-xs text-[#8b949e]">
                Comparez l'export Excel Pennylane aux factures et échéances enregistrées dans le logiciel
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {report && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="px-3 py-1.5 bg-[#21262d] hover:bg-[#30363d] text-white border border-[#30363d] rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer shadow-sm"
                title="Exporter le rapport au format CSV"
              >
                <Download className="w-3.5 h-3.5 text-emerald-400" />
                <span>Exporter CSV</span>
              </button>
            )}

            {file && (
              <button
                type="button"
                onClick={handleReset}
                className="px-3 py-1.5 bg-[#21262d] hover:bg-[#30363d] text-[#8b949e] hover:text-white border border-[#30363d] rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
                title="Changer de fichier Excel"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Nouveau fichier</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-[#8b949e] hover:text-white hover:bg-[#21262d] rounded-xl transition-all cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* ERROR ALERT */}
        {error && (
          <div className="mx-6 mt-4 p-3.5 bg-rose-950/40 border border-rose-800/60 rounded-xl text-xs text-rose-300 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <div className="flex-1">
              <strong className="font-bold text-white block mb-0.5">Erreur de traitement :</strong>
              <span>{error}</span>
            </div>
          </div>
        )}

        {/* BODY */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          
          {/* UPLOAD ZONE (if no file loaded) */}
          {!report && (
            <div className="flex flex-col items-center justify-center py-16 px-6 border-2 border-dashed border-[#30363d] hover:border-emerald-500/60 rounded-2xl bg-[#161b22]/40 hover:bg-[#161b22]/70 transition-all text-center">
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx, .xls"
                className="hidden"
                onChange={e => {
                  if (e.target.files && e.target.files[0]) {
                    handleFileUpload(e.target.files[0]);
                  }
                }}
              />
              <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center mb-4 text-emerald-400 shadow-lg shadow-emerald-950/40">
                {loading ? (
                  <RefreshCw className="w-8 h-8 animate-spin" />
                ) : (
                  <Upload className="w-8 h-8" />
                )}
              </div>

              <h3 className="text-base font-bold text-white mb-1.5">
                {loading ? "Traitement de l'export Excel..." : "Déposer l'export Excel Pennylane ici"}
              </h3>
              <p className="text-xs text-[#8b949e] max-w-md mb-6 leading-relaxed">
                Glissez votre fichier <span className="font-mono text-emerald-300">PENNYLANE_..._Factures.xlsx</span> ou cliquez pour le sélectionner. Les onglets <em>Factures</em> et <em>Lignes</em> seront automatiquement rapprochés de vos encaissements.
              </p>

              <button
                type="button"
                disabled={loading}
                onClick={() => fileInputRef.current?.click()}
                className="px-5 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold rounded-xl shadow-lg shadow-emerald-900/30 transition-all cursor-pointer flex items-center gap-2 disabled:opacity-50"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Sélectionner le fichier Excel</span>
              </button>

              <div className="mt-8 flex items-center gap-6 text-[11px] text-[#8b949e]">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  Filtrage automatique des brouillons
                </span>
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  Détection des écarts de montants & dates
                </span>
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  Sécurisé 100% navigateur
                </span>
              </div>
            </div>
          )}

          {/* REPORT VIEW */}
          {report && (
            <div className="space-y-5">
              
              {/* TOP METRIC CARDS */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                <div className="bg-[#161b22] border border-[#30363d] p-3 rounded-xl flex flex-col justify-between">
                  <span className="text-[10px] font-bold text-[#8b949e] uppercase">Factures Pennylane</span>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-xl font-black font-mono text-white">{report.summary.totalPennylane}</span>
                    <span className="text-[10px] text-emerald-400 font-mono font-bold">
                      ({report.summary.totalAmountPennylaneTTC.toFixed(2)} €)
                    </span>
                  </div>
                  {parseResult && (
                    <span className="text-[9px] text-[#8b949e] mt-1 truncate">
                      {parseResult.draftCountExcluded} brouillon(s) exclu(s)
                    </span>
                  )}
                </div>

                <div className="bg-[#161b22] border border-[#30363d] p-3 rounded-xl flex flex-col justify-between">
                  <span className="text-[10px] font-bold text-[#8b949e] uppercase">Factures GIP</span>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-xl font-black font-mono text-white">{report.summary.totalGip}</span>
                    <span className="text-[10px] text-blue-400 font-mono font-bold">
                      ({report.summary.totalAmountGipTTC.toFixed(2)} €)
                    </span>
                  </div>
                  <span className="text-[9px] text-[#8b949e] mt-1">Échéances & bons</span>
                </div>

                <div className="bg-[#161b22] border border-emerald-500/30 p-3 rounded-xl flex flex-col justify-between bg-emerald-950/10">
                  <span className="text-[10px] font-bold text-emerald-400 uppercase flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" />
                    Parfaites
                  </span>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-xl font-black font-mono text-emerald-300">{report.summary.perfectCount}</span>
                    <span className="text-[10px] text-emerald-400/80 font-mono">
                      {report.summary.totalPennylane > 0 ? Math.round((report.summary.perfectCount / report.summary.totalPennylane) * 100) : 0}%
                    </span>
                  </div>
                  <span className="text-[9px] text-[#8b949e] mt-1">Client, date & prix 100% exacts</span>
                </div>

                <div className="bg-[#161b22] border border-cyan-500/30 p-3 rounded-xl flex flex-col justify-between bg-cyan-950/10">
                  <span className="text-[10px] font-bold text-cyan-400 uppercase flex items-center gap-1">
                    <HelpCircle className="w-3 h-3" />
                    Partielles
                  </span>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-xl font-black font-mono text-cyan-300">{report.summary.partialCount}</span>
                  </div>
                  <span className="text-[9px] text-[#8b949e] mt-1">Client & montant OK, date proche</span>
                </div>

                <div className="bg-[#161b22] border border-amber-500/30 p-3 rounded-xl flex flex-col justify-between bg-amber-950/10">
                  <span className="text-[10px] font-bold text-amber-400 uppercase flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3" />
                    Erronées
                  </span>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-xl font-black font-mono text-amber-300">{report.summary.erroneousCount}</span>
                  </div>
                  <span className="text-[9px] text-[#8b949e] mt-1">Écarts montants, dates ou clients</span>
                </div>

                <div className="bg-[#161b22] border border-rose-500/30 p-3 rounded-xl flex flex-col justify-between bg-rose-950/10">
                  <span className="text-[10px] font-bold text-rose-400 uppercase flex items-center gap-1">
                    <XCircle className="w-3 h-3" />
                    Non Liées
                  </span>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-xl font-black font-mono text-rose-300">
                      {totalUnlinkedCount}
                    </span>
                    <span className="text-[10px] text-rose-400/80 font-mono">
                      ({report.summary.unlinkedPennylaneCount}P / {report.summary.unlinkedGipCount}G)
                    </span>
                  </div>
                  {unlinkedCancelledCount > 0 && hideUnlinkedCancelled ? (
                    <span className="text-[9px] text-amber-400/90 mt-1 flex items-center gap-1 font-medium">
                      <EyeOff className="w-2.5 h-2.5" />
                      {unlinkedCancelledCount} annulée{unlinkedCancelledCount > 1 ? "s" : ""} masquée{unlinkedCancelledCount > 1 ? "s" : ""}
                    </span>
                  ) : (
                    <span className="text-[9px] text-[#8b949e] mt-1">Factures orphelines</span>
                  )}
                </div>
              </div>

              {/* TABS & SEARCH BAR */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2">
                
                {/* Status Tabs */}
                <div className="flex items-center gap-1.5 p-1 bg-[#161b22] border border-[#30363d] rounded-xl overflow-x-auto">
                  <button
                    type="button"
                    onClick={() => setActiveTab("all")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                      activeTab === "all"
                        ? "bg-[#21262d] text-white shadow-sm"
                        : "text-[#8b949e] hover:text-white"
                    }`}
                  >
                    Toutes ({totalPairsCount})
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab("perfect")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                      activeTab === "perfect"
                        ? "bg-emerald-950 text-emerald-300 border border-emerald-600/50 shadow-sm"
                        : "text-[#8b949e] hover:text-emerald-400"
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Parfaites ({report.summary.perfectCount})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab("partial")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                      activeTab === "partial"
                        ? "bg-cyan-950 text-cyan-300 border border-cyan-600/50 shadow-sm"
                        : "text-[#8b949e] hover:text-cyan-400"
                    }`}
                  >
                    <HelpCircle className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Partielles ({report.summary.partialCount})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab("erroneous")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                      activeTab === "erroneous"
                        ? "bg-amber-950 text-amber-300 border border-amber-600/50 shadow-sm"
                        : "text-[#8b949e] hover:text-amber-400"
                    }`}
                  >
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                    <span>Erronées ({report.summary.erroneousCount})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab("unlinked")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                      activeTab === "unlinked"
                        ? "bg-rose-950 text-rose-300 border border-rose-600/50 shadow-sm"
                        : "text-[#8b949e] hover:text-rose-400"
                    }`}
                  >
                    <XCircle className="w-3.5 h-3.5 text-rose-400" />
                    <span>Non liées ({totalUnlinkedCount})</span>
                  </button>
                </div>

                {/* Right controls: Hide/Show Cancelled Toggle + Search Input */}
                <div className="flex flex-wrap items-center gap-2">
                  {unlinkedCancelledCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setHideUnlinkedCancelled(prev => !prev)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-2 border cursor-pointer ${
                        hideUnlinkedCancelled
                          ? "bg-[#161b22] text-[#8b949e] border-[#30363d] hover:text-white hover:border-[#8b949e]"
                          : "bg-rose-950/40 text-rose-300 border-rose-500/50 shadow-sm"
                      }`}
                      title={
                        hideUnlinkedCancelled
                          ? "Afficher les factures annulées qui ne matchent pas"
                          : "Masquer les factures annulées qui ne matchent pas"
                      }
                    >
                      {hideUnlinkedCancelled ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5 text-amber-400" />
                          <span>Annulées masquées ({unlinkedCancelledCount})</span>
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5 text-rose-400" />
                          <span>Annulées visibles ({unlinkedCancelledCount})</span>
                        </>
                      )}
                    </button>
                  )}
                  {/* View Mode Switcher */}
                  <div className="flex items-center p-0.5 bg-[#161b22] border border-[#30363d] rounded-xl">
                    <button
                      type="button"
                      onClick={() => setViewMode("two_lists")}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                        viewMode === "two_lists"
                          ? "bg-[#21262d] text-white shadow-sm border border-[#30363d]"
                          : "text-[#8b949e] hover:text-white"
                      }`}
                      title="Afficher en 2 listes séparées côte à côte"
                    >
                      <Columns className="w-3.5 h-3.5 text-emerald-400" />
                      <span>2 Listes</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode("table")}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                        viewMode === "table"
                          ? "bg-[#21262d] text-white shadow-sm border border-[#30363d]"
                          : "text-[#8b949e] hover:text-white"
                      }`}
                      title="Afficher en tableau"
                    >
                      <Table className="w-3.5 h-3.5 text-blue-400" />
                      <span>Tableau</span>
                    </button>
                  </div>

                  {/* Search Input */}
                  <div className="relative min-w-[240px]">
                    <Search className="w-3.5 h-3.5 text-[#8b949e] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={e => setSearchQuery(e.target.value)}
                      placeholder="Filtrer client, N° facture, montant..."
                      className="w-full pl-9 pr-3 py-1.5 bg-[#161b22] border border-[#30363d] rounded-xl text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-emerald-500 font-medium"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery("")}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8b949e] hover:text-white"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* COMPARISON VIEW: 2 LISTS vs TABLE */}
              {viewMode === "two_lists" ? (
                filteredPairs.length === 0 ? (
                  <div className="py-12 text-center text-[#8b949e] border border-[#30363d] rounded-2xl bg-[#0d1117] p-8">
                    <Filter className="w-8 h-8 mx-auto mb-2 opacity-40" />
                    <p className="font-semibold text-white">Aucun enregistrement ne correspond aux filtres.</p>
                    {unlinkedCancelledCount > 0 && hideUnlinkedCancelled && (activeTab === "all" || activeTab === "unlinked") ? (
                      <div className="mt-3 flex flex-col items-center">
                        <p className="text-xs text-amber-300/80 mb-2">
                          {unlinkedCancelledCount} facture(s) annulée(s) non liée(s) sont actuellement masquée(s).
                        </p>
                        <button
                          type="button"
                          onClick={() => setHideUnlinkedCancelled(false)}
                          className="px-3.5 py-1.5 bg-[#21262d] hover:bg-[#30363d] text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer border border-[#30363d] transition-all"
                        >
                          <Eye className="w-3.5 h-3.5 text-amber-400" />
                          <span>Afficher les factures annulées ({unlinkedCancelledCount})</span>
                        </button>
                      </div>
                    ) : (
                      <p className="text-[11px] mt-0.5">Essayez de changer d'onglet ou d'ajuster votre recherche.</p>
                    )}
                  </div>
                ) : activeTab === "unlinked" ? (
                  /* PURE SIDE-BY-SIDE COMPARATIVE VIEW FOR UNLINKED ITEMS */
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {/* LEFT COLUMN: PENNYLANE / CSV */}
                    <div className="flex flex-col rounded-2xl border border-[#30363d] bg-[#0d1117] overflow-hidden shadow-xl">
                      <div className="p-3.5 bg-gradient-to-r from-[#161b22] to-[#0d1117] border-b border-[#30363d] flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center">
                            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-white text-xs tracking-wide">Fichier CSV (Pennylane)</span>
                              <span className="text-[10px] px-2 py-0.2 rounded-full bg-emerald-950 text-emerald-300 border border-emerald-500/40 font-bold font-mono">
                                {unlinkedPennylanePairs.length}
                              </span>
                            </div>
                            <p className="text-[10px] text-[#8b949e]">Factures du CSV non trouvées dans GIP</p>
                          </div>
                        </div>
                        <div className="text-right">
                          <span className="text-xs font-mono font-black text-emerald-300">
                            {unlinkedPennylaneTotalTTC.toFixed(2)} € TTC
                          </span>
                        </div>
                      </div>

                      <div className="p-3 space-y-2.5 max-h-[620px] overflow-y-auto">
                        {unlinkedPennylanePairs.length === 0 ? (
                          <div className="py-16 text-center text-[#8b949e]">
                            <CheckCircle2 className="w-8 h-8 mx-auto mb-2 text-emerald-400/50" />
                            <p className="text-xs font-semibold text-white">Aucune facture CSV non liée</p>
                            <p className="text-[11px] mt-0.5 text-[#8b949e]">Toutes les factures du CSV ont une correspondance.</p>
                          </div>
                        ) : (
                          unlinkedPennylanePairs.map(pair => (
                            <div key={pair.id}>
                              {pair.pennylaneInvoice && renderPennylaneInvoiceCard(pair.pennylaneInvoice, pair.id, true)}
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    {/* RIGHT COLUMN: GIP */}
                    <div className="flex flex-col rounded-2xl border border-[#30363d] bg-[#0d1117] overflow-hidden shadow-xl">
                      <div className="p-3.5 bg-gradient-to-r from-[#161b22] to-[#0d1117] border-b border-[#30363d] flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-lg bg-blue-500/10 border border-blue-500/30 flex items-center justify-center">
                            <FileText className="w-3.5 h-3.5 text-blue-400" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-white text-xs tracking-wide">Logiciel GIP</span>
                              <span className="text-[10px] px-2 py-0.2 rounded-full bg-blue-950 text-blue-300 border border-blue-500/40 font-bold font-mono">
                                {unlinkedGipPairs.length}
                              </span>
                            </div>
                            <p className="text-[10px] text-[#8b949e]">Factures / échéances GIP absentes du CSV</p>
                          </div>
                        </div>
                        <div className="text-right">
                          <span className="text-xs font-mono font-black text-blue-300">
                            {unlinkedGipTotalTTC.toFixed(2)} € TTC
                          </span>
                        </div>
                      </div>

                      <div className="p-3 space-y-2.5 max-h-[620px] overflow-y-auto">
                        {unlinkedGipPairs.length === 0 ? (
                          <div className="py-16 text-center text-[#8b949e]">
                            <CheckCircle2 className="w-8 h-8 mx-auto mb-2 text-blue-400/50" />
                            <p className="text-xs font-semibold text-white">Aucune facture GIP non liée</p>
                            <p className="text-[11px] mt-0.5 text-[#8b949e]">Toutes les factures GIP ont une correspondance.</p>
                          </div>
                        ) : (
                          unlinkedGipPairs.map(pair => (
                            <div key={pair.id}>
                              {pair.gipInvoice && renderGipInvoiceCard(pair.gipInvoice, true)}
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                ) : activeTab === "all" ? (
                  /* COMBINED VIEW FOR "ALL" */
                  <div className="space-y-6">
                    {/* MATCHED PAIRS SECTION */}
                    {matchedPairs.length > 0 && (
                      <div className="space-y-3">
                        <div className="flex items-center justify-between px-1">
                          <span className="text-xs font-bold text-white tracking-wide flex items-center gap-2">
                            <span>Factures appairées</span>
                            <span className="text-[10px] px-2 py-0.2 rounded-full bg-[#21262d] text-[#8b949e] border border-[#30363d] font-mono font-semibold">
                              {matchedPairs.length}
                            </span>
                          </span>
                        </div>
                        <div className="space-y-3">
                          {matchedPairs.map(pair => renderMatchedPairCard(pair))}
                        </div>
                      </div>
                    )}

                    {/* UNLINKED SIDE-BY-SIDE SECTION */}
                    {(unlinkedPennylanePairs.length > 0 || unlinkedGipPairs.length > 0) && (
                      <div className="space-y-3 pt-2 border-t border-[#30363d]/70">
                        <div className="flex items-center justify-between px-1">
                          <span className="text-xs font-bold text-rose-300 tracking-wide flex items-center gap-2">
                            <XCircle className="w-3.5 h-3.5 text-rose-400" />
                            <span>Pièces non liées — Comparaison côte à côte</span>
                            <span className="text-[10px] px-2 py-0.2 rounded-full bg-rose-950/80 text-rose-300 border border-rose-500/40 font-mono font-semibold">
                              {unlinkedPennylanePairs.length + unlinkedGipPairs.length}
                            </span>
                          </span>
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                          {/* LEFT: PENNYLANE / CSV */}
                          <div className="flex flex-col rounded-2xl border border-[#30363d] bg-[#0d1117] overflow-hidden shadow-xl">
                            <div className="p-3 bg-[#161b22] border-b border-[#30363d] flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                                <span className="font-bold text-white text-xs">CSV (Pennylane) non liées</span>
                                <span className="text-[10px] px-1.5 py-0.2 rounded bg-emerald-950 text-emerald-300 border border-emerald-500/30 font-mono font-bold">
                                  {unlinkedPennylanePairs.length}
                                </span>
                              </div>
                              <span className="text-xs font-mono font-bold text-emerald-300">
                                {unlinkedPennylaneTotalTTC.toFixed(2)} € TTC
                              </span>
                            </div>
                            <div className="p-3 space-y-2.5 max-h-[500px] overflow-y-auto">
                              {unlinkedPennylanePairs.map(pair => (
                                <div key={pair.id}>
                                  {pair.pennylaneInvoice && renderPennylaneInvoiceCard(pair.pennylaneInvoice, pair.id, true)}
                                </div>
                              ))}
                            </div>
                          </div>

                          {/* RIGHT: GIP */}
                          <div className="flex flex-col rounded-2xl border border-[#30363d] bg-[#0d1117] overflow-hidden shadow-xl">
                            <div className="p-3 bg-[#161b22] border-b border-[#30363d] flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <FileText className="w-3.5 h-3.5 text-blue-400" />
                                <span className="font-bold text-white text-xs">GIP non liées</span>
                                <span className="text-[10px] px-1.5 py-0.2 rounded bg-blue-950 text-blue-300 border border-blue-500/30 font-mono font-bold">
                                  {unlinkedGipPairs.length}
                                </span>
                              </div>
                              <span className="text-xs font-mono font-bold text-blue-300">
                                {unlinkedGipTotalTTC.toFixed(2)} € TTC
                              </span>
                            </div>
                            <div className="p-3 space-y-2.5 max-h-[500px] overflow-y-auto">
                              {unlinkedGipPairs.map(pair => (
                                <div key={pair.id}>
                                  {pair.gipInvoice && renderGipInvoiceCard(pair.gipInvoice, true)}
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  /* SPECIFIC MATCH TAB (perfect / partial / erroneous) */
                  <div className="space-y-3">
                    {filteredPairs.map(pair => renderMatchedPairCard(pair))}
                  </div>
                )
              ) : (
                /* COMPARISON TABLE */
                <div className="border border-[#30363d] rounded-xl overflow-hidden shadow-xl bg-[#0d1117]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#161b22] border-b border-[#30363d] text-[#8b949e] font-semibold">
                      <th className="py-3 px-4 w-[38%]">
                        <div className="flex items-center gap-2 text-emerald-400">
                          <FileSpreadsheet className="w-4 h-4" />
                          <span>Export Pennylane (Excel)</span>
                        </div>
                      </th>
                      <th className="py-3 px-3 w-[24%] text-center">
                        <span>Statut de Liaison</span>
                      </th>
                      <th className="py-3 px-4 w-[38%] text-right">
                        <div className="flex items-center justify-end gap-2 text-blue-400">
                          <FileText className="w-4 h-4" />
                          <span>Facture / Échéance GIP</span>
                        </div>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#30363d]/60 font-sans">
                    {filteredPairs.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="py-12 text-center text-[#8b949e]">
                          <Filter className="w-8 h-8 mx-auto mb-2 opacity-40" />
                          <p className="font-semibold text-white">Aucun enregistrement ne correspond aux filtres.</p>
                          {unlinkedCancelledCount > 0 && hideUnlinkedCancelled && (activeTab === "all" || activeTab === "unlinked") ? (
                            <div className="mt-3 flex flex-col items-center">
                              <p className="text-xs text-amber-300/80 mb-2">
                                {unlinkedCancelledCount} facture(s) annulée(s) non liée(s) sont actuellement masquée(s).
                              </p>
                              <button
                                type="button"
                                onClick={() => setHideUnlinkedCancelled(false)}
                                className="px-3.5 py-1.5 bg-[#21262d] hover:bg-[#30363d] text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer border border-[#30363d] transition-all"
                              >
                                <Eye className="w-3.5 h-3.5 text-amber-400" />
                                <span>Afficher les factures annulées ({unlinkedCancelledCount})</span>
                              </button>
                            </div>
                          ) : (
                            <p className="text-[11px] mt-0.5">Essayez de changer d'onglet ou d'ajuster votre recherche.</p>
                          )}
                        </td>
                      </tr>
                    ) : (
                      filteredPairs.map(pair => {
                        const badge = getBadgeStyle(pair.level);
                        const isExpanded = expandedRowId === pair.id;
                        const hasLines = Boolean(pair.pennylaneInvoice?.lignes && pair.pennylaneInvoice.lignes.length > 0);

                        return (
                          <React.Fragment key={pair.id}>
                            <tr className={`hover:bg-[#161b22]/60 transition-colors ${
                              pair.level === "erroneous" ? "bg-amber-950/5" : (pair.level === "unlinked" ? "bg-rose-950/5" : "")
                            }`}>
                              
                              {/* PENNYLANE INVOICE (LEFT) */}
                              <td className="py-3.5 px-4 align-top">
                                {pair.splitType === "pennylane_split" && pair.groupedPennylaneInvoices ? (
                                  <div className="space-y-2">
                                    <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-purple-950/40 border border-purple-500/40 text-purple-200">
                                      <div className="flex items-center gap-1.5 text-xs font-bold">
                                        <Layers className="w-3.5 h-3.5 text-purple-400" />
                                        <span>{pair.groupedPennylaneInvoices.length} factures groupées</span>
                                      </div>
                                      <span className="font-mono font-bold text-xs text-purple-300">
                                        Total : {pair.groupedPennylaneInvoices.reduce((s, inv) => s + inv.totalTTC, 0).toFixed(2)} € TTC
                                      </span>
                                    </div>

                                    <div className="space-y-1.5">
                                      {pair.groupedPennylaneInvoices.map((inv, idx) => (
                                        <div key={inv.identifiantFacture || idx} className="p-2.5 rounded-xl bg-[#161b22] border border-[#30363d] space-y-1 hover:border-purple-500/50 transition-colors">
                                          <div className="flex items-center justify-between">
                                            <span className="font-bold text-white text-xs">{inv.tiers}</span>
                                            <span className="text-xs font-black font-mono text-emerald-300">{inv.totalTTC.toFixed(2)} € TTC</span>
                                          </div>
                                          <div className="flex items-center gap-2.5 text-[11px] text-[#8b949e]">
                                            <span className="font-mono font-bold text-emerald-400">{inv.numeroFacture || "Sans N°"}</span>
                                            <span className="flex items-center gap-1 font-mono">
                                              <Calendar className="w-3 h-3 text-[#8b949e]" />
                                              {inv.dateRaw || inv.date}
                                            </span>
                                            <span className="px-1.5 py-0.2 rounded text-[10px] bg-[#21262d] text-gray-300 border border-[#30363d]">{inv.statut}</span>
                                            <span className="text-[10px] font-mono text-[#8b949e]">({inv.totalHT.toFixed(2)} € HT)</span>
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                ) : pair.pennylaneInvoice ? (
                                  <div className="space-y-1">
                                    <div className="flex items-center gap-2">
                                      <span className="font-bold text-white text-[13px] hover:text-emerald-300 transition-colors">
                                        {pair.pennylaneInvoice.tiers}
                                      </span>
                                      {pair.pennylaneInvoice.sirenTiers && (
                                        <span className="text-[10px] text-[#8b949e] font-mono">
                                          SIREN {pair.pennylaneInvoice.sirenTiers}
                                        </span>
                                      )}
                                    </div>

                                    <div className="flex items-center gap-3 text-[11px] text-[#8b949e]">
                                      <span className="font-mono font-bold text-emerald-400">
                                        {pair.pennylaneInvoice.numeroFacture || "Sans N° (ID: " + pair.pennylaneInvoice.identifiantFacture.slice(0, 8) + ")"}
                                      </span>
                                      <span className="flex items-center gap-1 font-mono">
                                        <Calendar className="w-3 h-3 text-[#8b949e]" />
                                        {pair.pennylaneInvoice.dateRaw || pair.pennylaneInvoice.date}
                                      </span>
                                      <span className={`px-1.5 py-0.5 rounded text-[10px] border ${
                                        isCancelledStatut(pair.pennylaneInvoice.statut)
                                          ? "bg-rose-950/60 text-rose-300 border-rose-500/40 font-semibold"
                                          : "bg-[#21262d] text-gray-300 border-[#30363d]"
                                      }`}>
                                        {pair.pennylaneInvoice.statut}
                                      </span>
                                    </div>

                                    <div className="flex items-center gap-2 pt-0.5">
                                      <span className="text-sm font-black font-mono text-emerald-300">
                                        {pair.pennylaneInvoice.totalTTC.toFixed(2)} € TTC
                                      </span>
                                      <span className="text-[11px] font-mono text-[#8b949e]">
                                        ({pair.pennylaneInvoice.totalHT.toFixed(2)} € HT)
                                      </span>

                                      {hasLines && (
                                        <button
                                          type="button"
                                          onClick={() => setExpandedRowId(isExpanded ? null : pair.id)}
                                          className="ml-2 text-[10px] text-blue-400 hover:text-blue-300 flex items-center gap-0.5 cursor-pointer hover:underline"
                                        >
                                          <span>{pair.pennylaneInvoice.lignes.length} article(s)</span>
                                          {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                ) : (
                                  <div className="p-2.5 rounded-lg bg-rose-950/20 border border-rose-900/40 text-rose-300 text-xs">
                                    <span className="font-bold block">Aucune facture Pennylane correspondante</span>
                                    <span className="text-[11px] text-rose-400/80">
                                      Cette pièce est enregistrée dans GIP mais n'apparaît pas dans l'export Excel.
                                    </span>
                                  </div>
                                )}
                              </td>

                              {/* MATCH STATUS / DISCREPANCIES (CENTER) */}
                              <td className="py-3.5 px-3 align-top text-center">
                                <div className="flex flex-col items-center gap-1.5">
                                  {pair.splitType ? (
                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-purple-950 text-purple-200 border border-purple-500/60 shadow-sm">
                                      <Layers className="w-3.5 h-3.5 text-purple-400" />
                                      <span>
                                        {pair.splitType === "pennylane_split"
                                          ? `Facturation divisée (${pair.groupedPennylaneInvoices?.length || 2} en 1)`
                                          : `Échéances multiples (1 en ${pair.groupedGipInvoices?.length || 2})`}
                                      </span>
                                    </span>
                                  ) : (
                                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border ${badge.bg}`}>
                                      {badge.icon}
                                      <span>{badge.label}</span>
                                    </span>
                                  )}

                                  {/* Price / Date diff indicators */}
                                  {pair.level !== "unlinked" && (
                                    <div className="space-y-0.5">
                                      {pair.splitType ? (
                                        Math.abs(pair.priceDiffTTC) < 0.05 ? (
                                          <span className="text-[10px] font-mono font-bold text-emerald-400 block">
                                            Montant cumulé exact (0,00 €)
                                          </span>
                                        ) : (
                                          <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-700/60 block">
                                            Écart cumulé : {pair.priceDiffTTC > 0 ? "+" : ""}{pair.priceDiffTTC.toFixed(2)} € TTC
                                          </span>
                                        )
                                      ) : Math.abs(pair.priceDiffTTC) > 0.05 ? (
                                        <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-700/60 block">
                                          Écart : {pair.priceDiffTTC > 0 ? "+" : ""}{pair.priceDiffTTC.toFixed(2)} € TTC
                                        </span>
                                      ) : (
                                        <span className="text-[10px] text-emerald-400/90 font-mono block">
                                          Montant exact
                                        </span>
                                      )}

                                      {pair.dateDiffDays > 1 ? (
                                        <span className="text-[10px] font-mono text-cyan-300 block">
                                          {pair.dateDiffDays}j d'intervalle
                                        </span>
                                      ) : (
                                        <span className="text-[10px] text-emerald-400/90 font-mono block">
                                          Même date
                                        </span>
                                      )}
                                    </div>
                                  )}

                                  {/* Discrepancies details */}
                                  {pair.discrepancies.length > 0 && pair.level !== "perfect" && (
                                    <div className="text-[10px] text-amber-300/90 max-w-[220px] leading-tight text-center">
                                      {pair.discrepancies.join(" • ")}
                                    </div>
                                  )}
                                </div>
                              </td>

                              {/* GIP INVOICE (RIGHT) */}
                              <td className="py-3.5 px-4 align-top text-right">
                                {pair.splitType === "gip_split" && pair.groupedGipInvoices ? (
                                  <div className="space-y-2">
                                    <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-purple-950/40 border border-purple-500/40 text-purple-200">
                                      <span className="font-mono font-bold text-xs text-purple-300">
                                        Total : {pair.groupedGipInvoices.reduce((s, inv) => s + inv.montantTTC, 0).toFixed(2)} € TTC
                                      </span>
                                      <div className="flex items-center gap-1.5 text-xs font-bold">
                                        <span>{pair.groupedGipInvoices.length} échéances groupées</span>
                                        <Layers className="w-3.5 h-3.5 text-purple-400" />
                                      </div>
                                    </div>

                                    <div className="space-y-1.5">
                                      {pair.groupedGipInvoices.map((inv, idx) => (
                                        <div key={inv.id || idx} className="p-2.5 rounded-xl bg-[#161b22] border border-[#30363d] space-y-1 text-right hover:border-purple-500/50 transition-colors">
                                          <div className="flex items-center justify-end gap-2">
                                            <span className="font-bold text-white text-xs">
                                              {formatClientDisplayName(inv.client)}
                                            </span>
                                            <span className="text-xs font-black font-mono text-blue-300">{inv.montantTTC.toFixed(2)} € TTC</span>
                                          </div>
                                          <div className="flex items-center justify-end gap-2.5 text-[11px] text-[#8b949e]">
                                            <span className="text-[10px] font-mono text-[#8b949e]">({inv.montantHT.toFixed(2)} € HT)</span>
                                            <span className="px-1.5 py-0.2 rounded text-[10px] bg-[#21262d] text-gray-300 border border-[#30363d]">
                                              {inv.statut === "paye" ? "Payé" : "En attente"}
                                            </span>
                                            <span className="flex items-center gap-1 font-mono">
                                              <Calendar className="w-3 h-3 text-[#8b949e]" />
                                              {inv.datePaiement ? inv.datePaiement.split("T")[0] : "—"}
                                            </span>
                                            <span className="font-mono font-bold text-blue-400">{inv.numeroFacture || "Sans N°"}</span>
                                            {onOpenIntervention && inv.interventionId && (
                                              <div className="inline-flex items-center gap-1 ml-1.5">
                                                <button
                                                  type="button"
                                                  onClick={() => onOpenIntervention(inv.interventionId, { openPaymentDrawer: true })}
                                                  className="px-1.5 py-0.5 text-[10px] font-semibold bg-emerald-950/80 hover:bg-emerald-900 text-emerald-300 border border-emerald-600/50 rounded inline-flex items-center gap-0.5 cursor-pointer transition-all shadow-sm active:scale-95"
                                                  title="Modifier la facture/échéance dans la surmodal"
                                                >
                                                  <Receipt className="w-2.5 h-2.5 text-emerald-400" />
                                                  <span>Facture</span>
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={() => onOpenIntervention(inv.interventionId, { openPaymentDrawer: false })}
                                                  className="px-1.5 py-0.5 text-[10px] font-semibold bg-blue-950/80 hover:bg-blue-900 text-blue-300 border border-blue-600/50 rounded inline-flex items-center gap-0.5 cursor-pointer transition-all shadow-sm active:scale-95"
                                                  title="Modifier l'intervention dans la surmodal"
                                                >
                                                  <Edit className="w-2.5 h-2.5 text-blue-400" />
                                                  <span>Inter.</span>
                                                </button>
                                              </div>
                                            )}
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                ) : pair.gipInvoice ? (
                                  <div className="space-y-1">
                                    <div className="flex items-center justify-end gap-2">
                                      <span className="font-bold text-white text-[13px] hover:text-blue-300 transition-colors">
                                        {formatClientDisplayName(pair.gipInvoice.client)}
                                      </span>
                                    </div>

                                    <div className="flex items-center justify-end gap-3 text-[11px] text-[#8b949e]">
                                      <span className="px-1.5 py-0.2 rounded text-[10px] bg-[#21262d] text-gray-300 border border-[#30363d]">
                                        {pair.gipInvoice.statut === "paye" ? "Payé" : "En attente"}
                                      </span>
                                      <span className="flex items-center gap-1 font-mono">
                                        <Calendar className="w-3 h-3 text-[#8b949e]" />
                                        {pair.gipInvoice.datePaiement ? pair.gipInvoice.datePaiement.split("T")[0] : "—"}
                                      </span>
                                      <span className="font-mono font-bold text-blue-400">
                                        {pair.gipInvoice.numeroFacture || "Sans N°"}
                                      </span>
                                    </div>

                                    <div className="flex items-center justify-end gap-2 pt-0.5">
                                      <span className="text-[11px] font-mono text-[#8b949e]">
                                        ({pair.gipInvoice.montantHT.toFixed(2)} € HT)
                                      </span>
                                      <span className="text-sm font-black font-mono text-blue-300">
                                        {pair.gipInvoice.montantTTC.toFixed(2)} € TTC
                                      </span>

                                      {onOpenIntervention && pair.gipInvoice.interventionId && (
                                        <div className="inline-flex items-center gap-1.5 ml-2">
                                          <button
                                            type="button"
                                            onClick={() => onOpenIntervention(pair.gipInvoice!.interventionId, { openPaymentDrawer: true })}
                                            className="px-2 py-0.5 text-[10px] font-semibold bg-emerald-950/80 hover:bg-emerald-900 text-emerald-300 border border-emerald-600/50 rounded-lg inline-flex items-center gap-1 cursor-pointer transition-all shadow-sm active:scale-95"
                                            title="Modifier la facture/échéance dans la surmodal"
                                          >
                                            <Receipt className="w-3 h-3 text-emerald-400" />
                                            <span>Facture</span>
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => onOpenIntervention(pair.gipInvoice!.interventionId, { openPaymentDrawer: false })}
                                            className="px-2 py-0.5 text-[10px] font-semibold bg-blue-950/80 hover:bg-blue-900 text-blue-300 border border-blue-600/50 rounded-lg inline-flex items-center gap-1 cursor-pointer transition-all shadow-sm active:scale-95"
                                            title="Modifier l'intervention dans la surmodal"
                                          >
                                            <Edit className="w-3 h-3 text-blue-400" />
                                            <span>Intervention</span>
                                          </button>
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                ) : (
                                  <div className="p-2.5 rounded-lg bg-rose-950/20 border border-rose-900/40 text-rose-300 text-xs text-right">
                                    <span className="font-bold block">Aucune facture GIP correspondante</span>
                                    <span className="text-[11px] text-rose-400/80">
                                      Présente dans Pennylane mais absente dans GIP (à facturer ou à créer).
                                    </span>
                                  </div>
                                )}
                              </td>
                            </tr>

                            {/* EXPANDED ARTICLES ROW */}
                            {isExpanded && pair.pennylaneInvoice && (
                              <tr className="bg-[#161b22]/90 border-b border-[#30363d]">
                                <td colSpan={3} className="p-4">
                                  <div className="space-y-2">
                                    <div className="flex items-center justify-between text-xs font-bold text-emerald-400">
                                      <span>Articles et prestations facturés dans Pennylane :</span>
                                      <span className="text-[#8b949e] font-mono text-[11px]">
                                        {pair.pennylaneInvoice.lignes.length} ligne(s)
                                      </span>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                                      {pair.pennylaneInvoice.lignes.map((line, idx) => (
                                        <div
                                          key={idx}
                                          className="p-2.5 bg-[#0d1117] border border-[#30363d] rounded-lg text-xs space-y-1"
                                        >
                                          <div className="flex items-start justify-between gap-1 font-semibold text-white">
                                            <span className="line-clamp-1">{line.libelleProduit}</span>
                                            <span className="font-mono text-emerald-400 shrink-0">
                                              {line.montantTTC.toFixed(2)} €
                                            </span>
                                          </div>
                                          {line.descriptionProduit && (
                                            <p className="text-[11px] text-[#8b949e] line-clamp-2">
                                              {line.descriptionProduit}
                                            </p>
                                          )}
                                          <div className="flex items-center justify-between text-[10px] text-[#8b949e] font-mono pt-1 border-t border-[#30363d]/50">
                                            <span>
                                              Qté : {line.quantite} {line.unite || ""}
                                            </span>
                                            <span>PU HT : {line.prixUnitaireHT.toFixed(2)} €</span>
                                            <span>TVA : {Math.round(line.tauxTVA * 100)}%</span>
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            )}

            </div>
          )}

        </div>

        {/* FOOTER */}
        <div className="px-6 py-3.5 bg-[#161b22] border-t border-[#30363d] flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs text-[#8b949e]">
            {report && (
              <>
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                <span>Fichier source : <strong className="text-white">{parseResult?.fileName}</strong></span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] text-white text-xs font-semibold rounded-xl transition-all cursor-pointer"
          >
            Fermer
          </button>
        </div>

      </div>
    </div>
  );
};
