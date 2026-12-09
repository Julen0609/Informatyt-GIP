"use client";

import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import {
  formatParisDate,
  formatParisDateTime,
  getParisTimeString,
  getParisDatePresets,
  isDateInParisRange,
  getParisDateString
} from "@/lib/dateUtils";
import {
  Briefcase, Search, Calendar, User, Users, DollarSign, FileText,
  Trash2, Edit, CheckCircle, CheckCircle2, AlertCircle, ChevronLeft, ChevronRight, X, Plus,
  Bell, Key, ShieldCheck, Clock, AlertTriangle, Send, Tag, Laptop, Lock, Info, Eye,
  Wrench, Package, ExternalLink, ArrowUp, ArrowDown, ArrowUpDown, Copy, Repeat, Printer, PrinterX,
  PackageCheck, CreditCard, Receipt, RotateCcw, Store, UserCheck, UserCog, FileSpreadsheet
} from "lucide-react";
import CustomDateRangePicker from "@/components/CustomDateRangePicker";
import { printMaterialQrLabel } from "@/lib/qrPrintUtils";
import MultiDevicePrintModal from "@/components/MultiDevicePrintModal";
import ClientInterventionPrintModal from "@/components/ClientInterventionPrintModal";
import InterventionEditor, { PartenaireLine, MagicInterventionLine, VenteAbonnementLine } from "@/components/InterventionEditor";
import TaskCircularProgress from "@/components/TaskCircularProgress";
import ClientRetraitModal from "@/components/ClientRetraitModal";
import {
  InterventionTaskItem,
  calculateTaskProgress
} from "@/lib/taskService";
import { ClientDetailsModal } from "@/components/ClientDetailsModal";
import LinkMaterialModal from "@/components/LinkMaterialModal";
import CreateMaterielModal from "@/components/CreateMaterielModal";
import { isAppleBrand } from "@/lib/netbiosUtils";
import CustomSelect from "@/components/CustomSelect";
import { matchClientWithPriority } from "@/lib/clientSearchUtils";
import { NumericInput } from "@/components/NumericInput";
import { useEntityLock } from "@/lib/useEntityLock";
import { EntityLockBadge } from "@/components/EntityLockBadge";
import LockConfirmationModal from "@/components/LockConfirmationModal";
import UnsavedChangesModal from "@/components/UnsavedChangesModal";
import { syncInterventionPayments, syncPaymentRelatedStatuses } from "@/lib/paymentService";
import PaymentChronologyModal, { PaymentChronologyItem } from "@/components/PaymentChronologyModal";
import RecurringEditCascadeModal, { CascadeScope } from "@/components/RecurringEditCascadeModal";
import RecurringDeleteCascadeModal from "@/components/RecurringDeleteCascadeModal";
import RecurringDisableModal, { RecurringDisableAction } from "@/components/RecurringDisableModal";
import CustomDatePicker from "@/components/CustomDatePicker";
import { processInterventionRecurrence } from "@/lib/recurrenceUtils";
import DuplicateInvoiceModal from "@/components/DuplicateInvoiceModal";
import { checkDuplicateInvoice, ExistingInvoiceMatch } from "@/lib/duplicateInvoiceService";
import { useHistory, HistoryShortcuts, HistoryFloatingButtons } from "@/components/UndoRedoWidget";
import { useDbHistory, dbHistoryManager } from "@/lib/history";
import InterventionHoverPopovers, { HoverPopoverState } from "@/components/InterventionHoverPopovers";
import TableSkeleton from "@/components/TableSkeleton";
import CustomCheckbox from "@/components/CustomCheckbox";
import { PennylaneReconciliationModal } from "@/components/PennylaneReconciliationModal";
import { GipInvoiceItem } from "@/lib/pennylaneReconciliationService";
import TechnicianRoleHint from "@/components/TechnicianRoleHint";

interface InterventionListFiltersSnapshot {
  filterSearch: string;
  filterClient: string;
  filterClientId: string | null;
  filterClientLabel: string | null;
  filterMaterial: string;
  filterVendeur: string;
  filterBeneficiaire: string;
  filterTechnicien: string;
  filterTrsh: "all" | "trsh" | "standard";
  filterStatus: "pending" | "completed" | "all";
  filterDateFrom: string;
  filterDateTo: string;
  filterPayment: "all" | "paid" | "unpaid";
  activeDatePreset: "rolling_year" | "last_month" | "week" | "month" | "next_month" | "year" | null;
  selectedMonth: string;
  selectedYear: number;
  selectedInterventionIds: string[];
}

interface Client {
  id: string;
  nom: string | null;
  prenom: string | null;
  societe: string | null;
  email?: string | null;
  phone?: string | null;
  siren?: string | null;
  siret?: string | null;
  note?: string | null;
  group_id?: string | null;
  catalogue_group_id?: string | null;
  pass?: string | null;
  date_anniversaire?: string | null;
  en_lien_avec?: any;
}

interface Materiel {
  id: string;
  reference: string;
  modele: string | null;
  marque: string | null;
  client_id: string | null;
  notes?: string | null;
  navigateur_utilise?: string | null;
  authenticator?: boolean;
  login_navigateur?: string | null;
  pass_navigateur?: string | null;
  sessions_materiel?: { login_session: string; pass_session: string }[] | null;
}

interface InterventionType {
  id: string;
  nom: string;
  prix_ht: number;
  is_hourly?: boolean;
  is_archived?: boolean;
}

interface Prestataire {
  id: string;
  nom: string;
  specialite?: string | null;
}

interface InterPresta {
  id: string;
  created_at: string;
  intervention_sur_site_id: string | null;
  intervention_id: string | null;
  prestataire_id: string;
  cout_prestation: number;
  prix_vente?: number | null;
  remise?: number | null;
  is_offert?: boolean | null;
  date_depot_presta: string | null;
  date_recup_presta: string | null;
  date_recup_estimee: string | null;
  date_derniere_modif: string | null;
  derniere_modif_by: string | null;
  last_seen_by_other: string | null;
  motif: string | null;
  titre_intervention?: string | null;
  session: boolean | null;
  devis: string | null;
  status: string | null;
  prestataire?: Prestataire | null;
}

const hasUnreadPrestaNotification = (presta?: InterPresta | null, currentUser = "entreprise") => {
  if (!presta || !presta.derniere_modif_by) return false;
  const isOtherAuthor = presta.derniere_modif_by.toLowerCase().trim() !== currentUser.toLowerCase().trim();
  if (!isOtherAuthor) return false;
  if (!presta.last_seen_by_other) return true;
  return new Date(presta.date_derniere_modif || 0).getTime() >= new Date(presta.last_seen_by_other).getTime();
};

const getArchivedPrestaTypeIds = (): string[] => {
  if (typeof window === "undefined") return [];
  try {
    const stored = localStorage.getItem("archived_presta_type_ids");
    return stored ? JSON.parse(stored) : [];
  } catch {
    return [];
  }
};

const addArchivedPrestaTypeId = (id: string) => {
  if (typeof window === "undefined") return;
  try {
    const list = getArchivedPrestaTypeIds();
    if (!list.includes(id)) {
      list.push(id);
      localStorage.setItem("archived_presta_type_ids", JSON.stringify(list));
    }
  } catch (err) {
    console.error("Error storing archived presta type ID:", err);
  }
};

interface Technicien {
  id: string;
  nom: string;
  prenom: string;
  is_auto_entrepreneur?: boolean | null;
  couleur?: string | null;
}

const TECH_PALETTES: { bg: string; border: string; text: string }[] = [
  { bg: "bg-blue-900/40", border: "border-blue-700/60", text: "text-blue-200" },       // Blue (ex: Christophe)
  { bg: "bg-emerald-900/40", border: "border-emerald-700/60", text: "text-emerald-200" }, // Green (ex: Diego)
  { bg: "bg-purple-900/40", border: "border-purple-700/60", text: "text-purple-200" },   // Purple
  { bg: "bg-amber-900/40", border: "border-amber-700/60", text: "text-amber-200" },     // Amber
  { bg: "bg-rose-900/40", border: "border-rose-700/60", text: "text-rose-200" },         // Rose
  { bg: "bg-cyan-900/40", border: "border-cyan-700/60", text: "text-cyan-200" },         // Cyan
  { bg: "bg-indigo-900/40", border: "border-indigo-700/60", text: "text-indigo-200" },   // Indigo
  { bg: "bg-teal-900/40", border: "border-teal-700/60", text: "text-teal-200" }          // Teal
];

function getTechBadgeStyle(tech: Technicien | undefined, techniciansList: Technicien[]) {
  if (!tech) {
    return {
      className: "bg-gray-800/40 border border-gray-700/60 text-gray-400",
      style: {}
    };
  }
  if (tech.couleur) {
    return {
      className: "border font-semibold",
      style: {
        backgroundColor: `${tech.couleur}25`,
        borderColor: `${tech.couleur}60`,
        color: tech.couleur
      }
    };
  }
  const idx = techniciansList.findIndex(t => t.id === tech.id);
  const palette = TECH_PALETTES[idx >= 0 ? idx % TECH_PALETTES.length : 0];
  return {
    className: `${palette.bg} border ${palette.border} ${palette.text}`,
    style: {}
  };
}

interface ProduitType {
  id: string;
  nom: string;
  prix_vente_ht: number;
  prix_achat_ht: number;
}

interface Intervention {
  id: string;
  created_at: string;
  date_du_bon: string | null;
  date_retour_estimee?: string | null;
  prix?: number;
  notes: string | null;
  materiel_id: string | null;
  client_id?: string | null;
  inter_type_id?: string | null;
  beneficiaire_id: string | null;
  vendeur_id: string | null;
  technicien_id: string | null;
  numero_facture?: string | null;
  is_termine?: boolean | null;
  date_effective?: string | null;
  is_trsh?: boolean | null;
  is_sans_tva?: boolean | null;
  is_urgent?: boolean | null;
  chargeur?: boolean | null;
  prediagnostic_client?: string | null;
  diagnostic_inft?: string | null;
  devis_envoye?: boolean | null;
  numero_devis?: string | null;
  signature_depot?: string | null;
  signataire_depot?: string | null;
  date_depot?: string | null;
  signature_retrait?: string | null;
  signataire_retrait?: string | null;
  date_retrait?: string | null;
  recurring_group_id?: string | null;
  recurring_rule?: string | null;
  total_ca_ht?: number;
  total_charges_ht?: number;
  total_marge_ht?: number;
  ca_prestations_ht?: number;
  ca_produits_ht?: number;
  ca_antivirus_ht?: number;
  ca_tickets_ht?: number;
  charges_materiel_ht?: number;
  charges_prestations_ht?: number;
  clients?: Client | null;
  materiels?: {
    id: string;
    reference: string;
    modele: string;
    marque: string;
    numero_serie?: string | null;
    sessions_materiel?: { login_session: string; pass_session: string }[] | null;
    clients?: Client | null;
  } | null;
  interventions_materiels?: {
    materiel_id: string;
    materiels?: {
      id: string;
      reference: string;
      modele?: string | null;
      marque?: string | null;
      emc?: string | null;
      annee?: string | null;
      taille_ecran?: string | null;
      numero_serie?: string | null;
      notes?: string | null;
      authenticator?: boolean;
      sessions_materiel?: { login_session: string; pass_session: string }[] | null;
      clients?: Client | null;
    } | null;
  }[] | null;
  interventions_types_sur_site?: InterventionType | null;
  interventions_lignes_sur_site?: {
    id: string;
    inter_type_id: string | null;
    nom_prestation: string;
    description?: string | null;
    prix_ht: number;
    quantite: number;
    duree_minutes?: number;
    is_hourly?: boolean;
    is_temp?: boolean;
    is_aligned?: boolean;
    is_offert?: boolean;
    remise?: number;
  }[];
  paiement_interventions?: {
    id: string;
    intervention_id: string;
    montant_ht?: number;
    montant_ttc: number;
    statut: string;
    date_paiement: string;
    notes?: string | null;
    numero_facture?: string | null;
    created_at?: string;
  }[] | null;
}

function InterventionsPageContent() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [interventions, setInterventions] = useState<Intervention[]>([]);

  // Toast notification state
  const [toastNotification, setToastNotification] = useState<{ message: string; type: "success" | "error" | "info" } | null>(null);

  const showToast = (message: string, type: "success" | "error" | "info" = "success") => {
    setToastNotification({ message, type });
    setTimeout(() => setToastNotification(null), 4000);
  };

  // Data for editing dropdowns
  const [clients, setClients] = useState<Client[]>([]);
  const [materiels, setMateriels] = useState<Materiel[]>([]);
  const [interTypes, setInterTypes] = useState<InterventionType[]>([]);
  const [technicians, setTechnicians] = useState<Technicien[]>([]);
  const [prestataires, setPrestataires] = useState<Prestataire[]>([]);
  const [interPrestaList, setInterPrestaList] = useState<InterPresta[]>([]);
  const [produitsTypes, setProduitsTypes] = useState<ProduitType[]>([]);
  const [activeEditPtDropdownIdx, setActiveEditPtDropdownIdx] = useState<number | null>(null);
  const [currentUser] = useState("entreprise");

  // Subcontracting Modal State
  const [isSubcontractModalOpen, setIsSubcontractModalOpen] = useState(false);
  const [secretUnlocked, setSecretUnlocked] = useState(false);
  const [justDuplicatedId, setJustDuplicatedId] = useState<string | null>(null);

  // Cascade Modals for Recurring Interventions
  const [allInterventionTasks, setAllInterventionTasks] = useState<InterventionTaskItem[]>([]);
  const [retraitModalData, setRetraitModalData] = useState<{
    id: string;
    clientName?: string;
    totalTtc?: number;
    dateRetrait?: string | null;
  } | null>(null);

  // Duplicate Invoice Warning State (INT090)
  const [duplicateInvoiceWarning, setDuplicateInvoiceWarning] = useState<{
    isOpen: boolean;
    match: ExistingInvoiceMatch | null;
    pendingSaveAction: (() => Promise<void>) | null;
  }>({
    isOpen: false,
    match: null,
    pendingSaveAction: null
  });

  const [cascadeEditModal, setCascadeEditModal] = useState<{
    isOpen: boolean;
    pendingData: any;
    targetInter: Intervention | null;
  }>({
    isOpen: false,
    pendingData: null,
    targetInter: null
  });

  const [cascadeDeleteModal, setCascadeDeleteModal] = useState<{
    isOpen: boolean;
    targetInter: Intervention | null;
  }>({
    isOpen: false,
    targetInter: null
  });

  const [recurringDisableModal, setRecurringDisableModal] = useState<{
    isOpen: boolean;
    pendingData: any;
    targetInter: Intervention | null;
  }>({
    isOpen: false,
    pendingData: null,
    targetInter: null
  });

  const [selectedSubcontractInter, setSelectedSubcontractInter] = useState<Intervention | null>(null);
  const [subcontractForm, setSubcontractForm] = useState({
    id: "",
    intervention_sur_site_id: "",
    prestataire_id: "",
    titre_intervention: "",
    cout_prestation: 0,
    devis: "",
    motif: "",
    status: "En attente",
    date_recup_estimee: "",
    session: false,
    date_depot_presta: "",
    date_recup_presta: ""
  });


  // Helper to load cached filter state
  const getSavedFilters = () => {
    if (typeof window === "undefined") return {};
    try {
      const saved = sessionStorage.getItem("gip_interventions_filters");
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  };

  const initialFilters = useMemo(() => getSavedFilters(), []);

  // Filter States with session persistence
  const [filterSearch, setFilterSearch] = useState<string>(() => initialFilters.filterSearch || initialFilters.filterClient || initialFilters.filterMaterial || "");
  const [searchInput, setSearchInput] = useState<string>(() => initialFilters.filterSearch || initialFilters.filterClient || initialFilters.filterMaterial || "");
  const [totalCount, setTotalCount] = useState<number>(0);
  const [filterClient, setFilterClient] = useState<string>(() => initialFilters.filterClient || "");
  const [filterClientId, setFilterClientId] = useState<string | null>(() => initialFilters.filterClientId || null);
  const [filterClientLabel, setFilterClientLabel] = useState<string | null>(() => initialFilters.filterClientLabel || null);
  const [filterMaterial, setFilterMaterial] = useState<string>(() => initialFilters.filterMaterial || "");
  const [filterVendeur, setFilterVendeur] = useState<string>(() => initialFilters.filterVendeur || "");
  const [filterBeneficiaire, setFilterBeneficiaire] = useState<string>(() => initialFilters.filterBeneficiaire || "");
  const [filterTechnicien, setFilterTechnicien] = useState<string>(() => initialFilters.filterTechnicien || "");
  const [filterTrsh, setFilterTrsh] = useState<"all" | "trsh" | "standard">(() => initialFilters.filterTrsh || "all");
  const defaultParisPresets = getParisDatePresets();
  const [filterStatus, setFilterStatus] = useState<"pending" | "completed" | "all">(() => initialFilters.filterStatus || "pending");
  const [filterDateFrom, setFilterDateFrom] = useState<string>(() => initialFilters.filterDateFrom !== undefined ? initialFilters.filterDateFrom : (defaultParisPresets.rollingYear?.from || defaultParisPresets.year.from));
  const [filterDateTo, setFilterDateTo] = useState<string>(() => initialFilters.filterDateTo !== undefined ? initialFilters.filterDateTo : (defaultParisPresets.rollingYear?.to || defaultParisPresets.year.to));
  const [filterPayment, setFilterPayment] = useState<"all" | "paid" | "unpaid">(() => initialFilters.filterPayment || "all");
  const [activeDatePreset, setActiveDatePreset] = useState<"rolling_year" | "last_month" | "week" | "month" | "next_month" | "year" | null>(() => initialFilters.activeDatePreset !== undefined ? initialFilters.activeDatePreset : "rolling_year");
  const [selectedMonth, setSelectedMonth] = useState<string>(() => initialFilters.selectedMonth ?? "");
  const [selectedYear, setSelectedYear] = useState<number>(() => initialFilters.selectedYear ?? new Date().getFullYear());
  const [showInterventionStats, setShowInterventionStats] = useState<boolean>(false);
  const [selectedInterventionIds, setSelectedInterventionIds] = useState<string[]>([]);

  const handleResetDefaultFilters = () => {
    const presets = getParisDatePresets();
    setSearchInput("");
    setFilterSearch("");
    setFilterClient("");
    setFilterClientId(null);
    setFilterClientLabel(null);
    setFilterMaterial("");
    setFilterVendeur("");
    setFilterBeneficiaire("");
    setFilterTechnicien("");
    setFilterTrsh("all");
    setFilterStatus("pending");
    setFilterPayment("all");
    setFilterDateFrom(presets.rollingYear?.from || presets.year.from);
    setFilterDateTo(presets.rollingYear?.to || presets.year.to);
    setActiveDatePreset("rolling_year");
    setSelectedMonth("");
    setSelectedYear(new Date().getFullYear());
    setCurrentPage(1);
    setSelectedInterventionIds([]);
  };

  const handleClearAllFilters = () => {
    setSearchInput("");
    setFilterSearch("");
    setFilterClient("");
    setFilterClientId(null);
    setFilterClientLabel(null);
    setFilterMaterial("");
    setFilterVendeur("");
    setFilterBeneficiaire("");
    setFilterTechnicien("");
    setFilterTrsh("all");
    setFilterStatus("all");
    setFilterPayment("all");
    setFilterDateFrom("");
    setFilterDateTo("");
    setActiveDatePreset(null);
    setSelectedMonth("");
    setCurrentPage(1);
    setSelectedInterventionIds([]);
  };

  // --- Undo/Redo (CTRL+Z / CTRL+Y) on List Filters & Selection ---
  const currentFiltersSnapshot: InterventionListFiltersSnapshot = useMemo(() => ({
    filterSearch,
    filterClient,
    filterClientId,
    filterClientLabel,
    filterMaterial,
    filterVendeur,
    filterBeneficiaire,
    filterTechnicien,
    filterTrsh,
    filterStatus,
    filterDateFrom,
    filterDateTo,
    filterPayment,
    activeDatePreset,
    selectedMonth,
    selectedYear,
    selectedInterventionIds
  }), [
    filterSearch,
    filterClient,
    filterClientId,
    filterClientLabel,
    filterMaterial,
    filterVendeur,
    filterBeneficiaire,
    filterTechnicien,
    filterTrsh,
    filterStatus,
    filterDateFrom,
    filterDateTo,
    filterPayment,
    activeDatePreset,
    selectedMonth,
    selectedYear,
    selectedInterventionIds
  ]);

  const isApplyingHistoryRef = useRef(false);
  const isInitialFilterMountRef = useRef(true);
  const prevFilterSnapshotRef = useRef<InterventionListFiltersSnapshot>(currentFiltersSnapshot);

  const applyFiltersSnapshot = useCallback((snap: InterventionListFiltersSnapshot) => {
    isApplyingHistoryRef.current = true;
    setFilterSearch(snap.filterSearch);
    setSearchInput(snap.filterSearch);
    setFilterClient(snap.filterClient);
    setFilterClientId(snap.filterClientId);
    setFilterClientLabel(snap.filterClientLabel);
    setFilterMaterial(snap.filterMaterial);
    setFilterVendeur(snap.filterVendeur);
    setFilterBeneficiaire(snap.filterBeneficiaire);
    setFilterTechnicien(snap.filterTechnicien || "");
    setFilterTrsh(snap.filterTrsh);
    setFilterStatus(snap.filterStatus);
    setFilterDateFrom(snap.filterDateFrom);
    setFilterDateTo(snap.filterDateTo);
    setFilterPayment(snap.filterPayment);
    setActiveDatePreset(snap.activeDatePreset);
    setSelectedMonth(snap.selectedMonth);
    setSelectedYear(snap.selectedYear);
    setSelectedInterventionIds(snap.selectedInterventionIds || []);
    setCurrentPage(1);
  }, []);

  const { undo: undoDb, redo: redoDb, canUndo: canUndoDb, canRedo: canRedoDb } = useDbHistory();

  const { undo: undoFilters, redo: redoFilters, canUndo: canUndoFilters, canRedo: canRedoFilters, pushState: pushFiltersState } = useHistory(
    currentFiltersSnapshot,
    applyFiltersSnapshot,
    50
  );

  const handleUndo = useCallback(() => {
    if (canUndoDb()) {
      undoDb();
      return;
    }
    if (canUndoFilters()) {
      undoFilters();
      showToast("Filtres / Sélection annulés (Ctrl+Z)", "info");
    }
  }, [canUndoDb, undoDb, canUndoFilters, undoFilters]);

  const handleRedo = useCallback(() => {
    if (canRedoDb()) {
      redoDb();
      return;
    }
    if (canRedoFilters()) {
      redoFilters();
      showToast("Filtres / Sélection rétablis (Ctrl+Y)", "info");
    }
  }, [canRedoDb, redoDb, canRedoFilters, redoFilters]);

  const canUndoAny = useCallback(() => canUndoDb() || canUndoFilters(), [canUndoDb, canUndoFilters]);
  const canRedoAny = useCallback(() => canRedoDb() || canRedoFilters(), [canRedoDb, canRedoFilters]);

  useEffect(() => {
    if (isInitialFilterMountRef.current) {
      isInitialFilterMountRef.current = false;
      prevFilterSnapshotRef.current = currentFiltersSnapshot;
      return;
    }

    if (isApplyingHistoryRef.current) {
      isApplyingHistoryRef.current = false;
      prevFilterSnapshotRef.current = currentFiltersSnapshot;
      return;
    }

    const prev = prevFilterSnapshotRef.current;
    const isTextSearchOnly =
      prev.filterClient === currentFiltersSnapshot.filterClient &&
      prev.filterClientId === currentFiltersSnapshot.filterClientId &&
      prev.filterClientLabel === currentFiltersSnapshot.filterClientLabel &&
      prev.filterMaterial === currentFiltersSnapshot.filterMaterial &&
      prev.filterVendeur === currentFiltersSnapshot.filterVendeur &&
      prev.filterBeneficiaire === currentFiltersSnapshot.filterBeneficiaire &&
      prev.filterTechnicien === currentFiltersSnapshot.filterTechnicien &&
      prev.filterTrsh === currentFiltersSnapshot.filterTrsh &&
      prev.filterStatus === currentFiltersSnapshot.filterStatus &&
      prev.filterDateFrom === currentFiltersSnapshot.filterDateFrom &&
      prev.filterDateTo === currentFiltersSnapshot.filterDateTo &&
      prev.filterPayment === currentFiltersSnapshot.filterPayment &&
      prev.activeDatePreset === currentFiltersSnapshot.activeDatePreset &&
      prev.selectedMonth === currentFiltersSnapshot.selectedMonth &&
      prev.selectedYear === currentFiltersSnapshot.selectedYear &&
      prev.selectedInterventionIds === currentFiltersSnapshot.selectedInterventionIds;

    pushFiltersState(currentFiltersSnapshot, !isTextSearchOnly);
    prevFilterSnapshotRef.current = currentFiltersSnapshot;
  }, [currentFiltersSnapshot, pushFiltersState]);

  const MONTHS_LIST = [
    { value: "0", label: "01 - Janvier" },
    { value: "1", label: "02 - Février" },
    { value: "2", label: "03 - Mars" },
    { value: "3", label: "04 - Avril" },
    { value: "4", label: "05 - Mai" },
    { value: "5", label: "06 - Juin" },
    { value: "6", label: "07 - Juillet" },
    { value: "7", label: "08 - Août" },
    { value: "8", label: "09 - Septembre" },
    { value: "9", label: "10 - Octobre" },
    { value: "10", label: "11 - Novembre" },
    { value: "11", label: "12 - Décembre" }
  ];

  const currentYearNum = new Date().getFullYear();
  const YEARS_LIST = [
    currentYearNum - 2,
    currentYearNum - 1,
    currentYearNum,
    currentYearNum + 1,
    currentYearNum + 2
  ];

  const searchParams = useSearchParams();
  useEffect(() => {
    if (!searchParams) return;
    const cId = searchParams.get("clientId");
    const cName = searchParams.get("clientName");
    if (cId) {
      setFilterClientId(cId);
      setFilterClientLabel(cName ? decodeURIComponent(cName) : "Client sélectionné");
      setCurrentPage(1);
    }
    const tabParam = searchParams.get("tab");
    if (tabParam === "paiements" || tabParam === "payments") {
      setActiveTab("paiements");
    } else if (tabParam === "interventions") {
      setActiveTab("interventions");
    }

    const dFrom = searchParams.get("dateFrom") || searchParams.get("from");
    const dTo = searchParams.get("dateTo") || searchParams.get("to");
    if (dFrom || dTo) {
      if (dFrom) setFilterDateFrom(dFrom);
      if (dTo) setFilterDateTo(dTo);
      setActiveDatePreset(null);
      setSelectedMonth("");
      setCurrentPage(1);
    }

    const benParam = searchParams.get("beneficiaireId") || searchParams.get("beneficiaire");
    if (benParam) {
      setFilterBeneficiaire(benParam);
      setCurrentPage(1);
    }

    const vendParam = searchParams.get("vendeurId") || searchParams.get("vendeur");
    if (vendParam) {
      setFilterVendeur(vendParam);
      setCurrentPage(1);
    }

    const techParam = searchParams.get("technicienId") || searchParams.get("technicien");
    if (techParam) {
      setFilterTechnicien(techParam);
      setCurrentPage(1);
    }

    const payParam = searchParams.get("payment") || searchParams.get("filterPayment");
    if (payParam && (payParam === "all" || payParam === "paid" || payParam === "unpaid")) {
      setFilterPayment(payParam as any);
      setCurrentPage(1);
    }

    const trshParam = searchParams.get("trsh") || searchParams.get("filterTrsh");
    if (trshParam && (trshParam === "all" || trshParam === "trsh" || trshParam === "standard")) {
      setFilterTrsh(trshParam as any);
      setCurrentPage(1);
    }

    const statusParam = searchParams.get("status") || searchParams.get("filterStatus");
    if (statusParam && (statusParam === "all" || statusParam === "pending" || statusParam === "completed")) {
      setFilterStatus(statusParam as any);
      setCurrentPage(1);
    }
  }, [searchParams]);

  const applyDatePreset = (preset: "rolling_year" | "last_month" | "week" | "month" | "next_month" | "year" | "clear") => {
    setCurrentPage(1);
    setSelectedMonth("");

    if (preset === "clear") {
      setFilterDateFrom("");
      setFilterDateTo("");
      setActiveDatePreset(null);
      return;
    }

    const presets = getParisDatePresets();
    if (preset === "rolling_year") {
      setFilterDateFrom(presets.rollingYear.from);
      setFilterDateTo(presets.rollingYear.to);
      setActiveDatePreset("rolling_year");
    } else if (preset === "last_month") {
      setFilterDateFrom(presets.lastMonth.from);
      setFilterDateTo(presets.lastMonth.to);
      setActiveDatePreset("last_month");
    } else if (preset === "week") {
      setFilterDateFrom(presets.week.from);
      setFilterDateTo(presets.week.to);
      setActiveDatePreset("week");
    } else if (preset === "month") {
      setFilterDateFrom(presets.month.from);
      setFilterDateTo(presets.month.to);
      setActiveDatePreset("month");
    } else if (preset === "next_month") {
      setFilterDateFrom(presets.nextMonth.from);
      setFilterDateTo(presets.nextMonth.to);
      setActiveDatePreset("next_month");
    } else if (preset === "year") {
      setFilterDateFrom(presets.year.from);
      setFilterDateTo(presets.year.to);
      setActiveDatePreset("year");
    }
  };

  const handleMonthYearChange = (mStr: string, yNum: number) => {
    setSelectedMonth(mStr);
    setSelectedYear(yNum);
    setCurrentPage(1);
    setActiveDatePreset(null);

    if (mStr === "") {
      setFilterDateFrom("");
      setFilterDateTo("");
      return;
    }

    const m = parseInt(mStr, 10);
    const startStr = `${yNum}-${String(m + 1).padStart(2, "0")}-01`;
    // Last day of month 'm' (1-indexed m + 1, day 0 gives last day of month)
    const lastDay = new Date(yNum, m + 1, 0).getDate();
    const endStr = `${yNum}-${String(m + 1).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;

    setFilterDateFrom(startStr);
    setFilterDateTo(endStr);
  };


  // 3-State Column Sorting State
  type SortField = "date" | "client_name" | "numero_facture" | "prix_ttc";
  type SortDirection = "asc" | "desc";

  interface SortConfig {

    field: SortField | null;
    direction: SortDirection | null;
  }

  const [sortConfig, setSortConfig] = useState<SortConfig>({
    field: null,
    direction: null
  });

  const handleSortClick = (field: SortField) => {
    setCurrentPage(1);
    setSortConfig((prev) => {
      if (prev.field !== field) {
        return { field, direction: "asc" };
      }
      if (prev.direction === "asc") {
        return { field, direction: "desc" };
      }
      return { field: null, direction: null };
    });
  };

  const renderSortIcon = (field: SortField) => {
    if (sortConfig.field !== field) {
      return <ArrowUpDown className="w-3.5 h-3.5 text-[#8b949e]/40 opacity-0 group-hover:opacity-100 transition-opacity ml-1 shrink-0" />;
    }
    if (sortConfig.direction === "asc") {
      return <ArrowUp className="w-3.5 h-3.5 text-blue-400 font-bold ml-1 shrink-0 animate-in fade-in zoom-in-75 duration-150" />;
    }
    if (sortConfig.direction === "desc") {
      return <ArrowDown className="w-3.5 h-3.5 text-blue-400 font-bold ml-1 shrink-0 animate-in fade-in zoom-in-75 duration-150" />;
    }
    return null;
  };

  // Pagination State
  const [currentPage, setCurrentPage] = useState<number>(() => initialFilters.currentPage || 1);
  const [pageSize, setPageSize] = useState<number>(() => initialFilters.pageSize || 100);

  // Realtime Entity Locks
  const { activeLocks, currentTechEmail } = useEntityLock({
    entities: [],
    enabled: true
  });

  // Edit Modal State
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editOpenPaymentDrawerDirectly, setEditOpenPaymentDrawerDirectly] = useState(false);
  const [editingInter, setEditingInter] = useState<Intervention | null>(null);
  const [editClient, setEditClient] = useState<any>(null);

  const editInitialPaymentInstallments = useMemo(() => {
    return (editingInter?.paiement_interventions || []).map((p: any) => ({
      id: p.id,
      date_paiement: p.date_paiement,
      montant_ttc: Number(p.montant_ttc) || Number(p.montant_ht) || 0,
      montant_ht: Number(p.montant_ht) || 0,
      methode_paiement: p.methode_paiement || undefined,
      statut: p.statut || "en_attente",
      notes: p.notes || "",
      date_reelle: p.date_reelle || undefined,
      numero_facture: p.numero_facture || "",
      compter_date_intervention: !!p.compter_date_intervention
    }));
  }, [editingInter?.id, editingInter?.paiement_interventions]);

  // Lock Warning Confirmation Modal State
  const [lockConfirmData, setLockConfirmData] = useState<{
    isOpen: boolean;
    lockedByEmail: string | null;
    entityLabel: string;
    lockCreatedAt?: string | null;
    onConfirm: () => void;
  } | null>(null);

  // Link Material Modal State
  const [linkMaterialModalData, setLinkMaterialModalData] = useState<{
    isOpen: boolean;
    interventionId: string;
    clientId: string;
    clientName: string;
  } | null>(null);

  // Page Tabs
  const [activeTab, setActiveTab] = useState<"interventions" | "paiements" | "prestatypes" | "produitstypes">(() => {
    if (typeof window !== "undefined") {
      const tabParam = new URLSearchParams(window.location.search).get("tab");
      if (tabParam === "paiements" || tabParam === "payments") return "paiements";
    }
    return initialFilters.activeTab || "interventions";
  });

  // Save filters & tab state to sessionStorage whenever any change occurs
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const stateToSave = {
        filterSearch,
        filterClient,
        filterClientId,
        filterClientLabel,
        filterMaterial,
        filterVendeur,
        filterBeneficiaire,
        filterTechnicien,
        filterTrsh,
        filterStatus,
        filterDateFrom,
        filterDateTo,
        filterPayment,
        activeDatePreset,
        selectedMonth,
        selectedYear,
        currentPage,
        pageSize,
        activeTab
      };
      sessionStorage.setItem("gip_interventions_filters", JSON.stringify(stateToSave));
    } catch (err) {
      console.error("Error saving interventions filters:", err);
    }
  }, [
    filterSearch,
    filterClient,
    filterClientId,
    filterClientLabel,
    filterMaterial,
    filterVendeur,
    filterBeneficiaire,
    filterTechnicien,
    filterTrsh,
    filterStatus,
    filterDateFrom,
    filterDateTo,
    filterPayment,
    activeDatePreset,
    selectedMonth,
    selectedYear,
    currentPage,
    pageSize,
    activeTab
  ]);

  // Produits / Matériels Types Modals State
  const [isAddProduitTypeModalOpen, setIsAddProduitTypeModalOpen] = useState(false);
  const [isEditProduitTypeModalOpen, setIsEditProduitTypeModalOpen] = useState(false);
  const [editingProduitType, setEditingProduitType] = useState<ProduitType | null>(null);
  const [produitTypeForm, setProduitTypeForm] = useState({ nom: "", prix_vente_ht: 0, prix_achat_ht: 0 });

  // Edit Intervention Lines Basket (panier)
  const [editInterLines, setEditInterLines] = useState<{
    id?: string;
    typeId: string;
    nom: string;
    prix_ht: number;
    hours: number | "";
    minutes: number | "";
    is_hourly: boolean;
    is_aligned?: boolean;
    is_offert?: boolean;
  }[]>([]);
  const [interSearchQuery, setInterSearchQuery] = useState("");
  const [showInterDropdown, setShowInterDropdown] = useState(false);

  // Edit Modal Compartment States
  const [editAssignedMaterials, setEditAssignedMaterials] = useState<any[]>([]);
  const [editAbonnementsList, setEditAbonnementsList] = useState<any[]>([]);
  const [editTicketsList, setEditTicketsList] = useState<any[]>([]);
  const [editMagicInterventionsList, setEditMagicInterventionsList] = useState<MagicInterventionLine[]>([]);

  // Client Autocomplete in Edit Modal
  const [editClientSearchQuery, setEditClientSearchQuery] = useState("");
  const [showEditClientDropdown, setShowEditClientDropdown] = useState(false);

  // Partenaire List in Edit Modal
  const [isEditPartenaireOpen, setIsEditPartenaireOpen] = useState(false);
  const [editPartenairesList, setEditPartenairesList] = useState<PartenaireLine[]>([]);

  // Produits Intervention State
  const [produitsInterventionList, setProduitsInterventionList] = useState<any[]>([]);
  const [ventesAbonnementsInterventionList, setVentesAbonnementsInterventionList] = useState<any[]>([]);
  const [allAbonnements, setAllAbonnements] = useState<any[]>([]);
  const [allMagicTickets, setAllMagicTickets] = useState<any[]>([]);
  const [allMagicInterventions, setAllMagicInterventions] = useState<any[]>([]);
  const [allPayments, setAllPayments] = useState<any[]>([]);
  const [allSessions, setAllSessions] = useState<{ materiel_id: string; login_session: string; pass_session: string }[]>([]);
  const [isEditVenteProduitOpen, setIsEditVenteProduitOpen] = useState(false);
  const [editProduitsList, setEditProduitsList] = useState<{
    id?: string;
    nom_produit: string;
    type_transaction: "vente" | "reprise";
    prix_unitaire: number;
    quantite: number;
    materiel_id?: string;
    remise: number;
    prix_achat: number;
  }[]>([]);
  const [editVentesAbonnementsList, setEditVentesAbonnementsList] = useState<VenteAbonnementLine[]>([]);
  const [isEditAlignTarifsCompany, setIsEditAlignTarifsCompany] = useState(false);
  const [editLinkProductIdx, setEditLinkProductIdx] = useState<number | null>(null);
  const [isEditFullMaterialModalOpen, setIsEditFullMaterialModalOpen] = useState(false);
  const [editFullMatForm, setEditFullMatForm] = useState({
    reference: "",
    marque: "",
    annee: "",
    taille_ecran: "",
    modele: "",
    emc: "",
    reference_apple: "",
    navigateur_utilise: "Google Chrome",
    authenticator: false,
    login_navigateur: "",
    pass_navigateur: "",
    notes: ""
  });
  const [editFullMatBrowsers, setEditFullMatBrowsers] = useState<{ navigateur: string; login: string; pass: string }[]>([
    { navigateur: "Google Chrome", login: "", pass: "" }
  ]);
  const [editFullMatSessions, setEditFullMatSessions] = useState<{ login_session: string; pass_session: string }[]>([
    { login_session: "User", pass_session: "" }
  ]);
  const [editFullMatMails, setEditFullMatMails] = useState<{ login: string; password?: string }[]>([]);
  const [isSavingEditFullMat, setIsSavingEditFullMat] = useState(false);

  // Prestation Type Editing and Confirmation
  const [editingPrestaType, setEditingPrestaType] = useState<InterventionType | null>(null);
  const [isPrestaEditModalOpen, setIsPrestaEditModalOpen] = useState(false);
  const [prestaTypeForm, setPrestaTypeForm] = useState({
    id: "",
    nom: "",
    prix_ht: 0,
    is_hourly: false
  });
  const [isPrestaConfirmOpen, setIsPrestaConfirmOpen] = useState(false);

  // Custom internal confirmation modal state
  const [deleteConfirmModal, setDeleteConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void | Promise<void>;
  }>({
    isOpen: false,
    title: "",
    message: "",
    onConfirm: () => { }
  });

  // Payment Chronology Modal state (for multiple installments)
  const [paymentChronologyModal, setPaymentChronologyModal] = useState<{
    isOpen: boolean;
    interId: string;
    clientName: string;
    numeroFacture?: string | null;
    totalTtc: number;
    installments: PaymentChronologyItem[];
  }>({
    isOpen: false,
    interId: "",
    clientName: "",
    totalTtc: 0,
    installments: []
  });

  // Dedicated payments list for Tableau des Paiements (queried on date_paiement)
  const [directPayments, setDirectPayments] = useState<any[]>([]);
  // Date shift filters : 'all' | 'diff_date' | 'diff_month'
  const [filterDateShift, setFilterDateShift] = useState<"all" | "diff_date" | "diff_month">("all");
  // Filter for interventions having date_retrait but is_termine false
  const [filterRetraitSansIsTermine, setFilterRetraitSansIsTermine] = useState<boolean>(false);
  // Basis switch for Tableau des Paiements : 'paiement' | 'intervention'
  const [paymentDateBasis, setPaymentDateBasis] = useState<"paiement" | "intervention">("paiement");
  // Pennylane Reconciliation Modal state
  const [isPennylaneModalOpen, setIsPennylaneModalOpen] = useState<boolean>(false);

  // Custom Tasks Warning Modal state (when marking completed with pending tasks)
  const [tasksWarningModal, setTasksWarningModal] = useState<{
    isOpen: boolean;
    inter: Intervention | null;
    completed: number;
    total: number;
  }>({
    isOpen: false,
    inter: null,
    completed: 0,
    total: 0
  });

  // Custom Retrait Date Choice Modal state (when marking completed)
  const [retraitChoiceModal, setRetraitChoiceModal] = useState<{
    isOpen: boolean;
    inter: Intervention | null;
    existingDate: string;
    dateDebut: string;
  }>({
    isOpen: false,
    inter: null,
    existingDate: "",
    dateDebut: ""
  });

  // Warning Modal for Intervention without assigned material
  const [noMaterialWarningModal, setNoMaterialWarningModal] = useState<{
    isOpen: boolean;
    inter: Intervention | null;
  }>({
    isOpen: false,
    inter: null
  });

  // Custom Bulk Validate Payments Modal State (INT066)
  const [bulkValidatePaymentsModal, setBulkValidatePaymentsModal] = useState<{
    isOpen: boolean;
    count: number;
    interventionIds: string[];
  }>({
    isOpen: false,
    count: 0,
    interventionIds: []
  });

  // Custom Bulk Complete Interventions Modal State (INT066)
  const [bulkCompleteModal, setBulkCompleteModal] = useState<{
    isOpen: boolean;
    count: number;
    interventionIds: string[];
    dateOption: "start_date" | "estimated_date" | "now";
  }>({
    isOpen: false,
    count: 0,
    interventionIds: [],
    dateOption: "start_date"
  });

  // Hover popovers state (0.6s for materials, 0.8s for payment & status)
  const [hoverPopover, setHoverPopover] = useState<HoverPopoverState>(null);
  const hoverTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const closeHoverTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const isInsidePopoverRef = useRef(false);

  const handleTriggerHoverPopover = (popoverData: NonNullable<HoverPopoverState>, delayMs: number) => {
    // If user is currently hovering inside an open popover, do not switch or trigger another row's popover
    if (isInsidePopoverRef.current) return;

    if (closeHoverTimeoutRef.current) clearTimeout(closeHoverTimeoutRef.current);
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    hoverTimeoutRef.current = setTimeout(() => {
      setHoverPopover(popoverData);
    }, delayMs);
  };

  const handleCancelHoverPopover = () => {
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    if (closeHoverTimeoutRef.current) clearTimeout(closeHoverTimeoutRef.current);
    closeHoverTimeoutRef.current = setTimeout(() => {
      if (!isInsidePopoverRef.current) {
        setHoverPopover(null);
      }
    }, 300);
  };

  const handleMouseEnterPopover = () => {
    isInsidePopoverRef.current = true;
    if (closeHoverTimeoutRef.current) clearTimeout(closeHoverTimeoutRef.current);
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
  };

  const handleMouseLeavePopover = () => {
    isInsidePopoverRef.current = false;
    if (closeHoverTimeoutRef.current) clearTimeout(closeHoverTimeoutRef.current);
    closeHoverTimeoutRef.current = setTimeout(() => {
      if (!isInsidePopoverRef.current) {
        setHoverPopover(null);
      }
    }, 250);
  };

  const handleToggleInstallmentFromHover = async (interId: string, installmentId: string, targetStatut: "paye" | "en_attente") => {
    setAllPayments(prev => prev.map(p => p.id === installmentId ? { ...p, statut: targetStatut } : p));
    setHoverPopover(prev => {
      if (prev && prev.type === "payment" && prev.interventionId === interId) {
        const updated = prev.installments.map(inst => inst.id === installmentId ? { ...inst, statut: targetStatut } : inst);
        const paidCount = updated.filter(i => i.statut === "paye").length;
        const isFullyPaid = updated.length > 0 && paidCount === updated.length;
        const isPartiallyPaid = paidCount > 0 && !isFullyPaid;
        return {
          ...prev,
          installments: updated,
          paidCount,
          isFullyPaid,
          isPartiallyPaid
        };
      }
      return prev;
    });

    try {
      const { error } = await supabase
        .from("paiement_interventions" as any)
        .update({ statut: targetStatut, updated_at: new Date().toISOString() })
        .eq("id", installmentId);

      if (error) throw error;
      showToast(`Échéance marquée ${targetStatut === "paye" ? "payée" : "en attente"}`, "success");
    } catch (err: any) {
      console.error("Error updating installment status:", err);
      showToast("Erreur lors de la mise à jour de l'échéance", "error");
    }
  };

  // Edit Form Fields
  const [editForm, setEditForm] = useState({
    id: "",
    date_du_bon: "",
    date_retour_estimee: "",
    prix: 0,
    notes: "",
    materiel_id: "",
    inter_type_id: "",
    beneficiaire_id: "",
    vendeur_id: "",
    technicien_id: "",
    client_id: "",
    numero_facture: "",
    hours: 1 as number | string,
    minutes: "" as number | string
  });
  const [isEditModeTrsh, setIsEditModeTrsh] = useState(false);
  const [isEditModePaye, setIsEditModePaye] = useState(false);
  const [initialInterSnapshot, setInitialInterSnapshot] = useState<string>("");
  const [isUnsavedInterModalOpen, setIsUnsavedInterModalOpen] = useState(false);

  const isInterDirty = useMemo(() => {
    if (!initialInterSnapshot || !isEditModalOpen) return false;
    const currentSnap = JSON.stringify({
      client_id: editClient?.id || editForm.client_id || "",
      notes: editForm.notes || "",
      date_du_bon: editForm.date_du_bon,
      date_retour_estimee: editForm.date_retour_estimee,
      vendeur_id: editForm.vendeur_id || "",
      beneficiaire_id: editForm.beneficiaire_id || "",
      technicien_id: editForm.technicien_id || "",
      numero_facture: editForm.numero_facture || "",
      is_trsh: isEditModeTrsh,
      assignedMaterials: editAssignedMaterials.map(m => m.id || m.reference),
      prestationsList: editInterLines.map((p: any) => ({ nom: p.nom, prix: p.prix_ht, quantite_heures: p.quantite_heures })),
      produitsList: editProduitsList.map(p => ({ nom: p.nom_produit, prix: p.prix_unitaire, q: p.quantite })),
      abonnementsList: editAbonnementsList.map(a => ({ nom: a.nom_abonnement, mois: a.duree_mois })),
      ticketsList: editTicketsList.map(t => ({ nom: t.nom, min: t.minutes })),
      partenairesList: editPartenairesList.map(p => ({ id: p.prestataire_id, cout: p.cout }))
    });
    return currentSnap !== initialInterSnapshot;
  }, [initialInterSnapshot, isEditModalOpen, editClient, editForm, isEditModeTrsh, isEditModePaye, editAssignedMaterials, editInterLines, editProduitsList, editAbonnementsList, editTicketsList, editPartenairesList]);

  const [isEditInterDirty, setIsEditInterDirty] = useState(false);
  const editInterSaveRef = useRef<(() => Promise<void>) | null>(null);

  const handleRequestCloseEditInter = () => {
    if (isEditInterDirty || isInterDirty) {
      setIsUnsavedInterModalOpen(true);
    } else {
      setIsEditModalOpen(false);
      setEditOpenPaymentDrawerDirectly(false);
    }
  };

  // Sub-modal Client (Unified ClientDetailsModal)
  const [isClientDetailsOpen, setIsClientDetailsOpen] = useState(false);
  const [selectedClientForModal, setSelectedClientForModal] = useState<Client | null>(null);

  // Sub-modal Material (Unified CreateMaterielModal)
  const [isMaterialModalOpen, setIsMaterialModalOpen] = useState(false);
  const [selectedMaterialIdForModal, setSelectedMaterialIdForModal] = useState<string | null>(null);

  // Prestation type creation modal/state
  const [isAddTypeOpen, setIsAddTypeOpen] = useState(false);
  const [newTypeForm, setNewTypeForm] = useState({
    nom: "",
    prix_ht: 0,
    is_hourly: false
  });

  // Open client sub modal
  const handleOpenClientSubModal = async (clientId: string) => {
    let client = clients.find(c => c.id === clientId);
    if (!client) {
      const { data } = await supabase.from("clients" as any).select("*, telephones_client(*)").eq("id", clientId).maybeSingle();
      if (data) client = data as any;
    }
    if (client) {
      setSelectedClientForModal(client);
      setIsClientDetailsOpen(true);
    }
  };

  // Open material sub modal
  const handleOpenMaterialSubModal = (materialId: string) => {
    setSelectedMaterialIdForModal(materialId);
    setIsMaterialModalOpen(true);
  };

  // Save new Prestation Type
  const handleSaveNewType = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTypeForm.nom || newTypeForm.prix_ht < 0) {
      showToast("Veuillez saisir des valeurs valides.", "error");
      return;
    }
    try {
      const { data, error } = await supabase
        .from("interventions_types_sur_site")
        .insert([{
          nom: newTypeForm.nom,
          prix_ht: Number(newTypeForm.prix_ht),
          is_hourly: newTypeForm.is_hourly
        }])
        .select()
        .single();

      if (error) throw error;
      showToast(`Prestation "${newTypeForm.nom}" créée avec succès !`);
      setIsAddTypeOpen(false);
      setNewTypeForm({ nom: "", prix_ht: 0, is_hourly: false });

      // Reload lists
      await loadData();

      // Select the newly created type in the edit form
      if (data) {
        setEditForm(prev => ({
          ...prev,
          inter_type_id: (data as any).id,
          prix: (data as any).prix_ht
        }));
      }
    } catch (err: any) {
      console.error(err);
      showToast(`Erreur : ${err.message}`, "error");
    }
  };

  // Delete Prestation Type (Soft delete / masquage)
  const handleDeleteInterType = async (typeId: string) => {
    const typeObj = interTypes.find(t => t.id === typeId);
    if (!typeObj) return;
    setDeleteConfirmModal({
      isOpen: true,
      title: "Masquer le type de prestation",
      message: `Êtes-vous sûr de vouloir masquer / supprimer le type de prestation "${typeObj.nom}" ?`,
      onConfirm: () => executeDeleteInterType(typeId)
    });
  };

  const executeDeleteInterType = async (typeId: string) => {
    try {
      await supabase
        .from("interventions_types_sur_site")
        .update({ is_archived: true } as any)
        .eq("id", typeId);
      addArchivedPrestaTypeId(typeId);
      showToast("Type de prestation supprimé avec succès !");
      setEditForm(prev => ({ ...prev, inter_type_id: "" }));
      await loadData();
    } catch (err: any) {
      addArchivedPrestaTypeId(typeId);
      showToast("Type de prestation supprimé avec succès !");
      setEditForm(prev => ({ ...prev, inter_type_id: "" }));
      await loadData();
    }
  };

  const [isPartnerUnlocked, setIsPartnerUnlocked] = useState(false);
  const [multiDevicePrintModalData, setMultiDevicePrintModalData] = useState<{
    isOpen: boolean;
    devices: any[];
    clientName?: string | null;
    interventionRef?: string | null;
    title?: string | null;
  } | null>(null);

  const [clientSheetPrintModalData, setClientSheetPrintModalData] = useState<{
    isOpen: boolean;
    intervention: any;
    client?: any;
    materiel?: any;
    prestations?: any[];
    produits?: any[];
    tickets?: any[];
    abonnements?: any[];
    partenaires?: any[];
  } | null>(null);

  const getInterventionDevices = useCallback((inter: any): any[] => {
    if (!inter) return [];
    if (Array.isArray(inter.interventions_materiels) && inter.interventions_materiels.length > 0) {
      const fromRel = inter.interventions_materiels.map((im: any) => im.materiels).filter(Boolean);
      if (fromRel.length > 0) return fromRel;
    }
    if (inter.materiels) return [inter.materiels];
    if (inter.materiel_id) {
      const found = materiels.find(m => m.id === inter.materiel_id);
      if (found) return [found];
    }
    return [];
  }, [materiels]);

  const lastFilterSnapshotRef = useRef<string>("");

  const fetchDirectPayments = useCallback(async () => {
    try {
      let payQ = supabase
        .from("paiement_interventions" as any)
        .select(`
          id,
          intervention_id,
          montant_ht,
          montant_ttc,
          statut,
          date_paiement,
          notes,
          compter_date_intervention,
          numero_facture,
          created_at,
          interventions_sur_site (
            id,
            client_id,
            date_effective,
            date_du_bon,
            date_retrait,
            date_retour_estimee,
            created_at,
            is_trsh,
            is_termine,
            total_ca_ht,
            vendeur_id,
            beneficiaire_id,
            technicien_id,
            clients (*),
            interventions_materiels (materiel_id, materiels (*)),
            interventions_lignes_sur_site (*)
          )
        `)
        .order("date_paiement", { ascending: false });

      if (filterDateFrom) {
        payQ = payQ.gte("date_paiement", `${filterDateFrom}T00:00:00.000Z`);
      }
      if (filterDateTo) {
        payQ = payQ.lte("date_paiement", `${filterDateTo}T23:59:59.999Z`);
      }

      const { data: payData, error: payErr } = await payQ;
      if (!payErr && payData) {
        setDirectPayments(payData as any[]);

        // Also fetch all installments of these interventions across all dates
        // to correctly calculate the total installments count (1/2, 2/2) even if another installment is in another month
        const targetInterIds = Array.from(new Set((payData as any[]).map(p => p.intervention_id).filter(Boolean)));
        if (targetInterIds.length > 0) {
          const { data: relatedPayments } = await supabase
            .from("paiement_interventions" as any)
            .select("id, intervention_id, date_paiement, montant_ttc, montant_ht, statut, notes, compter_date_intervention, numero_facture, created_at")
            .in("intervention_id", targetInterIds);

          if (relatedPayments && (relatedPayments as any[]).length > 0) {
            setAllPayments(prev => {
              const map = new Map<string, any>();
              prev.forEach(p => map.set(p.id, p));
              (relatedPayments as any[]).forEach((p: any) => map.set(p.id, p));
              return Array.from(map.values());
            });
          }
        }
      } else if (payErr) {
        console.error("fetchDirectPayments error:", payErr);
      }
    } catch (err) {
      console.error("fetchDirectPayments exception:", err);
    }
  }, [filterDateFrom, filterDateTo]);

  const loadData = useCallback(async (showSpinner: boolean = false, isPageChangeOnly: boolean = false) => {
    if (showSpinner) setLoading(true);
    try {
      const from = (currentPage - 1) * pageSize;
      const to = from + pageSize - 1;

      const fetchInters = async () => {
        let q = supabase
          .from("interventions_sur_site" as any)
          .select(`
            *,
            clients (
              *,
              telephones_client (*)
            ),
            interventions_materiels (
              materiel_id,
              materiels (
                id,
                client_id,
                reference,
                modele,
                marque,
                emc,
                annee,
                taille_ecran,
                notes,
                authenticator,
                clients (
                  *,
                  telephones_client (*)
                )
              )
            ),
            interventions_lignes_sur_site (
              id,
              inter_type_id,
              nom_prestation,
              description,
              prix_ht,
              quantite,
              duree_minutes,
              is_hourly,
              is_temp,
              is_aligned,
              is_offert,
              remise
            ),
            ${filterPayment !== "all" ? "paiement_interventions!inner" : "paiement_interventions"} (
              id,
              intervention_id,
              montant_ht,
              montant_ttc,
              statut,
              date_paiement,
              notes,
              compter_date_intervention,
              numero_facture,
              created_at
            )
          `, { count: "exact" });

        // SQL Filters
        if (filterStatus === "pending") {
          q = q.eq("is_termine", false).is("date_retrait", null);
        } else if (filterStatus === "completed") {
          q = q.or("is_termine.eq.true,date_retrait.not.is.null");
        }

        if (filterTrsh === "trsh") {
          q = q.eq("is_trsh", true);
        } else if (filterTrsh === "standard") {
          q = q.or("is_trsh.is.null,is_trsh.eq.false");
        }

        if (filterVendeur) {
          q = q.eq("vendeur_id", filterVendeur);
        }

        if (filterBeneficiaire) {
          q = q.eq("beneficiaire_id", filterBeneficiaire);
        }

        if (filterTechnicien) {
          q = q.eq("technicien_id", filterTechnicien);
        }

        if (filterClientId) {
          q = q.eq("client_id", filterClientId);
        }

        if (filterPayment === "unpaid") {
          q = q.eq("paiement_interventions.statut", "en_attente");
        } else if (filterPayment === "paid") {
          q = q.eq("paiement_interventions.statut", "paye");
        }

        if (filterDateFrom) {
          q = q.gte("date_effective", `${filterDateFrom}T00:00:00.000Z`);
        }
        if (filterDateTo) {
          q = q.lte("date_effective", `${filterDateTo}T23:59:59.999Z`);
        }

        if (filterSearch && filterSearch.trim()) {
          const s = filterSearch.trim();

          // 1. Local clients match using full priority algorithm (nom, prenom, societe, email, telephones_client, etc.)
          const localCliIds = clients
            .filter(c => matchClientWithPriority(c, s).matches)
            .map(c => c.id);

          // 2. Direct Supabase query across clients, telephones_client, and materiels
          const [matchedClis, matchedTels, matchedMats] = await Promise.all([
            supabase
              .from("clients" as any)
              .select("id")
              .or(`nom.ilike.%${s}%,prenom.ilike.%${s}%,societe.ilike.%${s}%,email.ilike.%${s}%,ville.ilike.%${s}%`)
              .limit(100),
            supabase
              .from("telephones_client" as any)
              .select("client_id")
              .ilike("numero", `%${s}%`)
              .limit(100),
            supabase
              .from("materiels" as any)
              .select("id, client_id")
              .or(`reference.ilike.%${s}%,modele.ilike.%${s}%,marque.ilike.%${s}%,numero_serie.ilike.%${s}%`)
              .limit(100)
          ]);

          const remoteCliIds = [
            ...(((matchedClis as any)?.data as any[]) || []).map((c: any) => c.id),
            ...(((matchedTels as any)?.data as any[]) || []).map((t: any) => t.client_id)
          ];
          const matIds = (((matchedMats as any)?.data as any[]) || []).map((m: any) => m.id);
          const matCliIds = (((matchedMats as any)?.data as any[]) || []).map((m: any) => m.client_id).filter(Boolean);

          const allCliIds = Array.from(new Set([
            ...localCliIds,
            ...remoteCliIds,
            ...matCliIds
          ]));

          // Récupération des interventions associées aux matériels correspondants via la table de liaison
          let matchedInterIdsFromMats: string[] = [];
          if (matIds.length > 0) {
            const { data: linkRows } = await supabase
              .from("interventions_materiels" as any)
              .select("intervention_id")
              .in("materiel_id", matIds.slice(0, 100));
            matchedInterIdsFromMats = (linkRows || []).map((r: any) => r.intervention_id).filter(Boolean);
          }

          const cleanS = s.replace(/[,()]/g, " ").trim();

          // Recherche des interventions associées aux échéances correspondantes par numéro de facture
          let matchedInterIdsFromPay: string[] = [];
          let matchedInterIdsFromLines: string[] = [];
          if (cleanS) {
            const lowerS = cleanS.toLowerCase();
            const isAntivirusKeyword = lowerS.includes("antivirus") || lowerS.includes("bdf");
            const isTicketKeyword = lowerS.includes("ticket");
            const isAboKeyword = lowerS.includes("abonnement");

            const [
              payRes,
              prestaLinesRes,
              prodLinesRes,
              venteAboLinesRes,
              aboLinesRes,
              partenaireLinesRes,
              ticketLinesRes
            ] = await Promise.all([
              supabase.from("paiement_interventions" as any).select("intervention_id").ilike("numero_facture", `%${cleanS}%`).limit(100),
              supabase.from("interventions_lignes_sur_site" as any).select("intervention_id").ilike("nom_prestation", `%${cleanS}%`).limit(100),
              supabase.from("produits_intervention" as any).select("intervention_sur_site_id").ilike("nom_produit", `%${cleanS}%`).limit(100),
              isAboKeyword
                ? supabase.from("abonnements_vente_intervention" as any).select("intervention_sur_site_id").not("intervention_sur_site_id", "is", null).limit(100)
                : supabase.from("abonnements_vente_intervention" as any).select("intervention_sur_site_id").ilike("nom_abonnement", `%${cleanS}%`).limit(100),
              isAntivirusKeyword
                ? supabase.from("abonnements" as any).select("intervention_id").not("intervention_id", "is", null).limit(100)
                : supabase.from("abonnements" as any).select("intervention_id").ilike("nom_abonnement", `%${cleanS}%`).not("intervention_id", "is", null).limit(100),
              supabase.from("inter_presta" as any).select("intervention_sur_site_id").ilike("titre_intervention", `%${cleanS}%`).limit(100),
              isTicketKeyword
                ? supabase.from("magic_tickets" as any).select("intervention_id").not("intervention_id", "is", null).limit(100)
                : Promise.resolve({ data: [] })
            ]);

            matchedInterIdsFromPay = ((payRes as any)?.data || []).map((r: any) => r.intervention_id).filter(Boolean);
            matchedInterIdsFromLines = Array.from(new Set([
              ...(((prestaLinesRes as any)?.data || []).map((r: any) => r.intervention_id)),
              ...(((prodLinesRes as any)?.data || []).map((r: any) => r.intervention_sur_site_id)),
              ...(((venteAboLinesRes as any)?.data || []).map((r: any) => r.intervention_sur_site_id)),
              ...(((aboLinesRes as any)?.data || []).map((r: any) => r.intervention_id)),
              ...(((partenaireLinesRes as any)?.data || []).map((r: any) => r.intervention_sur_site_id)),
              ...(((ticketLinesRes as any)?.data || []).map((r: any) => r.intervention_id))
            ].filter(Boolean)));
          }

          const orClauses = [
            `notes.ilike.%${cleanS}%`
          ];
          if (allCliIds.length > 0) {
            orClauses.push(`client_id.in.(${allCliIds.slice(0, 100).join(",")})`);
          }
          if (matchedInterIdsFromMats.length > 0) {
            orClauses.push(`id.in.(${matchedInterIdsFromMats.slice(0, 100).join(",")})`);
          }
          if (matchedInterIdsFromPay.length > 0) {
            orClauses.push(`id.in.(${matchedInterIdsFromPay.slice(0, 100).join(",")})`);
          }
          if (matchedInterIdsFromLines.length > 0) {
            orClauses.push(`id.in.(${matchedInterIdsFromLines.slice(0, 100).join(",")})`);
          }
          q = q.or(orClauses.join(","));
        }

        // Sorting
        if (sortConfig.field === "date" && sortConfig.direction) {
          q = q.order("date_effective", { ascending: sortConfig.direction === "asc" });
        } else if (sortConfig.field === "numero_facture" && sortConfig.direction) {
          q = q.order("date_effective", { ascending: sortConfig.direction === "asc", nullsFirst: false });
        } else {
          q = q.order("date_effective", { ascending: false, nullsFirst: false });
        }

        // Pagination range
        q = q.range(from, to);

        const { data, count, error } = await q as any;
        if (error) {
          console.error("fetchInters error:", error);
          throw error;
        }
        return { data: data || [], count: count ?? (data?.length || 0) };
      };

      const { data: intersList, count: returnedCount } = await fetchInters();
      setInterventions(intersList);
      setTotalCount(returnedCount);

      const pageInterIds = intersList.map((i: any) => i.id);
      const pageMatIds = Array.from(new Set(
        intersList.flatMap((i: any) => (i.interventions_materiels || []).map((im: any) => im.materiel_id).concat(i.materiel_id ? [i.materiel_id] : [])).filter(Boolean)
      ));

      if (isPageChangeOnly) {
        if (pageInterIds.length > 0) {
          const [produitsRes, venteAbosRes, abosRes, ticketsRes, magicRes, sessRes, tasksRes, interPrestasRes] = await Promise.all([
            supabase.from("produits_intervention" as any).select("*, materiels(reference, marque, modele)").in("intervention_sur_site_id", pageInterIds),
            supabase.from("abonnements_vente_intervention" as any).select("*").in("intervention_sur_site_id", pageInterIds),
            supabase.from("abonnements" as any).select("*, packs(id, nom, date_creation, date_end)").in("intervention_id", pageInterIds),
            supabase.from("magic_tickets" as any).select("id, client_id, intervention_id, is_trsh, minutes_achetees, prix, is_offert, is_aligned, remise, date_achat, created_at").in("intervention_id", pageInterIds),
            supabase.from("magic_interventions" as any).select("id, client_id, intervention_id, duree_minutes, est_offerte, date_inter, titre, description, tech_id, created_at").in("intervention_id", pageInterIds),
            pageMatIds.length > 0 ? supabase.from("sessions_materiel" as any).select("materiel_id, login_session, pass_session").in("materiel_id", pageMatIds) : Promise.resolve({ data: [] }),
            supabase.from("intervention_taches" as any).select("*").in("intervention_id", pageInterIds),
            supabase.from("inter_presta" as any).select("*, prestataire(*)").in("intervention_sur_site_id", pageInterIds)
          ]);
          setProduitsInterventionList((produitsRes.data as any) || []);
      setVentesAbonnementsInterventionList((venteAbosRes.data as any) || []);
          setVentesAbonnementsInterventionList((venteAbosRes.data as any) || []);
          setAllAbonnements((abosRes.data as any) || []);
          setAllMagicTickets((ticketsRes.data as any) || []);
          setAllMagicInterventions((magicRes.data as any) || []);
          setAllSessions((sessRes.data as any) || []);
          setAllInterventionTasks(((tasksRes as any)?.data as any) || []);
          setInterPrestaList((interPrestasRes.data as any) || []);
        } else {
          setProduitsInterventionList([]);
          setAllAbonnements([]);
          setAllMagicTickets([]);
          setAllMagicInterventions([]);
          setAllSessions([]);
          setAllInterventionTasks([]);
          setInterPrestaList([]);
        }

        const pageClientsMap = new Map<string, any>();
        intersList.forEach((i: any) => {
          if (i.clients) pageClientsMap.set(i.clients.id, i.clients);
          (i.interventions_materiels || []).forEach((im: any) => {
            if (im.materiels?.clients) pageClientsMap.set(im.materiels.clients.id, im.materiels.clients);
          });
        });
        setClients(Array.from(pageClientsMap.values()));

        const pageMatsMap = new Map<string, any>();
        intersList.forEach((i: any) => {
          (i.interventions_materiels || []).forEach((im: any) => {
            if (im.materiels) pageMatsMap.set(im.materiels.id, im.materiels);
          });
        });
        setMateriels(Array.from(pageMatsMap.values()));

        if (pageInterIds.length > 0 && filterPayment !== "all") {
          const { data: pagePayments } = await supabase
            .from("paiement_interventions" as any)
            .select("*")
            .in("intervention_id", pageInterIds);
          setAllPayments((pagePayments as any) || []);
        } else {
          const payData = intersList.flatMap((i: any) => i.paiement_interventions || []);
          setAllPayments(payData);
        }
        if (activeTab === "paiements" && paymentDateBasis === "paiement") {
          await fetchDirectPayments();
        }
        return;
      }

      // Full path (initial load or filter change): load dictionary tables + page related items
      const [
        techsRes,
        typsRes,
        ptRes,
        prestasRes,
        interPrestasRes,
        produitsRes,
        venteAbosRes,
        abosRes,
        ticketsRes,
        magicRes,
        sessRes,
        tasksData,
        pagePaymentsRes
      ] = await Promise.all([
        supabase.from("techniciens" as any).select("*").order("created_at", { ascending: true }),
        supabase.from("interventions_types_sur_site" as any).select("*"),
        supabase.from("produits_types" as any).select("*").order("nom", { ascending: true }),
        supabase.from("prestataire" as any).select("*"),
        pageInterIds.length > 0 ? supabase.from("inter_presta" as any).select("*, prestataire(*)").in("intervention_sur_site_id", pageInterIds) : Promise.resolve({ data: [] }),
        pageInterIds.length > 0 ? supabase.from("produits_intervention" as any).select("*, materiels(reference, marque, modele)").in("intervention_sur_site_id", pageInterIds) : Promise.resolve({ data: [] }),
        pageInterIds.length > 0 ? supabase.from("abonnements_vente_intervention" as any).select("*").in("intervention_sur_site_id", pageInterIds) : Promise.resolve({ data: [] }),
        pageInterIds.length > 0 ? supabase.from("abonnements" as any).select("*, packs(id, nom, date_creation, date_end)").in("intervention_id", pageInterIds) : Promise.resolve({ data: [] }),
        pageInterIds.length > 0 ? supabase.from("magic_tickets" as any).select("id, client_id, intervention_id, is_trsh, minutes_achetees, prix, is_offert, is_aligned, remise, date_achat, created_at").in("intervention_id", pageInterIds) : Promise.resolve({ data: [] }),
        pageInterIds.length > 0 ? supabase.from("magic_interventions" as any).select("id, client_id, intervention_id, duree_minutes, est_offerte, date_inter, titre, description, tech_id, created_at").in("intervention_id", pageInterIds) : Promise.resolve({ data: [] }),
        pageMatIds.length > 0 ? supabase.from("sessions_materiel" as any).select("materiel_id, login_session, pass_session").in("materiel_id", pageMatIds) : Promise.resolve({ data: [] }),
        pageInterIds.length > 0 ? supabase.from("intervention_taches" as any).select("*").in("intervention_id", pageInterIds) : Promise.resolve({ data: [] }),
        pageInterIds.length > 0 && filterPayment !== "all" ? supabase.from("paiement_interventions" as any).select("*").in("intervention_id", pageInterIds) : Promise.resolve({ data: null })
      ]);

      setTechnicians((techsRes.data as any) || []);

      const pageClientsMap = new Map<string, any>();
      intersList.forEach((i: any) => {
        if (i.clients) pageClientsMap.set(i.clients.id, i.clients);
        (i.interventions_materiels || []).forEach((im: any) => {
          if (im.materiels?.clients) pageClientsMap.set(im.materiels.clients.id, im.materiels.clients);
        });
      });
      setClients(Array.from(pageClientsMap.values()));

      const pageMatsMap = new Map<string, any>();
      intersList.forEach((i: any) => {
        (i.interventions_materiels || []).forEach((im: any) => {
          if (im.materiels) pageMatsMap.set(im.materiels.id, im.materiels);
        });
      });
      setMateriels(Array.from(pageMatsMap.values()));

      const archivedIds = getArchivedPrestaTypeIds();
      const processedTypes = ((typsRes.data as any) || []).map((t: any) => ({
        ...t,
        is_archived: !!t.is_archived || !!t.is_temp || archivedIds.includes(t.id)
      }));
      setInterTypes(processedTypes);

      setProduitsTypes((ptRes.data as any) || []);
      setPrestataires((prestasRes.data as any) || []);
      setInterPrestaList((interPrestasRes.data as any) || []);
      setProduitsInterventionList((produitsRes.data as any) || []);
      setVentesAbonnementsInterventionList((venteAbosRes.data as any) || []);
      setAllAbonnements((abosRes.data as any) || []);
      setAllMagicTickets((ticketsRes.data as any) || []);
      setAllMagicInterventions((magicRes.data as any) || []);
      setAllSessions((sessRes.data as any) || []);
      setAllInterventionTasks(((tasksData as any)?.data as any) || []);

      if (pagePaymentsRes && pagePaymentsRes.data) {
        setAllPayments((pagePaymentsRes.data as any) || []);
      } else {
        const payData = intersList.flatMap((i: any) => i.paiement_interventions || []);
        setAllPayments(payData);
      }

      // When activeTab === "paiements" and paymentDateBasis === "paiement", fetch direct payments
      if (activeTab === "paiements" && paymentDateBasis === "paiement") {
        await fetchDirectPayments();
      }
    } catch (err) {
      console.error("Error loading interventions:", err);
      showToast("Erreur lors du chargement des interventions", "error");
    } finally {
      if (showSpinner) setLoading(false);
    }
  }, [
    activeTab,
    paymentDateBasis,
    fetchDirectPayments,
    currentPage,
    pageSize,
    filterStatus,
    filterPayment,
    filterTrsh,
    filterVendeur,
    filterBeneficiaire,
    filterTechnicien,
    filterClientId,
    filterDateFrom,
    filterDateTo,
    filterSearch,
    sortConfig
  ]);

  useEffect(() => {
    const currentKey = JSON.stringify({
      activeTab,
      paymentDateBasis,
      filterStatus,
      filterPayment,
      filterTrsh,
      filterVendeur,
      filterBeneficiaire,
      filterTechnicien,
      filterClientId,
      filterDateFrom,
      filterDateTo,
      filterSearch,
      sortConfig
    });

    const isPageOnly = lastFilterSnapshotRef.current === currentKey && lastFilterSnapshotRef.current !== "";
    lastFilterSnapshotRef.current = currentKey;

    loadData(!isPageOnly, isPageOnly);
  }, [
    activeTab,
    paymentDateBasis,
    currentPage,
    pageSize,
    filterStatus,
    filterPayment,
    filterTrsh,
    filterVendeur,
    filterBeneficiaire,
    filterTechnicien,
    filterClientId,
    filterDateFrom,
    filterDateTo,
    filterSearch,
    sortConfig,
    loadData
  ]);

  // Reactive effect when toggling paymentDateBasis or switching to payments tab
  useEffect(() => {
    if (activeTab === "paiements" && paymentDateBasis === "paiement") {
      fetchDirectPayments();
    }
  }, [activeTab, paymentDateBasis, fetchDirectPayments]);

  useEffect(() => {
    dbHistoryManager.setToastNotifier((msg, type) =>
      showToast(msg, type === "error" ? "error" : "info")
    );
    const handleReload = () => {
      loadData();
    };
    window.addEventListener("reload-interventions", handleReload);

    const handleKeyDown = async (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !e.shiftKey) {
        const target = e.target as HTMLElement | null;
        if (target) {
          const tagName = target.tagName.toLowerCase();
          if (tagName === "input" || tagName === "textarea" || target.isContentEditable) {
            return;
          }
        }
        if (dbHistoryManager.canUndo()) {
          e.preventDefault();
          try {
            await dbHistoryManager.undo();
          } catch (err) {
            console.error("Ctrl+Z undo error:", err);
          }
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      dbHistoryManager.setToastNotifier(null);
      window.removeEventListener("reload-interventions", handleReload);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const getInterventionTaskProgress = (interId: string) => {
    const tasks = allInterventionTasks.filter(t => t.intervention_id === interId);
    return calculateTaskProgress(tasks);
  };

  // Auto-filter by clientId if ?clientId=ID is present in URL
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const clientIdParam = params.get("clientId");
    const clientNameParam = params.get("clientName");
    if (clientIdParam) {
      setFilterClientId(clientIdParam);
      if (clientNameParam) {
        setFilterClientLabel(decodeURIComponent(clientNameParam));
      } else {
        const matchingClient = clients.find(c => c.id === clientIdParam);
        setFilterClientLabel(matchingClient ? (matchingClient.societe || `${matchingClient.prenom || ""} ${matchingClient.nom || ""}`.trim()) : "Client sélectionné");
      }
    }
  }, [clients]);

  // Auto-open edit modal if ?edit=ID is present in URL
  useEffect(() => {
    if (typeof window === "undefined" || loading || interventions.length === 0 || isEditModalOpen) return;
    const params = new URLSearchParams(window.location.search);
    const editId = params.get("edit");
    if (editId) {
      const target = interventions.find(i => i.id === editId);
      if (target) {
        handleOpenEdit(target);
        window.history.replaceState({}, document.title, window.location.pathname);
      }
    }
  }, [interventions, loading, isEditModalOpen]);

  // Subcontracting Modal Handlers
  const handleOpenSubcontractModal = async (inter: Intervention) => {
    setSelectedSubcontractInter(inter);

    const existing = interPrestaList.find(p => p.intervention_sur_site_id === inter.id);

    if (existing) {
      setSubcontractForm({
        id: existing.id,
        intervention_sur_site_id: inter.id,
        prestataire_id: existing.prestataire_id || (prestataires[0]?.id || ""),
        titre_intervention: existing.titre_intervention || "",
        cout_prestation: existing.cout_prestation || 0,
        devis: existing.devis || "",
        motif: existing.motif || "",
        status: existing.status || "En attente",
        date_recup_estimee: existing.date_recup_estimee ? existing.date_recup_estimee.substring(0, 10) : "",
        session: !!existing.session,
        date_depot_presta: existing.date_depot_presta ? existing.date_depot_presta.substring(0, 10) : "",
        date_recup_presta: existing.date_recup_presta ? existing.date_recup_presta.substring(0, 10) : ""
      });

      if (hasUnreadPrestaNotification(existing, currentUser)) {
        const nowIso = new Date().toISOString();
        try {
          await supabase
            .from("inter_presta" as any)
            .update({ last_seen_by_other: nowIso } as any)
            .eq("id", existing.id);

          setInterPrestaList(prev => prev.map(p => p.id === existing.id ? { ...p, last_seen_by_other: nowIso } : p));
        } catch (err) {
          console.error("Error clearing notification badge:", err);
        }
      }
    } else {
      setSubcontractForm({
        id: "",
        intervention_sur_site_id: inter.id,
        prestataire_id: prestataires[0]?.id || "",
        titre_intervention: "",
        cout_prestation: 0,
        devis: "",
        motif: "",
        status: "En attente",
        date_recup_estimee: "",
        session: false,
        date_depot_presta: "",
        date_recup_presta: ""
      });
    }

    setIsSubcontractModalOpen(true);
  };

  const handleSaveSubcontract = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subcontractForm.prestataire_id) {
      showToast("Veuillez sélectionner un prestataire.", "error");
      return;
    }

    try {
      const nowIso = new Date().toISOString();
      const payload: any = {
        intervention_sur_site_id: subcontractForm.intervention_sur_site_id,
        prestataire_id: subcontractForm.prestataire_id,
        titre_intervention: subcontractForm.titre_intervention || null,
        motif: subcontractForm.motif || null,
        session: subcontractForm.session,
        date_depot_presta: subcontractForm.date_depot_presta ? new Date(subcontractForm.date_depot_presta).toISOString() : null,
        date_recup_presta: subcontractForm.date_recup_presta ? new Date(subcontractForm.date_recup_presta).toISOString() : null,
        date_derniere_modif: nowIso,
        derniere_modif_by: currentUser
      };

      if (subcontractForm.id) {
        payload.id = subcontractForm.id;
      } else {
        payload.status = "En attente";
      }

      const { error } = await supabase
        .from("inter_presta" as any)
        .upsert(payload as any);

      if (error) throw error;

      showToast("Sous-traitance enregistrée avec succès !");
      setIsSubcontractModalOpen(false);
      await loadData();
    } catch (err: any) {
      console.error(err);
      showToast(`Erreur sous-traitance : ${err.message}`, "error");
    }
  };

  const handleDeleteSubcontract = async (interPrestaId: string) => {
    setDeleteConfirmModal({
      isOpen: true,
      title: "Supprimer la sous-traitance",
      message: "Êtes-vous sûr de vouloir retirer cette prestation sous-traitée ?",
      onConfirm: async () => {
        try {
          const { error } = await supabase.from("inter_presta" as any).delete().eq("id", interPrestaId);
          if (error) throw error;
          showToast("Sous-traitance supprimée avec succès !");
          setIsSubcontractModalOpen(false);
          await loadData();
        } catch (err: any) {
          showToast(`Erreur : ${err.message}`, "error");
        }
      }
    });
  };

  // Autocomplete for Prestation Types in Edit Modal
  const [dbFilteredInterTypes, setDbFilteredInterTypes] = useState<InterventionType[]>([]);

  useEffect(() => {
    if (!interSearchQuery.trim()) {
      setDbFilteredInterTypes([]);
      return;
    }

    const delay = setTimeout(async () => {
      try {
        const query = interSearchQuery.trim();
        const { data, error } = await supabase
          .from("interventions_types_sur_site")
          .select("*")
          .ilike("nom", `%${query}%`)
          .limit(5);
        if (error) throw error;
        const archivedIds = getArchivedPrestaTypeIds();
        const activeData = ((data as any) || []).filter((t: any) => !t.is_archived && !archivedIds.includes(t.id));
        setDbFilteredInterTypes(activeData);
      } catch (err) {
        console.error("Error searching intervention types:", err);
      }
    }, 250);

    return () => clearTimeout(delay);
  }, [interSearchQuery]);

  // With server-side pagination & filtering, interventions is already filtered, sorted, and scoped to the current page by Supabase
  const processedInterventions = interventions;
  const paginatedInterventions = interventions;
  const totalPages = Math.ceil(totalCount / pageSize) || 1;

  // Helper for installment payment status (x sur y) derived directly from allPayments
  const getPaymentInfo = useCallback((interId: string) => {
    const payments = allPayments.filter(p => p.intervention_id === interId);
    const total = payments.length;
    if (total === 0) {
      return {
        isMultiple: false,
        paidCount: 0,
        totalCount: 1,
        isFullyPaid: false,
        isPartiallyPaid: false,
        label: "NON PAYÉ",
        shortLabel: "Non payé"
      };
    }
    const paidCount = payments.filter(p => p.statut === "paye").length;
    const isFullyPaid = paidCount === total && total > 0;
    const isMultiple = total > 1;
    if (!isMultiple) {
      return {
        isMultiple: false,
        paidCount,
        totalCount: 1,
        isFullyPaid,
        isPartiallyPaid: false,
        label: isFullyPaid ? "PAYÉ" : "NON PAYÉ",
        shortLabel: isFullyPaid ? "Payé" : "Non payé"
      };
    }
    return {
      isMultiple: true,
      paidCount,
      totalCount: total,
      isFullyPaid,
      isPartiallyPaid: paidCount > 0 && paidCount < total,
      label: `${paidCount} sur ${total} payé${paidCount > 1 ? "s" : ""}`,
      shortLabel: `${paidCount} sur ${total}`
    };
  }, [allPayments]);

  // Calculate dynamic amounts for an intervention - single source of truth (INT078)
  const getInterventionAmounts = useCallback((inter: Intervention) => {
    const isZeroTva = !!technicians.find(t => t.id === inter.beneficiaire_id)?.is_auto_entrepreneur || !!inter.is_trsh || !!inter.is_sans_tva;
    const srvTotal = (inter.interventions_lignes_sur_site && inter.interventions_lignes_sur_site.length > 0)
      ? (inter.interventions_lignes_sur_site || []).reduce((acc: number, l: any) => {
        if (l.is_offert) return acc;
        const unitPrix = (Number(l.prix_ht) || 0) - (Number(l.remise) || 0);
        return acc + unitPrix * (Number(l.quantite) || 1);
      }, 0)
      : (Number(inter.ca_prestations_ht) || 0);
    const prdTotal = produitsInterventionList.some(p => p.intervention_sur_site_id === inter.id)
      ? produitsInterventionList.filter(p => p.intervention_sur_site_id === inter.id).reduce((acc: number, p: any) => {
        if (p.is_offert) return acc;
        const unitPrix = (Number(p.prix_unitaire) || 0) - (Number(p.remise) || 0);
        const lineTotal = unitPrix * (Number(p.quantite) || 1);
        return acc + (p.type_transaction === "reprise" ? -lineTotal : lineTotal);
      }, 0)
      : (Number(inter.ca_produits_ht) || 0);
    const venteAboTotal = ventesAbonnementsInterventionList.some(av => av.intervention_sur_site_id === inter.id)
      ? ventesAbonnementsInterventionList.filter(av => av.intervention_sur_site_id === inter.id).reduce((acc: number, av: any) => {
        if (av.is_offert) return acc;
        const unitPrix = Math.max(0, (Number(av.prix_unitaire) || 0) - (Number(av.remise) || 0));
        return acc + unitPrix * (Number(av.quantite) || 1);
      }, 0)
      : (Number((inter as any).ca_vente_abonnements_ht) || 0);
    const tktTotal = allMagicTickets.some(t => t.intervention_id === inter.id)
      ? allMagicTickets.filter(t => t.intervention_id === inter.id).reduce((acc: number, t: any) => {
        if (t.is_offert) return acc;
        const basePrice = Number(t.prix) || Number(t.minutes_achetees) || 0;
        const unitPrix = basePrice - (Number(t.remise) || 0);
        return acc + unitPrix;
      }, 0)
      : (Number(inter.ca_tickets_ht) || 0);
    const aboTotal = allAbonnements.some(a => a.intervention_id === inter.id)
      ? allAbonnements.filter(a => a.intervention_id === inter.id).reduce((acc: number, a: any) => {
        if (a.is_gift) return acc;
        const basePrice = Number(a.prix_client) || 0;
        const unitPrix = basePrice - (Number(a.remise) || 0);
        return acc + unitPrix;
      }, 0)
      : (Number(inter.ca_antivirus_ht) || 0);
    const prestaTotal = interPrestaList.some(p => p.intervention_sur_site_id === inter.id)
      ? interPrestaList.filter(p => p.intervention_sur_site_id === inter.id).reduce((acc: number, p: any) => {
        if (p.is_offert) return acc;
        const basePrice = Number(p.prix_vente) || Number(p.cout_prestation) || 0;
        const unitPrix = basePrice - (Number(p.remise) || 0);
        return acc + unitPrix;
      }, 0)
      : (Number(inter.charges_prestations_ht) || 0);

    const hasServices = (inter.interventions_lignes_sur_site && inter.interventions_lignes_sur_site.length > 0) || (Number(inter.ca_prestations_ht) !== 0);
    const hasProduits = produitsInterventionList.some(p => p.intervention_sur_site_id === inter.id) || (Number(inter.ca_produits_ht) !== 0);
    const hasVentesAbos = ventesAbonnementsInterventionList.some(av => av.intervention_sur_site_id === inter.id) || (Number((inter as any).ca_vente_abonnements_ht) !== 0);
    const hasAntivirus = allAbonnements.some(a => a.intervention_id === inter.id) || (Number(inter.ca_antivirus_ht) !== 0);
    const hasTickets = allMagicTickets.some(t => t.intervention_id === inter.id) || (Number(inter.ca_tickets_ht) !== 0);
    const hasPrestas = interPrestaList.some(p => p.intervention_sur_site_id === inter.id) || (Number(inter.charges_prestations_ht) !== 0);

    const dynamicTotalHT = srvTotal + prdTotal + venteAboTotal + tktTotal + aboTotal + prestaTotal;
    const caHT = (hasServices || hasProduits || hasVentesAbos || hasAntivirus || hasTickets || hasPrestas)
      ? dynamicTotalHT
      : (inter.total_ca_ht !== undefined && inter.total_ca_ht !== null ? Number(inter.total_ca_ht) : (Number(inter.prix) || 0));
    const displayTTC = isZeroTva ? caHT : (caHT * 1.20);
    return { caHT, displayTTC, isZeroTva };
  }, [technicians, produitsInterventionList, ventesAbonnementsInterventionList, allMagicTickets, allAbonnements, interPrestaList]);

  // Dynamic totals for Interventions table based on visible processedInterventions (INT060 / INT067 / INT078)
  // Computes exact CA and payments across all period interventions (including in-progress)
  const interventionsTotals = React.useMemo(() => {
    let totalHt = 0;
    let totalTtc = 0;
    let paidHt = 0;
    let paidTtc = 0;
    let pendingHt = 0;
    let pendingTtc = 0;
    let totalCount = 0;

    for (const inter of processedInterventions) {
      totalCount++;
      const { caHT, displayTTC } = getInterventionAmounts(inter);
      totalHt += caHT;
      totalTtc += displayTTC;

      const payments = allPayments.filter(p => p.intervention_id === inter.id);
      if (payments.length > 0) {
        let interPaidHt = 0;
        let interPaidTtc = 0;
        for (const p of payments) {
          if (p.statut === "paye") {
            const pTtc = Number(p.montant_ttc ?? p.montant ?? 0);
            const pHt = Number(p.montant_ht !== undefined ? p.montant_ht : (displayTTC > 0 ? (pTtc * caHT / displayTTC) : pTtc / 1.20));
            interPaidHt += pHt;
            interPaidTtc += pTtc;
          }
        }
        const actualPaid = Math.min(caHT, interPaidHt);
        const actualPaidTtc = Math.min(displayTTC, interPaidTtc);
        paidHt += actualPaid;
        paidTtc += actualPaidTtc;
        pendingHt += Math.max(0, caHT - actualPaid);
        pendingTtc += Math.max(0, displayTTC - actualPaidTtc);
      } else {
        const pInfo = getPaymentInfo(inter.id);
        if (pInfo.isFullyPaid) {
          paidHt += caHT;
          paidTtc += displayTTC;
        } else {
          pendingHt += caHT;
          pendingTtc += displayTTC;
        }
      }
    }

    return {
      count: totalCount,
      totalHt,
      totalTtc,
      paidHt,
      paidTtc,
      pendingHt,
      pendingTtc
    };
  }, [processedInterventions, getInterventionAmounts, allPayments, getPaymentInfo]);

  // Dynamic totals for selected interventions in floating bar
  const selectedInterventionsTotals = React.useMemo(() => {
    if (selectedInterventionIds.length === 0) return { ht: 0, ttc: 0 };
    const selectedSet = new Set(selectedInterventionIds);
    let ht = 0;
    let ttc = 0;
    for (const inter of processedInterventions) {
      if (selectedSet.has(inter.id)) {
        const amt = getInterventionAmounts(inter);
        ht += amt.caHT;
        ttc += amt.displayTTC;
      }
    }
    return { ht, ttc };
  }, [selectedInterventionIds, processedInterventions, getInterventionAmounts]);

  // Floating bar slide-up / slide-down motion & snapshot management
  const [isFloatingBarMounted, setIsFloatingBarMounted] = useState<boolean>(false);
  const [lastSelectedSnapshot, setLastSelectedSnapshot] = useState<{
    count: number;
    totalHt: number;
  }>({ count: 0, totalHt: 0 });

  const hasSelectedInters = selectedInterventionIds.length > 0;

  useEffect(() => {
    if (hasSelectedInters) {
      setIsFloatingBarMounted(true);
      setLastSelectedSnapshot({
        count: selectedInterventionIds.length,
        totalHt: selectedInterventionsTotals?.ht ?? 0
      });
    } else {
      const timer = setTimeout(() => {
        setIsFloatingBarMounted(false);
      }, 290);
      return () => clearTimeout(timer);
    }
  }, [hasSelectedInters, selectedInterventionIds.length, selectedInterventionsTotals?.ht]);


  // Build full flat payments list (computed only when activeTab === "paiements" for peak performance)
  const allFlatPayments = useMemo<any[]>(() => {
    if (activeTab !== "paiements") return [];

    // MODE 1: "paiement" (treasury view: payments having date_paiement in window)
    if (paymentDateBasis === "paiement") {
      return (directPayments || []).map((p, idx) => {
        const inter = p.interventions_sur_site || {};
        const client = inter.clients || clients.find(c => c.id === inter.client_id) || null;
        const amountTtc = Number(p.montant_ttc ?? p.montant ?? 0);
        const amountHt = Number(p.montant_ht !== undefined ? p.montant_ht : (amountTtc / 1.20));
        const pDate = p.date_paiement || p.created_at || inter.date_effective || new Date().toISOString();

        // Calculate accurate rank and total across all installments for this intervention
        const siblings = allPayments.filter(sp => sp.intervention_id === inter.id);
        let rank = 1;
        let rankTotal = 1;
        if (siblings.length > 0) {
          const sorted = [...siblings].sort((a, b) => {
            const dA = new Date(a.date_paiement || a.created_at || 0).getTime();
            const dB = new Date(b.date_paiement || b.created_at || 0).getTime();
            return dA - dB;
          });
          const mIdx = sorted.findIndex(s => s.id === p.id);
          rank = mIdx >= 0 ? mIdx + 1 : 1;
          rankTotal = sorted.length;
        } else if (p.notes && /^Échéance\s+(\d+)\/(\d+)/i.test(p.notes)) {
          const match = p.notes.match(/^Échéance\s+(\d+)\/(\d+)/i);
          if (match) {
            rank = Number(match[1]) || 1;
            rankTotal = Number(match[2]) || 1;
          }
        }
        const rankLabel = rankTotal > 1 ? `${rank}/${rankTotal}` : (p.notes && /^Échéance\s+\d+\/\d+/i.test(p.notes) ? (p.notes.match(/^Échéance\s+(\d+\/\d+)/i)?.[1] || "1/1") : "1/1");

        return {
          id: p.id || `${inter.id}-${idx}`,
          isVirtual: false,
          paymentRow: p,
          intervention: {
            ...inter,
            materiels: inter.interventions_materiels?.[0]?.materiels || null
          },
          client: client,
          date: pDate,
          montant_ttc: amountTtc,
          montant_ht: amountHt,
          statut: (p.statut || "en_attente") as any,
          methode_paiement: p.methode_paiement,
          rankLabel,
          rankIndex: rank,
          rankTotal,
          notes: p.notes,
          compter_date_intervention: p.compter_date_intervention
        };
      });
    }

    // MODE 2: "intervention" (operational view: all payments belonging to interventions in window)
    const list: any[] = [];

    interventions.forEach((inter) => {
      const client = clients.find(c => c.id === (inter.client_id || inter.clients?.id || (inter.materiels as any)?.client_id || inter.materiels?.clients?.id)) || inter.clients || inter.materiels?.clients;
      const interPayments = allPayments.filter(p => p.intervention_id === inter.id);

      if (interPayments.length > 0) {
        const sorted = [...interPayments].sort((a, b) => {
          const dA = new Date(a.date_paiement || a.created_at || 0).getTime();
          const dB = new Date(b.date_paiement || b.created_at || 0).getTime();
          return dA - dB;
        });

        sorted.forEach((p, idx) => {
          const rank = idx + 1;
          const rankTotal = sorted.length;
          const rankLabel = rankTotal > 1 ? `${rank}/${rankTotal}` : "1/1";
          const amountTtc = Number(p.montant_ttc ?? p.montant ?? 0);
          const amountHt = Number(p.montant_ht !== undefined ? p.montant_ht : (amountTtc / 1.20));
          const pDate = p.date_paiement || inter.date_du_bon || inter.created_at || new Date().toISOString();

          list.push({
            id: p.id || `${inter.id}-${idx}`,
            isVirtual: false,
            paymentRow: p,
            intervention: inter,
            client: client || null,
            date: pDate,
            montant_ttc: amountTtc,
            montant_ht: amountHt,
            statut: (p.statut || "en_attente") as any,
            methode_paiement: p.methode_paiement,
            rankLabel,
            rankIndex: rank,
            rankTotal,
            notes: p.notes,
            compter_date_intervention: p.compter_date_intervention
          });
        });
      } else {
        const { displayTTC, caHT } = getInterventionAmounts(inter);
        const pDate = inter.date_du_bon || inter.created_at || new Date().toISOString();
        list.push({
          id: `virtual-${inter.id}`,
          isVirtual: true,
          intervention: inter,
          client: client || null,
          date: pDate,
          montant_ttc: displayTTC,
          montant_ht: caHT,
          statut: (inter as any).is_paye ? "paye" : "en_attente",
          methode_paiement: (inter as any).methode_paiement,
          rankLabel: "1/1",
          rankIndex: 1,
          rankTotal: 1,
          notes: "Échéance 1/1"
        });
      }
    });

    return list;
  }, [activeTab, paymentDateBasis, directPayments, interventions, allPayments, clients, getInterventionAmounts]);

  // Scoped Payments matching criteria and temporal discrepancies
  const { scopedPayments, diffDateCount, diffMonthCount, retraitSansIsTermineCount } = useMemo(() => {
    let result = [...allFlatPayments];

    // 1. Client filter
    if (filterClientId) {
      result = result.filter(p => {
        const cId = p.client?.id || p.intervention.client_id;
        return cId === filterClientId;
      });
    } else if (filterClient) {
      const q = filterClient.toLowerCase().trim();
      result = result.filter(p => {
        const clientName = `${p.client?.nom || ""} ${p.client?.prenom || ""}`.toLowerCase();
        const soc = (p.client?.societe || "").toLowerCase();
        const phone = (p.client?.phone || (p.client as any)?.telephone || "").toLowerCase();
        return clientName.includes(q) || soc.includes(q) || phone.includes(q);
      });
    }

    // 2. Invoice / Material filter
    if (filterMaterial) {
      const q = filterMaterial.toLowerCase().trim();
      result = result.filter(p => {
        const numFacture = (p.numero_facture || p.intervention?.numero_facture || "").toLowerCase();
        const refAppareil = (p.intervention?.materiels?.reference || (p.intervention as any)?.reference_materiel || "").toLowerCase();
        const notes = (p.notes || "").toLowerCase();
        return numFacture.includes(q) || refAppareil.includes(q) || notes.includes(q);
      });
    }

    // 3. Vendeur filter
    if (filterVendeur) {
      result = result.filter(p => p.intervention.vendeur_id === filterVendeur);
    }

    // 4. Beneficiaire filter
    if (filterBeneficiaire) {
      result = result.filter(p => p.intervention.beneficiaire_id === filterBeneficiaire);
    }

    // 5. TRSH filter
    if (filterTrsh === "trsh") {
      result = result.filter(p => Boolean(p.intervention.is_trsh));
    } else if (filterTrsh === "standard") {
      result = result.filter(p => !p.intervention.is_trsh);
    }

    // 5.bis Intervention Status filter (En cours / Terminées / Toutes)
    if (!filterRetraitSansIsTermine) {
      if (filterStatus === "pending") {
        result = result.filter(p => !Boolean(p.intervention?.is_termine || p.intervention?.date_retrait));
      } else if (filterStatus === "completed") {
        result = result.filter(p => Boolean(p.intervention?.is_termine || p.intervention?.date_retrait));
      }
    }

    // 6. Date range filter: depends on paymentDateBasis
    if (filterDateFrom || filterDateTo) {
      result = result.filter(p => {
        if (paymentDateBasis === "intervention") {
          const interRaw = p.intervention?.date_effective || p.intervention?.date_du_bon || p.intervention?.date_retrait || p.intervention?.created_at || "";
          return isDateInParisRange(interRaw, filterDateFrom || null, filterDateTo || null);
        } else {
          return isDateInParisRange(p.date, filterDateFrom || null, filterDateTo || null);
        }
      });
    }

    // Compute temporal discrepancy counts BEFORE applying filterDateShift and filterRetraitSansIsTermine
    let dDateCount = 0;
    let dMonthCount = 0;
    let rSansTermineCount = 0;
    result.forEach(p => {
      const payDay = p.date ? p.date.slice(0, 10) : "";
      const payMonth = p.date ? p.date.slice(0, 7) : "";
      const interRaw = p.intervention?.date_effective || p.intervention?.date_du_bon || p.intervention?.date_retrait || p.intervention?.created_at || "";
      const interDay = interRaw ? interRaw.slice(0, 10) : "";
      const interMonth = interRaw ? interRaw.slice(0, 7) : "";
      if (payDay && interDay && payDay !== interDay) dDateCount++;
      if (payMonth && interMonth && payMonth !== interMonth) dMonthCount++;
      if (Boolean(p.intervention?.date_retrait && !p.intervention?.is_termine)) rSansTermineCount++;
    });

    // 7. Apply filterDateShift
    if (filterDateShift === "diff_date") {
      result = result.filter(p => {
        const payDay = p.date ? p.date.slice(0, 10) : "";
        const interRaw = p.intervention?.date_effective || p.intervention?.date_du_bon || p.intervention?.date_retrait || p.intervention?.created_at || "";
        const interDay = interRaw ? interRaw.slice(0, 10) : "";
        return Boolean(payDay && interDay && payDay !== interDay);
      });
    } else if (filterDateShift === "diff_month") {
      result = result.filter(p => {
        const payMonth = p.date ? p.date.slice(0, 7) : "";
        const interRaw = p.intervention?.date_effective || p.intervention?.date_du_bon || p.intervention?.date_retrait || p.intervention?.created_at || "";
        const interMonth = interRaw ? interRaw.slice(0, 7) : "";
        return Boolean(payMonth && interMonth && payMonth !== interMonth);
      });
    }

    // 7.bis Apply filterRetraitSansIsTermine
    if (filterRetraitSansIsTermine) {
      result = result.filter(p => Boolean(p.intervention?.date_retrait && !p.intervention?.is_termine));
    }

    // 8. Sorting: based on paymentDateBasis as requested by user
    result.sort((a, b) => {
      if (paymentDateBasis === "intervention") {
        const dInterA = new Date(a.intervention?.date_effective || a.intervention?.date_du_bon || a.intervention?.created_at || 0).getTime();
        const dInterB = new Date(b.intervention?.date_effective || b.intervention?.date_du_bon || b.intervention?.created_at || 0).getTime();
        return dInterB - dInterA;
      } else {
        const dA = new Date(a.date || 0).getTime();
        const dB = new Date(b.date || 0).getTime();
        return dB - dA;
      }
    });

    return { scopedPayments: result, diffDateCount: dDateCount, diffMonthCount: dMonthCount, retraitSansIsTermineCount: rSansTermineCount };
  }, [allFlatPayments, filterClientId, filterClient, filterMaterial, filterVendeur, filterBeneficiaire, filterTrsh, filterStatus, filterDateFrom, filterDateTo, filterDateShift, filterRetraitSansIsTermine, paymentDateBasis]);

  // Payment Totals calculated on scoped payments
  const paymentTotals = useMemo(() => {
    let paidTtc = 0;
    let paidHt = 0;
    let pendingTtc = 0;
    let pendingHt = 0;
    let paidCount = 0;
    let pendingCount = 0;

    scopedPayments.forEach(p => {
      if (p.statut === "paye") {
        paidTtc += p.montant_ttc;
        paidHt += p.montant_ht;
        paidCount++;
      } else {
        pendingTtc += p.montant_ttc;
        pendingHt += p.montant_ht;
        pendingCount++;
      }
    });

    return {
      paidTtc,
      paidHt,
      pendingTtc,
      pendingHt,
      totalTtc: paidTtc + pendingTtc,
      totalHt: paidHt + pendingHt,
      paidCount,
      pendingCount,
      totalCount: scopedPayments.length,
      diffDateCount,
      diffMonthCount,
      retraitSansIsTermineCount
    };
  }, [scopedPayments, diffDateCount, diffMonthCount, retraitSansIsTermineCount]);

  // Filtered Payments matching the payment status filter
  const filteredPayments = useMemo(() => {
    if (filterPayment === "paid") {
      return scopedPayments.filter(p => p.statut === "paye");
    }
    if (filterPayment === "unpaid") {
      return scopedPayments.filter(p => p.statut !== "paye");
    }
    return scopedPayments;
  }, [scopedPayments, filterPayment]);

  // Format GIP invoices for Pennylane Excel reconciliation matching the exact active filters
  const gipReconciliationInvoices = useMemo<GipInvoiceItem[]>(() => {
    if (activeTab === "paiements") {
      return (filteredPayments || []).map(p => {
        const inter = p.intervention || {};
        const client = p.client || inter.clients || {};
        return {
          id: String(p.id || inter.id),
          interventionId: String(inter.id || p.id),
          numeroFacture: p.numero_facture || p.paymentRow?.numero_facture || inter.numero_facture || null,
          datePaiement: p.date || inter.date_effective || inter.date_du_bon || new Date().toISOString(),
          dateDuBon: inter.date_du_bon || inter.date_effective || null,
          montantTTC: Number(p.montant_ttc || 0),
          montantHT: Number(p.montant_ht || 0),
          statut: p.statut || "en_attente",
          notes: p.notes || null,
          client: {
            id: client.id,
            nom: client.nom || client.name || "Client Inconnu",
            prenom: client.prenom || null,
            societe: client.societe || null,
            email: client.email || null,
            phone: client.phone || client.telephone || null
          }
        };
      });
    }

    return (interventions || []).map(inter => {
      const client: any = clients.find(c => c.id === inter.client_id) || inter.clients || {};
      const { displayTTC, caHT } = getInterventionAmounts(inter);
      return {
        id: `inter-${inter.id}`,
        interventionId: String(inter.id),
        numeroFacture: inter.numero_facture || null,
        datePaiement: inter.date_du_bon || inter.date_effective || inter.created_at || new Date().toISOString(),
        dateDuBon: inter.date_du_bon || inter.date_effective || null,
        montantTTC: Number(displayTTC || 0),
        montantHT: Number(caHT || 0),
        statut: (inter as any).is_paye ? "paye" : "en_attente",
        notes: (inter as any).observation_facturation || null,
        client: {
          id: client.id,
          nom: client.nom || client.name || "Client Inconnu",
          prenom: client.prenom || null,
          societe: client.societe || null,
          email: client.email || null,
          phone: client.phone || client.telephone || null
        }
      };
    });
  }, [activeTab, filteredPayments, interventions, clients, getInterventionAmounts]);

  // Payments Pagination
  const [paymentsPage, setPaymentsPage] = useState(1);
  const totalPaymentPages = Math.ceil(filteredPayments.length / pageSize) || 1;
  const paginatedPayments = useMemo(() => {
    const start = (paymentsPage - 1) * pageSize;
    return filteredPayments.slice(start, start + pageSize);
  }, [filteredPayments, paymentsPage, pageSize]);

  // Toggle status for a payment in the Payments Table
  const handleToggleFlatPaymentStatus = async (paymentItem: any, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();

    // If multi-installment, open modal to inspect
    if (paymentItem.rankTotal > 1) {
      handleOpenPaymentChronologyForItem(paymentItem, e);
      return;
    }

    const currentIsPaid = paymentItem.statut === "paye";
    const newStatut = currentIsPaid ? "en_attente" : "paye";

    try {
      // Garde-fou : Vérifier en base s'il existe déjà un paiement pour cette intervention
      const { data: dbExistingRows } = await supabase
        .from("paiement_interventions" as any)
        .select("id")
        .eq("intervention_id", paymentItem.intervention.id);

      if (dbExistingRows && dbExistingRows.length > 0) {
        // Un ou plusieurs paiements existent déjà : on met à jour sans JAMAIS insérer de doublon
        const { error } = await supabase
          .from("paiement_interventions" as any)
          .update({ statut: newStatut, updated_at: new Date().toISOString() })
          .in("id", dbExistingRows.map((r: any) => r.id));
        if (error) throw error;
      } else {
        // Aucun paiement n'existe en base : on crée l'échéance initiale unique
        await supabase.from("paiement_interventions" as any).insert([{
          intervention_id: paymentItem.intervention.id,
          date_paiement: paymentItem.date || new Date().toISOString(),
          montant_ttc: paymentItem.montant_ttc,
          montant_ht: paymentItem.montant_ht,
          statut: newStatut,
          notes: "Échéance 1/1"
        }]);
      }

      await syncPaymentRelatedStatuses(paymentItem.intervention.id, newStatut === "paye");
      showToast(newStatut === "paye" ? "Échéance marquée comme Payée" : "Échéance marquée comme En attente", "success");
      await loadData();
    } catch (err: any) {
      console.error("Error updating payment status:", err);
      showToast(`Erreur : ${err.message}`, "error");
    }
  };

  // Open Payment Chronology Modal from Payments Table
  const handleOpenPaymentChronologyForItem = (paymentItem: any, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const inter = paymentItem.intervention;
    const client = paymentItem.client;
    const clientName = client ? (client.societe || `${client.nom?.toUpperCase() || ""} ${client.prenom || ""}`.trim()) : "Client";
    const existingPayments = allPayments.filter(p => p.intervention_id === inter.id);

    const installmentsForModal: PaymentChronologyItem[] = existingPayments.length > 0
      ? (existingPayments as PaymentChronologyItem[])
      : [{
        id: `temp_${Date.now()}`,
        intervention_id: inter.id,
        date_paiement: paymentItem.date,
        montant_ttc: paymentItem.montant_ttc,
        montant_ht: paymentItem.montant_ht,
        statut: (paymentItem.statut === "paye" ? "paye" : "en_attente") as any,
        notes: "Échéance 1/1"
      }];

    setPaymentChronologyModal({
      isOpen: true,
      interId: inter.id,
      clientName,
      numeroFacture: inter.numero_facture,
      totalTtc: paymentItem.montant_ttc,
      installments: installmentsForModal
    });
  };

  // Handle quick toggle for payment status directly in paiement_interventions
  const handleTogglePaymentStatus = async (interId: string, currentIsPaid: boolean, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    
    // 1. Fetch exact payments in DB for this intervention to guarantee zero stale data
    let dbPayments: any[] = [];
    try {
      const { data } = await supabase
        .from("paiement_interventions" as any)
        .select("*")
        .eq("intervention_id", interId)
        .order("date_paiement", { ascending: true });
      dbPayments = data || [];
    } catch (err) {
      console.warn("Could not fetch DB payments for toggle:", err);
    }

    const localExisting = allPayments.filter(p => p.intervention_id === interId);
    const effectivePayments = dbPayments.length > 0 ? dbPayments : localExisting;

    // If multiple installments, open payment chronology modal to choose/validate
    if (effectivePayments.length > 1) {
      const inter = interventions.find(i => i.id === interId);
      const client = clients.find(c => c.id === (inter?.client_id || (inter as any)?.clients?.id || (inter as any)?.materiels?.client_id || (inter as any)?.materiels?.clients?.id)) || (inter as any)?.clients || (inter as any)?.materiels?.clients;
      const clientName = client ? (client.societe || `${client.nom?.toUpperCase() || ""} ${client.prenom || ""}`.trim()) : "Client";

      setPaymentChronologyModal({
        isOpen: true,
        interId,
        clientName,
        numeroFacture: inter?.numero_facture,
        totalTtc: Number(inter?.total_ca_ht) || 0,
        installments: effectivePayments as PaymentChronologyItem[]
      });
      return;
    }

    const newStatut = currentIsPaid ? "en_attente" : "paye";

    // Optimistic local state update
    if (effectivePayments.length === 0) {
      const inter = interventions.find(i => i.id === interId);
      const newPay = {
        id: `temp_${Date.now()}`,
        intervention_id: interId,
        date_paiement: inter?.date_du_bon || new Date().toISOString(),
        montant_ttc: Number(inter?.total_ca_ht) || 0,
        montant_ht: Number(inter?.total_ca_ht) || 0,
        statut: newStatut,
        notes: "Paiement comptant"
      };
      setAllPayments(prev => [...prev, newPay]);
    } else {
      setAllPayments(prev => prev.map(p => p.intervention_id === interId ? { ...p, statut: newStatut } : p));
    }

    try {
      // Garde-fou strict : vérifier directement en base si des paiements existent
      const { data: dbCheck } = await supabase
        .from("paiement_interventions" as any)
        .select("id")
        .eq("intervention_id", interId);

      if (dbCheck && dbCheck.length > 0) {
        // Des échéances existent déjà en base : on met à jour, SANS JAMAIS insérer
        const { error } = await supabase
          .from("paiement_interventions" as any)
          .update({ statut: newStatut, updated_at: new Date().toISOString() })
          .eq("intervention_id", interId);
        if (error) throw error;
      } else {
        // Aucune échéance en base : on crée l'échéance initiale unique
        const inter = interventions.find(i => i.id === interId);
        const amounts = inter ? getInterventionAmounts(inter) : { displayTTC: 0, caHT: 0 };
        await supabase.from("paiement_interventions" as any).insert([{
          intervention_id: interId,
          date_paiement: inter?.date_du_bon || new Date().toISOString(),
          montant_ttc: amounts.displayTTC || Number(inter?.total_ca_ht) || 0,
          montant_ht: amounts.caHT || Number(inter?.total_ca_ht) || 0,
          statut: newStatut,
          notes: "Échéance 1/1"
        }]);
      }

      // Synchronize linked Antivirus (abonnements) and Tickets status based on full payment
      await syncPaymentRelatedStatuses(interId, newStatut === "paye");

      showToast(newStatut === "paye" ? "Intervention marquée comme Payée" : "Intervention marquée comme Non payée", "success");
      await loadData();
    } catch (err: any) {
      console.error("Error updating payment status:", err);
      showToast(`Erreur lors de la mise à jour du statut de paiement : ${err.message}`, "error");
      setAllPayments(prev => prev.map(p => p.intervention_id === interId ? { ...p, statut: currentIsPaid ? "paye" : "en_attente" } : p));
    }
  };

  // Handle quick toggle for Terminé status
  const handleToggleTermineStatus = async (inter: Intervention, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const isCurrentlyTermine = Boolean(inter.is_termine || inter.date_retrait);

    if (isCurrentlyTermine) {
      // Untoggle back to En cours
      const updated = {
        is_termine: false,
        date_retrait: null
      };

      setInterventions(prev => prev.map(i => i.id === inter.id ? { ...i, ...updated } : i));
      setDirectPayments(prev => prev.map(p => (p.intervention_id === inter.id || p.interventions_sur_site?.id === inter.id) ? { ...p, interventions_sur_site: { ...(p.interventions_sur_site || {}), ...updated } } : p));

      try {
        const { error } = await supabase
          .from("interventions_sur_site" as any)
          .update(updated)
          .eq("id", inter.id);
        if (error) {
          await supabase
            .from("interventions_sur_site" as any)
            .update({ date_retrait: null })
            .eq("id", inter.id);
        }
        showToast("Intervention marquée comme En cours", "success");
        await loadData();
      } catch (err: any) {
        console.error("Error untoggling status:", err);
        showToast(`Erreur : ${err.message}`, "error");
        await loadData();
      }
      return;
    }

    // Switching to Terminé
    // Step 1: Check incomplete tasks
    const tProg = getInterventionTaskProgress(inter.id);
    if (tProg.total > 0 && !tProg.isAllCompleted) {
      setTasksWarningModal({
        isOpen: true,
        inter,
        completed: tProg.completed,
        total: tProg.total
      });
      return;
    }

    // Step 2: Date check
    proceedToTermineDateCheck(inter);
  };

  const proceedToTermineDateCheck = (inter: Intervention) => {
    const existingDate = (inter.date_retrait || inter.date_retour_estimee || "").trim();
    const dateDebut = inter.date_du_bon || inter.date_effective || inter.created_at || new Date().toISOString();
    setRetraitChoiceModal({
      isOpen: true,
      inter,
      existingDate,
      dateDebut
    });
  };

  const applyTermineFinal = async (inter: Intervention, chosenDate: string) => {
    const isoDate = new Date(chosenDate).toISOString();
    const updated = {
      is_termine: true,
      date_retrait: isoDate
    };

    setInterventions(prev => prev.map(i => i.id === inter.id ? { ...i, ...updated } : i));
    setDirectPayments(prev => prev.map(p => (p.intervention_id === inter.id || p.interventions_sur_site?.id === inter.id) ? { ...p, interventions_sur_site: { ...(p.interventions_sur_site || {}), ...updated } } : p));

    try {
      const { error } = await supabase
        .from("interventions_sur_site" as any)
        .update(updated)
        .eq("id", inter.id);
      if (error) {
        await supabase
          .from("interventions_sur_site" as any)
          .update({ date_retrait: isoDate })
          .eq("id", inter.id);
      }
      showToast("Intervention marquée comme terminée !", "success");
      await loadData();
    } catch (err: any) {
      console.error("Error saving termine status:", err);
      showToast(`Erreur : ${err.message}`, "error");
      await loadData();
    }
  };

  // Handle Edit modal opening
  const proceedOpenEdit = async (inter: Intervention) => {
    let activeInter: any = inter;
    // Always fetch fresh full intervention details from Supabase to prevent missing child relations
    const { data: fullInter, error: fetchErr } = await supabase
      .from("interventions_sur_site" as any)
      .select(`
        *,
        clients (*, telephones_client (*)),
        interventions_materiels (materiel_id, materiels (*)),
        interventions_lignes_sur_site (*),
        produits_intervention (*),
        abonnements_vente_intervention (*),
        inter_presta (*, prestataire (*)),
        paiement_interventions (*)
      `)
      .eq("id", inter.id)
      .single();

    if (fetchErr) {
      console.error("Erreur lors du chargement des détails de l'intervention:", fetchErr);
      showToast(`Erreur lors du chargement de l'intervention : ${fetchErr.message}`, "error");
      return;
    }

    if (fullInter) {
      activeInter = fullInter;
    }

    setEditingInter(activeInter);
    const isBeneficiaryAE = !!technicians.find(t => t.id === activeInter.beneficiaire_id)?.is_auto_entrepreneur;
    const hasAnyAlignedLine = (activeInter.interventions_lignes_sur_site || []).some((l: any) => l.is_aligned);
    const initialAlignedGlobal = (activeInter as any).alignement_global !== undefined
      ? !!(activeInter as any).alignement_global
      : (hasAnyAlignedLine || isBeneficiaryAE);
    setIsEditAlignTarifsCompany(initialAlignedGlobal);

    const populatedLines: any[] = (activeInter.interventions_lignes_sur_site && activeInter.interventions_lignes_sur_site.length > 0)
      ? activeInter.interventions_lignes_sur_site.map((line: any) => {
        const isHourly = !!line.is_hourly;
        const priceHt = line.prix_ht || 0;
        const qty = Number(line.quantite) || (line.duree_minutes ? line.duree_minutes / 60 : 1);

        return {
          id: line.id,
          typeId: line.inter_type_id || "",
          nom: line.nom_prestation || "Prestation",
          description: line.description || "",
          prix_ht: priceHt,
          is_hourly: isHourly,
          quantite_heures: qty,
          is_aligned: !!line.is_aligned,
          is_offert: !!line.is_offert,
          remise: Number(line.remise) || 0
        };
      })
      : [];

    setEditInterLines(populatedLines);

    // Fetch Abonnements AntiVirus BDF linked specifically to this intervention
    const { data: abosData } = await supabase
      .from("abonnements" as any)
      .select("*, abonnement_status:status_id(*), packs(id, nom, date_creation, date_end)")
      .eq("intervention_id", inter.id);

    const populatedAbos: any[] = (abosData && abosData.length > 0)
      ? abosData.map((a: any) => {
        const packDateCreation = a.packs?.date_creation || a.created_at;
        const packDateEnd = a.packs?.date_end;
        let months = 12;
        if (packDateEnd) {
          const start = packDateCreation ? new Date(packDateCreation) : new Date();
          const end = new Date(packDateEnd);
          if (!isNaN(start.getTime()) && !isNaN(end.getTime())) {
            const diffTime = end.getTime() - start.getTime();
            if (diffTime > 0) {
              months = Math.max(1, Math.round(diffTime / (1000 * 60 * 60 * 24 * 30.4375)));
            }
          }
        }

        return {
          id: a.id,
          pack_id: a.pack_id,
          pack_nom: a.packs?.nom || a.nom_abonnement || "AntiVirus BDF",
          slot_index: a.slot_index || 0,
          status_id: a.status_id,
          status_libelle: a.abonnement_status?.libelle || "Abonnement",
          date_creation: packDateCreation,
          date_end: packDateEnd,
          duree_mois: months,
          nom_abonnement: a.nom_abonnement || a.packs?.nom || "AntiVirus BDF",
          prix_client: a.prix_client || 0,
          is_offert: !!a.is_gift,
          is_aligned: !!a.is_aligned,
          remise: Number(a.remise) || 0
        };
      })
      : [];

    setEditAbonnementsList(populatedAbos);

    // Fetch Magic Tickets linked specifically to this intervention
    const { data: ticketsData } = await supabase
      .from("magic_tickets" as any)
      .select("*")
      .eq("intervention_id", inter.id);

    const populatedTickets: any[] = (ticketsData && ticketsData.length > 0)
      ? ticketsData.map((t: any) => ({
        id: t.id,
        nom: `Ticket ${t.minutes_achetees || 60} min`,
        minutes: t.minutes_achetees || 60,
        prix_ht: t.prix || (t.minutes_achetees || 60),
        is_offert: !!t.is_offert,
        is_aligned: !!t.is_aligned,
        remise: Number(t.remise) || 0
      }))
      : [];

    setEditTicketsList(populatedTickets);

    // Fetch Magic Interventions linked specifically to this intervention
    const { data: magicData } = await supabase
      .from("magic_interventions" as any)
      .select("*")
      .eq("intervention_id", inter.id);

    const populatedMagic: any[] = (magicData && magicData.length > 0)
      ? magicData.map((m: any) => ({
        id: m.id,
        titre: m.titre || "Intervention Télémaintenance",
        description: m.description || "",
        duree_minutes: Number(m.duree_minutes) || 0,
        tech_id: m.tech_id || "",
        date_inter: m.date_inter || m.created_at,
        est_offerte: !!m.est_offerte
      }))
      : [];

    setEditMagicInterventionsList(populatedMagic);

    const rawDate = inter.date_du_bon || inter.created_at || new Date().toISOString();

    const clientObj = inter.clients || inter.materiels?.clients || clients.find(c => c.id === inter.client_id) || null;
    if (clientObj) {
      setEditClientSearchQuery(`${clientObj.prenom || ""} ${clientObj.nom || ""}`.trim() + (clientObj.societe ? ` (${clientObj.societe})` : ""));
      setEditClient({
        id: clientObj.id,
        nom: clientObj.nom || "",
        prenom: clientObj.prenom || "",
        email: clientObj.email || "",
        societe: clientObj.societe || "",
        catalogue_group_id: clientObj.catalogue_group_id || null,
        telephones_client: (clientObj as any).telephones_client || []
      });
    } else {
      setEditClientSearchQuery("");
      setEditClient(null);
    }
    setShowEditClientDropdown(false);

    // Populate Partenaires for this intervention
    const existingPrestas = (activeInter.inter_presta && activeInter.inter_presta.length > 0)
      ? activeInter.inter_presta
      : interPrestaList.filter(p => p.intervention_sur_site_id === activeInter.id);
    setEditPartenairesList(existingPrestas.map((p: any) => {
      const prestObj = p.prestataire || prestataires.find(pr => pr.id === p.prestataire_id);
      return {
        id: p.id,
        prestataire_id: p.prestataire_id,
        prestataire_nom: prestObj ? prestObj.nom : "",
        titre: p.titre_intervention || "",
        cout: p.cout_prestation || 0,
        tarif_ht: p.prix_vente !== undefined && p.prix_vente !== null ? Number(p.prix_vente) : (Number(p.cout_prestation) || 0),
        remise: Number(p.remise) || 0,
        is_offert: !!p.is_offert,
        motif: p.motif || "",
        session: p.session || false,
        date_depot_presta: p.date_depot_presta ? p.date_depot_presta.split("T")[0] : "",
        date_recup_presta: p.date_recup_presta ? p.date_recup_presta.split("T")[0] : "",
        devis: p.devis || "",
        date_recup_estimee: p.date_recup_estimee || "",
        status: p.status || "En attente"
      };
    }));
    setIsEditPartenaireOpen(existingPrestas.length > 0);

    // Populate Produits Vendus / Repris for this intervention
    const existingProduits = (activeInter.produits_intervention && activeInter.produits_intervention.length > 0)
      ? activeInter.produits_intervention
      : produitsInterventionList.filter(p => p.intervention_sur_site_id === activeInter.id);
    setEditProduitsList(existingProduits.map((p: any) => ({
      id: p.id,
      nom_produit: p.nom_produit || "",
      type_transaction: (p.type_transaction || "vente") as "vente" | "reprise",
      prix_unitaire: p.prix_unitaire || 0,
      quantite: p.quantite || 1,
      materiel_id: p.materiel_id || "",
      remise: Number(p.remise) || 0,
      is_offert: !!p.is_offert,
      is_aligned: p.is_aligned !== undefined && p.is_aligned !== null ? !!p.is_aligned : initialAlignedGlobal,
      prix_achat: p.prix_achat || 0
    })));

    // Populate Ventes Abonnements for this intervention
    const existingVenteAbos = (activeInter.abonnements_vente_intervention && activeInter.abonnements_vente_intervention.length > 0)
      ? activeInter.abonnements_vente_intervention
      : ventesAbonnementsInterventionList.filter(av => av.intervention_sur_site_id === activeInter.id);
    setEditVentesAbonnementsList(existingVenteAbos.map((av: any) => ({
      id: av.id,
      abonnement_vente_type_id: av.abonnement_vente_type_id || null,
      nom_abonnement: av.nom_abonnement || "",
      description: av.description || "",
      prix_unitaire: Number(av.prix_unitaire) || 0,
      prix_achat: Number(av.prix_achat) || 0,
      quantite: Number(av.quantite) || 1,
      remise: Number(av.remise) || 0,
      frequence: av.frequence === "mensuel" ? "mensuel" : "annuel",
      date_debut: av.date_debut || "",
      date_fin: av.date_fin || "",
      is_offert: !!av.is_offert,
      is_aligned: av.is_aligned !== undefined && av.is_aligned !== null ? !!av.is_aligned : initialAlignedGlobal
    })));
    setIsEditVenteProduitOpen(existingProduits.length > 0);
    setIsEditModeTrsh(!!activeInter.is_trsh);
    const pInfo = getPaymentInfo(activeInter.id);
    setIsEditModePaye(pInfo.isFullyPaid);

    // Populate assigned materials for edit modal
    const assignedMats = getInterventionDevices(activeInter);
    setEditAssignedMaterials(assignedMats);

    setEditForm({
      id: activeInter.id,
      date_du_bon: rawDate,
      date_retour_estimee: activeInter.date_retour_estimee || "",
      prix: activeInter.total_ca_ht !== undefined && activeInter.total_ca_ht !== null ? Number(activeInter.total_ca_ht) : (Number(activeInter.prix) || 0),
      notes: activeInter.notes || "",
      materiel_id: activeInter.materiel_id || "",
      inter_type_id: "",
      beneficiaire_id: activeInter.beneficiaire_id || "",
      vendeur_id: activeInter.vendeur_id || "",
      technicien_id: activeInter.technicien_id || "",
      client_id: clientObj?.id || activeInter.client_id || "",
      numero_facture: activeInter.numero_facture || "",
      hours: 1,
      minutes: ""
    });

    setInitialInterSnapshot(JSON.stringify({
      client_id: clientObj?.id || activeInter.client_id || "",
      notes: activeInter.notes || "",
      date_du_bon: rawDate,
      date_retour_estimee: activeInter.date_retour_estimee || "",
      vendeur_id: activeInter.vendeur_id || "",
      beneficiaire_id: activeInter.beneficiaire_id || "",
      technicien_id: activeInter.technicien_id || "",
      numero_facture: activeInter.numero_facture || "",
      is_trsh: !!activeInter.is_trsh,
      assignedMaterials: assignedMats.map((m: any) => m.id || m.reference),
      prestationsList: populatedLines.map((p: any) => ({ nom: p.nom, prix: p.prix_ht, quantite_heures: p.quantite_heures })),
      produitsList: existingProduits.map((p: any) => ({ nom: p.nom_produit, prix: p.prix_unitaire, q: p.quantite })),
      abonnementsList: populatedAbos.map((a: any) => ({ nom: a.nom_abonnement, mois: a.duree_mois })),
      ticketsList: populatedTickets.map((t: any) => ({ nom: t.nom, min: t.minutes })),
      partenairesList: existingPrestas.map((p: any) => ({ id: p.prestataire_id, cout: p.cout }))
    }));

    const targetCliId = clientObj?.id || activeInter.client_id;
    if (targetCliId) {
      supabase.from("materiels" as any).select("*").eq("client_id", targetCliId).then(({ data: cMats }) => {
        if (cMats && (cMats as any[]).length > 0) {
          setMateriels(prev => {
            const existingIds = new Set(prev.map(m => m.id));
            const toAdd = (cMats as any[]).filter((m: any) => !existingIds.has(m.id));
            return [...prev, ...toAdd];
          });
        }
      });
    }

    setIsUnsavedInterModalOpen(false);
    setIsEditModalOpen(true);
  };

  // Handle Edit modal opening with warning confirmation if locked
  const handleOpenEdit = (inter: Intervention, options?: { openPaymentDrawer?: boolean }) => {
    const shouldOpenPayments = !!options?.openPaymentDrawer;
    setEditOpenPaymentDrawerDirectly(shouldOpenPayments);
    const lk = activeLocks[`intervention sur site:${inter.id}`] || activeLocks[`intervention:${inter.id}`];
    const isLocked = Boolean(lk && lk.technicien_nom);
    if (isLocked) {
      setLockConfirmData({
        isOpen: true,
        lockedByEmail: lk?.technicien_nom || null,
        entityLabel: `L'intervention #${inter.id.slice(0, 8)}`,
        lockCreatedAt: lk?.created_at || lk?.last_activity_at || null,
        onConfirm: () => {
          setEditOpenPaymentDrawerDirectly(shouldOpenPayments);
          proceedOpenEdit(inter);
        }
      });
      return;
    }
    proceedOpenEdit(inter);
  };

  // Open intervention editor by ID (used by Pennylane reconciliation modal as a surmodal)
  const handleOpenInterventionById = useCallback(async (interId: string, options?: { openPaymentDrawer?: boolean }) => {
    let targetInter = interventions.find(i => i.id === interId)
      || directPayments.find(p => p.intervention_id === interId || p.interventions_sur_site?.id === interId)?.interventions_sur_site;

    if (!targetInter) {
      try {
        const { data, error } = await supabase
          .from("interventions_sur_site")
          .select(`
            *,
            clients (*),
            materiels (*),
            interventions_materiels (materiel_id, materiels (*)),
            interventions_lignes_sur_site (*),
            paiement_interventions (*)
          `)
          .eq("id", interId)
          .single();
        if (!error && data) {
          targetInter = data;
        }
      } catch (e) {
        console.error("Erreur lors de la récupération de l'intervention:", e);
      }
    }

    if (targetInter) {
      handleOpenEdit(targetInter, { openPaymentDrawer: options?.openPaymentDrawer });
    }
  }, [interventions, directPayments, handleOpenEdit]);

  // Perform save on a single intervention ID
  const performSaveSingleIntervention = async (
    targetInterId: string,
    data: any,
    primaryMatId: string | null,
    nowIso: string
  ) => {
    // Pre-calculate final totals to include directly in the primary header update
    const srvTotal = (data.prestationsList || []).reduce((acc: number, l: any) => {
      if (l.is_offert) return acc;
      const u = (Number(l.prix_ht) || 0) - (Number(l.remise) || 0);
      return acc + u * (Number(l.quantite_heures) || 1);
    }, 0);
    const prodTotal = (data.produitsList || []).reduce((acc: number, p: any) => {
      if (p.is_offert) return acc;
      const u = (Number(p.prix_unitaire) || 0) - (Number(p.remise) || 0);
      const l = u * (Number(p.quantite) || 1);
      return acc + (p.type_transaction === "reprise" ? -l : l);
    }, 0);
    const aboTotal = (data.abonnementsList || []).reduce((acc: number, a: any) => {
      if (a.is_offert) return acc;
      return acc + (Number(a.prix_client) || 0) - (Number(a.remise) || 0);
    }, 0);
    const tkTotal = (data.ticketsList || []).reduce((acc: number, t: any) => {
      if (t.is_offert) return acc;
      return acc + (Number(t.prix_ht) || 0) - (Number(t.remise) || 0);
    }, 0);
    const finalTotalHT = data.totalHT !== undefined ? data.totalHT : (srvTotal + prodTotal + aboTotal + tkTotal);

    const headerPayload: any = {
      client_id: data.client_id || editForm.client_id || null,
      notes: data.notes || data.diagnostic_inft || null,
      date_du_bon: data.date_du_bon ? new Date(data.date_du_bon).toISOString() : new Date().toISOString(),
      date_retour_estimee: data.date_retour_estimee ? new Date(data.date_retour_estimee).toISOString() : null,
      beneficiaire_id: data.beneficiaire_id || null,
      vendeur_id: data.vendeur_id || null,
      technicien_id: data.technicien_id || null,
      is_trsh: !!data.is_trsh,
      is_termine: data.is_termine !== undefined ? !!data.is_termine : (data.date_retrait ? true : false),
      is_sans_tva: !!data.is_sans_tva,
      is_urgent: !!data.is_urgent,
      chargeur: !!data.chargeur,
      prediagnostic_client: data.prediagnostic_client || null,
      diagnostic_inft: data.diagnostic_inft || null,
      devis_envoye: !!data.devis_envoye,
      numero_devis: data.numero_devis || null,
      signature_depot: data.signature_depot !== undefined ? data.signature_depot : null,
      signataire_depot: data.signataire_depot !== undefined ? data.signataire_depot : null,
      date_depot: data.date_depot ? new Date(data.date_depot).toISOString() : null,
      signature_retrait: data.signature_retrait !== undefined ? data.signature_retrait : null,
      signataire_retrait: data.signataire_retrait !== undefined ? data.signataire_retrait : null,
      date_retrait: data.date_retrait ? new Date(data.date_retrait).toISOString() : null,
      total_ca_ht: finalTotalHT,
      ca_prestations_ht: srvTotal,
      ca_produits_ht: prodTotal,
      ca_antivirus_ht: aboTotal,
      ca_tickets_ht: tkTotal
    };

    const assertSupabaseSuccess = (res: { error: any }, contextMessage: string) => {
      if (res && res.error) {
        console.error(contextMessage, res.error);
        throw new Error(`${contextMessage} : ${res.error.message || JSON.stringify(res.error)}`);
      }
    };

    // Header update
    const updateHeader = async () => {
      const res = await supabase.from("interventions_sur_site" as any).update(headerPayload).eq("id", targetInterId);
      assertSupabaseSuccess(res, "Erreur mise à jour en-tête intervention");
    };

    // 1. Devices sync
    const syncMaterials = async () => {
      const assignedMatList = data.assignedMaterials || [];
      const matIds = assignedMatList.map((m: any) => typeof m === "string" ? m : m.id).filter(Boolean);
      const delRes = await supabase.from("interventions_materiels" as any).delete().eq("intervention_id", targetInterId);
      assertSupabaseSuccess(delRes, "Erreur suppression matériels intervention");
      if (matIds.length > 0) {
        const insRes = await supabase.from("interventions_materiels" as any).insert(
          matIds.map((mid: string) => ({
            intervention_id: targetInterId,
            materiel_id: mid
          }))
        );
        assertSupabaseSuccess(insRes, "Erreur assignation matériels intervention");
      }
    };

    // 2. Service lines sync
    const syncServiceLines = async () => {
      const { data: dbLines, error: fetchErr } = await supabase
        .from("interventions_lignes_sur_site" as any)
        .select("id")
        .eq("intervention_id", targetInterId);
      if (fetchErr) {
        console.error("Error fetching dbLines:", fetchErr);
        throw new Error(`Erreur vérification des prestations : ${fetchErr.message}`);
      }
      const existingLineIds = ((dbLines as any[]) || []).map((l: any) => l.id);

      const keptLineIds: string[] = [];
      const linesPayloads: any[] = [];
      for (const line of (data.prestationsList || [])) {
        const qty = Number(line.quantite_heures) || 1;
        let typeIdToSave: string | null = line.typeId;
        if (!typeIdToSave || typeIdToSave.startsWith("temp_")) {
          typeIdToSave = null;
        }
        const linePayload: any = {
          intervention_id: targetInterId,
          inter_type_id: typeIdToSave,
          nom_prestation: (line.nom || line.nom_prestation || "Prestation").trim(),
          prix_ht: line.is_offert ? 0 : Number(line.prix_ht) || 0,
          quantite: qty,
          duree_minutes: line.is_hourly ? Math.round(qty * 60) : 0,
          is_hourly: line.is_hourly ?? false,
          is_temp: !typeIdToSave,
          is_aligned: !!line.is_aligned,
          is_offert: !!line.is_offert,
          remise: Number(line.remise) || 0
        };
        if (line.id && !line.id.startsWith("temp_")) {
          linePayload.id = line.id;
          keptLineIds.push(line.id);
        }
        linesPayloads.push(linePayload);
      }

      const linesToDelete = existingLineIds.filter(id => !keptLineIds.includes(id));
      const toInsertLines = linesPayloads.filter((l: any) => !l.id);
      const toUpdateLines = linesPayloads.filter((l: any) => !!l.id);

      if (linesToDelete.length > 0) {
        const delRes = await supabase.from("interventions_lignes_sur_site" as any).delete().in("id", linesToDelete);
        assertSupabaseSuccess(delRes, "Erreur suppression prestations");
      }
      if (toUpdateLines.length > 0) {
        const updRes = await supabase.from("interventions_lignes_sur_site" as any).upsert(toUpdateLines);
        assertSupabaseSuccess(updRes, "Erreur mise à jour prestations");
      }
      if (toInsertLines.length > 0) {
        const insRes = await supabase.from("interventions_lignes_sur_site" as any).insert(toInsertLines);
        assertSupabaseSuccess(insRes, "Erreur enregistrement prestations");
      }
    };

    // 3. Subcontractors / Partners sync
    const syncPrestas = async () => {
      const { data: dbPrestas, error: fetchErr } = await supabase
        .from("inter_presta" as any)
        .select("id")
        .eq("intervention_sur_site_id", targetInterId);
      if (fetchErr) {
        console.error("Error fetching dbPrestas:", fetchErr);
        throw new Error(`Erreur vérification des sous-traitants : ${fetchErr.message}`);
      }
      const existingPrestaIds = ((dbPrestas as any[]) || []).map((p: any) => p.id);

      const validPrestas = (data.partenairesList || []).filter((p: any) => p.prestataire_id);
      const keptPrestaIds: string[] = [];
      const prestaPayloads = validPrestas.map((p: any) => {
        const payload: any = {
          intervention_sur_site_id: targetInterId,
          prestataire_id: p.prestataire_id,
          titre_intervention: p.titre || p.titre_intervention || null,
          motif: p.motif || null,
          session: p.session,
          date_depot_presta: p.date_depot_presta ? new Date(p.date_depot_presta).toISOString() : null,
          date_recup_presta: p.date_recup_presta ? new Date(p.date_recup_presta).toISOString() : null,
          status: p.status || "En attente",
          cout_prestation: Number(p.cout) || Number(p.cout_prestation) || 0,
          prix_vente: Number(p.tarif_ht !== undefined ? p.tarif_ht : (p.prix_vente !== undefined ? p.prix_vente : p.cout)) || 0,
          remise: Number(p.remise) || 0,
          is_offert: !!p.is_offert,
          devis: p.devis || null,
          date_recup_estimee: p.date_recup_estimee || null,
          date_derniere_modif: nowIso,
          derniere_modif_by: "entreprise"
        };
        if (p.id && !p.id.startsWith("temp_")) {
          payload.id = p.id;
          keptPrestaIds.push(p.id);
        }
        return payload;
      });

      const prestasToDelete = existingPrestaIds.filter((id: string) => !keptPrestaIds.includes(id));
      const toInsertPrestas = prestaPayloads.filter((p: any) => !p.id);
      const toUpdatePrestas = prestaPayloads.filter((p: any) => !!p.id);

      if (prestasToDelete.length > 0) {
        const delRes = await supabase.from("inter_presta" as any).delete().in("id", prestasToDelete);
        assertSupabaseSuccess(delRes, "Erreur suppression sous-traitants");
      }
      if (toUpdatePrestas.length > 0) {
        const updRes = await supabase.from("inter_presta" as any).upsert(toUpdatePrestas);
        assertSupabaseSuccess(updRes, "Erreur mise à jour sous-traitants");
      }
      if (toInsertPrestas.length > 0) {
        const insRes = await supabase.from("inter_presta" as any).insert(toInsertPrestas);
        assertSupabaseSuccess(insRes, "Erreur ajout sous-traitants");
      }
    };

    // 4. Products sync
    const syncProduits = async () => {
      const { data: dbProds, error: fetchErr } = await supabase
        .from("produits_intervention" as any)
        .select("id")
        .eq("intervention_sur_site_id", targetInterId);
      if (fetchErr) {
        console.error("Error fetching dbProds:", fetchErr);
        throw new Error(`Erreur vérification des produits : ${fetchErr.message}`);
      }
      const existingProdIds = ((dbProds as any[]) || []).map((pr: any) => pr.id);

      const validProduits = (data.produitsList || []).filter((p: any) => p.nom_produit.trim());
      const keptProdIds: string[] = [];
      const prodPayloads = validProduits.map((p: any) => {
        const payload: any = {
          intervention_sur_site_id: targetInterId,
          nom_produit: p.nom_produit.trim(),
          type_transaction: p.type_transaction || "vente",
          prix_unitaire: Number(p.prix_unitaire) || 0,
          quantite: Number(p.quantite) || 1,
          materiel_id: p.materiel_id || null,
          remise: Number(p.remise) || 0,
          is_offert: !!p.is_offert,
          is_aligned: !!p.is_aligned,
          prix_achat: Number(p.prix_achat) || 0,
          produit_type_id: p.produit_type_id || null
        };
        if (p.id && !p.id.startsWith("temp_")) {
          payload.id = p.id;
          keptProdIds.push(p.id);
        }
        return payload;
      });

      const prodsToDelete = existingProdIds.filter((id: string) => !keptProdIds.includes(id));
      const toInsertProds = prodPayloads.filter((p: any) => !p.id);
      const toUpdateProds = prodPayloads.filter((p: any) => !!p.id);

      if (prodsToDelete.length > 0) {
        const delRes = await supabase.from("produits_intervention" as any).delete().in("id", prodsToDelete);
        assertSupabaseSuccess(delRes, "Erreur suppression produits");
      }
      if (toUpdateProds.length > 0) {
        const updRes = await supabase.from("produits_intervention" as any).upsert(toUpdateProds);
        assertSupabaseSuccess(updRes, "Erreur mise à jour produits");
      }
      if (toInsertProds.length > 0) {
        const insRes = await supabase.from("produits_intervention" as any).insert(toInsertProds);
        assertSupabaseSuccess(insRes, "Erreur enregistrement produits");
      }
    };

    // 4b. Ventes Abonnements sync
    const syncVentesAbonnements = async () => {
      const { data: dbVenteAbos } = await supabase
        .from("abonnements_vente_intervention" as any)
        .select("id")
        .eq("intervention_sur_site_id", targetInterId);
      const existingIds = ((dbVenteAbos as any[]) || []).map((av: any) => av.id);

      const validItems = (data.ventesAbonnementsList || []).filter((av: any) => av.nom_abonnement?.trim());
      const keptIds: string[] = [];
      const payloads = validItems.map((av: any) => {
        const payload: any = {
          intervention_sur_site_id: targetInterId,
          abonnement_vente_type_id: av.abonnement_vente_type_id || null,
          nom_abonnement: av.nom_abonnement.trim(),
          description: av.description ? av.description.trim() : null,
          prix_unitaire: Number(av.prix_unitaire) || 0,
          prix_achat: Number(av.prix_achat) || 0,
          quantite: Number(av.quantite) || 1,
          remise: Number(av.remise) || 0,
          frequence: av.frequence === "mensuel" ? "mensuel" : "annuel",
          date_debut: av.date_debut,
          date_fin: av.date_fin,
          is_offert: !!av.is_offert,
          is_aligned: !!av.is_aligned
        };
        if (av.id && !av.id.startsWith("temp_")) {
          payload.id = av.id;
          keptIds.push(av.id);
        }
        return payload;
      });

      const toDelete = existingIds.filter((id: string) => !keptIds.includes(id));
      const toInsert = payloads.filter((p: any) => !p.id);
      const toUpdate = payloads.filter((p: any) => !!p.id);

      if (toDelete.length > 0) {
        const delRes = await supabase.from("abonnements_vente_intervention" as any).delete().in("id", toDelete);
        assertSupabaseSuccess(delRes, "Erreur suppression ventes abonnements");
      }
      if (toUpdate.length > 0) {
        const updRes = await supabase.from("abonnements_vente_intervention" as any).upsert(toUpdate);
        assertSupabaseSuccess(updRes, "Erreur mise à jour ventes abonnements");
      }
      if (toInsert.length > 0) {
        const insRes = await supabase.from("abonnements_vente_intervention" as any).insert(toInsert);
        assertSupabaseSuccess(insRes, "Erreur enregistrement ventes abonnements");
      }
    };

    // 5. Abonnements sync
    const syncAbonnements = async () => {
      const promises: PromiseLike<any>[] = [];
      if (data.deletedAboIds && data.deletedAboIds.length > 0) {
        promises.push(
          supabase.from("abonnements" as any).delete().in("id", data.deletedAboIds).then(res => assertSupabaseSuccess(res, "Erreur suppression abonnement"))
        );
      }
      if (data.unlinkedAboIds && data.unlinkedAboIds.length > 0) {
        promises.push(
          supabase.from("abonnements" as any).update({ intervention_id: null }).in("id", data.unlinkedAboIds).then(res => assertSupabaseSuccess(res, "Erreur détachement abonnement"))
        );
      }
      if (data.abonnementsList && data.abonnementsList.length > 0) {
        const currentClient = editClient || clients.find(c => c.id === (data.client_id || editForm.client_id));
        const formattedAboName = (() => {
          if (!currentClient) return "ABONNEMENT";
          const nom = (currentClient.nom || currentClient.societe || "").trim().toUpperCase();
          const prenomLetter = (currentClient.prenom || "").trim().charAt(0).toUpperCase();
          if (nom && prenomLetter) return `${nom}_${prenomLetter}`;
          if (nom) return nom;
          return "ABONNEMENT";
        })();

        const usedSlotsInPack = new Set<string>();
        for (const ab of data.abonnementsList) {
          const finalAboName = (ab.nom_abonnement && !ab.nom_abonnement.startsWith("AntiVirus BDF"))
            ? ab.nom_abonnement
            : formattedAboName;

          let finalSlotIndex = ab.slot_index !== undefined && ab.slot_index !== null ? Number(ab.slot_index) : 0;
          if (ab.pack_id) {
            let slotKey = `${ab.pack_id}:${finalSlotIndex}`;
            while (usedSlotsInPack.has(slotKey)) {
              finalSlotIndex++;
              slotKey = `${ab.pack_id}:${finalSlotIndex}`;
            }
            usedSlotsInPack.add(slotKey);
          }

          const aboPayload: any = {
            intervention_id: targetInterId,
            client_id: data.client_id || editForm.client_id || null,
            tech_revenu_id: data.beneficiaire_id || editForm.beneficiaire_id || null,
            tech_action_id: data.vendeur_id || editForm.vendeur_id || null,
            nom_abonnement: finalAboName,
            prix_client: Number(ab.prix_client) || 0,
            slot_index: finalSlotIndex,
            status_id: ab.status_id,
            is_gift: !!ab.is_offert,
            is_aligned: !!ab.is_aligned,
            remise: Number(ab.remise) || 0,
            is_trsh: !!data.is_trsh
          };

          if (ab.id) {
            promises.push(
              supabase.from("abonnements" as any).update(aboPayload).eq("id", ab.id).then(res => assertSupabaseSuccess(res, "Erreur mise à jour abonnement"))
            );
          } else if (ab.pack_id && ab.status_id) {
            aboPayload.pack_id = ab.pack_id;
            promises.push(
              supabase.from("abonnements" as any).insert([aboPayload]).then(res => assertSupabaseSuccess(res, "Erreur insertion abonnement"))
            );
          }
        }
      }
      if (promises.length > 0) {
        await Promise.all(promises);
      }
    };

    // 6. Magic Tickets sync
    const syncTickets = async () => {
      const promises: PromiseLike<any>[] = [];
      if (data.deletedTicketIds && data.deletedTicketIds.length > 0) {
        promises.push(
          supabase.from("magic_tickets" as any).delete().in("id", data.deletedTicketIds).then(res => assertSupabaseSuccess(res, "Erreur suppression ticket"))
        );
      }
      if (data.unlinkedTicketIds && data.unlinkedTicketIds.length > 0) {
        promises.push(
          supabase.from("magic_tickets" as any).update({ intervention_id: null }).in("id", data.unlinkedTicketIds).then(res => assertSupabaseSuccess(res, "Erreur détachement ticket"))
        );
      }
      if (data.ticketsList && data.ticketsList.length > 0) {
        const targetClientId = data.client_id || editForm.client_id;
        if (targetClientId) {
          const ticketsToInsert: any[] = [];
          for (const tk of data.ticketsList) {
            const ticketPayload: any = {
              intervention_id: targetInterId,
              client_id: targetClientId,
              tech_id: data.vendeur_id || data.beneficiaire_id || "3fd432b6-ac8a-4ba8-aa92-3e81a349b93b",
              tech_revenu_id: data.beneficiaire_id || null,
              minutes_achetees: Number(tk.minutes) || 60,
              prix: Number(tk.prix_ht) || Number(tk.minutes) || 60,
              is_paid: true,
              is_offert: !!tk.is_offert,
              is_aligned: !!tk.is_aligned,
              remise: Number(tk.remise) || 0,
              is_trsh: !!data.is_trsh
            };
            if (tk.id) {
              if (tk.minutes_restantes !== undefined) {
                ticketPayload.minutes_restantes = Number(tk.minutes_restantes);
              }
              promises.push(
                supabase.from("magic_tickets" as any).update(ticketPayload).eq("id", tk.id).then(res => assertSupabaseSuccess(res, "Erreur mise à jour ticket"))
              );
            } else {
              ticketPayload.minutes_restantes = Number(tk.minutes) || 60;
              const ticketDate = tk.date_ticket || data.date_du_bon || new Date().toISOString();
              ticketPayload.date_achat = ticketDate;
              ticketPayload.created_at = ticketDate;
              ticketsToInsert.push(ticketPayload);
            }
          }
          if (ticketsToInsert.length > 0) {
            promises.push(
              supabase.from("magic_tickets" as any).insert(ticketsToInsert).then(res => assertSupabaseSuccess(res, "Erreur enregistrement ticket"))
            );
          }
        }
      }
      if (promises.length > 0) {
        await Promise.all(promises);
      }
    };

    // 7. Magic Interventions sync
    const syncMagic = async () => {
      const promises: PromiseLike<any>[] = [];
      if (data.deletedMagicInterventionIds && data.deletedMagicInterventionIds.length > 0) {
        promises.push(
          supabase.from("magic_interventions" as any).delete().in("id", data.deletedMagicInterventionIds).then(res => assertSupabaseSuccess(res, "Erreur suppression intervention magic"))
        );
      }
      if (data.unlinkedMagicInterventionIds && data.unlinkedMagicInterventionIds.length > 0) {
        promises.push(
          supabase.from("magic_interventions" as any).update({ intervention_id: null }).in("id", data.unlinkedMagicInterventionIds).then(res => assertSupabaseSuccess(res, "Erreur détachement intervention magic"))
        );
      }
      if (data.magicInterventionsList && data.magicInterventionsList.length > 0) {
        const targetClientId = data.client_id || editForm.client_id;
        if (targetClientId) {
          const magicToInsert: any[] = [];
          for (const mg of data.magicInterventionsList) {
            const magicPayload: any = {
              intervention_id: targetInterId,
              client_id: targetClientId,
              tech_id: mg.tech_id || data.beneficiaire_id || data.vendeur_id || "3fd432b6-ac8a-4ba8-aa92-3e81a349b93b",
              titre: mg.titre || "Intervention Télémaintenance",
              description: mg.description || null,
              duree_minutes: Number(mg.duree_minutes) || 0,
              est_offerte: !!mg.est_offerte,
              date_inter: mg.date_inter || new Date().toISOString(),
              revenu_ht: 0
            };
            if (mg.id) {
              promises.push(
                supabase.from("magic_interventions" as any).update(magicPayload).eq("id", mg.id).then(res => assertSupabaseSuccess(res, "Erreur mise à jour intervention magic"))
              );
            } else {
              magicToInsert.push(magicPayload);
            }
          }
          if (magicToInsert.length > 0) {
            promises.push(
              supabase.from("magic_interventions" as any).insert(magicToInsert).then(res => assertSupabaseSuccess(res, "Erreur enregistrement intervention magic"))
            );
          }
        }
      }
      if (promises.length > 0) {
        await Promise.all(promises);
      }
    };

    // Conditional date synchronization:
    // If the intervention's start date (date_du_bon) was changed, any installment whose date_paiement
    // was tied to the old start date (same calendar day) follows and takes the new start date.
    // Unrelated installments (with different dates, e.g. 25/10 when start date was 24/10) remain untouched.
    let installmentsToSync = (data.paymentInstallments || []).map((i: any) => ({ ...i }));
    const origDateDuBon = editingInter?.date_du_bon;
    const newDateDuBon = data.date_du_bon;
    if (origDateDuBon && newDateDuBon) {
      const origDay = origDateDuBon.slice(0, 10);
      const newDay = newDateDuBon.slice(0, 10);
      if (origDay && newDay && origDay !== newDay) {
        installmentsToSync = installmentsToSync.map((inst: any) => {
          const instDay = inst.date_paiement ? inst.date_paiement.slice(0, 10) : "";
          if (instDay === origDay) {
            const timePart = inst.date_paiement && inst.date_paiement.length >= 16
              ? inst.date_paiement.slice(10)
              : (newDateDuBon.length >= 16 ? newDateDuBon.slice(10) : "T00:00:00.000Z");
            return {
              ...inst,
              date_paiement: `${newDay}${timePart}`
            };
          }
          return inst;
        });
      }
    }

    // 1. Synchroniser les tables enfants standards en parallèle avec validation stricte
    await Promise.all([
      syncMaterials(),
      syncServiceLines(),
      syncPrestas(),
      syncProduits(),
      syncVentesAbonnements(),
      syncAbonnements()
    ]);

    // 2. Exécuter séquentiellement les synchronisations Magic pour éviter les collisions de triggers FIFO sur temp_client_stats_processing
    await syncTickets();
    await syncMagic();

    // 3. Mettre à jour l'en-tête de l'intervention (qui fixe définitivement total_ca_ht et toutes les métadonnées)
    await updateHeader();

    // 4. Synchroniser les paiements / échéances EN DERNIER (total_ca_ht en base inclut désormais tous les postes y compris les tickets)
    await syncInterventionPayments(
      targetInterId,
      installmentsToSync,
      data.date_du_bon,
      data.totalTTC,
      data.totalHT,
      data.is_paye
    );

    // Process Recurrence (if enabled)
    if (data.recurrenceConfig?.enabled) {
      await processInterventionRecurrence({
        interventionId: targetInterId,
        data,
        headerPayload,
        nowIso
      });
    } else if (data.recurrenceConfig && !data.recurrenceConfig.enabled) {
      const recRes = await supabase.from("interventions_sur_site" as any).update({
        recurring_group_id: null,
        recurring_rule: null
      }).eq("id", targetInterId);
      assertSupabaseSuccess(recRes, "Erreur réinitialisation récurrence");
    }
  };

  // Handle Save (Edit Intervention Modal via InterventionEditor)
  const handleSaveWithData = async (data: any) => {
    try {
      const targetInterId = data.interventionId || editForm.id || editingInter?.id;
      if (!targetInterId) {
        showToast("ID d'intervention manquant", "error");
        return;
      }

      // Check for duplicate invoice (INT090)
      const numFact = (data.numero_facture || "").trim();
      if (numFact && numFact !== "F-" && !data.forceBypassDuplicateInvoice) {
        const invDupCheck = await checkDuplicateInvoice(numFact, targetInterId);
        if (invDupCheck.isDuplicate && invDupCheck.match) {
          setDuplicateInvoiceWarning({
            isOpen: true,
            match: invDupCheck.match,
            pendingSaveAction: async () => {
              setDuplicateInvoiceWarning({ isOpen: false, match: null, pendingSaveAction: null });
              await handleSaveWithData({ ...data, forceBypassDuplicateInvoice: true });
            }
          });
          return;
        }
      }

      // If part of a recurring series, prompt appropriate modal
      if (editingInter?.recurring_group_id) {
        // Case A: The user disabled/unchecked recurrence on this intervention
        if (!data.recurrenceConfig?.enabled) {
          setRecurringDisableModal({
            isOpen: true,
            pendingData: data,
            targetInter: editingInter
          });
          return;
        }

        // Case B: Recurrence remains checked -> Cascade edit scope modal
        setCascadeEditModal({
          isOpen: true,
          pendingData: data,
          targetInter: editingInter
        });
        return;
      }

      const primaryMatId = data.assignedMaterials && data.assignedMaterials.length > 0 ? data.assignedMaterials[0].id : null;
      const nowIso = new Date().toISOString();

      await performSaveSingleIntervention(targetInterId, data, primaryMatId, nowIso);

      showToast("Intervention modifiée avec succès !");
      setIsEditModalOpen(false);
      await loadData();
      if (activeTab === "paiements") {
        await fetchDirectPayments();
      }
    } catch (err: any) {
      console.error(err);
      showToast(`Erreur lors de la modification de l'intervention : ${err.message}`, "error");
    }
  };

  // Execute disabling of recurrence or deleting future occurrences in series
  const executeRecurringDisableAction = async (action: RecurringDisableAction) => {
    try {
      const targetInter = recurringDisableModal.targetInter || editingInter;
      const data = recurringDisableModal.pendingData;
      if (!targetInter || !data) return;

      const targetInterId = targetInter.id;
      const primaryMatId = data.assignedMaterials && data.assignedMaterials.length > 0 ? data.assignedMaterials[0].id : null;
      const nowIso = new Date().toISOString();

      if (action === "delete_future" && targetInter.recurring_group_id) {
        let futureQuery = supabase
          .from("interventions_sur_site" as any)
          .select("id")
          .eq("recurring_group_id", targetInter.recurring_group_id)
          .neq("id", targetInterId);

        if (targetInter.date_du_bon) {
          futureQuery = futureQuery.gte("date_du_bon", targetInter.date_du_bon);
        }

        const { data: futureInters, error: fetchFutureErr } = await futureQuery;
        if (!fetchFutureErr && futureInters && futureInters.length > 0) {
          const futureIds = (futureInters as any[]).map((f: any) => f.id);
          await supabase.from("interventions_materiels" as any).delete().in("intervention_id", futureIds);
          await supabase.from("interventions_lignes_sur_site" as any).delete().in("intervention_id", futureIds);
          await supabase.from("produits_intervention" as any).delete().in("intervention_sur_site_id", futureIds);
          await supabase.from("inter_presta" as any).delete().in("intervention_sur_site_id", futureIds);
          await supabase.from("paiement_interventions" as any).delete().in("intervention_id", futureIds);
          await supabase.from("intervention_tasks" as any).delete().in("intervention_id", futureIds);
          await supabase.from("magic_tickets" as any).update({ intervention_id: null }).in("intervention_id", futureIds);
          await supabase.from("abonnements" as any).update({ intervention_id: null }).in("intervention_id", futureIds);
          await supabase.from("interventions_sur_site" as any).delete().in("id", futureIds);
        }
      }

      // Detach this intervention from recurring series
      await supabase.from("interventions_sur_site" as any).update({
        recurring_group_id: null,
        recurring_rule: null
      }).eq("id", targetInterId);

      // Save this single intervention without recurrence
      await performSaveSingleIntervention(
        targetInterId,
        { ...data, recurrenceConfig: { enabled: false } },
        primaryMatId,
        nowIso
      );

      showToast(
        action === "delete_future"
          ? "Répétition désactivée et interventions futures supprimées avec succès !"
          : "Intervention détachée de la série récurrente avec succès !"
      );

      setRecurringDisableModal({ isOpen: false, pendingData: null, targetInter: null });
      setIsEditModalOpen(false);
      await loadData();
      if (activeTab === "paiements") {
        await fetchDirectPayments();
      }
    } catch (err: any) {
      console.error("Error executing recurring disable action:", err);
      showToast(`Erreur : ${err.message || err}`, "error");
    }
  };

  // Execute cascade edit based on selected scope (INT064 & INT065)
  const executeCascadeEdit = async (scope: CascadeScope) => {
    try {
      const targetInter = cascadeEditModal.targetInter || editingInter;
      const data = cascadeEditModal.pendingData;
      if (!targetInter || !data) return;

      const primaryMatId = data.assignedMaterials && data.assignedMaterials.length > 0 ? data.assignedMaterials[0].id : null;
      const nowIso = new Date().toISOString();

      if (scope === "single" || !targetInter.recurring_group_id) {
        await performSaveSingleIntervention(targetInter.id, data, primaryMatId, nowIso);
      } else {
        // 1. Save the CURRENT edited intervention with its own full payload and payments
        await performSaveSingleIntervention(targetInter.id, data, primaryMatId, nowIso);

        // 2. Fetch all other matched interventions in the recurring series
        let query = supabase
          .from("interventions_sur_site" as any)
          .select("id, date_du_bon, date_retour_estimee")
          .eq("recurring_group_id", targetInter.recurring_group_id)
          .neq("id", targetInter.id);

        if (scope === "future" && targetInter.date_du_bon) {
          query = query.gte("date_du_bon", targetInter.date_du_bon);
        }

        const { data: matchedInters, error: matchErr } = await query;
        if (matchErr) throw matchErr;

        const otherInters = ((matchedInters as any[]) || []);
        const otherTargetIds: string[] = otherInters.map((m: any) => m.id);

        if (otherTargetIds.length > 0) {
          // --- INT065: Compute relative date intervals & payment patterns ---
          const origBaseDate = targetInter.date_du_bon ? new Date(targetInter.date_du_bon) : new Date();
          const newBaseDate = data.date_du_bon ? new Date(data.date_du_bon) : origBaseDate;
          const dateShiftMs = newBaseDate.getTime() - origBaseDate.getTime();

          // Estimated return date duration offset (delta from base date)
          const estDeltaMs = data.date_retour_estimee 
            ? (new Date(data.date_retour_estimee).getTime() - newBaseDate.getTime()) 
            : null;

          // Payment installments pattern template (relative to base date)
          const rawInstallments = (data.paymentInstallments && data.paymentInstallments.length > 0)
            ? data.paymentInstallments
            : [
                {
                  date_paiement: newBaseDate.toISOString(),
                  montant_ttc: Number(data.totalTTC) || 0,
                  montant_ht: Number(data.totalHT) || 0,
                  notes: "Échéance 1/1"
                }
              ];

          const installmentPatterns = rawInstallments.map((inst: any) => {
            const instDate = inst.date_paiement ? new Date(inst.date_paiement) : newBaseDate;
            const offsetMs = instDate.getTime() - newBaseDate.getTime();
            return {
              offsetMs,
              montant_ttc: Number(inst.montant_ttc) || 0,
              montant_ht: Number(inst.montant_ht) || 0,
              notes: inst.notes || "Échéance"
            };
          });

          // Calculate sub-totals for child lines
          const srvTotal = (data.prestationsList || []).reduce((acc: number, l: any) => {
            if (l.is_offert) return acc;
            const unit = (Number(l.prix_ht) || 0) - (Number(l.remise) || 0);
            return acc + unit * (Number(l.quantite_heures) || 1);
          }, 0);
          const prodTotal = (data.produitsList || []).reduce((acc: number, p: any) => {
            if (p.is_offert) return acc;
            const unit = (Number(p.prix_unitaire) || 0) - (Number(p.remise) || 0);
            return acc + unit * (Number(p.quantite) || 1);
          }, 0);
          const aboTotal = (data.abonnementsList || []).reduce((acc: number, a: any) => acc + (Number(a.prix_ht) || 0), 0);
          const tkTotal = (data.magicTicketsList || []).reduce((acc: number, t: any) => acc + (Number(t.prix_ht) || 0), 0);

          // Update each other target intervention header individually (preserving relative dates)
          // AND crucially exclude is_termine, date_retrait, signature_retrait (INT064)
          await Promise.all(otherInters.map(async (other) => {
            const currentOtherDate = other.date_du_bon ? new Date(other.date_du_bon) : new Date();
            const targetDateDuBon = dateShiftMs !== 0 ? new Date(currentOtherDate.getTime() + dateShiftMs) : currentOtherDate;
            const targetDateDuBonIso = targetDateDuBon.toISOString();

            const targetEstDateIso = estDeltaMs !== null 
              ? new Date(targetDateDuBon.getTime() + estDeltaMs).toISOString() 
              : null;

            const headerPayload: any = {
              client_id: data.client_id || editForm.client_id || null,
              notes: data.notes || data.diagnostic_inft || null,
              date_du_bon: targetDateDuBonIso,
              date_retour_estimee: targetEstDateIso,
              beneficiaire_id: data.beneficiaire_id || null,
              vendeur_id: data.vendeur_id || null,
              is_trsh: !!data.is_trsh,
              is_sans_tva: !!data.is_sans_tva,
              is_urgent: !!data.is_urgent,
              chargeur: !!data.chargeur,
              prediagnostic_client: data.prediagnostic_client || null,
              diagnostic_inft: data.diagnostic_inft || null,
              devis_envoye: false,
              numero_devis: null,
              signature_depot: data.signature_depot !== undefined ? data.signature_depot : null,
              signataire_depot: data.signataire_depot !== undefined ? data.signataire_depot : null,
              date_depot: data.date_depot ? new Date(data.date_depot).toISOString() : null,
              // INT064: NEVER overwrite is_termine, signature_retrait, signataire_retrait, date_retrait
              total_ca_ht: Number(data.totalHT) || 0,
              ca_prestations_ht: srvTotal,
              ca_produits_ht: prodTotal,
              ca_antivirus_ht: aboTotal,
              ca_tickets_ht: tkTotal
            };

            await supabase
              .from("interventions_sur_site" as any)
              .update(headerPayload)
              .eq("id", other.id);

            // INT065: Sync relative payment installments with statut: "en_attente"
            const otherInstallments = installmentPatterns.map((p: any) => ({
              date_paiement: new Date(targetDateDuBon.getTime() + p.offsetMs).toISOString(),
              montant_ttc: p.montant_ttc,
              montant_ht: p.montant_ht,
              statut: "en_attente" as const,
              notes: p.notes
            }));

            await syncInterventionPayments(
              other.id,
              otherInstallments,
              targetDateDuBonIso,
              data.totalTTC,
              data.totalHT,
              false // NEVER mark as paid on cascaded other occurrences
            );
          }));

          // 3. Sync devices in interventions_materiels for other occurrences
          await supabase.from("interventions_materiels" as any).delete().in("intervention_id", otherTargetIds);
          const matIds = (data.assignedMaterials || []).map((m: any) => typeof m === "string" ? m : m.id).filter(Boolean);
          if (matIds.length > 0) {
            const bulkMatPayloads = otherTargetIds.flatMap(tId => matIds.map((mId: string) => ({
              intervention_id: tId,
              materiel_id: mId
            })));
            await supabase.from("interventions_materiels" as any).insert(bulkMatPayloads);
          }

          // 4. Bulk delete all existing child lines across other target interventions simultaneously
          await Promise.all([
            supabase.from("interventions_lignes_sur_site" as any).delete().in("intervention_id", otherTargetIds),
            supabase.from("produits_intervention" as any).delete().in("intervention_sur_site_id", otherTargetIds),
            supabase.from("inter_presta" as any).delete().in("intervention_sur_site_id", otherTargetIds)
          ]);

          // 5. Prepare bulk insert arrays for child lines on other occurrences
          const allLinesToInsert = otherTargetIds.flatMap(tId => (data.prestationsList || []).map((line: any) => ({
            intervention_id: tId,
            inter_type_id: (line.typeId && !line.typeId.startsWith("temp_")) ? line.typeId : null,
            nom_prestation: (line.nom || line.nom_prestation || "Prestation").trim(),
            prix_ht: line.is_offert ? 0 : Number(line.prix_ht) || 0,
            quantite: Number(line.quantite_heures) || 1,
            duree_minutes: line.is_hourly ? Math.round((Number(line.quantite_heures) || 1) * 60) : 0,
            is_hourly: line.is_hourly ?? false,
            is_temp: !line.typeId || line.typeId.startsWith("temp_"),
            is_aligned: !!line.is_aligned,
            is_offert: !!line.is_offert,
            remise: Number(line.remise) || 0
          })));

          const allProdsToInsert = otherTargetIds.flatMap(tId => (data.produitsList || []).map((p: any) => ({
            intervention_sur_site_id: tId,
            nom_produit: (p.nom_produit || "").trim(),
            type_transaction: p.type_transaction || "vente",
            prix_unitaire: Number(p.prix_unitaire) || 0,
            quantite: Number(p.quantite) || 1,
            materiel_id: p.materiel_id || primaryMatId || null,
            remise: Number(p.remise) || 0,
            prix_achat: Number(p.prix_achat) || 0,
            produit_type_id: p.produit_type_id || null,
            is_offert: !!p.is_offert,
            is_aligned: !!p.is_aligned
          })));

          const allPrestasToInsert = otherTargetIds.flatMap(tId => (data.partenairesList || []).filter((p: any) => p.prestataire_id).map((p: any) => ({
            intervention_sur_site_id: tId,
            prestataire_id: p.prestataire_id,
            titre_intervention: (p.titre || p.titre_intervention || "").trim() || null,
            motif: p.motif || null,
            session: p.session || false,
            date_depot_presta: p.date_depot_presta ? new Date(p.date_depot_presta).toISOString() : null,
            date_recup_presta: p.date_recup_presta ? new Date(p.date_recup_presta).toISOString() : null,
            status: p.status || "En attente",
            cout_prestation: Number(p.cout) || 0,
            prix_vente: Number((p as any).tarif_ht !== undefined ? (p as any).tarif_ht : ((p as any).prix_vente !== undefined ? (p as any).prix_vente : p.cout)) || 0,
            remise: Number(p.remise) || 0,
            is_offert: !!p.is_offert,
            devis: p.devis || null,
            date_recup_estimee: p.date_recup_estimee || null,
            date_derniere_modif: nowIso,
            derniere_modif_by: "entreprise"
          })));

          // 6. Execute all bulk inserts in parallel in 1 shot
          await Promise.all([
            allLinesToInsert.length > 0 ? supabase.from("interventions_lignes_sur_site" as any).insert(allLinesToInsert) : Promise.resolve(),
            allProdsToInsert.length > 0 ? supabase.from("produits_intervention" as any).insert(allProdsToInsert) : Promise.resolve(),
            allPrestasToInsert.length > 0 ? supabase.from("inter_presta" as any).insert(allPrestasToInsert) : Promise.resolve()
          ]);

          // 7. Sync tasks for other occurrences as uncompleted
          if (data.tasksList && data.tasksList.length > 0) {
            await supabase.from("interventions_taches" as any).delete().in("intervention_id", otherTargetIds);
            const allTasksToInsert = otherTargetIds.flatMap(tId =>
              (data.tasksList || []).map((t: any, idx: number) => ({
                intervention_id: tId,
                nom: (t.nom || "").trim(),
                description: t.description?.trim() || null,
                lien: t.lien?.trim() || null,
                ordre: idx,
                is_completed: false,
                completed_at: null,
                technicien_id: t.technicien_id || null
              }))
            );
            if (allTasksToInsert.length > 0) {
              await supabase.from("interventions_taches" as any).insert(allTasksToInsert);
            }
          }
        }

        // INT095: Synchronize recurrence parameters (endDate, frequency, dates) and occurrences across the series
        if (data.recurrenceConfig?.enabled) {
          await processInterventionRecurrence({
            interventionId: targetInter.id,
            data,
            nowIso
          });
        }
      }

      showToast(`Intervention(s) modifiée(s) avec succès ! (${scope === "single" ? "Cette occurrence" : (scope === "future" ? "Occurrences futures" : "Toute la série")})`, "success");
      setCascadeEditModal({ isOpen: false, pendingData: null, targetInter: null });
      setIsEditModalOpen(false);
      await loadData();
      if (activeTab === "paiements") {
        await fetchDirectPayments();
      }
    } catch (err: any) {
      console.error("Error executing cascade edit:", err);
      showToast(`Erreur lors de la modification : ${err.message || err}`, "error");
    }
  };

  // Handle Print of Intervention Client Sheet A4 & QR Code
  const handlePrintIntervention = (inter: Intervention) => {
    const mats = getInterventionDevices(inter);
    const client = clients.find(c => c.id === (inter.client_id || inter.clients?.id || (mats[0] as any)?.client_id || (mats[0] as any)?.clients?.id)) || inter.clients || (mats[0] as any)?.clients;
    const prods = produitsInterventionList.filter(p => p.intervention_sur_site_id === inter.id);
    const prestas = inter.interventions_lignes_sur_site || [];
    const tickets = allMagicTickets.filter(t => t.intervention_id === inter.id);
    const rawAbos = allAbonnements.filter(a => a.intervention_id === inter.id);
    const abos = rawAbos.map((a: any) => ({
      ...a,
      date_end: a.date_end || a.packs?.date_end,
      nom_abonnement: a.nom_abonnement || a.packs?.nom || "AntiVirus BDF",
      pack_nom: a.packs?.nom || a.pack_nom || "",
      is_offert: !!(a.is_offert || a.is_gift)
    }));
    const parts = interPrestaList.filter(p => p.intervention_sur_site_id === inter.id);

    setClientSheetPrintModalData({
      isOpen: true,
      intervention: inter,
      client: client || null,
      materiel: mats[0] || null,
      prestations: prestas,
      produits: prods,
      tickets,
      abonnements: abos,
      partenaires: parts
    });
  };

  // Handle Duplication of an Intervention
  const handleDuplicateIntervention = async (inter: Intervention) => {
    try {
      showToast("Duplication de l'intervention...", "info");

      // 1. Fetch child lines of this intervention
      const [
        { data: linesData },
        { data: prestasData },
        { data: prodsData }
      ] = await Promise.all([
        supabase.from("interventions_lignes_sur_site" as any).select("*").eq("intervention_id", inter.id),
        supabase.from("inter_presta" as any).select("*").eq("intervention_sur_site_id", inter.id),
        supabase.from("produits_intervention" as any).select("*").eq("intervention_sur_site_id", inter.id)
      ]);

      const nowIso = new Date().toISOString();
      const linesList = ((linesData as any[]) || []);
      const prestasList = ((prestasData as any[]) || []);
      const prodsList = ((prodsData as any[]) || []);

      // Calculate accurate financial totals (excluding uncopied subscriptions/tickets)
      const srvTotal = linesList.reduce((acc: number, l: any) => {
        if (l.is_offert) return acc;
        const u = (Number(l.prix_ht) || 0) - (Number(l.remise) || 0);
        return acc + u * (Number(l.quantite) || 1);
      }, 0);

      const prodTotal = prodsList.reduce((acc: number, p: any) => {
        if (p.is_offert) return acc;
        const u = (Number(p.prix_unitaire) || 0) - (Number(p.remise) || 0);
        const lineTotal = u * (Number(p.quantite) || 1);
        return acc + (p.type_transaction === "reprise" ? -lineTotal : lineTotal);
      }, 0);

      const prestaTotal = prestasList.reduce((acc: number, p: any) => {
        if (p.is_offert) return acc;
        const u = (Number(p.prix_vente !== undefined && p.prix_vente !== null ? p.prix_vente : p.cout_prestation) || 0) - (Number(p.remise) || 0);
        return acc + Math.max(0, u);
      }, 0);

      const chargesPresta = prestasList.reduce((acc: number, p: any) => {
        return acc + (Number(p.cout_prestation) || 0);
      }, 0);

      const chargesProds = prodsList.reduce((acc: number, p: any) => {
        return acc + (Number(p.prix_achat) || 0) * (Number(p.quantite) || 1);
      }, 0);

      const newTotalHT = srvTotal + prodTotal + prestaTotal;
      const totalChargesHT = chargesPresta + chargesProds;
      const totalMargeHT = newTotalHT - totalChargesHT;

      const isSansTva = !!inter.is_sans_tva || !!inter.is_trsh;
      const newTotalTTC = isSansTva ? newTotalHT : Math.round(newTotalHT * 1.20 * 100) / 100;

      // 2. Insert new duplicated intervention header (copy invoice number and recalculated totals)
      const { data: newInter, error: insErr } = await supabase
        .from("interventions_sur_site" as any)
        .insert([{
          client_id: inter.client_id || null,
          date_du_bon: inter.date_du_bon || inter.created_at || nowIso,
          date_retour_estimee: inter.date_retour_estimee || null,
          beneficiaire_id: inter.beneficiaire_id || null,
          vendeur_id: inter.vendeur_id || null,
          technicien_id: inter.technicien_id || null,
          notes: inter.notes || null,
          is_trsh: !!inter.is_trsh,
          is_sans_tva: !!inter.is_sans_tva,
          total_ca_ht: newTotalHT,
          ca_prestations_ht: srvTotal,
          ca_produits_ht: prodTotal,
          ca_antivirus_ht: 0,
          ca_tickets_ht: 0,
          total_charges_ht: totalChargesHT,
          total_marge_ht: totalMargeHT,
          charges_prestations_ht: chargesPresta
        }])
        .select()
        .single();

      if (insErr) throw insErr;
      const newInterId = (newInter as any)?.id;
      if (!newInterId) throw new Error("Impossible de récupérer l'ID de la nouvelle intervention.");

      // Clone linked devices into interventions_materiels
      const matsToCopy = getInterventionDevices(inter);
      if (matsToCopy.length > 0) {
        await supabase.from("interventions_materiels" as any).insert(
          matsToCopy.map((m: any) => ({
            intervention_id: newInterId,
            materiel_id: m.id
          }))
        );
      }

      // 3. Insert default pending payment installment with recalculated totals
      await supabase.from("paiement_interventions" as any).insert([{
        intervention_id: newInterId,
        date_paiement: inter.date_du_bon || inter.created_at || nowIso,
        montant_ttc: newTotalTTC,
        montant_ht: newTotalHT,
        statut: "en_attente",
        notes: "Paiement comptant"
      }]);

      // 4. Clone child service lines
      if (linesList.length > 0) {
        const clonedLines = linesList.map((l: any) => ({
          intervention_id: newInterId,
          inter_type_id: l.inter_type_id,
          nom_prestation: l.nom_prestation,
          prix_ht: l.prix_ht,
          quantite: l.quantite,
          duree_minutes: l.duree_minutes,
          is_hourly: l.is_hourly,
          is_temp: l.is_temp,
          is_aligned: l.is_aligned,
          is_offert: l.is_offert,
          remise: l.remise
        }));
        await supabase.from("interventions_lignes_sur_site" as any).insert(clonedLines);
      }

      // 4. Clone partner lines
      if (prestasList.length > 0) {
        const clonedPrestas = prestasList.map((p: any) => ({
          intervention_sur_site_id: newInterId,
          prestataire_id: p.prestataire_id,
          titre_intervention: p.titre_intervention,
          motif: p.motif,
          session: p.session,
          date_depot_presta: p.date_depot_presta,
          date_recup_presta: p.date_recup_presta,
          status: p.status || "En attente",
          cout_prestation: p.cout_prestation,
          prix_vente: p.prix_vente,
          remise: p.remise,
          is_offert: p.is_offert,
          devis: p.devis,
          date_recup_estimee: p.date_recup_estimee,
          date_derniere_modif: nowIso,
          derniere_modif_by: "entreprise"
        }));
        await supabase.from("inter_presta" as any).insert(clonedPrestas);
      }

      // 5. Clone products
      if (prodsList.length > 0) {
        const clonedProds = prodsList.map((p: any) => ({
          intervention_sur_site_id: newInterId,
          nom_produit: p.nom_produit,
          type_transaction: p.type_transaction,
          prix_unitaire: p.prix_unitaire,
          quantite: p.quantite,
          materiel_id: p.materiel_id,
          remise: p.remise,
          is_offert: p.is_offert,
          is_aligned: p.is_aligned,
          prix_achat: p.prix_achat,
          produit_type_id: p.produit_type_id
        }));
        await supabase.from("produits_intervention" as any).insert(clonedProds);
      }

      const { data: origVenteAbos } = await supabase
        .from("abonnements_vente_intervention" as any)
        .select("*")
        .eq("intervention_sur_site_id", inter.id);
      if (origVenteAbos && origVenteAbos.length > 0) {
        const clonedVenteAbos = origVenteAbos.map((av: any) => ({
          intervention_sur_site_id: newInterId,
          abonnement_vente_type_id: av.abonnement_vente_type_id,
          nom_abonnement: av.nom_abonnement,
          description: av.description,
          prix_unitaire: av.prix_unitaire,
          prix_achat: av.prix_achat,
          quantite: av.quantite,
          remise: av.remise,
          frequence: av.frequence,
          date_debut: av.date_debut,
          date_fin: av.date_fin,
          is_offert: av.is_offert,
          is_aligned: av.is_aligned
        }));
        await supabase.from("abonnements_vente_intervention" as any).insert(clonedVenteAbos);
      }

      await loadData();
      setJustDuplicatedId(newInterId);
      showToast("Intervention dupliquée avec succès !", "success");
    } catch (err: any) {
      console.error("Error duplicating intervention:", err);
      showToast(`Erreur lors de la duplication : ${err.message || err}`, "error");
    }
  };

  // Handle Delete (Checks for recurring series)
  const handleDelete = (id: string) => {
    const inter = interventions.find(i => i.id === id);
    if (inter && inter.recurring_group_id) {
      setCascadeDeleteModal({
        isOpen: true,
        targetInter: inter
      });
      return;
    }

    setDeleteConfirmModal({
      isOpen: true,
      title: "Supprimer l'intervention et ses éléments",
      message: "Attention : La suppression de cette intervention entraînera la SUPPRESSION DÉFINITIVE de tous ses éléments associés (Abonnements AntiVirus BDF, Tickets Magic, Prestations et Produits vendus) dans l'ensemble des modules.",
      onConfirm: () => executeDeleteIntervention(id)
    });
  };

  // Execute cascade delete
  const executeCascadeDelete = async (scope: CascadeScope) => {
    try {
      const targetInter = cascadeDeleteModal.targetInter;
      if (!targetInter) return;

      if (scope === "single" || !targetInter.recurring_group_id) {
        await executeDeleteIntervention(targetInter.id, false);
      } else {
        let query = supabase
          .from("interventions_sur_site" as any)
          .select("id")
          .eq("recurring_group_id", targetInter.recurring_group_id);

        if (scope === "future" && targetInter.date_du_bon) {
          query = query.gte("date_du_bon", targetInter.date_du_bon);
        }

        const { data: matchedInters, error: matchErr } = await query;
        if (matchErr) throw matchErr;

        const targetIds: string[] = ((matchedInters as any[]) || []).map((m: any) => m.id);
        if (targetIds.length > 0) {
          const targetIdsSet = new Set(targetIds);
          setInterventions(prev => prev.filter(i => !targetIdsSet.has(i.id)));
          setProduitsInterventionList(prev => prev.filter(p => !p.intervention_sur_site_id || !targetIdsSet.has(p.intervention_sur_site_id)));
          setInterPrestaList(prev => prev.filter(p => !p.intervention_sur_site_id || !targetIdsSet.has(p.intervention_sur_site_id)));
          setAllAbonnements(prev => prev.filter(a => !a.intervention_id || !targetIdsSet.has(a.intervention_id)));
          setAllMagicTickets(prev => prev.filter(t => !t.intervention_id || !targetIdsSet.has(t.intervention_id)));
          setAllPayments(prev => prev.filter(p => !p.intervention_id || !targetIdsSet.has(p.intervention_id)));

          // Batch delete all related child tables in parallel in 1 single shot
          await Promise.all([
            supabase.from("abonnements" as any).delete().in("intervention_id", targetIds),
            supabase.from("magic_tickets" as any).delete().in("intervention_id", targetIds),
            supabase.from("magic_interventions" as any).delete().in("intervention_id", targetIds),
            supabase.from("interventions_lignes_sur_site" as any).delete().in("intervention_id", targetIds),
            supabase.from("produits_intervention" as any).delete().in("intervention_sur_site_id", targetIds),
            supabase.from("inter_presta" as any).delete().in("intervention_sur_site_id", targetIds),
            supabase.from("interventions_materiels" as any).delete().in("intervention_id", targetIds)
          ]);

          const { error: delErr } = await supabase
            .from("interventions_sur_site" as any)
            .delete()
            .in("id", targetIds);

          if (delErr) throw delErr;
        }
      }

      showToast(`Intervention(s) supprimée(s) avec succès !`, "success");
      setCascadeDeleteModal({ isOpen: false, targetInter: null });
      await loadData(false);
    } catch (err: any) {
      console.error("Error executing cascade delete:", err);
      showToast(`Erreur lors de la suppression : ${err.message || err}`, "error");
      await loadData(false);
    }
  };

  const executeDeleteIntervention = async (id: string, shouldReload: boolean = true) => {
    try {
      // Optimistic dynamic removal immediately
      setInterventions(prev => prev.filter(i => i.id !== id));
      setProduitsInterventionList(prev => prev.filter(p => p.intervention_sur_site_id !== id));
      setInterPrestaList(prev => prev.filter(p => p.intervention_sur_site_id !== id));
      setAllAbonnements(prev => prev.filter(a => a.intervention_id !== id));
      setAllMagicTickets(prev => prev.filter(t => t.intervention_id !== id));
      setAllPayments(prev => prev.filter(p => p.intervention_id !== id));

      // 1. Delete linked elements in parallel
      await Promise.all([
        supabase.from("abonnements" as any).delete().eq("intervention_id", id),
        supabase.from("magic_tickets" as any).delete().eq("intervention_id", id),
        supabase.from("magic_interventions" as any).delete().eq("intervention_id", id),
        supabase.from("interventions_lignes_sur_site" as any).delete().eq("intervention_id", id),
        supabase.from("produits_intervention" as any).delete().eq("intervention_sur_site_id", id),
        supabase.from("inter_presta" as any).delete().eq("intervention_sur_site_id", id),
        supabase.from("interventions_materiels" as any).delete().eq("intervention_id", id)
      ]);

      // 2. Delete header record in interventions_sur_site
      const { error } = await supabase
        .from("interventions_sur_site" as any)
        .delete()
        .eq("id", id);

      if (error) throw error;

      showToast("Intervention supprimée avec succès !");
      if (shouldReload) await loadData(false);
    } catch (err: any) {
      console.error(err);
      showToast(`Erreur lors de la suppression : ${err.message || err}`, "error");
      await loadData(false);
    }
  };

  // Toggle single intervention selection (INT063)
  const handleToggleSelectIntervention = (id: string, e?: React.MouseEvent | React.ChangeEvent) => {
    if (e) e.stopPropagation();
    setSelectedInterventionIds(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  // Toggle select all on current paginated page (INT063)
  const handleToggleSelectCurrentPage = () => {
    const currentPageIds = paginatedInterventions.map(i => i.id);
    const isAllCurrentPageSelected = currentPageIds.length > 0 && currentPageIds.every(id => selectedInterventionIds.includes(id));

    if (isAllCurrentPageSelected) {
      setSelectedInterventionIds(prev => prev.filter(id => !currentPageIds.includes(id)));
    } else {
      setSelectedInterventionIds(prev => Array.from(new Set([...prev, ...currentPageIds])));
    }
  };

  // Select all filtered items across all pages (INT063)
  const handleSelectAllFiltered = () => {
    const allFilteredIds = processedInterventions.map(i => i.id);
    setSelectedInterventionIds(allFilteredIds);
  };

  // Clear selection (INT063)
  const handleClearSelection = () => {
    setSelectedInterventionIds([]);
  };

  // Trigger Bulk Delete with custom confirmation modal (INT063)
  const handleRequestBulkDelete = () => {
    if (selectedInterventionIds.length === 0) return;
    const count = selectedInterventionIds.length;
    const idsToDelete = [...selectedInterventionIds];

    setDeleteConfirmModal({
      isOpen: true,
      title: `Supprimer ${count} intervention(s)`,
      message: `Êtes-vous sûr de vouloir supprimer définitivement ces ${count} interventions sélectionnées ? Cette action est irréversible et supprimera également l'ensemble des règlements, lignes, produits et tâches associés.`,
      onConfirm: async () => {
        try {
          // Optimistic removal
          setInterventions(prev => prev.filter(i => !idsToDelete.includes(i.id)));
          setProduitsInterventionList(prev => prev.filter(p => !p.intervention_sur_site_id || !idsToDelete.includes(p.intervention_sur_site_id)));
          setInterPrestaList(prev => prev.filter(p => !p.intervention_sur_site_id || !idsToDelete.includes(p.intervention_sur_site_id)));
          setAllAbonnements(prev => prev.filter(a => !a.intervention_id || !idsToDelete.includes(a.intervention_id)));
          setAllMagicTickets(prev => prev.filter(t => !t.intervention_id || !idsToDelete.includes(t.intervention_id)));
          setAllPayments(prev => prev.filter(p => !p.intervention_id || !idsToDelete.includes(p.intervention_id)));
          setSelectedInterventionIds([]);

          // Cascade delete child tables in parallel
          await Promise.all([
            supabase.from("abonnements" as any).delete().in("intervention_id", idsToDelete),
            supabase.from("magic_tickets" as any).delete().in("intervention_id", idsToDelete),
            supabase.from("magic_interventions" as any).delete().in("intervention_id", idsToDelete),
            supabase.from("interventions_lignes_sur_site" as any).delete().in("intervention_id", idsToDelete),
            supabase.from("produits_intervention" as any).delete().in("intervention_sur_site_id", idsToDelete),
            supabase.from("inter_presta" as any).delete().in("intervention_sur_site_id", idsToDelete),
            supabase.from("interventions_materiels" as any).delete().in("intervention_id", idsToDelete),
            supabase.from("paiement_interventions" as any).delete().in("intervention_id", idsToDelete),
            supabase.from("interventions_taches" as any).delete().in("intervention_id", idsToDelete),
            supabase.from("intervention_tasks" as any).delete().in("intervention_id", idsToDelete),
          ]);

          // Delete parent intervention records
          const { error } = await supabase
            .from("interventions_sur_site" as any)
            .delete()
            .in("id", idsToDelete);

          if (error) throw error;
          showToast(`${count} intervention(s) supprimée(s) avec succès !`);
          await loadData(false);
        } catch (err: any) {
          console.error("Bulk delete error:", err);
          showToast(`Erreur lors de la suppression groupée : ${err.message || err}`, "error");
          await loadData(false);
        }
      }
    });
  };

  // Bulk Payment Validation (INT066)
  const handleConfirmBulkValidatePayments = async () => {
    try {
      const ids = bulkValidatePaymentsModal.interventionIds;
      if (ids.length === 0) return;
      const nowIso = new Date().toISOString();

      // 1. Optimistic update of local allPayments
      setAllPayments(prev =>
        prev.map(p => {
          if (ids.includes(p.intervention_id)) {
            return {
              ...p,
              statut: "paye",
              date_paiement: p.date_paiement || nowIso
            };
          }
          return p;
        })
      );

      // 2. Fetch existing payments for these IDs
      const { data: existingPayments } = await supabase
        .from("paiement_interventions" as any)
        .select("id, intervention_id")
        .in("intervention_id", ids);

      const existingInterIds = new Set(((existingPayments as any[]) || []).map((p: any) => p.intervention_id));
      const missingIds = ids.filter(id => !existingInterIds.has(id));

      // Update existing payment rows to 'paye'
      if (existingPayments && existingPayments.length > 0) {
        await supabase
          .from("paiement_interventions" as any)
          .update({
            statut: "paye"
          })
          .in("intervention_id", ids);
      }

      // Create missing default paid rows for interventions that had no payment record yet
      if (missingIds.length > 0) {
        const missingInserts = missingIds.map(interId => {
          const inter = interventions.find(i => i.id === interId);
          const amounts = inter ? getInterventionAmounts(inter) : { displayTTC: 0, caHT: 0 };
          return {
            intervention_id: interId,
            date_paiement: inter?.date_du_bon || nowIso,
            montant_ttc: amounts.displayTTC,
            montant_ht: amounts.caHT,
            statut: "paye",
            notes: "Échéance 1/1"
          };
        });
        await supabase.from("paiement_interventions" as any).insert(missingInserts);
      }

      showToast(`Paiements validés pour ${ids.length} intervention(s) !`, "success");
      setBulkValidatePaymentsModal({ isOpen: false, count: 0, interventionIds: [] });
      await loadData(false);
    } catch (err: any) {
      console.error("Error bulk validating payments:", err);
      showToast(`Erreur lors de la validation des paiements : ${err.message || err}`, "error");
      await loadData(false);
    }
  };

  // Bulk Complete Interventions (INT066)
  const handleConfirmBulkCompleteInterventions = async () => {
    try {
      const ids = bulkCompleteModal.interventionIds;
      if (ids.length === 0) return;
      const dateOption = bulkCompleteModal.dateOption;
      const nowIso = new Date().toISOString();

      const targetInters = interventions.filter(i => ids.includes(i.id));

      // 1. Optimistic update
      setInterventions(prev =>
        prev.map(i => {
          if (ids.includes(i.id)) {
            let targetDate = nowIso;
            if (dateOption === "start_date") {
              targetDate = i.date_du_bon || nowIso;
            } else if (dateOption === "estimated_date") {
              targetDate = i.date_retour_estimee || i.date_du_bon || nowIso;
            }
            return {
              ...i,
              is_termine: true,
              date_retrait: targetDate
            };
          }
          return i;
        })
      );

      // 2. Database update per target intervention
      await Promise.all(
        targetInters.map(async (inter) => {
          let targetDate = nowIso;
          if (dateOption === "start_date") {
            targetDate = inter.date_du_bon || nowIso;
          } else if (dateOption === "estimated_date") {
            targetDate = inter.date_retour_estimee || inter.date_du_bon || nowIso;
          }

          await supabase
            .from("interventions_sur_site" as any)
            .update({
              is_termine: true,
              date_retrait: targetDate
            })
            .eq("id", inter.id);
        })
      );

      showToast(`${ids.length} intervention(s) marquée(s) comme terminée(s) !`, "success");
      setBulkCompleteModal({ isOpen: false, count: 0, interventionIds: [], dateOption: "start_date" });
      await loadData(false);
    } catch (err: any) {
      console.error("Error bulk completing interventions:", err);
      showToast(`Erreur lors de la clôture des interventions : ${err.message || err}`, "error");
      await loadData(false);
    }
  };

  const handleAddEditInterLine = (it: InterventionType) => {
    const isOffert = it.nom.toLowerCase().includes("offerte") || it.nom.toLowerCase().includes("offert") || it.prix_ht === 0;
    const isBeneficiaryAutoAE = !!technicians.find(t => t.id === editForm.beneficiaire_id)?.is_auto_entrepreneur;
    if (editInterLines.some(l => l.typeId === it.id)) {
      setEditInterLines(prev => prev.map(l => l.typeId === it.id ? { ...l, hours: (typeof l.hours === "number" ? l.hours : 0) + 1 } : l));
    } else {
      setEditInterLines(prev => [...prev, {
        typeId: it.id,
        nom: it.nom,
        prix_ht: isOffert ? 0 : it.prix_ht,
        hours: 1,
        minutes: "",
        is_hourly: it.is_hourly ?? false,
        is_aligned: isBeneficiaryAutoAE,
        is_offert: isOffert
      }]);
    }
    setInterSearchQuery("");
    setShowInterDropdown(false);
  };

  const handleRemoveEditInterLine = (typeId: string) => {
    setEditInterLines(prev => prev.filter(l => l.typeId !== typeId));
  };

  const editTotalPriceHT = useMemo(() => {
    return editInterLines.reduce((acc, line) => {
      const h = line.hours === "" ? 0 : Number(line.hours);
      const m = line.minutes === "" ? 0 : Number(line.minutes);
      const decimalQty = line.is_hourly ? (h + (m / 60)) : h;
      return acc + (line.prix_ht * decimalQty);
    }, 0);
  }, [editInterLines]);

  const editTotalPriceTTC = useMemo(() => {
    return editTotalPriceHT * 1.20;
  }, [editTotalPriceHT]);

  const handleOpenPrestaTypeEdit = (pt: InterventionType) => {
    setEditingPrestaType(pt);
    setPrestaTypeForm({
      id: pt.id,
      nom: pt.nom || "",
      prix_ht: pt.prix_ht || 0,
      is_hourly: !!pt.is_hourly
    });
    setIsPrestaEditModalOpen(true);
  };

  const handlePrestaTypeSaveRequest = (e: React.FormEvent) => {
    e.preventDefault();
    setIsPrestaConfirmOpen(true);
  };

  const handleConfirmPrestaTypeSave = async () => {
    try {
      const updateData = {
        nom: prestaTypeForm.nom,
        prix_ht: Number(prestaTypeForm.prix_ht),
        is_hourly: prestaTypeForm.is_hourly
      };

      const { data, error } = await supabase
        .from("interventions_types_sur_site")
        .update(updateData)
        .eq("id", prestaTypeForm.id)
        .select();

      if (error) {
        console.error("Erreur de mise à jour Supabase :", error);
        throw new Error(error.message);
      }

      if (!data || data.length === 0) {
        console.error("Supabase UPDATE : 0 ligne modifiée. Les politiques RLS (Row Level Security) de la base de données bloquent l'UPDATE sur 'interventions_types_sur_site'.");
        throw new Error("Mise à jour bloquée par les règles RLS de la base de données (0 ligne modifiée). Vérifiez les politiques RLS.");
      }

      showToast("Prestation type modifiée avec succès en base de données !");
      setIsPrestaConfirmOpen(false);
      setIsPrestaEditModalOpen(false);
      setEditingPrestaType(null);
      await loadData();
    } catch (err: any) {
      console.error("Erreur lors de la modification de la prestation type :", err);
      showToast(`Erreur Base de Données : ${err.message}`, "error");
    }
  };

  const handlePrestaTypeDelete = async (id: string) => {
    const typeObj = interTypes.find(t => t.id === id);
    setDeleteConfirmModal({
      isOpen: true,
      title: "Masquer / Supprimer la prestation type",
      message: `Êtes-vous sûr de vouloir masquer / supprimer la prestation type "${typeObj?.nom || ""}" ?`,
      onConfirm: () => executePrestaTypeDelete(id)
    });
  };

  const executePrestaTypeDelete = async (id: string) => {
    try {
      const { data, error } = await supabase
        .from("interventions_types_sur_site")
        .update({ is_archived: true } as any)
        .eq("id", id)
        .select();

      if (error) {
        console.error("Erreur de suppression/masquage Supabase :", error);
        throw new Error(error.message);
      }

      if (!data || data.length === 0) {
        console.error("Supabase UPDATE : 0 ligne modifiée. RLS bloquant la modification de 'is_archived' sur 'interventions_types_sur_site'.");
        throw new Error("Masquage bloqué par les règles RLS de la base de données (0 ligne modifiée).");
      }

      addArchivedPrestaTypeId(id);
      showToast("Prestation type supprimée avec succès !");
      await loadData();
    } catch (err: any) {
      console.error("Erreur lors de la suppression en base de données :", err);
      showToast(`Erreur Base de Données : ${err.message}`, "error");
    }
  };

  // Filtered active presta types for dropdown search inside modal
  const filteredInterTypes = React.useMemo(() => {
    if (dbFilteredInterTypes.length > 0) return dbFilteredInterTypes;
    const activeTypes = interTypes.filter(t => !t.is_archived);
    if (!interSearchQuery.trim()) return activeTypes;
    const q = interSearchQuery.toLowerCase().trim();
    return activeTypes.filter(t => t.nom.toLowerCase().includes(q));
  }, [dbFilteredInterTypes, interTypes, interSearchQuery]);

  // Filtered materials for edit form based on selected client
  const formFilteredMaterials = React.useMemo(() => {
    if (!editForm.client_id) return [];
    return materiels.filter(m => m.client_id === editForm.client_id);
  }, [editForm.client_id, materiels]);

  // Helper technician names dictionary (prenom / pseudo only)
  const techMap = React.useMemo(() => {
    const map: Record<string, string> = {};
    technicians.forEach(t => {
      map[t.id] = t.prenom || t.nom;
    });
    return map;
  }, [technicians]);

  // Helper technician color & pseudo styling
  const getTechInfo = (techId?: string | null) => {
    if (!techId) return { name: "Non assigné", badge: "bg-gray-800/40 text-gray-400 border-gray-700", text: "text-gray-400", bg: "bg-gray-800/30" };
    const tech = technicians.find(t => t.id === techId);
    const name = tech?.prenom || tech?.nom || "Inconnu";
    const lower = name.toLowerCase();

    if (lower.includes("christophe") || lower.includes("chris")) {
      return { name, badge: "bg-blue-950/70 text-blue-300 border-blue-800/90", text: "text-blue-400", bg: "bg-blue-950/40" };
    } else if (lower.includes("diego")) {
      return { name, badge: "bg-amber-950/70 text-amber-300 border-amber-800/90", text: "text-amber-400", bg: "bg-amber-950/40" };
    } else if (lower.includes("julen")) {
      return { name, badge: "bg-emerald-950/70 text-emerald-300 border-emerald-800/90", text: "text-emerald-400", bg: "bg-emerald-950/40" };
    } else if (lower.includes("damien")) {
      return { name, badge: "bg-purple-950/70 text-purple-300 border-purple-800/90", text: "text-purple-400", bg: "bg-purple-950/40" };
    }
    return { name, badge: "bg-sky-950/70 text-sky-300 border-sky-800/90", text: "text-sky-400", bg: "bg-sky-950/40" };
  };

  // Handle Save New Produit Type
  const handleSaveNewProduitType = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (!produitTypeForm.nom.trim()) {
        showToast("Veuillez saisir un nom pour le produit / appareil type", "error");
        return;
      }
      const { error } = await supabase
        .from("produits_types" as any)
        .insert([{
          nom: produitTypeForm.nom.trim(),
          prix_vente_ht: Number(produitTypeForm.prix_vente_ht) || 0,
          prix_achat_ht: Number(produitTypeForm.prix_achat_ht) || 0
        }]);
      if (error) throw error;
      showToast("Produit / Appareil type créé avec succès !");
      setIsAddProduitTypeModalOpen(false);
      setProduitTypeForm({ nom: "", prix_vente_ht: 0, prix_achat_ht: 0 });
      const { data: ptData } = await supabase.from("produits_types" as any).select("*").order("nom", { ascending: true });
      setProduitsTypes((ptData as any) || []);
    } catch (err: any) {
      console.error(err);
      showToast(`Erreur lors de la création : ${err.message}`, "error");
    }
  };

  // Handle Edit Produit Type
  const handleOpenEditProduitType = (pt: ProduitType) => {
    setEditingProduitType(pt);
    setProduitTypeForm({
      nom: pt.nom,
      prix_vente_ht: pt.prix_vente_ht || 0,
      prix_achat_ht: pt.prix_achat_ht || 0
    });
    setIsEditProduitTypeModalOpen(true);
  };

  const handleUpdateProduitType = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (!editingProduitType) return;
      if (!produitTypeForm.nom.trim()) {
        showToast("Veuillez saisir un nom pour le produit / appareil type", "error");
        return;
      }
      const { error } = await supabase
        .from("produits_types" as any)
        .update({
          nom: produitTypeForm.nom.trim(),
          prix_vente_ht: Number(produitTypeForm.prix_vente_ht) || 0,
          prix_achat_ht: Number(produitTypeForm.prix_achat_ht) || 0
        })
        .eq("id", editingProduitType.id);
      if (error) throw error;
      showToast("Produit / Appareil type mis à jour avec succès !");
      setIsEditProduitTypeModalOpen(false);
      setEditingProduitType(null);
      const { data: ptData } = await supabase.from("produits_types" as any).select("*").order("nom", { ascending: true });
      setProduitsTypes((ptData as any) || []);
    } catch (err: any) {
      console.error(err);
      showToast(`Erreur lors de la mise à jour : ${err.message}`, "error");
    }
  };

  // Handle Delete Produit Type
  const handleDeleteProduitType = (pt: ProduitType) => {
    setDeleteConfirmModal({
      isOpen: true,
      title: "Supprimer le produit / appareil type",
      message: `Êtes-vous sûr de vouloir supprimer le produit type "${pt.nom}" ?`,
      onConfirm: async () => {
        try {
          const { error } = await supabase
            .from("produits_types" as any)
            .delete()
            .eq("id", pt.id);
          if (error) throw error;
          showToast("Produit / Appareil type supprimé avec succès !");
          const { data: ptData } = await supabase.from("produits_types" as any).select("*").order("nom", { ascending: true });
          setProduitsTypes((ptData as any) || []);
        } catch (err: any) {
          console.error(err);
          showToast(`Erreur lors de la suppression : ${err.message}`, "error");
        }
      }
    });
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">


      {/* 1. MOBILE STREAMLINED HEADER (< md) */}
      <div className="block md:hidden space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h1
            onDoubleClick={() => setActiveTab(prev => prev === "paiements" ? "interventions" : "paiements")}
            className="text-2xl font-black text-white tracking-tight cursor-pointer"
            title="Double-clic pour basculer"
          >
            {activeTab === "paiements" ? "Paiements" : "Interventions"}
          </h1>
          <span className="text-[11px] font-mono text-[#8b949e] bg-[#161b22] px-2.5 py-1 rounded-lg border border-[#30363d]">
            {activeTab === "paiements" ? `${filteredPayments.length} paiements` : `${processedInterventions.length} total`}
          </span>
        </div>

        {/* Mobile Tab Switcher */}
        <div className="grid grid-cols-2 gap-1.5 bg-[#161b22] p-1 rounded-xl border border-[#30363d]">
          <button
            type="button"
            onClick={() => { setActiveTab("interventions"); setCurrentPage(1); }}
            className={`py-1.5 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${activeTab === "interventions"
                ? "bg-blue-600 text-white shadow-md shadow-blue-900/30"
                : "text-[#8b949e] hover:text-white"
              }`}
          >
            <Briefcase className="w-3.5 h-3.5" />
            <span>Interventions</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-blue-950/80 border border-blue-400/30 text-blue-200">
              {processedInterventions.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => { setActiveTab("paiements"); setPaymentsPage(1); }}
            className={`py-1.5 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${activeTab === "paiements"
                ? "bg-emerald-600 text-white shadow-md shadow-emerald-900/30"
                : "text-[#8b949e] hover:text-white"
              }`}
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>Paiements</span>
            {activeTab === "paiements" && (
              <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-emerald-950/80 border border-emerald-400/30 text-emerald-200">
                {filteredPayments.length}
              </span>
            )}
          </button>
        </div>

        {/* Compact search bar + Add button on the exact same row */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="absolute left-3 top-3 w-4 h-4 text-[#8b949e]" />
            <input
              type="text"
              placeholder="Rechercher client, facture, appareil..."
              value={filterClient || filterMaterial || ""}
              onChange={(e) => {
                const val = e.target.value;
                setFilterClient(val);
                setFilterMaterial(val);
                setCurrentPage(1);
                setPaymentsPage(1);
              }}
              className="w-full bg-[#161b22] border border-[#30363d] rounded-xl pl-9 pr-8 py-2.5 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-blue-500 shadow-inner"
            />
            {(filterClient || filterMaterial) && (
              <button
                type="button"
                onClick={() => {
                  setFilterClient("");
                  setFilterMaterial("");
                  setCurrentPage(1);
                  setPaymentsPage(1);
                }}
                className="absolute right-2.5 top-2.5 p-1 text-[#8b949e] hover:text-white rounded-lg cursor-pointer"
                title="Effacer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <Link
            href="/"
            className="bg-blue-600 hover:bg-blue-500 text-white px-3.5 py-2.5 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all shadow-lg shadow-blue-600/25 shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[3]" />
            <span>Nouveau</span>
          </Link>
        </div>
      </div>

      {/* 2. DESKTOP FULL HEADER & ADVANCED FILTERS (>= md) */}
      <div className="hidden md:block space-y-6">
        {/* HEADER SECTION */}
        <div className="bg-[#161b22] border border-[#30363d] p-5 rounded-2xl shadow-xl flex justify-between items-center">
          <div>
            <h2
              onDoubleClick={() => setActiveTab(prev => prev === "paiements" ? "interventions" : "paiements")}
              className="text-3xl font-black text-white tracking-tight flex items-center gap-2.5 select-none cursor-pointer group"
              title="Double-clic pour basculer entre Interventions et Tableau des Factures"
            >
              {activeTab === "paiements" ? (
                <>
                  <CreditCard className="w-8 h-8 text-emerald-400" />
                  <span>Tableau des Factures</span>
                </>
              ) : (
                <>
                  <Briefcase className="w-8 h-8 text-blue-500" />
                  <span>Interventions</span>
                </>
              )}
            </h2>
            <p className="text-xs text-[#8b949e] mt-1">
              {activeTab === "paiements"
                ? "Consultez, filtrez et gérez les factures et règlements"
                : "Gérez, filtrez et modifiez l'intégralité des bons d'interventions sur site (Double-clic pour basculer vers les factures)"}
            </p>
          </div>

          <div className="flex items-center gap-3">
            {/* Tab Switcher */}
            <div className="flex items-center gap-1.5 bg-[#0d1117] p-1.5 rounded-xl border border-[#30363d]">
              <button
                type="button"
                onClick={() => { setActiveTab("interventions"); setCurrentPage(1); }}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${activeTab === "interventions"
                    ? "bg-blue-600 text-white shadow-md shadow-blue-900/30 ring-1 ring-blue-400/50"
                    : "text-[#8b949e] hover:text-white hover:bg-[#161b22]"
                  }`}
              >
                <Briefcase className="w-4 h-4" />
                <span>Interventions</span>
              </button>

              <button
                type="button"
                onClick={() => { setActiveTab("paiements"); setPaymentsPage(1); }}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${activeTab === "paiements"
                    ? "bg-emerald-600 text-white shadow-md shadow-emerald-900/30 ring-1 ring-emerald-400/50"
                    : "text-[#8b949e] hover:text-white hover:bg-[#161b22]"
                  }`}
              >
                <CreditCard className="w-4 h-4" />
                <span>Tableau des Factures</span>
              </button>
            </div>

            {activeTab === "paiements" && (
              <button
                type="button"
                onClick={() => setIsPennylaneModalOpen(true)}
                className="px-3 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-md shadow-emerald-950/40 ring-1 ring-emerald-400/40 active:scale-95"
                title="Rapprocher les factures Pennylane avec le tableau GIP"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-200" />
                <span>Rapprochement Pennylane</span>
              </button>
            )}


            <div className="text-xs font-mono text-[#8b949e] bg-[#0d1117] border border-[#30363d] px-3 py-2 rounded-xl">
              {activeTab === "paiements"
                ? `${filteredPayments.length} paiement(s)`
                : `${processedInterventions.length} bon(s)`}
            </div>
          </div>
        </div>

        {/* FILTER BAR */}
        <div className="bg-[#161b22] border border-[#30363d] p-3.5 rounded-2xl shadow-xl space-y-3">
          {filterClientId && (
            <div className="flex items-center justify-between bg-blue-950/40 border border-blue-600/50 px-4 py-2 rounded-xl text-xs text-blue-200 animate-in fade-in">
              <div className="flex items-center gap-2">
                <User className="w-4 h-4 text-blue-400" />
                <span>Affichage restreint aux interventions du client : <strong className="text-white underline">{filterClientLabel}</strong></span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setFilterClientId(null);
                  setFilterClientLabel(null);
                  if (typeof window !== "undefined") {
                    const url = new URL(window.location.href);
                    url.searchParams.delete("clientId");
                    url.searchParams.delete("clientName");
                    window.history.replaceState({}, "", url.toString());
                  }
                }}
                className="flex items-center gap-1 bg-blue-900/60 hover:bg-blue-800 text-white px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" /> Retirer le filtre client
              </button>
            </div>
          )}

          {/* TOP ROW: Title & Reset (Left) + Quick Date Presets & Custom Range Picker (Right) */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#30363d]/60 pb-2.5">
            {/* Left: Title & Reset Button */}
            <div className="flex items-center gap-3">
              <h3 
                onDoubleClick={() => setShowInterventionStats(prev => !prev)}
                className="text-xs font-bold text-[#8b949e] hover:text-blue-300 uppercase tracking-wider cursor-pointer select-none transition-colors"
                title="Double-cliquer pour afficher/masquer les statistiques consolidées"
              >
                Filtres de recherche
              </h3>

              <button
                type="button"
                onClick={handleResetDefaultFilters}
                className="px-2.5 py-1 text-xs font-semibold text-gray-300 hover:text-white bg-[#0d1117] hover:bg-[#21262d] border border-[#30363d] hover:border-gray-500 rounded-xl transition-all cursor-pointer flex items-center gap-1.5 shadow-sm active:scale-95"
                title="Réinitialiser tous les filtres à l'état par défaut"
              >
                <RotateCcw className="w-3.5 h-3.5 text-blue-400" />
                <span>Reset défaut</span>
              </button>

              <button
                type="button"
                onClick={handleClearAllFilters}
                className="px-2.5 py-1 text-xs font-semibold text-gray-300 hover:text-white bg-[#0d1117] hover:bg-red-950/40 border border-[#30363d] hover:border-red-500/50 rounded-xl transition-all cursor-pointer flex items-center gap-1.5 shadow-sm active:scale-95"
                title="Retirer tous les filtres (y compris statut et dates par défaut)"
              >
                <X className="w-3.5 h-3.5 text-red-400" />
                <span>Retirer tous les filtres</span>
              </button>
            </div>

            {/* Right: All Time Controls (Presets + Month/Year + 2-Click Range Picker) */}
            <div className="flex items-center gap-2 flex-wrap justify-end ml-auto">
              {/* Quick Preset Buttons */}
              <div className="flex items-center gap-1 bg-[#0d1117] p-1 rounded-xl border border-[#30363d] flex-wrap">
                <button
                  type="button"
                  onClick={() => applyDatePreset("last_month")}
                  className={`px-2 py-0.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    activeDatePreset === "last_month"
                      ? "bg-blue-600 text-white shadow-sm font-bold"
                      : "text-[#8b949e] hover:text-white hover:bg-[#21262d]"
                  }`}
                >
                  Mois dernier
                </button>
                <button
                  type="button"
                  onClick={() => applyDatePreset("week")}
                  className={`px-2 py-0.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    activeDatePreset === "week"
                      ? "bg-blue-600 text-white shadow-sm font-bold"
                      : "text-[#8b949e] hover:text-white hover:bg-[#21262d]"
                  }`}
                >
                  Cette semaine
                </button>
                <button
                  type="button"
                  onClick={() => applyDatePreset("month")}
                  className={`px-2 py-0.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    activeDatePreset === "month"
                      ? "bg-blue-600 text-white shadow-sm font-bold"
                      : "text-[#8b949e] hover:text-white hover:bg-[#21262d]"
                  }`}
                >
                  Ce mois
                </button>
                <button
                  type="button"
                  onClick={() => applyDatePreset("next_month")}
                  className={`px-2 py-0.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    activeDatePreset === "next_month"
                      ? "bg-blue-600 text-white shadow-sm font-bold"
                      : "text-[#8b949e] hover:text-white hover:bg-[#21262d]"
                  }`}
                >
                  Mois suivant
                </button>
                <button
                  type="button"
                  onClick={() => applyDatePreset("year")}
                  className={`px-2 py-0.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    activeDatePreset === "year"
                      ? "bg-blue-600 text-white shadow-sm font-bold"
                      : "text-[#8b949e] hover:text-white hover:bg-[#21262d]"
                  }`}
                >
                  Cette année
                </button>

                {/* Month & Year Selectors */}
                <div className="flex items-center gap-1 pl-1 border-l border-[#30363d]/60">
                  <select
                    value={selectedMonth}
                    onChange={(e) => handleMonthYearChange(e.target.value, selectedYear)}
                    className="bg-[#161b22] border border-[#30363d] hover:border-blue-500 rounded-lg px-1.5 py-0.5 text-xs text-white focus:outline-none focus:border-blue-500 font-semibold cursor-pointer transition-colors"
                  >
                    <option value="">Par mois...</option>
                    {MONTHS_LIST.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>

                  <select
                    value={selectedYear}
                    onChange={(e) => handleMonthYearChange(selectedMonth, parseInt(e.target.value, 10))}
                    className="bg-[#161b22] border border-[#30363d] hover:border-blue-500 rounded-lg px-1.5 py-0.5 text-xs text-white focus:outline-none focus:border-blue-500 font-semibold font-mono cursor-pointer transition-colors"
                  >
                    {YEARS_LIST.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Interactive 2-click Custom Date Range Picker */}
              <CustomDateRangePicker
                startDate={filterDateFrom}
                endDate={filterDateTo}
                onChange={(start, end) => {
                  setFilterDateFrom(start);
                  setFilterDateTo(end);
                  setActiveDatePreset(null);
                  setSelectedMonth("");
                  setCurrentPage(1);
                }}
              />
            </div>
          </div>

          {/* MAIN ROW: ON >=xl (FULL SCREEN): LEFT (Techs) | MIDDLE (Search Bar) | RIGHT (Triple Buttons) */}
          {/* ON <xl (HALF SCREEN / 8:9): SEARCH BAR ON TOP, THEN 2 COLUMNS (TECHS & TRIPLE BUTTONS) */}
          <div className="flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-3 pt-0.5">
            {/* Search Bar: Full width on <xl, centered in middle on >=xl */}
            <div className="w-full xl:flex-1 xl:max-w-md xl:order-2">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => { setFilterSearch(searchInput.trim()); setCurrentPage(1); }}
                  className="absolute left-2.5 top-2 p-1 text-[#8b949e] hover:text-white rounded-lg hover:bg-[#21262d] cursor-pointer transition-colors"
                  title="Lancer la recherche (ou appuyer sur Entrée)"
                >
                  <Search className="w-4 h-4" />
                </button>
                <input
                  type="text"
                  placeholder="Rechercher client, tél, n° facture, appareil... (Entrée pour valider)"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      setFilterSearch(searchInput.trim());
                      setCurrentPage(1);
                    }
                  }}
                  className="w-full bg-[#0d1117] border border-[#30363d] focus:border-blue-500 hover:border-gray-600 rounded-xl pl-10 pr-9 py-2 text-xs text-white placeholder:text-[#8b949e] focus:outline-none shadow-inner transition-colors font-medium h-9"
                />
                {searchInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchInput("");
                      setFilterSearch("");
                      setCurrentPage(1);
                    }}
                    className="absolute right-2.5 top-2 p-1 text-[#8b949e] hover:text-white rounded-lg hover:bg-[#21262d] cursor-pointer transition-colors"
                    title="Effacer la recherche"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Sub-row for Techs and Triple Buttons on <xl, side columns on >=xl */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 w-full xl:w-auto xl:contents">
              {/* LEFT COLUMN: Vendeurs / Bénéficiaires / Techniciens */}
              <div className="w-full sm:flex-1 xl:flex-initial xl:w-72 space-y-1.5 shrink-0 xl:order-1">
                {/* Vendeur */}
                <div className="flex items-center gap-2">
                  <TechnicianRoleHint role="vendeur">
                    <div className="flex items-center justify-center w-8 h-8 rounded-xl bg-purple-950/60 border border-purple-800/60 text-purple-400 shrink-0 shadow-xs">
                      <Store className="w-4 h-4" />
                    </div>
                  </TechnicianRoleHint>
                  <select
                    value={filterVendeur}
                    onChange={(e) => { setFilterVendeur(e.target.value); setCurrentPage(1); }}
                    className="flex-1 bg-[#0d1117] border border-[#30363d] hover:border-purple-500/60 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-purple-500 transition-colors font-medium cursor-pointer"
                  >
                    <option value="">Tous les vendeurs</option>
                    {technicians.map(t => (
                      <option key={t.id} value={t.id}>{t.prenom} {t.nom}</option>
                    ))}
                  </select>
                </div>

                {/* Bénéficiaire */}
                <div className="flex items-center gap-2">
                  <TechnicianRoleHint role="beneficiaire">
                    <div className="flex items-center justify-center w-8 h-8 rounded-xl bg-emerald-950/60 border border-emerald-800/60 text-emerald-400 shrink-0 shadow-xs">
                      <UserCheck className="w-4 h-4" />
                    </div>
                  </TechnicianRoleHint>
                  <select
                    value={filterBeneficiaire}
                    onChange={(e) => { setFilterBeneficiaire(e.target.value); setCurrentPage(1); }}
                    className="flex-1 bg-[#0d1117] border border-[#30363d] hover:border-emerald-500/60 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500 transition-colors font-medium cursor-pointer"
                  >
                    <option value="">Tous les bénéficiaires</option>
                    {technicians.map(t => (
                      <option key={t.id} value={t.id}>{t.prenom} {t.nom}</option>
                    ))}
                  </select>
                </div>

                {/* Technicien (Exécutant) */}
                <div className="flex items-center gap-2">
                  <TechnicianRoleHint role="technicien">
                    <div className="flex items-center justify-center w-8 h-8 rounded-xl bg-cyan-950/60 border border-cyan-800/60 text-cyan-400 shrink-0 shadow-xs">
                      <Wrench className="w-4 h-4" />
                    </div>
                  </TechnicianRoleHint>
                  <select
                    value={filterTechnicien}
                    onChange={(e) => { setFilterTechnicien(e.target.value); setCurrentPage(1); }}
                    className="flex-1 bg-[#0d1117] border border-[#30363d] hover:border-cyan-500/60 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-500 transition-colors font-medium cursor-pointer"
                  >
                    <option value="">Tous les techniciens</option>
                    {technicians.map(t => (
                      <option key={t.id} value={t.id}>{t.prenom} {t.nom}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* RIGHT COLUMN: 3 Triple Buttons */}
              <div className="w-full sm:flex-1 xl:flex-initial xl:w-72 space-y-1.5 shrink-0 xl:order-3">
                {/* 1. Statut: [En cours | Terminées | Toutes] */}
                <div className="relative grid grid-cols-3 p-1 bg-[#0d1117] border border-[#30363d] rounded-xl select-none">
                  {/* Sliding active pill */}
                  <div
                    className={`absolute top-1 bottom-1 w-[calc((100%-8px)/3)] rounded-lg transition-all duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] shadow-md ${
                      filterStatus === "pending"
                        ? "bg-amber-600 shadow-amber-950/60"
                        : filterStatus === "completed"
                        ? "bg-emerald-600 shadow-emerald-950/60"
                        : "bg-blue-600 shadow-blue-950/60"
                    }`}
                    style={{
                      transform: `translateX(calc(${
                        filterStatus === "pending" ? 0 : filterStatus === "completed" ? 1 : 2
                      } * 100%))`,
                      left: "4px"
                    }}
                  />
                  {[
                    { id: "pending", label: "En cours" },
                    { id: "completed", label: "Terminées" },
                    { id: "all", label: "Toutes" }
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setFilterStatus(opt.id as any);
                        setCurrentPage(1);
                        setPaymentsPage(1);
                      }}
                      className={`relative z-10 px-2 py-1 text-xs font-semibold rounded-lg transition-all duration-200 cursor-pointer active:scale-95 text-center ${
                        filterStatus === opt.id
                          ? "text-white font-bold"
                          : "text-[#8b949e] hover:text-white"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {/* 2. Paiement: [En attente | Payés | Tous] */}
                <div className="relative grid grid-cols-3 p-1 bg-[#0d1117] border border-[#30363d] rounded-xl select-none">
                  {/* Sliding active pill */}
                  <div
                    className={`absolute top-1 bottom-1 w-[calc((100%-8px)/3)] rounded-lg transition-all duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] shadow-md ${
                      filterPayment === "unpaid"
                        ? "bg-rose-600 shadow-rose-950/60"
                        : filterPayment === "paid"
                        ? "bg-emerald-600 shadow-emerald-950/60"
                        : "bg-blue-600 shadow-blue-950/60"
                    }`}
                    style={{
                      transform: `translateX(calc(${
                        filterPayment === "unpaid" ? 0 : filterPayment === "paid" ? 1 : 2
                      } * 100%))`,
                      left: "4px"
                    }}
                  />
                  {[
                    { id: "unpaid", label: "En attente" },
                    { id: "paid", label: "Payés" },
                    { id: "all", label: "Tous" }
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setFilterPayment(opt.id as any);
                        setCurrentPage(1);
                      }}
                      className={`relative z-10 px-2 py-1 text-xs font-semibold rounded-lg transition-all duration-200 cursor-pointer active:scale-95 text-center ${
                        filterPayment === opt.id
                          ? "text-white font-bold"
                          : "text-[#8b949e] hover:text-white"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {/* 3. Type: [Standard | TRSH | Tous] */}
                <div className="relative grid grid-cols-3 p-1 bg-[#0d1117] border border-[#30363d] rounded-xl select-none">
                  {/* Sliding active pill */}
                  <div
                    className={`absolute top-1 bottom-1 w-[calc((100%-8px)/3)] rounded-lg transition-all duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] shadow-md ${
                      filterTrsh === "standard"
                        ? "bg-blue-600 shadow-blue-950/60"
                        : filterTrsh === "trsh"
                        ? "bg-purple-600 shadow-purple-950/60"
                        : "bg-blue-600 shadow-blue-950/60"
                    }`}
                    style={{
                      transform: `translateX(calc(${
                        filterTrsh === "standard" ? 0 : filterTrsh === "trsh" ? 1 : 2
                      } * 100%))`,
                      left: "4px"
                    }}
                  />
                  {[
                    { id: "standard", label: "Standard" },
                    { id: "trsh", label: "TRSH" },
                    { id: "all", label: "Tous" }
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setFilterTrsh(opt.id as any);
                        setCurrentPage(1);
                      }}
                      className={`relative z-10 px-2 py-1 text-xs font-semibold rounded-lg transition-all duration-200 cursor-pointer active:scale-95 text-center ${
                        filterTrsh === opt.id
                          ? "text-white font-bold"
                          : "text-[#8b949e] hover:text-white"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* PAGE SIZE & PAYMENT BASIS BAR */}
          <div className="flex flex-col sm:flex-row justify-between items-center gap-3 pt-3 border-t border-[#30363d]/50">
            {activeTab === "paiements" ? (
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold text-[#8b949e] uppercase">Base temporelle factures :</span>
                <div className="flex items-center gap-1 bg-[#0d1117] border border-[#30363d] p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentDateBasis("paiement");
                      setPaymentsPage(1);
                    }}
                    className={`px-3 py-1 text-xs font-semibold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer ${paymentDateBasis === "paiement"
                        ? "bg-emerald-600 text-white shadow-md font-bold"
                        : "text-[#8b949e] hover:text-white hover:bg-[#161b22]"
                      }`}
                    title="Filtre la fenêtre de date et trie par date de facture"
                  >
                    <CreditCard className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Date de Facture</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentDateBasis("intervention");
                      setPaymentsPage(1);
                    }}
                    className={`px-3 py-1 text-xs font-semibold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer ${paymentDateBasis === "intervention"
                        ? "bg-blue-600 text-white shadow-md font-bold"
                        : "text-[#8b949e] hover:text-white hover:bg-[#161b22]"
                      }`}
                    title="Filtre la fenêtre de date et trie par date d'intervention"
                  >
                    <Calendar className="w-3.5 h-3.5 text-blue-400" />
                    <span>Date d'Intervention</span>
                  </button>
                </div>
              </div>
            ) : <div />}

            {/* Page size segmented buttons */}
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold text-[#8b949e] uppercase">Afficher :</span>
              <div className="relative grid grid-cols-3 p-1 bg-[#0d1117] border border-[#30363d] rounded-xl select-none w-48">
                {/* Sliding active pill */}
                <div
                  className="absolute top-1 bottom-1 w-[calc((100%-8px)/3)] rounded-lg transition-all duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] bg-blue-600 shadow-md shadow-blue-950/60"
                  style={{
                    transform: `translateX(calc(${
                      pageSize === 100 ? 0 : pageSize === 200 ? 1 : 2
                    } * 100%))`,
                    left: "4px"
                  }}
                />
                {[100, 200, 300].map((size) => (
                  <button
                    key={size}
                    type="button"
                    onClick={() => {
                      setPageSize(size);
                      setCurrentPage(1);
                    }}
                    className={`relative z-10 py-1 text-xs font-mono font-bold rounded-lg transition-all duration-200 cursor-pointer active:scale-95 text-center ${
                      pageSize === size
                        ? "text-white"
                        : "text-[#8b949e] hover:text-white"
                    }`}
                  >
                    {size}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
        {/* INTERVENTION CONSOLIDATED STATS CARDS (TOGGLED VIA DOUBLE CLICK ON "Filtres de recherche") */}
        {showInterventionStats && activeTab === "interventions" && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 animate-in fade-in duration-200">
            {/* 1. MONTANT TOTAL DANS LE TABLEAU (PAYÉ + NON PAYÉ) */}
            <button
              type="button"
              onClick={() => {
                setFilterPayment("all");
                setCurrentPage(1);
              }}
              className={`bg-[#161b22] border p-4 rounded-2xl shadow-xl flex items-center justify-between text-left transition-all cursor-pointer ${
                filterPayment === "all"
                  ? "border-blue-500 ring-2 ring-blue-500/30 bg-blue-950/20"
                  : "border-[#30363d] hover:border-gray-500"
              }`}
            >
              <div className="space-y-1">
                <span className="text-[11px] font-bold text-[#8b949e] uppercase tracking-wider block">
                  Total Tableau ({interventionsTotals.count} bons)
                </span>
                <div className="text-xl font-black text-white font-mono">
                  {interventionsTotals.totalHt.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} € <span className="text-xs font-semibold text-blue-400">HT</span>
                </div>
                <div className="text-[11px] text-gray-400 font-mono font-medium">
                  {interventionsTotals.totalTtc.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} € TTC
                </div>
              </div>
              <div className="p-3 bg-blue-950/80 border border-blue-800/80 rounded-xl text-blue-400">
                <DollarSign className="w-5 h-5" />
              </div>
            </button>

            {/* 2. MONTANT PAYÉ */}
            <button
              type="button"
              onClick={() => {
                setFilterPayment(prev => prev === "paid" ? "all" : "paid");
                setCurrentPage(1);
              }}
              className={`bg-[#161b22] border p-4 rounded-2xl shadow-xl flex items-center justify-between text-left transition-all cursor-pointer ${
                filterPayment === "paid"
                  ? "border-emerald-500 ring-2 ring-emerald-500/30 bg-emerald-950/20"
                  : "border-[#30363d] hover:border-gray-500"
              }`}
            >
              <div className="space-y-1">
                <span className="text-[11px] font-bold text-emerald-400 uppercase tracking-wider block">
                  Partie Payée
                </span>
                <div className="text-xl font-black text-emerald-400 font-mono">
                  {interventionsTotals.paidHt.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} € <span className="text-xs font-semibold">HT</span>
                </div>
                <div className="text-[11px] text-emerald-300/70 font-mono font-medium">
                  {interventionsTotals.paidTtc.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} € TTC
                </div>
              </div>
              <div className="p-3 bg-emerald-950/80 border border-emerald-800/80 rounded-xl text-emerald-400">
                <CheckCircle2 className="w-5 h-5" />
              </div>
            </button>

            {/* 3. MONTANT NON PAYÉ (EN ATTENTE) */}
            <button
              type="button"
              onClick={() => {
                setFilterPayment(prev => prev === "unpaid" ? "all" : "unpaid");
                setCurrentPage(1);
              }}
              className={`bg-[#161b22] border p-4 rounded-2xl shadow-xl flex items-center justify-between text-left transition-all cursor-pointer ${
                filterPayment === "unpaid"
                  ? "border-rose-500 ring-2 ring-rose-500/30 bg-rose-950/20"
                  : "border-[#30363d] hover:border-gray-500"
              }`}
            >
              <div className="space-y-1">
                <span className="text-[11px] font-bold text-rose-400 uppercase tracking-wider block">
                  Partie Non Payée
                </span>
                <div className="text-xl font-black text-rose-400 font-mono">
                  {interventionsTotals.pendingHt.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} € <span className="text-xs font-semibold">HT</span>
                </div>
                <div className="text-[11px] text-rose-300/70 font-mono font-medium">
                  {interventionsTotals.pendingTtc.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} € TTC
                </div>
              </div>
              <div className="p-3 bg-rose-950/80 border border-rose-800/80 rounded-xl text-rose-400">
                <AlertCircle className="w-5 h-5" />
              </div>
            </button>
          </div>
        )}
      </div>

      {/* 3. TABLEAU DES PAIEMENTS (when activeTab === "paiements") */}
      {activeTab === "paiements" && (
        <div className="space-y-6 animate-in fade-in duration-200">
          {/* KPI Summary Cards (Interactive quick filters) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* 1. MONTANT TOTAL (PAYÉ + NON PAYÉ) */}
            <button
              type="button"
              onClick={() => {
                setFilterPayment("all");
                setPaymentsPage(1);
              }}
              title="Cliquer pour afficher tout (payé et non payé)"
              className={`p-4 rounded-2xl shadow-lg flex items-center justify-between text-left transition-all cursor-pointer ${filterPayment === "all"
                  ? "bg-blue-950/30 border-2 border-blue-500 ring-2 ring-blue-500/30 scale-[1.01]"
                  : "bg-[#161b22] border border-[#30363d] hover:bg-[#1f262e] hover:border-blue-500/50"
                }`}
            >
              <div>
                <span className="text-[10px] font-bold text-[#8b949e] uppercase tracking-wider block">Montant Total (Payé + Non payé)</span>
                <div className="text-2xl font-black text-white font-mono mt-0.5">
                  {paymentTotals.totalHt.toFixed(2)} € HT
                </div>
                <div className="flex flex-col gap-0.5 mt-1">
                  <span className="text-[11px] font-bold text-emerald-400 font-mono flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                    <span>Payé : {paymentTotals.paidHt.toFixed(2)} € HT</span>
                    <span className="text-emerald-300/60 font-normal">({paymentTotals.paidTtc.toFixed(2)} € TTC)</span>
                  </span>
                  <span className="text-[10px] text-amber-400/80 font-mono flex items-center gap-1">
                    <Clock className="w-2.5 h-2.5 text-amber-400 shrink-0" />
                    <span>En attente : {paymentTotals.pendingHt.toFixed(2)} € HT</span>
                  </span>
                </div>
              </div>
              <span className={`text-xs font-mono px-2.5 py-1 rounded-lg border font-bold ${filterPayment === "all"
                  ? "bg-blue-600 text-white border-blue-400 font-black shadow-sm"
                  : "bg-[#0d1117] border border-[#30363d] text-gray-300"
                }`}>
                {paymentTotals.totalCount} total
              </span>
            </button>

            {/* 2. TOTAL ENCAISSÉ (PAYÉ) */}
            <button
              type="button"
              onClick={() => {
                setFilterPayment(prev => prev === "paid" ? "all" : "paid");
                setPaymentsPage(1);
              }}
              title="Cliquer pour afficher uniquement les paiements encaissés (payés)"
              className={`p-4 rounded-2xl shadow-lg flex items-center justify-between text-left transition-all cursor-pointer ${filterPayment === "paid"
                  ? "bg-emerald-950/40 border-2 border-emerald-500 ring-2 ring-emerald-500/30 scale-[1.01]"
                  : "bg-[#161b22] border border-emerald-500/40 hover:bg-[#1f262e] hover:border-emerald-500/70"
                }`}
            >
              <div>
                <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider block">Total Encaissé (Payé)</span>
                <div className="text-2xl font-black text-emerald-400 font-mono mt-0.5">
                  {paymentTotals.paidHt.toFixed(2)} € HT
                </div>
                <span className="text-[11px] text-emerald-300/70 font-mono block mt-1">
                  ({paymentTotals.paidTtc.toFixed(2)} € TTC)
                </span>
              </div>
              <span className={`text-xs font-mono px-2.5 py-1 rounded-lg border font-bold ${filterPayment === "paid"
                  ? "bg-emerald-500 text-black border-emerald-400 font-black shadow-sm"
                  : "bg-emerald-950/60 border border-emerald-800 text-emerald-300"
                }`}>
                {paymentTotals.paidCount} payé(s)
              </span>
            </button>

            {/* 3. TOTAL EN ATTENTE */}
            <button
              type="button"
              onClick={() => {
                setFilterPayment(prev => prev === "unpaid" ? "all" : "unpaid");
                setPaymentsPage(1);
              }}
              title="Cliquer pour afficher uniquement les paiements en attente"
              className={`p-4 rounded-2xl shadow-lg flex items-center justify-between text-left transition-all cursor-pointer ${filterPayment === "unpaid"
                  ? "bg-amber-950/40 border-2 border-amber-500 ring-2 ring-amber-500/30 scale-[1.01]"
                  : "bg-[#161b22] border border-amber-500/40 hover:bg-[#1f262e] hover:border-amber-500/70"
                }`}
            >
              <div>
                <span className="text-[10px] font-bold text-amber-400 uppercase tracking-wider block">Total En Attente</span>
                <div className="text-2xl font-black text-amber-400 font-mono mt-0.5">
                  {paymentTotals.pendingHt.toFixed(2)} € HT
                </div>
                <span className="text-[11px] text-amber-300/70 font-mono block mt-1">
                  ({paymentTotals.pendingTtc.toFixed(2)} € TTC)
                </span>
              </div>
              <span className={`text-xs font-mono px-2.5 py-1 rounded-lg border font-bold ${filterPayment === "unpaid"
                  ? "bg-amber-500 text-black border-amber-400 font-black shadow-sm"
                  : "bg-amber-950/60 border border-amber-800 text-amber-300"
                }`}>
                {paymentTotals.pendingCount} en attente
              </span>
            </button>
          </div>

          {/* Quick Payment Status Filter Pills */}
          <div className="flex items-center justify-between gap-3 bg-[#161b22] p-2 rounded-xl border border-[#30363d] flex-wrap">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[10px] font-bold text-[#8b949e] uppercase px-2">Statut :</span>
              <button
                type="button"
                onClick={() => { setFilterPayment("all"); setPaymentsPage(1); }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${filterPayment === "all"
                    ? "bg-blue-600 text-white shadow-md shadow-blue-900/40"
                    : "text-[#8b949e] hover:text-white hover:bg-[#21262d]"
                  }`}
              >
                <span>✨ Tout (Payé & Non payé)</span>
                <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-blue-950/80 border border-blue-400/30 text-blue-200">
                  {paymentTotals.totalCount}
                </span>
              </button>
              <button
                type="button"
                onClick={() => { setFilterPayment("paid"); setPaymentsPage(1); }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${filterPayment === "paid"
                    ? "bg-emerald-600 text-white shadow-md shadow-emerald-900/40"
                    : "text-[#8b949e] hover:text-white hover:bg-[#21262d]"
                  }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                <span>Payés uniquement</span>
                <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-emerald-950/80 border border-emerald-400/30 text-emerald-200">
                  {paymentTotals.paidCount}
                </span>
              </button>
              <button
                type="button"
                onClick={() => { setFilterPayment("unpaid"); setPaymentsPage(1); }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${filterPayment === "unpaid"
                    ? "bg-amber-600 text-white shadow-md shadow-amber-900/40"
                    : "text-[#8b949e] hover:text-white hover:bg-[#21262d]"
                  }`}
              >
                <Clock className="w-3.5 h-3.5 text-amber-400" />
                <span>En attente uniquement</span>
                <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-amber-950/80 border border-amber-400/30 text-amber-200">
                  {paymentTotals.pendingCount}
                </span>
              </button>

              <div className="hidden sm:block h-4 w-px bg-[#30363d] mx-1" />
              <span className="text-[10px] font-bold text-[#8b949e] uppercase px-1">Décalage :</span>
              <button
                type="button"
                onClick={() => {
                  setFilterDateShift(prev => prev === "diff_date" ? "all" : "diff_date");
                  setPaymentsPage(1);
                }}
                title="Afficher uniquement les paiements dont le jour diffère de l'intervention"
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${filterDateShift === "diff_date"
                    ? "bg-indigo-600 text-white shadow-md shadow-indigo-900/40"
                    : "text-[#8b949e] hover:text-white hover:bg-[#21262d]"
                  }`}
              >
                <Calendar className="w-3.5 h-3.5 text-indigo-400" />
                <span>Date ≠ Inter.</span>
                <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-indigo-950/80 border border-indigo-400/30 text-indigo-200">
                  {paymentTotals.diffDateCount}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setFilterDateShift(prev => prev === "diff_month" ? "all" : "diff_month");
                  setPaymentsPage(1);
                }}
                title="Afficher uniquement les paiements dont le mois diffère de l'intervention"
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${filterDateShift === "diff_month"
                    ? "bg-purple-600 text-white shadow-md shadow-purple-900/40"
                    : "text-[#8b949e] hover:text-white hover:bg-[#21262d]"
                  }`}
              >
                <Clock className="w-3.5 h-3.5 text-purple-400" />
                <span>Mois ≠ Inter.</span>
                <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-purple-950/80 border border-purple-400/30 text-purple-200">
                  {paymentTotals.diffMonthCount}
                </span>
              </button>

              <div className="hidden sm:block h-4 w-px bg-[#30363d] mx-1" />
              <button
                type="button"
                onClick={() => {
                  setFilterRetraitSansIsTermine(prev => !prev);
                  setPaymentsPage(1);
                }}
                title="Afficher uniquement les factures d'interventions avec date de retrait mais is_termine à faux"
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${filterRetraitSansIsTermine
                    ? "bg-amber-600 text-white shadow-md shadow-amber-900/40 ring-1 ring-amber-400"
                    : "text-[#8b949e] hover:text-white hover:bg-[#21262d]"
                  }`}
              >
                <AlertTriangle className={`w-3.5 h-3.5 ${filterRetraitSansIsTermine ? "text-white" : "text-amber-400"}`} />
                <span>Retrait sans Terminé</span>
                <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono font-bold ${
                  filterRetraitSansIsTermine
                    ? "bg-amber-950 text-white border border-amber-300"
                    : paymentTotals.retraitSansIsTermineCount > 0
                      ? "bg-amber-950/80 border border-amber-400/50 text-amber-300 shadow-sm shadow-amber-950"
                      : "bg-[#0d1117] border border-[#30363d] text-[#8b949e]"
                }`}>
                  {paymentTotals.retraitSansIsTermineCount}
                </span>
              </button>

              <div className="hidden sm:block h-4 w-px bg-[#30363d] mx-1" />
              <span className="text-[10px] font-bold text-[#8b949e] uppercase px-1">Base :</span>
              <div className="flex items-center gap-1 bg-[#0d1117] border border-[#30363d] p-0.5 rounded-lg">
                <button
                  type="button"
                  onClick={() => {
                    setPaymentDateBasis("paiement");
                    setPaymentsPage(1);
                  }}
                  className={`px-2.5 py-1 rounded-md text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${paymentDateBasis === "paiement"
                      ? "bg-emerald-600 text-white shadow-sm shadow-emerald-950"
                      : "text-[#8b949e] hover:text-white hover:bg-[#161b22]"
                    }`}
                  title="Filtre la fenêtre de date et trie par date de facture"
                >
                  <CreditCard className="w-3.5 h-3.5 text-emerald-300" />
                  <span>Date Facture</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPaymentDateBasis("intervention");
                    setPaymentsPage(1);
                  }}
                  className={`px-2.5 py-1 rounded-md text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${paymentDateBasis === "intervention"
                      ? "bg-blue-600 text-white shadow-sm shadow-blue-900/40"
                      : "text-[#8b949e] hover:text-white hover:bg-[#161b22]"
                    }`}
                  title="Filtre la fenêtre de date et trie par date d'intervention"
                >
                  <Calendar className="w-3.5 h-3.5 text-blue-300" />
                  <span>Date Inter.</span>
                </button>
              </div>
            </div>

            <div className="text-xs font-mono text-[#8b949e] px-2">
              {filteredPayments.length} facture(s) affichée(s) sur {paymentTotals.totalCount}
            </div>
          </div>

          {/* Table Container */}
          {loading ? (
            <TableSkeleton rows={8} type="payments" />
          ) : filteredPayments.length === 0 ? (
            <div className="bg-[#161b22] border border-[#30363d] rounded-2xl p-16 text-center text-[#8b949e] text-sm">
              Aucune facture ne correspond à vos filtres.
            </div>
          ) : (
            <div className="space-y-4">
              {/* Mobile Payment Cards (< md) */}
              <div className="block md:hidden space-y-3">
                {paginatedPayments.map((item) => {
                  const clientName = item.client ? (item.client.societe || `${item.client.nom?.toUpperCase() || ""} ${item.client.prenom || ""}`.trim()) : "Client inconnu";
                  const isPaid = item.statut === "paye";
                  const isInterTermine = Boolean(item.intervention?.is_termine || item.intervention?.date_retrait);
                  const isRetraitSansIsTermine = Boolean(item.intervention?.date_retrait && !item.intervention?.is_termine);
                  const interDate = item.intervention.date_effective || item.intervention.date_du_bon || item.intervention.created_at;
                  const payDay = item.date ? item.date.slice(0, 10) : "";
                  const payMonth = item.date ? item.date.slice(0, 7) : "";
                  const interDay = interDate ? interDate.slice(0, 10) : "";
                  const interMonth = interDate ? interDate.slice(0, 7) : "";
                  const isDiffMonth = Boolean(payMonth && interMonth && payMonth !== interMonth);
                  const isDiffDay = Boolean(payDay && interDay && payDay !== interDay && !isDiffMonth);

                  return (
                    <div key={item.id} className="bg-[#161b22] border border-[#30363d] rounded-2xl p-4 shadow-lg space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-mono flex-wrap">
                          <span className="font-bold text-white flex items-center gap-1.5" title="Date de la facture">
                            <CreditCard className="w-3.5 h-3.5 text-emerald-400" />
                            <span>{formatParisDate(item.date)}</span>
                          </span>
                          <span className="text-[#8b949e]">•</span>
                          <span className="text-[#8b949e] flex items-center gap-1" title="Date de l'intervention">
                            <Calendar className="w-3.5 h-3.5 text-blue-400" />
                            <span>Inter : {formatParisDate(interDate)}</span>
                          </span>
                          {isDiffMonth && (
                            <span className="px-1.5 py-0.2 rounded text-[10px] font-mono font-bold bg-purple-950/90 text-purple-300 border border-purple-700/60 shadow-sm" title="Mois différent de l'intervention">
                              Mois diff.
                            </span>
                          )}
                          {isDiffDay && (
                            <span className="px-1.5 py-0.2 rounded text-[10px] font-mono text-indigo-300/80 bg-indigo-950/60 border border-indigo-800/40" title="Jour différent de l'intervention">
                              Jour diff.
                            </span>
                          )}
                          {item.compter_date_intervention && (
                            <span className="px-1.5 py-0.2 rounded text-[10px] font-mono font-semibold bg-blue-950/90 text-blue-300 border border-blue-700/60 shadow-sm" title="Compté à la date d'intervention dans les statistiques">
                              Lié Inter.
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => handleToggleTermineStatus(item.intervention, e)}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold transition-all cursor-pointer border select-none ${isRetraitSansIsTermine
                                ? "bg-amber-950/80 text-amber-300 border-amber-600/80 shadow-sm shadow-amber-950"
                                : isInterTermine
                                  ? "bg-emerald-950/80 text-emerald-300 border-emerald-700 shadow-sm shadow-emerald-900/40"
                                  : "bg-[#21262d] text-gray-300 border-[#30363d] hover:border-amber-600/50"
                              }`}
                            title={isRetraitSansIsTermine
                              ? "Date de retrait présente mais is_termine = false (Cliquer pour basculer)"
                              : isInterTermine
                                ? "Statut Inter. : Terminé (Cliquer pour repasser En cours)"
                                : "Statut Inter. : En cours (Cliquer pour marquer Terminé)"}
                          >
                            {isInterTermine ? (
                              <>
                                <CheckCircle2 className={`w-3 h-3 ${isRetraitSansIsTermine ? "text-amber-400" : "text-emerald-400"}`} />
                                <span>Terminé</span>
                                {isRetraitSansIsTermine && (
                                  <span className="text-[9px] px-1 py-0.2 rounded bg-amber-900/90 text-amber-200 border border-amber-500/50 font-mono font-semibold">
                                    Retrait seul
                                  </span>
                                )}
                              </>
                            ) : (
                              <>
                                <Clock className="w-3 h-3 text-amber-400" />
                                <span>En cours</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleToggleFlatPaymentStatus(item, e)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer shrink-0 ${isPaid
                                ? "bg-emerald-950/80 text-emerald-300 border border-emerald-700/60 shadow-sm"
                                : "bg-amber-950/80 text-amber-300 border border-amber-700/60 shadow-sm"
                              }`}
                          >
                            {isPaid ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> : <Clock className="w-3.5 h-3.5 text-amber-400" />}
                            <span>{isPaid ? "Payé" : "En attente"}</span>
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="text-sm font-bold text-white line-clamp-1">{clientName}</div>
                          <div className="text-xs text-[#8b949e] flex items-center gap-2 mt-0.5">
                            <span className="font-mono">{item.numero_facture || item.intervention?.numero_facture || "Sans N°"}</span>
                            {item.rankTotal > 1 ? (
                              <span className="px-1.5 py-0.2 rounded text-[10px] font-mono font-bold bg-indigo-950/80 text-indigo-300 border border-indigo-700/60">
                                {item.rankLabel}
                              </span>
                            ) : (
                              <span className="px-1.5 py-0.2 rounded text-[10px] font-mono bg-gray-800 text-gray-300 border border-[#30363d]">
                                1/1
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="text-right">
                          <div className={`text-base font-black font-mono ${isPaid ? "text-emerald-400" : "text-amber-300"}`}>
                            {item.montant_ht.toFixed(2)} € HT
                          </div>
                          <span className="text-[10px] text-[#8b949e] font-mono block">
                            ({item.montant_ttc.toFixed(2)} € TTC)
                          </span>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-[#30363d]/50 flex items-center justify-between">
                        <span className="text-xs text-[#8b949e]">
                          {item.methode_paiement ? `Règlement : ${item.methode_paiement}` : (item.notes || "Paiement direct")}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => handleOpenPaymentChronologyForItem(item, e)}
                            title="Gérer l'échéancier"
                            className="p-2 rounded-xl bg-[#21262d] hover:bg-blue-600/30 hover:text-blue-400 text-[#8b949e] border border-[#30363d] transition-all cursor-pointer"
                          >
                            <Receipt className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(item.intervention)}
                            title="Ouvrir l'intervention"
                            className="p-2 rounded-xl bg-[#21262d] hover:bg-blue-600/30 hover:text-blue-400 text-[#8b949e] border border-[#30363d] transition-all cursor-pointer"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Payment Table (>= md) */}
              <div className="hidden md:block bg-[#161b22] border border-[#30363d] rounded-2xl overflow-hidden shadow-xl">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#0d1117] border-b border-[#30363d] text-[#8b949e] uppercase font-bold text-[10px] tracking-wider">
                        <th
                          className={`py-3 px-2 cursor-pointer select-none transition-colors ${paymentDateBasis === "paiement" ? "text-emerald-400 font-black" : "text-[#8b949e] hover:text-white"}`}
                          onClick={() => { setPaymentDateBasis("paiement"); setPaymentsPage(1); }}
                          title="Cliquer pour baser la fenêtre et trier sur la Date de Facture"
                        >
                          <div className="flex items-center gap-1">
                            <CreditCard className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            <span>Date Facture</span>
                            {paymentDateBasis === "paiement" && (
                              <span className="text-[9px] bg-emerald-950 text-emerald-300 px-1 py-0.2 rounded border border-emerald-500/40">Tri ▼</span>
                            )}
                          </div>
                        </th>
                        <th
                          className={`py-3 px-2 cursor-pointer select-none transition-colors ${paymentDateBasis === "intervention" ? "text-blue-400 font-black" : "text-[#8b949e] hover:text-white"}`}
                          onClick={() => { setPaymentDateBasis("intervention"); setPaymentsPage(1); }}
                          title="Cliquer pour baser la fenêtre et trier sur la Date d'Intervention"
                        >
                          <div className="flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                            <span>Date Inter.</span>
                            {paymentDateBasis === "intervention" && (
                              <span className="text-[9px] bg-blue-950 text-blue-300 px-1 py-0.2 rounded border border-blue-500/40">Tri ▼</span>
                            )}
                          </div>
                        </th>
                        <th className="py-3 px-1 text-center w-[74px]" title="Statuts (Intervention & Facture)">
                          <span className="text-[10px] text-[#8b949e] font-semibold uppercase tracking-wider">Statuts</span>
                        </th>
                        <th className="py-3 px-2 text-center">Échéance</th>
                        <th className="py-3 px-3">N° Facture</th>
                        <th className="py-3 px-3">Client</th>
                        <th className="py-3 px-3">Appareils</th>
                        <th className="py-3 px-3">Techniciens</th>
                        <th className="py-3 px-3 text-right">Montant HT</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#30363d]/60">
                      {paginatedPayments.map((item) => {
                        const clientName = item.client ? (item.client.societe || `${item.client.nom?.toUpperCase() || ""} ${item.client.prenom || ""}`.trim()) : "Client inconnu";
                        const isPaid = item.statut === "paye";
                        const isInterTermine = Boolean(item.intervention?.is_termine || item.intervention?.date_retrait);
                        const isRetraitSansIsTermine = Boolean(item.intervention?.date_retrait && !item.intervention?.is_termine);
                        const techBenef = technicians.find(t => t.id === item.intervention.beneficiaire_id);
                        const techVend = technicians.find(t => t.id === item.intervention.vendeur_id);
                        const techExec = technicians.find(t => t.id === item.intervention.technicien_id);
                        const interDate = item.intervention.date_effective || item.intervention.date_du_bon || item.intervention.created_at;
                        const payDay = item.date ? item.date.slice(0, 10) : "";
                        const payMonth = item.date ? item.date.slice(0, 7) : "";
                        const interDay = interDate ? interDate.slice(0, 10) : "";
                        const interMonth = interDate ? interDate.slice(0, 7) : "";
                        const isDiffMonth = Boolean(payMonth && interMonth && payMonth !== interMonth);
                        const isDiffDay = Boolean(payDay && interDay && payDay !== interDay && !isDiffMonth);
                        const devs = getInterventionDevices(item.intervention);

                        const onMouseEnterMaterial = (e: React.MouseEvent<HTMLElement>) => {
                          const rect = e.currentTarget.getBoundingClientRect();
                          handleTriggerHoverPopover({
                            type: "material",
                            anchor: {
                              top: rect.top,
                              left: rect.left,
                              bottom: rect.bottom,
                              right: rect.right,
                              width: rect.width,
                              height: rect.height
                            },
                            devices: devs,
                            clientName,
                            interventionId: item.intervention.id
                          }, 300);
                        };

                        const onMouseEnterStatus = (e: React.MouseEvent<HTMLElement>) => {
                          const rect = e.currentTarget.getBoundingClientRect();
                          handleTriggerHoverPopover({
                            type: "status",
                            anchor: {
                              top: rect.top,
                              left: rect.left,
                              bottom: rect.bottom,
                              right: rect.right,
                              width: rect.width,
                              height: rect.height
                            },
                            interventionId: item.intervention.id,
                            isTermine: isInterTermine,
                            dateRetrait: item.intervention?.date_retrait
                          }, 250);
                        };

                        const onMouseEnterPayment = (e: React.MouseEvent<HTMLElement>) => {
                          const rect = e.currentTarget.getBoundingClientRect();
                          const insts = allPayments.filter(p => p.intervention_id === item.intervention.id);
                          const effectiveInsts = insts.length > 0 ? insts : [item];
                          const pInfo = getPaymentInfo(item.intervention.id);
                          const { displayTTC } = getInterventionAmounts(item.intervention);
                          handleTriggerHoverPopover({
                            type: "payment",
                            anchor: {
                              top: rect.top,
                              left: rect.left,
                              bottom: rect.bottom,
                              right: rect.right,
                              width: rect.width,
                              height: rect.height
                            },
                            interventionId: item.intervention.id,
                            totalTtc: displayTTC,
                            isFullyPaid: pInfo.isFullyPaid,
                            isPartiallyPaid: pInfo.isPartiallyPaid,
                            paidCount: pInfo.paidCount,
                            totalCount: pInfo.totalCount,
                            installments: effectiveInsts
                          }, 250);
                        };

                        return (
                          <tr key={item.id} className="hover:bg-[#1a202c]/70 transition-colors group">
                            {/* Date Facture -> Ouvre le tiroir de facturation */}
                            <td
                              className="py-2.5 px-3 font-mono text-gray-300 whitespace-nowrap cursor-pointer hover:bg-emerald-950/20 group/date"
                              onClick={() => handleOpenEdit(item.intervention, { openPaymentDrawer: true })}
                              title="Cliquer pour ouvrir l'échéancier de facturation"
                            >
                              <div className="flex items-center gap-1.5">
                                <CreditCard className="w-3.5 h-3.5 text-emerald-400 shrink-0 group-hover/date:scale-110 transition-transform" />
                                <span className="font-semibold text-white group-hover/date:text-emerald-300 transition-colors">{formatParisDate(item.date)}</span>
                              </div>
                            </td>

                            {/* Date Intervention -> Ouvre l'intervention, badges sous la date */}
                            <td
                              className="py-2.5 px-3 font-mono text-[#8b949e] whitespace-nowrap cursor-pointer hover:bg-blue-950/20 group/interdate"
                              onClick={() => handleOpenEdit(item.intervention)}
                              title="Cliquer pour ouvrir la modification de l'intervention"
                            >
                              <div className="flex flex-col gap-0.5">
                                <div className="flex items-center gap-1.5">
                                  <Calendar className="w-3.5 h-3.5 text-blue-400 shrink-0 group-hover/interdate:scale-110 transition-transform" />
                                  <span className="group-hover/interdate:text-blue-300 transition-colors">{formatParisDate(interDate)}</span>
                                </div>
                                {(isDiffMonth || isDiffDay || item.compter_date_intervention) && (
                                  <div className="flex items-center gap-1 mt-0.5">
                                    {isDiffMonth && (
                                      <span className="px-1 py-0.2 rounded text-[9px] font-mono font-bold bg-purple-950/90 text-purple-300 border border-purple-700/60 shadow-sm" title="Mois différent du paiement">
                                        Mois diff.
                                      </span>
                                    )}
                                    {isDiffDay && (
                                      <span className="px-1 py-0.2 rounded text-[9px] font-mono text-indigo-300/80 bg-indigo-950/60 border border-indigo-800/40" title="Jour différent du paiement">
                                        Jour diff.
                                      </span>
                                    )}
                                    {item.compter_date_intervention && (
                                      <span className="px-1 py-0.2 rounded text-[9px] font-mono font-semibold bg-blue-950/90 text-blue-300 border border-blue-700/60 shadow-sm" title="Compté à la date d'intervention dans les statistiques">
                                        Lié Inter.
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>
                            </td>

                            {/* Statuts combinés (Intervention & Facture) compacts avec popovers au survol */}
                            <td
                              className="py-2.5 px-1 text-center whitespace-nowrap cursor-pointer hover:bg-[#1a202c]/50"
                              onClick={() => handleOpenEdit(item.intervention)}
                              title="Cliquer pour ouvrir l'intervention"
                            >
                              <div className="flex items-center justify-center gap-1.5">
                                {/* 1. Statut Intervention */}
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleToggleTermineStatus(item.intervention, e);
                                  }}
                                  onMouseEnter={onMouseEnterStatus}
                                  onMouseLeave={handleCancelHoverPopover}
                                  className={`inline-flex items-center justify-center w-7 h-7 rounded-lg transition-all cursor-pointer border select-none ${isRetraitSansIsTermine
                                      ? "bg-amber-950/80 text-amber-300 border-amber-600/80 shadow-sm shadow-amber-950 hover:bg-amber-900/80 hover:scale-105"
                                      : isInterTermine
                                        ? "bg-emerald-950/80 text-emerald-300 border-emerald-700 shadow-sm shadow-emerald-900/40 hover:bg-emerald-900/80 hover:scale-105"
                                        : "bg-[#21262d] text-amber-400 border-[#30363d] hover:border-amber-600/50 hover:bg-amber-950/40 hover:scale-105"
                                    }`}
                                  aria-label="Statut de l'intervention"
                                >
                                  {isInterTermine ? (
                                    <CheckCircle2 className={`w-4 h-4 ${isRetraitSansIsTermine ? "text-amber-400" : "text-emerald-400"}`} />
                                  ) : (
                                    <Clock className="w-4 h-4 text-amber-400" />
                                  )}
                                </button>

                                {/* 2. Statut Facture */}
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleToggleFlatPaymentStatus(item, e);
                                  }}
                                  onMouseEnter={onMouseEnterPayment}
                                  onMouseLeave={handleCancelHoverPopover}
                                  className={`inline-flex items-center justify-center w-7 h-7 rounded-lg transition-all cursor-pointer border select-none ${isPaid
                                      ? "bg-emerald-950/80 text-emerald-300 border border-emerald-700/60 shadow-sm shadow-emerald-950 hover:bg-emerald-900/80 hover:scale-105"
                                      : "bg-amber-950/80 text-amber-300 border border-amber-700/60 shadow-sm shadow-amber-950 hover:bg-amber-900/80 hover:scale-105"
                                    }`}
                                  aria-label="Statut du paiement de la facture"
                                >
                                  {isPaid ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <Clock className="w-4 h-4 text-amber-400" />}
                                </button>
                              </div>
                            </td>

                            {/* Échéance -> Ouvre le tiroir de facturation */}
                            <td
                              className="py-2.5 px-2 text-center whitespace-nowrap cursor-pointer hover:bg-blue-600/10"
                              onClick={() => handleOpenEdit(item.intervention, { openPaymentDrawer: true })}
                              onMouseEnter={onMouseEnterPayment}
                              onMouseLeave={handleCancelHoverPopover}
                              title="Cliquer pour ouvrir l'échéancier de facturation (Survoler pour voir les détails)"
                            >
                              {item.rankTotal > 1 ? (
                                <span className="px-2 py-0.5 rounded-md text-[11px] font-mono font-bold bg-indigo-950/80 text-indigo-300 border border-indigo-700/60 shadow-sm hover:border-indigo-400 transition-colors">
                                  {item.rankLabel}
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-md text-[11px] font-mono bg-gray-800/80 text-gray-300 border border-[#30363d] hover:border-gray-500 transition-colors">
                                  1/1
                                </span>
                              )}
                            </td>

                            {/* N° Facture -> Ouvre le tiroir de facturation */}
                            <td 
                              className="py-2.5 px-3 font-mono whitespace-nowrap cursor-pointer hover:bg-blue-600/10 transition-colors"
                              onClick={() => handleOpenEdit(item.intervention, { openPaymentDrawer: true })}
                              title="Cliquer pour ouvrir l'intervention et ses échéances de facturation"
                            >
                              <div className="flex items-center gap-1.5">
                                <span className="font-bold text-white hover:text-blue-300 transition-colors">{item.numero_facture || item.intervention?.numero_facture || "—"}</span>
                                {item.intervention.is_trsh && (
                                  <span className="text-[9px] px-1.5 py-0.2 rounded bg-purple-950/80 text-purple-300 border border-purple-700/60 font-black tracking-wide">
                                    TRSH
                                  </span>
                                )}
                              </div>
                            </td>

                            {/* Client -> Ouvre l'intervention */}
                            <td
                              className="py-2.5 px-3 max-w-[170px] cursor-pointer hover:bg-blue-950/15 transition-colors"
                              onClick={() => handleOpenEdit(item.intervention)}
                              title={`Cliquer pour ouvrir l'intervention de ${clientName}`}
                            >
                              <div className="font-bold text-white truncate hover:text-blue-300 transition-colors">
                                {clientName}
                              </div>
                              {item.client?.societe && item.client?.nom && (
                                <div className="text-[10px] text-[#8b949e] truncate">
                                  {item.client.nom} {item.client.prenom}
                                </div>
                              )}
                            </td>

                            {/* Appareils -> Compteur compact avec popover au survol */}
                            <td
                              className="py-2.5 px-3 whitespace-nowrap cursor-pointer hover:bg-blue-950/15"
                              onClick={() => handleOpenEdit(item.intervention)}
                              onMouseEnter={devs.length > 0 ? onMouseEnterMaterial : undefined}
                              onMouseLeave={devs.length > 0 ? handleCancelHoverPopover : undefined}
                              title="Survoler pour voir le détail des appareils, cliquer pour ouvrir l'intervention"
                            >
                              {devs.length === 0 ? (
                                <span className="text-gray-500">—</span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg text-[11px] font-medium bg-[#21262d] text-gray-300 border border-[#30363d] hover:border-blue-500/50 hover:text-blue-300 transition-all">
                                  <Laptop className="w-3.5 h-3.5 text-blue-400" />
                                  <span>{devs.length} {devs.length > 1 ? "appareils" : "appareil"}</span>
                                </span>
                              )}
                            </td>

                            {/* Techniciens -> Ouvre l'intervention */}
                            <td
                              className="py-2.5 px-3 whitespace-nowrap cursor-pointer hover:bg-blue-950/15"
                              onClick={() => handleOpenEdit(item.intervention)}
                              title="Cliquer pour ouvrir l'intervention"
                            >
                              <div className="flex flex-col gap-0.5 text-[10px]">
                                {techBenef && (
                                  <TechnicianRoleHint role="beneficiaire">
                                    <div className="flex items-center gap-1">
                                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0"></span>
                                      <span className="text-emerald-300 truncate">{techBenef.prenom || techBenef.nom}</span>
                                    </div>
                                  </TechnicianRoleHint>
                                )}
                                {techVend && techVend.id !== techBenef?.id && (
                                  <TechnicianRoleHint role="vendeur">
                                    <div className="flex items-center gap-1">
                                      <span className="w-1.5 h-1.5 rounded-full bg-purple-400 shrink-0"></span>
                                      <span className="text-purple-300 truncate">{techVend.prenom || techVend.nom}</span>
                                    </div>
                                  </TechnicianRoleHint>
                                )}
                                {techExec && (
                                  <TechnicianRoleHint role="technicien">
                                    <div className="flex items-center gap-1">
                                      <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 shrink-0"></span>
                                      <span className="text-cyan-300 truncate">{techExec.prenom || techExec.nom}</span>
                                    </div>
                                  </TechnicianRoleHint>
                                )}
                              </div>
                            </td>

                            {/* Montant HT -> Ouvre le tiroir de facturation */}
                            <td
                              className="py-2.5 px-3 text-right whitespace-nowrap cursor-pointer hover:bg-emerald-950/15 group/montant"
                              onClick={() => handleOpenEdit(item.intervention, { openPaymentDrawer: true })}
                              title="Cliquer pour ouvrir l'échéancier de facturation"
                            >
                              <div className={`font-mono font-black text-xs ${isPaid ? "text-emerald-400" : "text-amber-300"} group-hover/montant:underline`}>
                                {item.montant_ht.toFixed(2)} € HT
                              </div>
                              <div className="text-[10px] text-[#8b949e] font-mono">
                                ({item.montant_ttc.toFixed(2)} € TTC)
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Pagination for Payments Table */}
                <div className="p-4 bg-[#0d1117] border-t border-[#30363d] flex flex-col sm:flex-row justify-between items-center gap-3 text-xs">
                  <span className="text-[#8b949e]">
                    Affichage de <span className="font-bold text-white">{Math.min(filteredPayments.length, (paymentsPage - 1) * pageSize + 1)}</span> à{" "}
                    <span className="font-bold text-white">{Math.min(filteredPayments.length, paymentsPage * pageSize)}</span> sur{" "}
                    <span className="font-bold text-white">{filteredPayments.length}</span> paiement(s)
                  </span>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPaymentsPage(prev => Math.max(prev - 1, 1))}
                      disabled={paymentsPage === 1}
                      className="p-2 bg-[#21262d] border border-[#30363d] rounded-xl hover:bg-[#30363d] disabled:opacity-30 disabled:hover:bg-[#21262d] text-white cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>

                    <span className="font-mono text-[#8b949e]">
                      Page <span className="font-bold text-white">{paymentsPage}</span> sur <span className="font-bold text-white">{totalPaymentPages}</span>
                    </span>

                    <button
                      type="button"
                      onClick={() => setPaymentsPage(prev => Math.min(prev + 1, totalPaymentPages))}
                      disabled={paymentsPage === totalPaymentPages}
                      className="p-2 bg-[#21262d] border border-[#30363d] rounded-xl hover:bg-[#30363d] disabled:opacity-30 disabled:hover:bg-[#21262d] text-white cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 4. TABLE LISTING (when activeTab === "interventions") */}
      {activeTab === "interventions" && (
        <>
          {loading ? (
            <TableSkeleton rows={10} type="interventions" />
          ) : processedInterventions.length === 0 ? (
            <div className="bg-[#161b22] border border-[#30363d] rounded-2xl p-16 text-center text-[#8b949e] text-sm space-y-3">
              <p>Aucune intervention ne correspond à vos filtres.</p>
              {(filterSearch || filterDateFrom || filterStatus !== "all") && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setFilterStatus("all");
                      setFilterDateFrom("");
                      setFilterDateTo("");
                      setActiveDatePreset(null);
                      setSelectedMonth("");
                      setCurrentPage(1);
                    }}
                    className="px-4 py-2 bg-blue-600/20 text-blue-400 border border-blue-500/30 rounded-xl hover:bg-blue-600 hover:text-white transition-all text-xs font-semibold cursor-pointer shadow-sm"
                  >
                    Voir tous les statuts et toutes les dates {filterSearch ? `pour "${filterSearch}"` : ""}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {/* MOBILE CARDS VIEW (< md) */}
              <div className="block md:hidden space-y-3">
                {paginatedInterventions.map((inter) => {
                  const client = clients.find(c => c.id === (inter.client_id || inter.clients?.id || (inter.materiels as any)?.client_id || inter.materiels?.clients?.id)) || inter.clients || inter.materiels?.clients;
                  const isZeroTva = !!technicians.find(t => t.id === inter.beneficiaire_id)?.is_auto_entrepreneur || !!inter.is_trsh || !!inter.is_sans_tva;

                  const hasServices = (inter.interventions_lignes_sur_site && inter.interventions_lignes_sur_site.length > 0) || (Number(inter.ca_prestations_ht) > 0);
                  const hasProduits = produitsInterventionList.some(p => p.intervention_sur_site_id === inter.id) || (Number(inter.ca_produits_ht) > 0);
                  const hasAntivirus = allAbonnements.some(a => a.intervention_id === inter.id) || (Number(inter.ca_antivirus_ht) > 0);
                  const hasTickets = allMagicTickets.some(t => t.intervention_id === inter.id) || (Number(inter.ca_tickets_ht) > 0);
                  const hasPrestas = interPrestaList.some(p => p.intervention_sur_site_id === inter.id) || (Number(inter.charges_prestations_ht) > 0);
                  const magicInterventionsForInter = allMagicInterventions.filter(m => m.intervention_id === inter.id);
                  const hasMagicInterventions = magicInterventionsForInter.length > 0;
                  const totalMagicMinutes = magicInterventionsForInter.reduce((acc: number, m: any) => acc + (Number(m.duree_minutes) || 0), 0);

                  const { caHT, displayTTC } = getInterventionAmounts(inter);

                  const clientFullName = client ? [client.nom?.toUpperCase(), client.prenom].filter(Boolean).join(" ") : null;
                  const companyName = client?.societe;

                  const techVendeur = technicians.find(t => t.id === inter.vendeur_id);
                  const techTechnicien = technicians.find(t => t.id === inter.technicien_id);
                  const isJustDuplicated = justDuplicatedId === inter.id;
                  const isTermine = Boolean((inter as any).is_termine || inter.date_retrait);
                  const dateVal = (isTermine && (inter.date_retrait || inter.date_retour_estimee))
                    ? (inter.date_retrait || inter.date_retour_estimee)
                    : (inter.date_du_bon || inter.created_at || new Date().toISOString());

                  const isSelected = selectedInterventionIds.includes(inter.id);

                  return (
                    <div
                      key={inter.id}
                      onMouseEnter={() => {
                        if (isJustDuplicated) setJustDuplicatedId(null);
                      }}
                      onClick={() => router.push(`/interventions/${inter.id}`)}
                      className={`border rounded-2xl p-4 shadow-lg flex flex-col justify-between space-y-3 transition-all active:scale-[0.99] cursor-pointer ${isJustDuplicated
                          ? "bg-[#161b22] border-amber-500 ring-4 ring-amber-500/60 shadow-[0_0_35px_rgba(245,158,11,0.75)] animate-pulse"
                          : isSelected
                            ? "bg-blue-950/30 border-blue-500 ring-2 ring-blue-500/50 shadow-md shadow-blue-950/40"
                            : isTermine
                              ? "bg-[#161b22] bg-emerald-950/20 border-emerald-800/50 hover:border-emerald-500/60 shadow-sm shadow-emerald-950/30"
                              : "bg-[#161b22] border-[#30363d] hover:border-blue-500/60"
                        }`}
                    >
                      {/* Header */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <div
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleSelectIntervention(inter.id, e);
                            }}
                            className="flex items-center justify-center p-1.5 -m-1 rounded-lg cursor-pointer hover:bg-white/10 active:scale-95 transition-all"
                            title="Sélectionner cette intervention"
                          >
                            <CustomCheckbox
                              checked={isSelected}
                              onChange={(newChecked, e) => handleToggleSelectIntervention(inter.id, e)}
                              title="Sélectionner cette intervention"
                              aria-label="Sélectionner cette intervention"
                            />
                          </div>
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#0d1117] border border-[#30363d] text-white font-bold text-xs">
                            <Calendar className="w-3.5 h-3.5 text-blue-400" />
                            <span>{formatParisDate(dateVal)}</span>
                          </span>
                          {isTermine ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-950/90 border border-emerald-700 text-emerald-300 font-bold text-xs shadow-sm shadow-emerald-900/40" title={`Fin effectuée le ${formatParisDateTime(dateVal)}`}>
                              <PackageCheck className="w-3.5 h-3.5 text-emerald-400" />
                              <span>Fin le {formatParisDate(dateVal)}</span>
                            </span>
                          ) : inter.date_retour_estimee ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-blue-950/80 border border-blue-800 text-blue-300 font-medium text-xs" title={`Date de retour estimée le ${formatParisDateTime(inter.date_retour_estimee)}`}>
                              <Calendar className="w-3 h-3 text-blue-400" />
                              <span>Est. {inter.date_retour_estimee.includes("T") && !inter.date_retour_estimee.includes("T00:00:00") ? formatParisDateTime(inter.date_retour_estimee) : formatParisDate(inter.date_retour_estimee)}</span>
                            </span>
                          ) : null}
                          {/* Task Progress Ring */}
                          {(() => {
                            const tProg = getInterventionTaskProgress(inter.id);
                            return (
                              <div className="flex items-center gap-1.5">
                                <TaskCircularProgress completed={tProg.completed} total={tProg.total} size={28} />
                                {tProg.isAllCompleted && !inter.date_retrait && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setRetraitModalData({
                                        id: inter.id,
                                        clientName: clientFullName || companyName || "Client",
                                        totalTtc: displayTTC,
                                        dateRetrait: inter.date_retrait
                                      });
                                    }}
                                    className="px-2 py-1 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-lg text-[10px] font-bold flex items-center gap-1 shadow-md animate-bounce cursor-pointer"
                                    title="Toutes les étapes sont terminées ! Enregistrer la fin"
                                  >
                                    <PackageCheck className="w-3 h-3" />
                                    <span>Fin</span>
                                  </button>
                                )}
                              </div>
                            );
                          })()}
                          {(() => {
                            const pInfo = getPaymentInfo(inter.id);
                            const badgeColor = pInfo.isFullyPaid
                              ? "bg-emerald-950/80 text-emerald-300 border-emerald-700"
                              : pInfo.isPartiallyPaid
                                ? "bg-amber-950/80 text-amber-300 border-amber-700 shadow-sm shadow-amber-900/40"
                                : "bg-rose-950/80 text-rose-300 border-rose-600 shadow-sm shadow-rose-900/40";

                            return (
                              <button
                                type="button"
                                onClick={(e) => handleTogglePaymentStatus(inter.id, pInfo.isFullyPaid, e)}
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 transition-all cursor-pointer select-none border ${badgeColor}`}
                                title={pInfo.isMultiple ? `${pInfo.paidCount} sur ${pInfo.totalCount} (nombre de paiements). Cliquer pour basculer.` : "Cliquer pour changer le statut de paiement"}
                              >
                                {pInfo.isFullyPaid ? (
                                  <>
                                    <CheckCircle2 className="w-3 h-3 text-emerald-400" /> {pInfo.isMultiple ? `${pInfo.paidCount} sur ${pInfo.totalCount}` : "Payé"}
                                  </>
                                ) : pInfo.isPartiallyPaid ? (
                                  <>
                                    <Clock className="w-3 h-3 text-amber-400" /> {pInfo.paidCount} sur {pInfo.totalCount}
                                  </>
                                ) : (
                                  <>
                                    <AlertCircle className="w-3 h-3 text-rose-400" /> {pInfo.isMultiple ? `0 sur ${pInfo.totalCount}` : "Non payé"}
                                  </>
                                )}
                              </button>
                            );
                          })()}

                          {/* Statut Terminé / En cours */}
                          <button
                            type="button"
                            onClick={(e) => handleToggleTermineStatus(inter, e)}
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 transition-all cursor-pointer select-none border ${isTermine
                                ? "bg-emerald-950/80 text-emerald-300 border-emerald-700 shadow-sm shadow-emerald-900/40"
                                : "bg-[#21262d] text-gray-400 border-[#30363d] hover:border-gray-500 hover:text-gray-200"
                              }`}
                            aria-label={isTermine ? "Statut : Terminé" : "Statut : En cours"}
                          >
                            {isTermine ? (
                              <>
                                <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                                <span>Terminé</span>
                              </>
                            ) : (
                              <>
                                <Clock className="w-3 h-3 text-gray-400" />
                                <span>En cours</span>
                              </>
                            )}
                          </button>
                          {inter.is_trsh ? (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-950/80 text-purple-300 border border-purple-800">
                              TRSH
                            </span>
                          ) : (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-blue-950/60 text-blue-300 border border-blue-800/60">
                              Standard
                            </span>
                          )}
                          {isJustDuplicated && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 animate-pulse">
                              ✨ Dupliqué
                            </span>
                          )}
                          {inter.recurring_group_id && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-950/80 text-purple-300 border border-purple-800 flex items-center gap-1">
                              <Repeat className="w-2.5 h-2.5 text-purple-400" /> Série
                            </span>
                          )}
                          {hasMagicInterventions && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-950/80 text-purple-300 border border-purple-500/80 flex items-center gap-1 shadow-sm" title={totalMagicMinutes > 0 ? `${totalMagicMinutes} min déduites` : "Intervention Ticket"}>
                              <Clock className="w-2.5 h-2.5 text-purple-400" /> Minutes déduites
                            </span>
                          )}
                          <EntityLockBadge lock={activeLocks[`intervention sur site:${inter.id}`] || activeLocks[`intervention:${inter.id}`]} />
                        </div>

                        <div className="text-right">
                          <span className="font-mono font-black text-emerald-400 text-sm block">
                            {displayTTC.toFixed(2)} € {isZeroTva ? "HT" : "TTC"}
                          </span>
                          {!isZeroTva && (
                            <span className="text-[10px] font-mono text-[#8b949e]">
                              ({caHT.toFixed(2)} € HT)
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Client & Material Grid */}
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        {/* Client */}
                        <div className="bg-[#0d1117]/70 rounded-xl p-2 border border-[#30363d]/50 space-y-0.5 min-w-0">
                          <span className="text-[9px] font-bold uppercase tracking-wider text-[#8b949e] block">
                            Client
                          </span>
                          <div className="font-semibold text-white truncate">
                            {companyName || clientFullName || "Client sans nom"}
                          </div>
                          {companyName && clientFullName && (
                            <div className="text-[10px] text-[#8b949e] truncate">{clientFullName}</div>
                          )}
                        </div>

                        {/* Material / Devices */}
                        {(() => {
                          const devs = getInterventionDevices(inter);
                          return (
                            <div className="bg-[#0d1117]/70 rounded-xl p-2 border border-[#30363d]/50 space-y-0.5 min-w-0">
                              <span className="text-[9px] font-bold uppercase tracking-wider text-[#8b949e] flex items-center justify-between">
                                <span>Appareil{devs.length > 1 ? "s" : ""}</span>
                                {devs.length > 1 && (
                                  <span className="text-[9px] text-blue-400 font-mono font-bold bg-blue-950/60 border border-blue-800/50 px-1.5 py-0.2 rounded">
                                    {devs.length}
                                  </span>
                                )}
                              </span>
                              {devs.length > 0 ? (
                                <div className="space-y-1">
                                  {devs.map((d: any) => (
                                    <div key={d.id} className="truncate">
                                      <Link
                                        href={`/materiel/${d.id}`}
                                        onClick={e => e.stopPropagation()}
                                        className="font-semibold text-white hover:text-blue-400 font-mono text-xs truncate inline-flex items-center gap-1 transition-colors"
                                      >
                                        <Laptop className="w-3 h-3 text-blue-400 shrink-0" />
                                        <span>{d.reference || "Appareil"}</span>
                                      </Link>
                                      {(d.marque || d.modele || d.annee || d.taille_ecran || d.emc) && (
                                        <div className="text-[10px] text-[#8b949e] truncate pl-4">
                                          {[d.marque, d.annee ? `(${d.annee})` : null, d.taille_ecran ? `${d.taille_ecran}` : null, d.modele, d.emc ? `EMC ${d.emc}` : null].filter(Boolean).join(" ")}
                                        </div>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-[#8b949e] italic text-[11px]">Non spécifié</span>
                              )}
                            </div>
                          );
                        })()}
                      </div>

                      {/* Technicians & Actions */}
                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#30363d]/50" onClick={e => e.stopPropagation()}>
                        <div className="flex items-center gap-2 flex-wrap text-xs text-gray-300 min-w-0">
                          <TechnicianRoleHint role="vendeur">
                            <span className="inline-flex items-center gap-1 text-[11px]">
                              <span className="px-1 py-0.2 rounded bg-purple-950/80 border border-purple-700/70 text-purple-300 font-mono text-[9px] font-bold">V</span>
                              <span className="truncate">{techVendeur ? `${techVendeur.prenom} ${techVendeur.nom}` : "Non assigné"}</span>
                            </span>
                          </TechnicianRoleHint>
                          {techTechnicien && (
                            <TechnicianRoleHint role="technicien">
                              <span className="inline-flex items-center gap-1 text-[11px] text-cyan-300">
                                <span className="px-1 py-0.2 rounded bg-cyan-950/80 border border-cyan-700/70 text-cyan-300 font-mono text-[9px] font-bold">T</span>
                                <span className="truncate">{techTechnicien.prenom || techTechnicien.nom}</span>
                              </span>
                            </TechnicianRoleHint>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleDuplicateIntervention(inter)}
                            className="p-1.5 bg-[#21262d] hover:bg-[#30363d] text-amber-400 hover:text-white rounded-xl border border-[#30363d]"
                            title="Dupliquer l'intervention"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleOpenEdit(inter)}
                            className="px-2.5 py-1.5 bg-[#21262d] hover:bg-[#30363d] text-blue-400 hover:text-white rounded-xl text-xs font-semibold flex items-center gap-1 border border-[#30363d]"
                          >
                            <Edit className="w-3.5 h-3.5" />
                            <span>Modifier</span>
                          </button>

                          <Link
                            href={`/interventions/${inter.id}`}
                            className="p-1.5 bg-[#21262d] hover:bg-[#30363d] text-emerald-400 hover:text-white rounded-xl border border-[#30363d]"
                            title="Consulter l'intervention"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </Link>

                          <button
                            type="button"
                            onClick={() => handleDelete(inter.id)}
                            className="p-1.5 text-[#8b949e] hover:text-red-400 hover:bg-red-950/40 rounded-xl"
                            title="Supprimer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* DESKTOP TABLE VIEW (>= md) */}
              <div className="hidden md:block bg-[#161b22] border border-[#30363d] rounded-2xl overflow-x-auto shadow-xl">
                <table className="w-full text-left border-collapse table-fixed min-w-[830px] xl:min-w-full">
                  <thead>
                    <tr className="border-b border-[#30363d] text-gray-400 font-semibold tracking-wider uppercase text-[11px]">
                      <th
                        className="w-[44px] px-2 py-3 text-center cursor-pointer select-none hover:bg-blue-600/10 transition-colors group/th-check"
                        onClick={() => handleToggleSelectCurrentPage()}
                        title="Cliquer pour sélectionner / désélectionner toute la page"
                      >
                        {(() => {
                          const isAllSelected = paginatedInterventions.length > 0 && paginatedInterventions.every(i => selectedInterventionIds.includes(i.id));
                          const count = paginatedInterventions.filter(i => selectedInterventionIds.includes(i.id)).length;
                          const isIndeterminate = count > 0 && count < paginatedInterventions.length;
                          return (
                            <div className="flex items-center justify-center w-full h-full">
                              <CustomCheckbox
                                checked={isAllSelected}
                                indeterminate={isIndeterminate}
                                onChange={() => handleToggleSelectCurrentPage()}
                                title="Sélectionner / désélectionner toute la page"
                                aria-label="Sélectionner ou désélectionner toute la page"
                              />
                            </div>
                          );
                        })()}
                      </th>
                      <th
                        onClick={() => handleSortClick("date")}
                        className="w-[9%] px-2 py-3 cursor-pointer select-none hover:text-white transition-colors group"
                        title="Cliquer pour trier par Date"
                      >
                        <div className="flex items-center gap-1">
                          <span className={sortConfig.field === "date" ? "text-blue-400 font-bold" : ""}>Date</span>
                          {renderSortIcon("date")}
                        </div>
                      </th>
                      <th
                        onClick={() => handleSortClick("client_name")}
                        className="w-[15%] px-2.5 py-3 cursor-pointer select-none hover:text-white transition-colors group"
                        title="Cliquer pour trier par Société / Nom"
                      >
                        <div className="flex items-center gap-1">
                          <span className={sortConfig.field === "client_name" ? "text-blue-400 font-bold" : ""}>Client</span>
                          {renderSortIcon("client_name")}
                        </div>
                      </th>
                      <th className="w-[12%] px-2 py-3">Appareils</th>
                      <th
                        onClick={() => handleSortClick("numero_facture")}
                        className="w-[10%] px-2 py-3 cursor-pointer select-none hover:text-white transition-colors group"
                        title="Cliquer pour trier par N° Facture"
                      >
                        <div className="flex items-center gap-1">
                          <span className={sortConfig.field === "numero_facture" ? "text-blue-400 font-bold" : ""}>N° Facture</span>
                          {renderSortIcon("numero_facture")}
                        </div>
                      </th>
                      <th className="w-[11%] px-2 py-3">Prestation</th>
                      <th className="w-[13%] px-2 py-3">Techniciens</th>
                      <th className="w-[9%] px-1 py-3 text-center">Paiement / Statut</th>
                      <th
                        onClick={() => handleSortClick("prix_ttc")}
                        className="w-[10%] px-2 py-3 text-right cursor-pointer select-none hover:text-white transition-colors group whitespace-nowrap"
                        title="Cliquer pour trier par Prix TTC"
                      >
                        <div className="flex items-center justify-end gap-1">
                          <span className={sortConfig.field === "prix_ttc" ? "text-blue-400 font-bold" : ""}>Prix TTC</span>
                          {renderSortIcon("prix_ttc")}
                        </div>
                      </th>
                      <th className="w-[9%] px-1 py-3 text-center whitespace-nowrap">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#30363d]/50 text-xs">
                    {paginatedInterventions.map((inter) => {
                      const client = clients.find(c => c.id === (inter.client_id || inter.clients?.id || (inter.materiels as any)?.client_id || inter.materiels?.clients?.id)) || inter.clients || inter.materiels?.clients;
                      const isTermine = Boolean((inter as any).is_termine || inter.date_retrait);
                      const dateVal = (isTermine && (inter.date_retrait || inter.date_retour_estimee))
                        ? (inter.date_retrait || inter.date_retour_estimee)
                        : (inter.date_du_bon || inter.created_at || new Date().toISOString());
                      const isZeroTva = !!technicians.find(t => t.id === inter.beneficiaire_id)?.is_auto_entrepreneur || !!inter.is_trsh || !!inter.is_sans_tva;

                      const targetClientId = inter.client_id || client?.id;
                      const hasServices = (inter.interventions_lignes_sur_site && inter.interventions_lignes_sur_site.length > 0) || (Number(inter.ca_prestations_ht) > 0);
                      const hasProduits = produitsInterventionList.some(p => p.intervention_sur_site_id === inter.id) || (Number(inter.ca_produits_ht) > 0);
                      const hasAntivirus = allAbonnements.some(a => a.intervention_id === inter.id) || (Number(inter.ca_antivirus_ht) > 0);
                      const hasTickets = allMagicTickets.some(t => t.intervention_id === inter.id) || (Number(inter.ca_tickets_ht) > 0);
                      const hasPrestas = interPrestaList.some(p => p.intervention_sur_site_id === inter.id) || (Number(inter.charges_prestations_ht) > 0);
                      const magicInterventionsForInter = allMagicInterventions.filter(m => m.intervention_id === inter.id);
                      const hasMagicInterventions = magicInterventionsForInter.length > 0;
                      const totalMagicMinutes = magicInterventionsForInter.reduce((acc: number, m: any) => acc + (Number(m.duree_minutes) || 0), 0);

                      // Dynamic full CA calculation linked strictly to this intervention - using single source of truth (INT078)
                      const { caHT, displayTTC } = getInterventionAmounts(inter);
                      const chargesHT = inter.total_charges_ht ? Number(inter.total_charges_ht) : 0;

                      // Material sessions
                      const activeMatId = inter.materiels?.id || inter.materiel_id;
                      const matSessions = (inter.materiels?.sessions_materiel && inter.materiels.sessions_materiel.length > 0)
                        ? inter.materiels.sessions_materiel
                        : (activeMatId ? allSessions.filter(s => s.materiel_id === activeMatId) : []);

                      const techVendeur = technicians.find(t => t.id === inter.vendeur_id);
                  const techTechnicien = technicians.find(t => t.id === inter.technicien_id);
                      const techBeneficiaire = technicians.find(t => t.id === inter.beneficiaire_id);
                      const isJustDuplicated = justDuplicatedId === inter.id;

                      const isSelected = selectedInterventionIds.includes(inter.id);

                      return (
                        <tr
                          key={inter.id}
                          onMouseEnter={() => {
                            if (isJustDuplicated) setJustDuplicatedId(null);
                          }}
                          className={`group/row transition-all text-white ${isJustDuplicated
                              ? "bg-amber-950/30 border-amber-500 ring-4 ring-amber-500/60 shadow-[0_0_35px_rgba(245,158,11,0.75)] animate-pulse"
                              : isSelected
                                ? "bg-blue-950/30 border-l-2 border-l-blue-500"
                                : isTermine
                                  ? "bg-emerald-950/15 border-l-2 border-l-emerald-500/60 hover:bg-emerald-950/30"
                                  : "hover:bg-[#21262d]/25"
                            }`}
                        >
                          <td
                            className="w-[44px] px-2 py-2.5 text-center cursor-pointer select-none hover:bg-blue-600/15 transition-colors group/td-check"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleSelectIntervention(inter.id, e);
                            }}
                            title="Cliquer pour cocher / décocher cette intervention"
                          >
                            <div className="flex items-center justify-center w-full h-full">
                              <CustomCheckbox
                                checked={isSelected}
                                onChange={(newChecked, e) => handleToggleSelectIntervention(inter.id, e)}
                                title="Sélectionner cette intervention"
                                aria-label="Sélectionner cette intervention"
                              />
                            </div>
                          </td>
                          <td
                            onClick={() => router.push(`/interventions/${inter.id}`)}
                            className="px-2 py-2.5 font-mono overflow-hidden cursor-pointer hover:bg-blue-600/15 group transition-colors"
                            title="Consulter la fiche intervention"
                          >
                            <div className="flex flex-col gap-0.5 items-start">
                              <span className="font-semibold text-white group-hover:text-blue-300 transition-colors whitespace-nowrap text-[11px]">
                                {formatParisDate(dateVal)}
                              </span>
                              <span className="text-[10px] text-[#8b949e] whitespace-nowrap">
                                à {getParisTimeString(dateVal)}
                              </span>
                              {isTermine ? (
                                <span className="inline-flex items-center gap-1 text-[9px] font-bold px-2 py-0.5 rounded-md bg-emerald-950/90 text-emerald-300 border border-emerald-600 shadow-sm shadow-emerald-900/50" title={`Fin effectuée le ${formatParisDateTime(dateVal)}`}>
                                  <PackageCheck className="w-3 h-3 text-emerald-400 shrink-0" />
                                  <span>Fin : {formatParisDate(dateVal)}</span>
                                </span>
                              ) : inter.date_retour_estimee ? (
                                <span className="inline-flex items-center gap-1 text-[9px] font-medium px-2 py-0.5 rounded-md bg-blue-950/80 text-blue-300 border border-blue-800" title={`Date de retour estimée le ${formatParisDateTime(inter.date_retour_estimee)}`}>
                                  <Calendar className="w-2.5 h-2.5 text-blue-400 shrink-0" />
                                  <span>Est. {inter.date_retour_estimee.includes("T") && !inter.date_retour_estimee.includes("T00:00:00") ? formatParisDateTime(inter.date_retour_estimee) : formatParisDate(inter.date_retour_estimee)}</span>
                                </span>
                              ) : null}
                              {isJustDuplicated && (
                                <span className="inline-block text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 animate-pulse">
                                  ✨ Dupliqué
                                </span>
                              )}
                              {inter.is_urgent && (
                                <span className="inline-flex items-center gap-1 text-[9px] font-black px-1.5 py-0.5 rounded-md bg-red-950/90 text-red-400 border border-red-700 shadow-sm animate-pulse">
                                  <AlertCircle className="w-2.5 h-2.5" /> URGENT
                                </span>
                              )}
                              {inter.chargeur && (
                                <span className="inline-flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-emerald-950/80 text-emerald-400 border border-emerald-800">
                                  <Tag className="w-2.5 h-2.5" /> + Chargeur
                                </span>
                              )}
                              {inter.devis_envoye && (
                                <span className="inline-flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-blue-950/80 text-blue-300 border border-blue-800">
                                  <FileText className="w-2.5 h-2.5" /> {inter.numero_devis || "Devis"}
                                </span>
                              )}
                              {inter.signature_depot && (
                                <span className="inline-flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-indigo-950/80 text-indigo-300 border border-indigo-800" title={`Dépôt signé ${inter.signataire_depot ? `par ${inter.signataire_depot}` : ""}`}>
                                  🖊️ Dépôt
                                </span>
                              )}
                              {inter.signature_retrait && (
                                <span className="inline-flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-emerald-950/80 text-emerald-300 border border-emerald-800" title={`Retrait signé ${inter.signataire_retrait ? `par ${inter.signataire_retrait}` : ""}`}>
                                  🖊️ Retrait
                                </span>
                              )}
                              {inter.recurring_group_id && (
                                <span className="inline-flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded bg-purple-950/80 text-purple-300 border border-purple-800">
                                  <Repeat className="w-2.5 h-2.5 text-purple-400" /> Série
                                </span>
                              )}
                              <EntityLockBadge
                                lock={activeLocks[`intervention sur site:${inter.id}`] || activeLocks[`intervention:${inter.id}`]}
                                compact={true}
                              />
                            </div>
                          </td>
                          <td
                            onClick={() => {
                              if (client?.id) {
                                router.push(`/clients/${client.id}`);
                              }
                            }}
                            className={`px-2.5 py-2.5 transition-colors overflow-hidden ${client ? "cursor-pointer hover:bg-blue-600/15 group" : ""}`}
                            title={client ? "Consulter la fiche client" : ""}
                          >
                            {client ? (
                              <div className="overflow-hidden">
                                {client.societe ? (
                                  <>
                                    <div className="font-semibold text-white group-hover:text-blue-300 transition-colors flex items-center gap-1.5 truncate text-[11px]">
                                      <span className="truncate">{client.societe}</span>
                                      <ExternalLink className="w-3 h-3 opacity-0 group-hover:opacity-70 text-blue-400 shrink-0 transition-opacity" />
                                    </div>
                                    <div className="text-[10px] text-[#8b949e] truncate">
                                      {client.nom ? `${client.nom.toUpperCase()} ${client.prenom || ""}`.trim() : (client.prenom || "")}
                                    </div>
                                  </>
                                ) : (
                                  <>
                                    <div className="font-semibold text-white group-hover:text-blue-300 transition-colors flex items-center gap-1.5 truncate text-[11px]">
                                      <span className="truncate">
                                        {client.nom ? `${client.nom.toUpperCase()} ${client.prenom || ""}`.trim() : (client.prenom || "Client sans nom")}
                                      </span>
                                      <ExternalLink className="w-3 h-3 opacity-0 group-hover:opacity-70 text-blue-400 shrink-0 transition-opacity" />
                                    </div>
                                    <div className="text-[10px] text-[#8b949e] truncate">Particulier</div>
                                  </>
                                )}
                              </div>
                            ) : (
                              <span className="text-[#8b949e] italic text-[11px]">Client non associé</span>
                            )}
                          </td>
                          {/* Material / Devices */}
                          {(() => {
                            const devs = getInterventionDevices(inter);
                            if (devs.length === 0) {
                              return (
                                <td className="px-2 py-2.5 overflow-hidden">
                                  <span className="text-[#8b949e] text-[11px] font-mono">—</span>
                                </td>
                              );
                            }

                            const clientName = client
                              ? (client.societe || `${client.nom || ""} ${client.prenom || ""}`.trim())
                              : null;

                            const onMouseEnterMaterial = (e: React.MouseEvent<HTMLElement>) => {
                              const rect = e.currentTarget.getBoundingClientRect();
                              handleTriggerHoverPopover({
                                type: "material",
                                anchor: {
                                  top: rect.top,
                                  left: rect.left,
                                  bottom: rect.bottom,
                                  right: rect.right,
                                  width: rect.width,
                                  height: rect.height
                                },
                                devices: devs,
                                clientName,
                                interventionId: inter.id
                              }, 600); // 0.6s delay
                            };

                            if (devs.length === 1) {
                              const d = devs[0];
                              const matName = d.reference || [d.marque, d.modele].filter(Boolean).join(" ") || "Matériel";
                              const specs = [d.marque, d.annee ? `(${d.annee})` : null, d.taille_ecran ? `${d.taille_ecran}` : null, d.modele, d.emc ? `EMC ${d.emc}` : null].filter(Boolean).join(" ");

                              return (
                                <td
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    router.push(`/materiel/${d.id}`);
                                  }}
                                  onMouseEnter={onMouseEnterMaterial}
                                  onMouseLeave={handleCancelHoverPopover}
                                  className="px-2 py-2.5 overflow-hidden cursor-pointer hover:bg-blue-600/15 group transition-colors"
                                  aria-label={`Ouvrir la fiche de ${matName}`}
                                >
                                  <div className="overflow-hidden">
                                    <div className="font-semibold text-white group-hover:text-blue-300 font-mono text-[11px] truncate flex items-center gap-1.5 transition-colors">
                                      <span className="truncate">{matName}</span>
                                      <ExternalLink className="w-3 h-3 opacity-0 group-hover:opacity-70 text-blue-400 shrink-0 transition-opacity" />
                                    </div>
                                    {specs && (
                                      <div className="text-[10px] text-[#8b949e] truncate">
                                        {specs}
                                      </div>
                                    )}
                                  </div>
                                </td>
                              );
                            }
                            return (
                              <td 
                                className="px-2 py-2.5 overflow-hidden"
                                onMouseEnter={onMouseEnterMaterial}
                                onMouseLeave={handleCancelHoverPopover}
                              >
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setMultiDevicePrintModalData({
                                      isOpen: true,
                                      devices: devs,
                                      clientName,
                                      interventionRef: `Bon #${inter.id.slice(0, 8)}`,
                                      title: "Appareils de l'intervention",
                                    });
                                  }}
                                  aria-label="Cliquer pour voir les appareils"
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-blue-950/60 border border-blue-800 text-blue-300 hover:text-white hover:bg-blue-900/60 hover:border-blue-600 transition-all font-mono text-[11px] font-bold cursor-pointer shadow-sm group/btn"
                                >
                                  <span>{devs.length} matériels</span>
                                </button>
                              </td>
                            );
                          })()}
                          <td
                            className="px-2 py-2.5 overflow-hidden cursor-pointer hover:bg-blue-600/10 transition-colors"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenEdit(inter, { openPaymentDrawer: true });
                            }}
                            title="Cliquer pour ouvrir l'intervention et ses échéances de facturation"
                          >
                            {(() => {
                              const paymentInvoices = (inter.paiement_interventions || [])
                                .map((p: any) => p?.numero_facture)
                                .filter((n: any): n is string => Boolean(n && typeof n === "string" && n.trim() && n.trim() !== "F-"));
                              const headerInvoices = (inter.numero_facture && typeof inter.numero_facture === "string")
                                ? inter.numero_facture.split(/[\n,;]+/).map((s: string) => s.trim()).filter((s: string) => s && s !== "F-")
                                : [];
                              const allInvoices = Array.from(new Set([...paymentInvoices, ...headerInvoices]));

                              if (allInvoices.length === 0) {
                                return (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleOpenEdit(inter, { openPaymentDrawer: true });
                                    }}
                                    className="text-[#8b949e] hover:text-blue-400 text-[11px] font-mono hover:underline cursor-pointer"
                                    title="Ajouter une facture / échéance"
                                  >
                                    —
                                  </button>
                                );
                              }

                              return (
                                <div className="flex flex-col gap-1 items-start">
                                  {allInvoices.map((num, i) => (
                                    <button
                                      key={i}
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleOpenEdit(inter, { openPaymentDrawer: true });
                                      }}
                                      title="Cliquer pour ouvrir les échéances de cette facture"
                                      className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-blue-950/40 border border-blue-800/60 rounded-lg text-blue-300 hover:text-white hover:bg-blue-900/70 hover:border-blue-500 hover:shadow-[0_0_12px_rgba(59,130,246,0.35)] transition-all font-mono text-[11px] font-bold shadow-sm cursor-pointer group/inv"
                                    >
                                      <FileText className="w-3.5 h-3.5 shrink-0 text-blue-400 group-hover/inv:scale-110 transition-transform" />
                                      <span>{num}</span>
                                    </button>
                                  ))}
                                </div>
                              );
                            })()}
                          </td>
                          <td
                            onClick={() => handleOpenEdit(inter)}
                            className="px-2 py-2.5 overflow-hidden cursor-pointer hover:bg-blue-600/10 group/presta transition-colors"
                            title="Cliquer pour modifier l'intervention (Modale)"
                          >
                            <div className="flex flex-col gap-1 items-start">
                              {hasServices && (
                                <span className="flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-lg bg-cyan-950/60 border border-cyan-800/60 text-cyan-300 group-hover/presta:border-cyan-500 transition-colors">
                                  <Wrench className="w-3 h-3" />
                                  <span>Services</span>
                                </span>
                              )}
                              {hasProduits && (
                                <span className="flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-lg bg-emerald-950/60 border border-emerald-800/60 text-emerald-300 group-hover/presta:border-emerald-500 transition-colors">
                                  <Package className="w-3 h-3" />
                                  <span>Produit</span>
                                </span>
                              )}
                              {hasAntivirus && (
                                <span className="flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-lg bg-amber-950/60 border border-amber-800/60 text-amber-300 group-hover/presta:border-amber-500 transition-colors">
                                  <ShieldCheck className="w-3 h-3" />
                                  <span>Antivirus</span>
                                </span>
                              )}
                              {hasTickets && (
                                <span className="flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-lg bg-purple-950/60 border border-purple-800/60 text-purple-300 group-hover/presta:border-purple-500 transition-colors">
                                  <Tag className="w-3 h-3" />
                                  <span>Tickets</span>
                                </span>
                              )}
                              {hasPrestas && (
                                <span className="flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-lg bg-indigo-950/60 border border-indigo-800/60 text-indigo-300 group-hover/presta:border-indigo-500 transition-colors">
                                  <Users className="w-3 h-3" />
                                  <span>Partenaire</span>
                                </span>
                              )}
                              {hasMagicInterventions && (
                                <span className="flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-lg bg-purple-950/80 border border-purple-500/80 text-purple-300 group-hover/presta:border-purple-400 transition-colors shadow-sm" title={totalMagicMinutes > 0 ? `${totalMagicMinutes} min déduites` : "Minutes déduites"}>
                                  <Clock className="w-3 h-3 text-purple-400" />
                                  <span>Minutes déduites</span>
                                </span>
                              )}
                              {!hasServices && !hasProduits && !hasAntivirus && !hasTickets && !hasPrestas && !hasMagicInterventions && (
                                <span className="text-[10px] text-[#8b949e] italic group-hover/presta:text-white transition-colors">Modifier / Lignes</span>
                              )}

                              {/* Task completion progress ring */}
                              {(() => {
                                const tProg = getInterventionTaskProgress(inter.id);
                                return (
                                  <div className="flex items-center gap-1.5 pt-0.5">
                                    <TaskCircularProgress completed={tProg.completed} total={tProg.total} size={24} />
                                    {tProg.isAllCompleted && !inter.date_retrait && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setRetraitModalData({
                                            id: inter.id,
                                            clientName: client ? (client.societe || `${client.nom?.toUpperCase() || ""} ${client.prenom || ""}`.trim()) : "Client",
                                            totalTtc: displayTTC,
                                            dateRetrait: inter.date_retrait
                                          });
                                        }}
                                        className="px-1.5 py-0.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded text-[9px] font-bold flex items-center gap-0.5 shadow-sm animate-pulse cursor-pointer whitespace-nowrap"
                                        title="Toutes les étapes sont terminées ! Enregistrer la fin"
                                      >
                                        <PackageCheck className="w-2.5 h-2.5" />
                                        <span>Fin</span>
                                      </button>
                                    )}
                                  </div>
                                );
                              })()}
                            </div>
                          </td>
                          <td className="px-2 py-2.5 overflow-hidden">
                            {(() => {
                              const benefStyle = getTechBadgeStyle(techBeneficiaire, technicians);
                              const vendStyle = getTechBadgeStyle(techVendeur, technicians);
                              const techStyle = getTechBadgeStyle(techTechnicien, technicians);

                              return (
                                <div className="flex flex-col gap-1">
                                  <div className="flex items-center gap-1 text-[10px]">
                                    <TechnicianRoleHint role="beneficiaire">
                                      <span className="px-1.5 py-0.5 rounded bg-emerald-950/80 border border-emerald-800/80 text-emerald-300 font-mono uppercase text-[9px] font-bold shrink-0">
                                        <span className="hidden xl:inline">BÉNEF</span>
                                        <span className="inline xl:hidden">B</span>
                                      </span>
                                    </TechnicianRoleHint>
                                    <span
                                      className={`px-2 py-0.5 rounded font-semibold text-[10px] truncate max-w-[95px] xl:max-w-[110px] ${benefStyle.className}`}
                                      style={benefStyle.style}
                                    >
                                      {techBeneficiaire ? (techBeneficiaire.prenom || techBeneficiaire.nom) : "Non assigné"}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1 text-[10px]">
                                    <TechnicianRoleHint role="vendeur">
                                      <span className="px-1.5 py-0.5 rounded bg-purple-950/80 border border-purple-800/80 text-purple-300 font-mono uppercase text-[9px] font-bold shrink-0">
                                        <span className="hidden xl:inline">VEND</span>
                                        <span className="inline xl:hidden">V</span>
                                      </span>
                                    </TechnicianRoleHint>
                                    <span
                                      className={`px-2 py-0.5 rounded font-semibold text-[10px] truncate max-w-[95px] xl:max-w-[110px] ${vendStyle.className}`}
                                      style={vendStyle.style}
                                    >
                                      {techVendeur ? (techVendeur.prenom || techVendeur.nom) : "Non assigné"}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1 text-[10px]">
                                    <TechnicianRoleHint role="technicien">
                                      <span className="px-1.5 py-0.5 rounded bg-cyan-950/80 border border-cyan-800/80 text-cyan-300 font-mono uppercase text-[9px] font-bold shrink-0">
                                        <span className="hidden xl:inline">TECH</span>
                                        <span className="inline xl:hidden">T</span>
                                      </span>
                                    </TechnicianRoleHint>
                                    <span
                                      className={`px-2 py-0.5 rounded font-semibold text-[10px] truncate max-w-[95px] xl:max-w-[110px] ${techStyle.className}`}
                                      style={techStyle.style}
                                    >
                                      {techTechnicien ? (techTechnicien.prenom || techTechnicien.nom) : "Non assigné"}
                                    </span>
                                  </div>
                                </div>
                              );
                            })()}
                          </td>
                          <td className="px-1.5 py-2.5 text-center overflow-hidden">
                            <div className="flex flex-col items-center gap-1">
                              {(() => {
                                const pInfo = getPaymentInfo(inter.id);
                                const onMouseEnterPayment = (e: React.MouseEvent<HTMLElement>) => {
                                  const rect = e.currentTarget.getBoundingClientRect();
                                  const insts = allPayments.filter(p => p.intervention_id === inter.id);
                                  handleTriggerHoverPopover({
                                    type: "payment",
                                    anchor: {
                                      top: rect.top,
                                      left: rect.left,
                                      bottom: rect.bottom,
                                      right: rect.right,
                                      width: rect.width,
                                      height: rect.height
                                    },
                                    interventionId: inter.id,
                                    totalTtc: displayTTC,
                                    isFullyPaid: pInfo.isFullyPaid,
                                    isPartiallyPaid: pInfo.isPartiallyPaid,
                                    paidCount: pInfo.paidCount,
                                    totalCount: pInfo.totalCount,
                                    installments: insts
                                  }, 800); // 0.8s delay
                                };

                                if (!pInfo.isMultiple) {
                                  return (
                                    <button
                                      type="button"
                                      onClick={(e) => handleTogglePaymentStatus(inter.id, pInfo.isFullyPaid, e)}
                                      onMouseEnter={onMouseEnterPayment}
                                      onMouseLeave={handleCancelHoverPopover}
                                      className={`text-[10px] font-bold p-1.5 xl:px-2.5 xl:py-1 rounded-full flex items-center justify-center gap-1 transition-all cursor-pointer select-none max-w-full uppercase tracking-wider ${pInfo.isFullyPaid
                                          ? "bg-emerald-950/40 text-emerald-400 border border-emerald-800/80 hover:bg-emerald-900/60"
                                          : "bg-rose-950/40 text-rose-400 border border-rose-800/80 hover:bg-rose-900/60"
                                        }`}
                                      aria-label="Cliquer pour basculer le statut de paiement"
                                    >
                                      {pInfo.isFullyPaid ? (
                                        <>
                                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                          <span className="hidden xl:inline truncate">PAYÉ</span>
                                        </>
                                      ) : (
                                        <>
                                          <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                                          <span className="hidden xl:inline truncate">NON PAYÉ</span>
                                        </>
                                      )}
                                    </button>
                                  );
                                }

                                const badgeColor = pInfo.isFullyPaid
                                  ? "bg-emerald-950/40 text-emerald-400 border-emerald-800/80 hover:bg-emerald-900/60"
                                  : pInfo.isPartiallyPaid
                                    ? "bg-amber-950/40 text-amber-300 border-amber-800/80 hover:bg-amber-900/60 shadow-sm shadow-amber-900/30"
                                    : "bg-rose-950/40 text-rose-400 border-rose-800/80 hover:bg-rose-900/60";

                                return (
                                  <button
                                    type="button"
                                    onClick={(e) => handleTogglePaymentStatus(inter.id, pInfo.isFullyPaid, e)}
                                    onMouseEnter={onMouseEnterPayment}
                                    onMouseLeave={handleCancelHoverPopover}
                                    className={`text-[10px] font-bold p-1.5 xl:px-2.5 xl:py-1 rounded-full flex items-center justify-center gap-1 transition-all cursor-pointer select-none max-w-full uppercase tracking-wider border ${badgeColor}`}
                                    aria-label={`${pInfo.paidCount} sur ${pInfo.totalCount} (nombre de paiements). Cliquer pour basculer.`}
                                  >
                                    {pInfo.isFullyPaid ? (
                                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                    ) : pInfo.isPartiallyPaid ? (
                                      <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                    ) : (
                                      <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                                    )}
                                    <span className="hidden xl:inline truncate">{pInfo.paidCount} sur {pInfo.totalCount}</span>
                                  </button>
                                );
                              })()}

                              {/* Statut Terminé (en dessous de Payé, même fonctionnement) */}
                              {(() => {
                                const onMouseEnterStatus = (e: React.MouseEvent<HTMLElement>) => {
                                  const rect = e.currentTarget.getBoundingClientRect();
                                  handleTriggerHoverPopover({
                                    type: "status",
                                    anchor: {
                                      top: rect.top,
                                      left: rect.left,
                                      bottom: rect.bottom,
                                      right: rect.right,
                                      width: rect.width,
                                      height: rect.height
                                    },
                                    interventionId: inter.id,
                                    isTermine: isTermine,
                                    dateRetrait: inter.date_retrait
                                  }, 800); // 0.8s delay
                                };

                                return (
                                  <button
                                    type="button"
                                    onClick={(e) => handleToggleTermineStatus(inter, e)}
                                    onMouseEnter={onMouseEnterStatus}
                                    onMouseLeave={handleCancelHoverPopover}
                                    className={`text-[10px] font-bold p-1.5 xl:px-2.5 xl:py-1 rounded-full flex items-center justify-center gap-1 transition-all cursor-pointer select-none max-w-full uppercase tracking-wider ${isTermine
                                        ? "bg-emerald-950/40 text-emerald-400 border border-emerald-800/80 hover:bg-emerald-900/60 shadow-sm shadow-emerald-900/30"
                                        : "bg-[#21262d] text-[#8b949e] border border-[#30363d] hover:border-gray-500 hover:text-gray-200"
                                      }`}
                                    aria-label={isTermine ? "Statut : Terminé" : "Statut : En cours"}
                                  >
                                    {isTermine ? (
                                      <>
                                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                        <span className="hidden xl:inline truncate">TERMINÉ</span>
                                      </>
                                    ) : (
                                      <>
                                        <Clock className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                                        <span className="hidden xl:inline truncate">EN COURS</span>
                                      </>
                                    )}
                                  </button>
                                );
                              })()}

                              {inter.is_trsh && (
                                <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-purple-950/80 text-purple-300 border border-purple-800 uppercase tracking-wider">
                                  TRSH
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-2 py-2.5 text-right overflow-hidden">
                            <div className={`font-mono font-bold text-xs truncate ${displayTTC < 0 ? "text-rose-400 font-black" : "text-emerald-400"}`}>
                              {displayTTC.toFixed(2)} € TTC
                            </div>
                            <div className={`font-mono text-[10px] truncate ${caHT < 0 ? "text-rose-400/90 font-bold" : "text-[#8b949e]"}`}>
                              CA HT: {caHT.toFixed(2)}€
                            </div>
                            {chargesHT > 0 && (
                              <div className="font-mono text-[10px] text-rose-400 truncate">
                                Charges: {chargesHT.toFixed(2)}€
                              </div>
                            )}
                          </td>
                          <td className="px-1 py-2.5 overflow-hidden">
                            <div className="grid grid-cols-2 gap-1 w-fit mx-auto">
                              {(() => {
                                const mats = getInterventionDevices(inter);
                                const hasDevices = mats.length > 0;

                                if (hasDevices) {
                                  return (
                                    <button
                                      type="button"
                                      onClick={() => handlePrintIntervention(inter)}
                                      className="p-1.5 bg-[#21262d] border border-blue-500/30 rounded-lg hover:bg-blue-600 hover:border-blue-500 hover:text-white text-blue-400 opacity-0 translate-y-1 scale-90 group-hover/row:opacity-100 group-hover/row:translate-y-0 group-hover/row:scale-100 group-focus-within/row:opacity-100 group-focus-within/row:translate-y-0 group-focus-within/row:scale-100 hover:scale-110 active:scale-95 transition-all duration-200 ease-out delay-[0ms] shadow-sm hover:shadow-blue-500/20 cursor-pointer shrink-0 flex items-center justify-center"
                                      aria-label="Imprimer le bon de dépôt"
                                    >
                                      <Printer className="w-3.5 h-3.5" />
                                    </button>
                                  );
                                }

                                return (
                                  <button
                                    type="button"
                                    onClick={() => setNoMaterialWarningModal({ isOpen: true, inter })}
                                    className="p-1.5 bg-[#21262d] border border-amber-500/40 rounded-lg hover:bg-amber-500/20 hover:border-amber-400 text-amber-400/80 hover:text-amber-300 opacity-0 translate-y-1 scale-90 group-hover/row:opacity-100 group-hover/row:translate-y-0 group-hover/row:scale-100 group-focus-within/row:opacity-100 group-focus-within/row:translate-y-0 group-focus-within/row:scale-100 hover:scale-110 active:scale-95 transition-all duration-200 ease-out delay-[0ms] shadow-sm hover:shadow-amber-500/20 cursor-pointer shrink-0 flex items-center justify-center"
                                    aria-label="Assigner un matériel"
                                  >
                                    <PrinterX className="w-3.5 h-3.5" />
                                  </button>
                                );
                              })()}
                              <button
                                type="button"
                                onClick={() => handleDuplicateIntervention(inter)}
                                className="p-1.5 bg-[#21262d] border border-[#30363d] rounded-lg hover:bg-amber-600 hover:border-amber-500 hover:text-white text-amber-400 opacity-0 translate-y-1 scale-90 group-hover/row:opacity-100 group-hover/row:translate-y-0 group-hover/row:scale-100 group-focus-within/row:opacity-100 group-focus-within/row:translate-y-0 group-focus-within/row:scale-100 hover:scale-110 active:scale-95 transition-all duration-200 ease-out delay-[40ms] shadow-sm hover:shadow-amber-500/20 cursor-pointer shrink-0 flex items-center justify-center"
                                aria-label="Dupliquer l'intervention"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                              <Link
                                href={`/interventions/${inter.id}`}
                                className="p-1.5 bg-[#21262d] border border-emerald-500/30 rounded-lg hover:bg-emerald-600 hover:border-emerald-500 hover:text-white text-emerald-400 opacity-0 translate-y-1 scale-90 group-hover/row:opacity-100 group-hover/row:translate-y-0 group-hover/row:scale-100 group-focus-within/row:opacity-100 group-focus-within/row:translate-y-0 group-focus-within/row:scale-100 hover:scale-110 active:scale-95 transition-all duration-200 ease-out delay-[80ms] shadow-sm hover:shadow-emerald-500/20 cursor-pointer shrink-0 flex items-center justify-center"
                                aria-label="Consulter l'intervention (Pleine page)"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </Link>
                              <button
                                onClick={() => handleDelete(inter.id)}
                                className="p-1.5 bg-[#21262d] border border-[#30363d] rounded-lg hover:bg-red-600 hover:border-red-500 hover:text-white text-gray-400 hover:text-white opacity-0 translate-y-1 scale-90 group-hover/row:opacity-100 group-hover/row:translate-y-0 group-hover/row:scale-100 group-focus-within/row:opacity-100 group-focus-within/row:translate-y-0 group-focus-within/row:scale-100 hover:scale-110 active:scale-95 transition-all duration-200 ease-out delay-[120ms] shadow-sm hover:shadow-red-500/20 cursor-pointer shrink-0 flex items-center justify-center"
                                aria-label="Supprimer l'intervention"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* PAGINATION PANEL */}
              <div className="flex flex-col sm:flex-row justify-between items-center gap-4 bg-[#161b22] border border-[#30363d] px-6 py-4 rounded-2xl shadow-md text-xs">
                <span className="text-[#8b949e]">
                  Affichage de <span className="font-bold text-white">{totalCount > 0 ? (currentPage - 1) * pageSize + 1 : 0}</span> à{" "}
                  <span className="font-bold text-white">{Math.min(totalCount, currentPage * pageSize)}</span> sur{" "}
                  <span className="font-bold text-white">{totalCount}</span> interventions
                </span>

                <div className="flex items-center gap-4">
                  {/* Page Size Segmented Buttons */}
                  <div className="flex items-center gap-2">
                    <span className="text-[#8b949e] text-xs whitespace-nowrap">Lignes par page :</span>
                    <div className="relative grid grid-cols-3 p-1 bg-[#0d1117] border border-[#30363d] rounded-xl select-none w-48">
                      {/* Sliding active pill */}
                      <div
                        className="absolute top-1 bottom-1 w-[calc((100%-8px)/3)] rounded-lg transition-all duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] bg-blue-600 shadow-md shadow-blue-950/60"
                        style={{
                          transform: `translateX(calc(${
                            pageSize === 100 ? 0 : pageSize === 200 ? 1 : 2
                          } * 100%))`,
                          left: "4px"
                        }}
                      />
                      {[100, 200, 300].map((size) => (
                        <button
                          key={size}
                          type="button"
                          onClick={() => {
                            setPageSize(size);
                            setCurrentPage(1);
                          }}
                          className={`relative z-10 py-1 text-xs font-mono font-bold rounded-lg transition-all duration-200 cursor-pointer active:scale-95 text-center ${
                            pageSize === size
                              ? "text-white"
                              : "text-[#8b949e] hover:text-white"
                          }`}
                        >
                          {size}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Previous / Next buttons */}
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                      disabled={currentPage === 1}
                      className="p-2 bg-[#21262d] border border-[#30363d] rounded-xl hover:bg-[#30363d] disabled:opacity-30 disabled:hover:bg-[#21262d] text-white cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>

                    <span className="font-mono text-[#8b949e]">
                      Page <span className="font-bold text-white">{currentPage}</span> sur <span className="font-bold text-white">{totalPages}</span>
                    </span>

                    <button
                      onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                      disabled={currentPage === totalPages}
                      className="p-2 bg-[#21262d] border border-[#30363d] rounded-xl hover:bg-[#30363d] disabled:opacity-30 disabled:hover:bg-[#21262d] text-white cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* FLOATING BULK ACTIONS BAR (INT063) */}
      {isFloatingBarMounted && (
        <div className="fixed bottom-6 inset-x-0 z-50 flex justify-center pointer-events-none px-4">
          <div 
            className={`pointer-events-auto ${
              hasSelectedInters 
                ? "animate-floating-bar-enter" 
                : "animate-floating-bar-exit"
            }`}
          >
            <div className="flex items-center gap-3 bg-[#161b22]/95 backdrop-blur-md border border-[#30363d] px-4 py-3 rounded-2xl shadow-2xl shadow-black/80 ring-1 ring-blue-500/30">
              <div className="flex items-center gap-2 pr-2 border-r border-[#30363d]">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-500 animate-pulse" />
                <div className="flex items-center gap-2 whitespace-nowrap">
                  <span className="text-xs font-bold text-white font-mono">
                    {hasSelectedInters ? selectedInterventionIds.length : lastSelectedSnapshot.count} sélectionnée(s)
                  </span>
                  <span className="text-xs font-black text-emerald-400 font-mono bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-500/20">
                    {(hasSelectedInters ? (selectedInterventionsTotals?.ht ?? 0) : lastSelectedSnapshot.totalHt).toFixed(2)} € HT
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                {selectedInterventionIds.length < processedInterventions.length && (
                  <button
                    type="button"
                    onClick={handleSelectAllFiltered}
                    className="px-2.5 py-1.5 text-xs font-semibold text-blue-400 hover:text-blue-300 hover:bg-blue-950/40 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                    title="Sélectionner toutes les interventions filtrées"
                  >
                    Tout sélectionner ({processedInterventions.length})
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleClearSelection}
                  className="px-2.5 py-1.5 text-xs font-semibold text-[#8b949e] hover:text-white hover:bg-[#21262d] rounded-xl transition-colors cursor-pointer flex items-center gap-1 whitespace-nowrap"
                  title="Désélectionner tout"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Désélectionner</span>
                </button>

                <div className="h-4 w-px bg-[#30363d] mx-1" />

                {/* Action 1: Valider Paiements */}
                <button
                  type="button"
                  onClick={() => setBulkValidatePaymentsModal({
                    isOpen: true,
                    count: selectedInterventionIds.length,
                    interventionIds: [...selectedInterventionIds]
                  })}
                  className="px-3 py-1.5 text-xs font-bold text-emerald-300 bg-emerald-950/80 hover:bg-emerald-900 border border-emerald-700/60 rounded-xl transition-all shadow-md shadow-emerald-950/50 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  title={`Valider la facturation de toutes les ${selectedInterventionIds.length} interventions sélectionnées`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Valider factures ({hasSelectedInters ? selectedInterventionIds.length : lastSelectedSnapshot.count})</span>
                </button>

                {/* Action 2: Terminer Interventions */}
                <button
                  type="button"
                  onClick={() => setBulkCompleteModal({
                    isOpen: true,
                    count: selectedInterventionIds.length,
                    interventionIds: [...selectedInterventionIds],
                    dateOption: "start_date"
                  })}
                  className="px-3 py-1.5 text-xs font-bold text-cyan-200 bg-cyan-950/80 hover:bg-cyan-900 border border-cyan-700/60 rounded-xl transition-all shadow-md shadow-cyan-950/50 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  title={`Marquer comme terminées toutes les ${selectedInterventionIds.length} interventions sélectionnées`}
                >
                  <PackageCheck className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Terminer ({hasSelectedInters ? selectedInterventionIds.length : lastSelectedSnapshot.count})</span>
                </button>

                {/* Action 3: Supprimer */}
                <button
                  type="button"
                  onClick={handleRequestBulkDelete}
                  className="px-3.5 py-1.5 text-xs font-bold text-white bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 rounded-xl transition-all shadow-lg shadow-rose-900/30 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  title={`Supprimer définitivement les ${selectedInterventionIds.length} interventions sélectionnées`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Supprimer ({hasSelectedInters ? selectedInterventionIds.length : lastSelectedSnapshot.count})</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* EDIT INTERVENTION MODAL */}
      {isEditModalOpen && (
        <div className={`fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 md:p-6 overflow-hidden ${isPennylaneModalOpen ? "z-[80]" : "z-50"}`}>
          <div className="bg-[#161b22] border border-[#30363d] w-full max-w-6xl rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200 flex flex-col h-[90vh] max-h-[92vh]">

            {/* Modal Header */}
            <div className="bg-[#0d1117] border-b border-[#30363d] px-6 py-4 flex justify-between items-center shrink-0">
              <div className="flex items-center gap-3">
                <h3 className="font-bold text-white text-base flex items-center gap-2">
                  <Edit className="w-5 h-5 text-blue-500" />
                  <span>Modifier l'Intervention {editForm.id ? `#${editForm.id.substring(0, 8)}` : ""}</span>
                </h3>
                {isPennylaneModalOpen && (
                  <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-mono font-bold flex items-center gap-1.5 shadow-sm">
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                    Surmodal PennyLane
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={handleRequestCloseEditInter}
                className="p-1.5 text-[#8b949e] hover:text-white rounded-lg hover:bg-[#21262d] transition-all cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body with Full InterventionEditor UI */}
            <div className="p-4 sm:p-6 overflow-y-auto flex-1 flex flex-col text-left">
              <InterventionEditor
                key={editForm.id || "new-intervention"}
                interventionId={editForm.id || undefined}
                client={editClient}
                assignedMaterials={editAssignedMaterials}
                setAssignedMaterials={setEditAssignedMaterials}
                produitsList={editProduitsList}
                setProduitsList={setEditProduitsList}
                ventesAbonnementsList={editVentesAbonnementsList}
                setVentesAbonnementsList={setEditVentesAbonnementsList}
                abonnementsList={editAbonnementsList}
                setAbonnementsList={setEditAbonnementsList}
                ticketsList={editTicketsList}
                setTicketsList={setEditTicketsList}
                partenairesList={editPartenairesList}
                setPartenairesList={setEditPartenairesList}
                magicInterventionsList={editMagicInterventionsList}
                setMagicInterventionsList={setEditMagicInterventionsList}
                initialVendeurId={editForm.vendeur_id}
                initialBeneficiaireId={editForm.beneficiaire_id}
                initialTechnicienId={editForm.technicien_id}
                initialDateDuBon={editForm.date_du_bon}
                initialDateRetourEstimee={editForm.date_retour_estimee}
                initialNumeroFacture={editForm.numero_facture || "F-"}
                initialOpenPaymentDrawer={editOpenPaymentDrawerDirectly}
                initialPaymentInstallments={editInitialPaymentInstallments}
                initialIsTrsh={isEditModeTrsh}
                initialIsTermine={!!editingInter?.is_termine || !!editingInter?.date_retrait}
                initialIsSansTva={!!editingInter?.is_sans_tva}
                initialIsPaye={isEditModePaye}
                initialIsUrgent={editingInter?.is_urgent || false}
                initialChargeur={editingInter?.chargeur || false}
                initialPrediagnosticClient={editingInter?.prediagnostic_client || ""}
                initialDiagnosticInft={editingInter?.diagnostic_inft || editingInter?.notes || ""}
                initialDevisEnvoye={editingInter?.devis_envoye || false}
                initialNumeroDevis={editingInter?.numero_devis || ""}
                initialSignatureDepot={editingInter?.signature_depot || null}
                initialSignataireDepot={editingInter?.signataire_depot || ""}
                initialDateDepot={editingInter?.date_depot || null}
                initialSignatureRetrait={editingInter?.signature_retrait || null}
                initialSignataireRetrait={editingInter?.signataire_retrait || ""}
                initialDateRetrait={editingInter?.date_retrait || null}
                initialAlignementGlobal={isEditAlignTarifsCompany}
                initialNotes={editForm.notes}
                initialPrestationsList={editInterLines}
                initialRecurringGroupId={editingInter?.recurring_group_id || null}
                initialRecurringRule={editingInter?.recurring_rule || null}
                submitButtonText="Enregistrer les modifications de l'Intervention"
                onDirtyChange={setIsEditInterDirty}
                onRegisterSaveRef={fn => { editInterSaveRef.current = fn; }}
                onClientChange={async (newClient) => {
                  setEditClient(newClient);
                  setEditForm(prev => ({ ...prev, client_id: newClient.id }));
                  const { data: matData } = await supabase
                    .from("materiels" as any)
                    .select("id, reference, marque, modele, notes, authenticator")
                    .eq("client_id", newClient.id);
                  setEditAssignedMaterials((matData as any) || []);
                }}
                onSaveIntervention={async (data) => {
                  await handleSaveWithData(data);
                }}
              />
            </div>
          </div>
        </div>
      )}



      {/* MATERIAL MODAL (UNIFIED CREATE & EDIT) */}
      {isMaterialModalOpen && selectedMaterialIdForModal && (
        <CreateMaterielModal
          isOpen={isMaterialModalOpen}
          materialIdToEdit={selectedMaterialIdForModal}
          onClose={() => {
            setIsMaterialModalOpen(false);
            setSelectedMaterialIdForModal(null);
          }}
          onSaved={async () => {
            await loadData();
          }}
        />
      )}

      {/* NEW TYPE SUB-MODAL */}
      {isAddTypeOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-55 p-4">
          <div className="bg-[#161b22] border border-[#30363d] w-full max-w-md rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="bg-[#0d1117] border-b border-[#30363d] px-6 py-4 flex justify-between items-center">
              <h3 className="font-bold text-white text-sm">
                Ajouter une prestation type
              </h3>
              <button type="button" onClick={() => setIsAddTypeOpen(false)} className="text-[#8b949e] hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveNewType} className="p-6 space-y-4">
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-[#8b949e] uppercase">Nom de la prestation</label>
                  <input
                    type="text"
                    value={newTypeForm.nom}
                    onChange={(e) => setNewTypeForm(prev => ({ ...prev, nom: e.target.value }))}
                    className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                    required
                    placeholder="Ex: Remplacement écran LCD"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-[#8b949e] uppercase">Prix HT (€)</label>
                  <NumericInput
                    value={newTypeForm.prix_ht}
                    onChange={val => setNewTypeForm(prev => ({ ...prev, prix_ht: val }))}
                    placeholder="0.00"
                    className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500 font-mono"
                    required
                  />
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="is_hourly_edit"
                    checked={newTypeForm.is_hourly}
                    onChange={(e) => setNewTypeForm(prev => ({ ...prev, is_hourly: e.target.checked }))}
                    className="w-4 h-4 rounded border-[#30363d] bg-[#0d1117] text-blue-600 focus:ring-blue-500 focus:ring-offset-[#161b22]"
                  />
                  <label htmlFor="is_hourly_edit" className="text-xs text-white font-medium select-none">
                    Tarification horaire (Prix par heure)
                  </label>
                </div>
              </div>
              <div className="flex justify-end gap-3 pt-4 border-t border-[#30363d]/50">
                <button
                  type="button"
                  onClick={() => setIsAddTypeOpen(false)}
                  className="px-4 py-2 bg-[#21262d] border border-[#30363d] rounded-xl hover:bg-[#30363d] text-xs font-semibold text-white transition-all cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded-xl text-xs font-semibold text-white transition-all shadow-md cursor-pointer"
                >
                  Ajouter
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PRESTATION TYPE EDIT MODAL */}
      {isPrestaEditModalOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-55 p-4">
          <div className="bg-[#161b22] border border-[#30363d] w-full max-w-md rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="bg-[#0d1117] border-b border-[#30363d] px-6 py-4 flex justify-between items-center">
              <h3 className="font-bold text-white text-sm">
                Modifier la prestation type
              </h3>
              <button type="button" onClick={() => setIsPrestaEditModalOpen(false)} className="text-[#8b949e] hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handlePrestaTypeSaveRequest} className="p-6 space-y-4">
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-[#8b949e] uppercase">Nom de la prestation</label>
                  <input
                    type="text"
                    value={prestaTypeForm.nom}
                    onChange={(e) => setPrestaTypeForm(prev => ({ ...prev, nom: e.target.value }))}
                    className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-[#8b949e] uppercase">Prix HT (€)</label>
                  <NumericInput
                    value={prestaTypeForm.prix_ht}
                    onChange={val => setPrestaTypeForm(prev => ({ ...prev, prix_ht: val }))}
                    placeholder="0.00"
                    className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500 font-mono"
                    required
                  />
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="is_hourly_edit_pt"
                    checked={prestaTypeForm.is_hourly}
                    onChange={(e) => setPrestaTypeForm(prev => ({ ...prev, is_hourly: e.target.checked }))}
                    className="w-4 h-4 rounded border-[#30363d] bg-[#0d1117] text-blue-600 focus:ring-blue-500"
                  />
                  <label htmlFor="is_hourly_edit_pt" className="text-xs text-white font-medium select-none">
                    Tarification horaire (Prix par heure)
                  </label>
                </div>
              </div>
              <div className="flex justify-end gap-3 pt-4 border-t border-[#30363d]/50">
                <button
                  type="button"
                  onClick={() => setIsPrestaEditModalOpen(false)}
                  className="px-4 py-2 bg-[#21262d] border border-[#30363d] rounded-xl hover:bg-[#30363d] text-xs font-semibold text-white transition-all cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded-xl text-xs font-semibold text-white transition-all shadow-md cursor-pointer"
                >
                  Enregistrer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* GLOBAL MODIFICATION WARNING CONFIRMATION MODAL */}
      {isPrestaConfirmOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-60 p-4">
          <div className="bg-[#161b22] border border-red-500/50 w-full max-w-md rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="bg-red-950/20 border-b border-[#30363d] px-6 py-4 flex items-center gap-2">
              <span className="text-red-500 font-bold">⚠️ Confirmation requise</span>
            </div>
            <div className="p-6 space-y-4 text-xs text-[#8b949e] leading-relaxed">
              <p className="text-white font-semibold">
                Attention : toute modification sur une prestation type (y compris le prix) sera effectuée sur toutes les interventions existantes en base de données qui ont cette prestation type.
              </p>
              <p>
                Souhaitez-vous continuer ? Cette action modifiera instantanément l'historique et les totaux des fiches de vos clients associés.
              </p>
              <div className="flex justify-end gap-3 pt-4 border-t border-[#30363d]/50">
                <button
                  type="button"
                  onClick={() => setIsPrestaConfirmOpen(false)}
                  className="px-4 py-2 bg-[#21262d] border border-[#30363d] rounded-xl hover:bg-[#30363d] text-xs font-semibold text-white transition-all cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={handleConfirmPrestaTypeSave}
                  className="px-4 py-2 bg-red-600 hover:bg-red-500 rounded-xl text-xs font-semibold text-white transition-all shadow-md cursor-pointer"
                >
                  Confirmer la modification
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CUSTOM INTERNAL CONFIRMATION MODAL (NO BROWSER POPUPS) */}
      {deleteConfirmModal.isOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-60 p-4">
          <div className="bg-[#161b22] border border-red-500/50 w-full max-w-md rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="bg-red-950/30 border-b border-[#30363d] px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2 text-red-400 font-bold text-sm">
                <Trash2 className="w-4 h-4" />
                <span>{deleteConfirmModal.title}</span>
              </div>
              <button
                type="button"
                onClick={() => setDeleteConfirmModal(prev => ({ ...prev, isOpen: false }))}
                className="text-[#8b949e] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4 text-xs text-[#8b949e]">
              <p className="text-white text-sm font-semibold">
                {deleteConfirmModal.message}
              </p>
              <div className="flex justify-end gap-3 pt-4 border-t border-[#30363d]/50">
                <button
                  type="button"
                  onClick={() => setDeleteConfirmModal(prev => ({ ...prev, isOpen: false }))}
                  className="px-4 py-2 bg-[#21262d] border border-[#30363d] rounded-xl hover:bg-[#30363d] text-xs font-semibold text-white transition-all cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    setDeleteConfirmModal(prev => ({ ...prev, isOpen: false }));
                    await deleteConfirmModal.onConfirm();
                  }}
                  className="px-4 py-2 bg-red-600 hover:bg-red-500 rounded-xl text-xs font-semibold text-white transition-all shadow-md cursor-pointer"
                >
                  Confirmer la suppression
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUBCONTRACTING / INTER_PRESTA MODAL */}
      {isSubcontractModalOpen && selectedSubcontractInter && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-[#161b22] border border-[#30363d] w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="bg-[#0d1117] border-b border-[#30363d] px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-indigo-600/20 border border-indigo-500/30 rounded-xl text-indigo-400">
                  <Briefcase className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-white">Gestion de la sous-traitance extérieure</h3>
                  <p className="text-[11px] text-[#8b949e]">
                    Intervention sur site • {selectedSubcontractInter.materiels?.clients?.societe || selectedSubcontractInter.materiels?.clients?.nom || "Client"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsSubcontractModalOpen(false)}
                className="text-[#8b949e] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSubcontract} className="p-6 space-y-5 text-xs text-[#8b949e] max-h-[80vh] overflow-y-auto">
              <div className="grid grid-cols-2 gap-4">
                {/* Titre de l'intervention */}
                <div className="space-y-1.5 col-span-2">
                  <label className="text-[10px] font-bold text-[#8b949e] uppercase">Titre / Intitulé de l'intervention</label>
                  <input
                    type="text"
                    value={subcontractForm.titre_intervention}
                    onChange={(e) => setSubcontractForm(prev => ({ ...prev, titre_intervention: e.target.value }))}
                    placeholder="ex: Réparation écran, Changement connecteur de charge..."
                    className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>

                {/* Prestataire selection */}
                <div className="space-y-1.5 col-span-2">
                  <label className="text-[10px] font-bold text-[#8b949e] uppercase">Prestataire extérieur</label>
                  <select
                    value={subcontractForm.prestataire_id}
                    onChange={(e) => setSubcontractForm(prev => ({ ...prev, prestataire_id: e.target.value }))}
                    className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
                    required
                  >
                    <option value="">Sélectionner un prestataire</option>
                    {prestataires.map(p => (
                      <option key={p.id} value={p.id}>{p.nom} {p.specialite ? `(${p.specialite})` : ""}</option>
                    ))}
                  </select>
                </div>

                {/* Date de dépôt (optionnelle) */}
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-[#8b949e] uppercase">Date de dépôt (Optionnel)</label>
                  <CustomDatePicker
                    value={subcontractForm.date_depot_presta}
                    onChange={(val) => setSubcontractForm(prev => ({ ...prev, date_depot_presta: val }))}
                    placeholder="Sélectionner une date"
                  />
                </div>

                {/* Date de récupération (optionnelle) */}
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-[#8b949e] uppercase">Date de récupération (Optionnel)</label>
                  <CustomDatePicker
                    value={subcontractForm.date_recup_presta}
                    onChange={(val) => setSubcontractForm(prev => ({ ...prev, date_recup_presta: val }))}
                    placeholder="Sélectionner une date"
                  />
                </div>
              </div>

              {/* Session Access Toggle */}
              <div className="bg-[#0d1117] border border-[#30363d] p-4 rounded-xl flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-amber-500/10 text-amber-400 rounded-lg">
                    <Key className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-white font-semibold text-xs">Accès Sessions & Mots de passe</div>
                    <div className="text-[10px] text-[#8b949e]">Autoriser le prestataire à consulter les identifiants navigateur/session</div>
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={subcontractForm.session}
                    onChange={(e) => setSubcontractForm(prev => ({ ...prev, session: e.target.checked }))}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-[#21262d] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
                </label>
              </div>

              {/* Motif / Remarques */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-[#8b949e] uppercase">Motif / Consignes spécifiques</label>
                <textarea
                  rows={3}
                  value={subcontractForm.motif}
                  onChange={(e) => setSubcontractForm(prev => ({ ...prev, motif: e.target.value }))}
                  placeholder="Expliquez la raison de la sous-traitance ou les consignes pour le prestataire..."
                  className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              {/* PARTNER SECTION WITH PENCIL EDIT TOGGLE BUTTON */}
              <div className="pt-4 border-t border-[#30363d]/50 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {isPartnerUnlocked ? (
                      <Edit className="w-3.5 h-3.5 text-amber-400" />
                    ) : (
                      <Lock className="w-3.5 h-3.5 text-indigo-400" />
                    )}
                    <span className="text-[11px] font-bold text-indigo-300 uppercase tracking-wider">
                      Informations renseignées par le prestataire
                    </span>
                  </div>

                  {/* Pencil Edit Toggle Button */}
                  <button
                    type="button"
                    onClick={() => setIsPartnerUnlocked(!isPartnerUnlocked)}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer border ${isPartnerUnlocked
                        ? "bg-amber-500/20 text-amber-300 border-amber-500/40 hover:bg-amber-500/30"
                        : "bg-[#21262d] text-[#8b949e] border-[#30363d] hover:text-white hover:border-[#8b949e]"
                      }`}
                    title={isPartnerUnlocked ? "Verrouiller les champs" : "Débloquer et modifier les informations partenaire"}
                  >
                    <Edit className="w-3.5 h-3.5" />
                    {isPartnerUnlocked ? "Mode Édition" : "Débloquer l'édition"}
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-4">
                  {/* Coût Prestation */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-[#8b949e] uppercase">Coût (€ HT)</label>
                    {isPartnerUnlocked ? (
                      <NumericInput
                        value={subcontractForm.cout_prestation}
                        onChange={val => setSubcontractForm(prev => ({ ...prev, cout_prestation: val }))}
                        placeholder="0.00"
                        className="w-full bg-[#0d1117] border border-amber-500/50 rounded-xl px-3 py-2 text-xs text-emerald-400 font-mono font-semibold focus:outline-none focus:border-amber-400"
                      />
                    ) : (
                      <input
                        type="text"
                        readOnly
                        value={`${(subcontractForm.cout_prestation || 0).toFixed(2)} €`}
                        onClick={() => showToast("Cliquez sur le crayon 'Débloquer l'édition' pour modifier ce champ.", "info")}
                        className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-xs text-emerald-400 font-mono font-semibold cursor-pointer focus:outline-none"
                      />
                    )}
                  </div>

                  {/* Statut */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-[#8b949e] uppercase">Statut</label>
                    {isPartnerUnlocked ? (
                      <select
                        value={subcontractForm.status || "En attente"}
                        onChange={(e) => setSubcontractForm(prev => ({ ...prev, status: e.target.value }))}
                        className="w-full bg-[#0d1117] border border-amber-500/50 rounded-xl px-3 py-2 text-xs text-indigo-300 font-semibold focus:outline-none focus:border-amber-400"
                      >
                        <option value="En attente">En attente</option>
                        <option value="Accepté">Accepté</option>
                        <option value="En cours">En cours</option>
                        <option value="Terminé">Terminé</option>
                        <option value="Refusé">Refusé</option>
                      </select>
                    ) : (
                      <input
                        type="text"
                        readOnly
                        value={subcontractForm.status || "En attente"}
                        onClick={() => showToast("Cliquez sur le crayon 'Débloquer l'édition' pour modifier ce champ.", "info")}
                        className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-xs text-indigo-300 font-semibold cursor-pointer focus:outline-none"
                      />
                    )}
                  </div>

                  {/* Date de récupération estimée */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-[#8b949e] uppercase">Récup. estimée</label>
                    {isPartnerUnlocked ? (
                      <CustomDatePicker
                        value={subcontractForm.date_recup_estimee}
                        onChange={(val) => setSubcontractForm(prev => ({ ...prev, date_recup_estimee: val }))}
                        placeholder="Non spécifiée"
                      />
                    ) : (
                      <input
                        type="text"
                        readOnly
                        value={subcontractForm.date_recup_estimee ? new Date(subcontractForm.date_recup_estimee).toLocaleDateString("fr-FR") : "Non spécifiée"}
                        onClick={() => showToast("Cliquez sur le crayon 'Débloquer l'édition' pour modifier ce champ.", "info")}
                        className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-xs text-white cursor-pointer focus:outline-none"
                      />
                    )}
                  </div>

                  {/* Devis / Offre */}
                  <div className="space-y-1.5 col-span-3">
                    <label className="text-[10px] font-bold text-[#8b949e] uppercase">Devis / Proposition financière</label>
                    {isPartnerUnlocked ? (
                      <textarea
                        rows={3}
                        value={subcontractForm.devis || ""}
                        onChange={(e) => setSubcontractForm(prev => ({ ...prev, devis: e.target.value }))}
                        placeholder="Saisissez le devis ou la proposition financière..."
                        className="w-full bg-[#0d1117] border border-amber-500/50 rounded-xl px-3 py-2 text-xs text-gray-200 focus:outline-none focus:border-amber-400 resize-none"
                      />
                    ) : (
                      <textarea
                        rows={2}
                        readOnly
                        value={subcontractForm.devis || ""}
                        onClick={() => showToast("Cliquez sur le crayon 'Débloquer l'édition' pour modifier ce champ.", "info")}
                        placeholder="Aucun devis rédigé par le prestataire pour le moment..."
                        className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-xs text-gray-200 cursor-pointer focus:outline-none resize-none"
                      />
                    )}
                  </div>
                </div>
              </div>

              {/* Modal Footer Actions */}
              <div className="flex justify-between items-center pt-4 border-t border-[#30363d]/50">
                {subcontractForm.id ? (
                  <button
                    type="button"
                    onClick={() => handleDeleteSubcontract(subcontractForm.id)}
                    className="px-4 py-2 bg-red-950/40 border border-red-800/50 text-red-400 rounded-xl hover:bg-red-900/60 text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Supprimer sous-traitance
                  </button>
                ) : <div />}

                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => setIsSubcontractModalOpen(false)}
                    className="px-4 py-2 bg-[#21262d] border border-[#30363d] rounded-xl hover:bg-[#30363d] text-xs font-semibold text-white transition-all cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 rounded-xl text-xs font-semibold text-white transition-all shadow-md cursor-pointer flex items-center gap-1.5"
                  >
                    <CheckCircle className="w-3.5 h-3.5" /> Enregistrer sous-traitance
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* MODAL LIER / CREER UN MATERIEL POUR UN PRODUIT VENDU DANS EDIT MODAL */}
      {editLinkProductIdx !== null && (() => {
        const pLine = editProduitsList[editLinkProductIdx];
        if (!pLine) return null;

        const currentInterMat = materiels.find(m => m.id === editForm.materiel_id);

        return (
          <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-55 p-4 overflow-y-auto">
            <div className="bg-[#161b22] border border-[#30363d] w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
              <div className="bg-[#0d1117] border-b border-[#30363d] px-6 py-4 flex justify-between items-center">
                <h3 className="font-bold text-white text-sm flex items-center gap-2">
                  <Laptop className="w-4 h-4 text-emerald-400" />
                  Lier un appareil à "{pLine.nom_produit || 'Produit'}"
                </h3>
                <button type="button" onClick={() => setEditLinkProductIdx(null)} className="text-[#8b949e] hover:text-white cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto text-xs">
                {/* Option 1: Appareil principal du bon */}
                {currentInterMat && (
                  <div className="p-3.5 bg-[#0d1117] border border-[#30363d] rounded-xl space-y-2">
                    <div className="text-[10px] font-bold text-[#8b949e] uppercase">Option 1 : Appareil principal du bon</div>
                    <button
                      type="button"
                      onClick={() => {
                        const prefix = pLine.type_transaction === 'reprise' ? 'Reprise' : 'Vente';
                        setEditProduitsList(prev => prev.map((item, i) => i === editLinkProductIdx ? {
                          ...item,
                          materiel_id: currentInterMat.id,
                          nom_produit: `${prefix} ${currentInterMat.reference}`
                        } : item));
                        setEditLinkProductIdx(null);
                      }}
                      className="w-full py-2 bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border border-blue-500/40 rounded-lg font-semibold flex items-center justify-between px-3 transition-all cursor-pointer"
                    >
                      <span>Lier l'appareil du bon ({currentInterMat.reference})</span>
                      <CheckCircle className="w-4 h-4 text-blue-400" />
                    </button>
                  </div>
                )}

                {/* Option 2: Autre appareil existant du client */}
                <div className="p-3.5 bg-[#0d1117] border border-[#30363d] rounded-xl space-y-2">
                  <div className="text-[10px] font-bold text-[#8b949e] uppercase">Option 2 : Autre appareil existant du client</div>
                  <select
                    value={pLine.materiel_id}
                    onChange={(e) => {
                      const selectedId = e.target.value;
                      const targetDev = materiels.find(m => m.id === selectedId);
                      const prefix = pLine.type_transaction === 'reprise' ? 'Reprise' : 'Vente';
                      setEditProduitsList(prev => prev.map((item, i) => i === editLinkProductIdx ? {
                        ...item,
                        materiel_id: selectedId,
                        nom_produit: targetDev ? `${prefix} ${targetDev.reference}` : item.nom_produit
                      } : item));
                      setEditLinkProductIdx(null);
                    }}
                    className="w-full px-3 py-2 bg-[#161b22] border border-[#30363d] rounded-lg text-white text-xs focus:outline-none focus:border-emerald-500"
                  >
                    <option value="">Sélectionner un appareil du client...</option>
                    {materiels.map(m => (
                      <option key={m.id} value={m.id}>
                        {m.reference} ({m.marque || ""} {m.modele || ""})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Option 3: Créer un nouvel appareil complet */}
                <div className="p-3.5 bg-[#0d1117] border border-emerald-500/30 rounded-xl space-y-2">
                  <div className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider">Option 3 : Créer un nouvel appareil complet</div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditFullMatForm({
                        reference: `MAT-${pLine.nom_produit ? pLine.nom_produit.substring(0, 5).toUpperCase() : "01"}`,
                        marque: "",
                        annee: "",
                        taille_ecran: "",
                        modele: "",
                        emc: "",
                        reference_apple: "",
                        navigateur_utilise: "Google Chrome",
                        authenticator: false,
                        login_navigateur: "",
                        pass_navigateur: "",
                        notes: ""
                      });
                      setEditFullMatBrowsers([{ navigateur: "Google Chrome", login: "", pass: "" }]);
                      setEditFullMatSessions([{ login_session: "User", pass_session: "" }]);
                      setEditFullMatMails([]);
                      setIsEditFullMaterialModalOpen(true);
                    }}
                    className="w-full py-2.5 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/40 rounded-lg font-semibold flex items-center justify-between px-3 transition-all cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <Plus className="w-4 h-4 text-emerald-400" />
                      Créer un appareil complet
                    </span>
                    <ChevronRight className="w-4 h-4 text-emerald-400" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* MODAL CRÉATION MATÉRIEL COMPLET POUR PRODUIT VENDU DANS EDIT MODAL */}
      {isEditFullMaterialModalOpen && editLinkProductIdx !== null && (() => {
        const pLine = editProduitsList[editLinkProductIdx];
        if (!pLine) return null;

        const handleSaveEditFullMat = async (e: React.FormEvent) => {
          e.preventDefault();
          if (!editFullMatForm.reference.trim()) {
            showToast("Veuillez saisir la référence de l'appareil.", "error");
            return;
          }
          setIsSavingEditFullMat(true);
          try {
            const isFullMatApple = isAppleBrand(editFullMatForm.marque);
            const firstBrowser = editFullMatBrowsers[0] || { navigateur: "Google Chrome", login: "", pass: "" };
            const { data: newDev, error: matErr } = await supabase
              .from("materiels" as any)
              .insert([{
                reference: editFullMatForm.reference.trim(),
                marque: editFullMatForm.marque.trim() || null,
                modele: editFullMatForm.modele.trim() || null,
                emc: isFullMatApple ? (editFullMatForm.emc.trim() || null) : null,
                annee: isFullMatApple ? (editFullMatForm.annee.trim() || null) : null,
                taille_ecran: editFullMatForm.taille_ecran.trim() || null,
                reference_apple: isFullMatApple && editFullMatForm.reference_apple.trim() ? `A${editFullMatForm.reference_apple.trim()}` : null,
                navigateur_utilise: firstBrowser.navigateur || "Google Chrome",
                authenticator: editFullMatForm.authenticator,
                login_navigateur: firstBrowser.login.trim() || null,
                pass_navigateur: firstBrowser.pass.trim() || null,
                notes: editFullMatForm.notes.trim() || null,
                client_id: editForm.client_id || null
              }])
              .select()
              .single() as any;

            if (matErr) throw matErr;

            // Sessions
            const validSessions = editFullMatSessions.filter(s => !!(s.pass_session && s.pass_session.trim()));
            if (validSessions.length > 0) {
              await supabase.from("sessions_materiel" as any).insert(
                validSessions.map(s => ({
                  materiel_id: (newDev as any).id,
                  login_session: s.login_session,
                  pass_session: s.pass_session
                }))
              );
            }

            setMateriels(prev => [...prev, newDev]);

            const prefix = pLine.type_transaction === 'reprise' ? 'Reprise' : 'Vente';
            setEditProduitsList(prev => prev.map((item, i) => i === editLinkProductIdx ? {
              ...item,
              materiel_id: newDev.id,
              nom_produit: `${prefix} ${newDev.reference}`
            } : item));

            showToast(`Appareil ${newDev.reference} créé avec succès et lié au produit !`);
            setIsEditFullMaterialModalOpen(false);
            setEditLinkProductIdx(null);
          } catch (err: any) {
            console.error("Error creating full material in edit modal:", err);
            showToast(err.message || "Erreur lors de la création de l'appareil.", "error");
          } finally {
            setIsSavingEditFullMat(false);
          }
        };

        return (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-55 p-4 overflow-y-auto">
            <div className="bg-[#161b22] border border-[#30363d] w-full max-w-xl rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200 my-8">
              <div className="bg-[#0d1117] border-b border-[#30363d] px-6 py-4 flex justify-between items-center">
                <h3 className="font-bold text-white text-sm flex items-center gap-2">
                  <Laptop className="w-4 h-4 text-emerald-400" />
                  Créer un appareil complet
                </h3>
                <button type="button" onClick={() => setIsEditFullMaterialModalOpen(false)} className="text-[#8b949e] hover:text-white cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveEditFullMat} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div className="col-span-2">
                    <label className="block text-[10px] font-bold text-[#8b949e] uppercase mb-1">Référence de l'appareil *</label>
                    <input
                      type="text"
                      required
                      value={editFullMatForm.reference}
                      onChange={(e) => setEditFullMatForm(prev => ({ ...prev, reference: e.target.value.toUpperCase() }))}
                      placeholder="Ex: PC-DELL-01"
                      className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  {(() => {
                    const isFullMatApple = isAppleBrand(editFullMatForm.marque);
                    return (
                      <>
                        <div>
                          <label className="block text-[10px] font-bold text-[#8b949e] uppercase mb-1">Marque</label>
                          <input
                            type="text"
                            value={editFullMatForm.marque}
                            onChange={(e) => setEditFullMatForm(prev => ({ ...prev, marque: e.target.value }))}
                            placeholder="Ex: Dell, Apple..."
                            className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-emerald-500"
                          />
                        </div>

                        {isFullMatApple && (
                          <div>
                            <label className="block text-[10px] font-bold text-purple-400 uppercase mb-1 flex items-center gap-1">
                              <span>Année (Apple)</span>
                            </label>
                            <input
                              type="text"
                              value={editFullMatForm.annee}
                              onChange={(e) => setEditFullMatForm(prev => ({ ...prev, annee: e.target.value }))}
                              placeholder="Ex: 2020"
                              className="w-full bg-[#0d1117] border border-purple-500/50 rounded-xl px-3 py-2 text-white placeholder-gray-500 focus:outline-none focus:border-purple-400 font-mono"
                            />
                          </div>
                        )}

                        <div>
                          <label className="block text-[10px] font-bold text-[#8b949e] uppercase mb-1">Taille écran</label>
                          <input
                            type="text"
                            value={editFullMatForm.taille_ecran}
                            onChange={(e) => setEditFullMatForm(prev => ({ ...prev, taille_ecran: e.target.value }))}
                            placeholder='Ex: 13", 15.6", 27"...'
                            className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-white placeholder-gray-500 focus:outline-none focus:border-emerald-500"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-[#8b949e] uppercase mb-1">Modèle</label>
                          <input
                            type="text"
                            value={editFullMatForm.modele}
                            onChange={(e) => setEditFullMatForm(prev => ({ ...prev, modele: e.target.value }))}
                            placeholder="Ex: Latitude 5420..."
                            className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-emerald-500"
                          />
                        </div>

                        {isFullMatApple && (
                          <div>
                            <label className="block text-[10px] font-bold text-purple-400 uppercase mb-1 flex items-center gap-1">
                              <span>EMC (Apple)</span>
                            </label>
                            <input
                              type="text"
                              value={editFullMatForm.emc}
                              onChange={(e) => setEditFullMatForm(prev => ({ ...prev, emc: e.target.value }))}
                              placeholder="Ex: 3195"
                              className="w-full bg-[#0d1117] border border-purple-500/50 rounded-xl px-3 py-2 text-white placeholder-gray-500 focus:outline-none focus:border-purple-400 font-mono"
                            />
                          </div>
                        )}

                        {isFullMatApple && (
                          <div>
                            <label className="block text-[10px] font-bold text-purple-400 uppercase mb-1 flex items-center gap-1">
                              <span>Réf. Apple (Apple)</span>
                            </label>
                            <div className="relative flex items-center">
                              <span className="absolute left-2.5 text-xs font-mono font-bold text-purple-400 select-none pointer-events-none">
                                A
                              </span>
                              <input
                                type="text"
                                maxLength={4}
                                placeholder="1234"
                                value={editFullMatForm.reference_apple}
                                onChange={(e) => setEditFullMatForm(prev => ({ ...prev, reference_apple: e.target.value.replace(/[^0-9]/g, "").slice(0, 4) }))}
                                className="w-full bg-[#0d1117] border border-purple-500/50 rounded-xl pl-6 pr-2 py-2 text-white placeholder-gray-500 focus:outline-none focus:border-purple-400 font-mono font-bold"
                              />
                            </div>
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>

                {/* Authenticator Switch */}
                <div className="bg-[#0d1117] border border-[#30363d] p-3.5 rounded-xl flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="p-1.5 bg-emerald-500/10 text-emerald-400 rounded-lg">
                      <ShieldCheck className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-white font-semibold text-xs">Authenticator (MFA)</div>
                      <div className="text-[10px] text-[#8b949e]">Contrôle d'accès authentificateur double facteur</div>
                    </div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editFullMatForm.authenticator}
                      onChange={(e) => setEditFullMatForm(prev => ({ ...prev, authenticator: e.target.checked }))}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-[#21262d] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
                  </label>
                </div>

                {/* Navigateurs (Mots de passe) List */}
                <div className="space-y-2 pt-2 border-t border-[#30363d]/50">
                  <div className="flex justify-between items-center">
                    <span className="text-[10px] font-bold text-[#8b949e] uppercase">Navigateurs (Mots de passe)</span>
                    <button
                      type="button"
                      onClick={() => setEditFullMatBrowsers(prev => [...prev, { navigateur: "Google Chrome", login: "", pass: "" }])}
                      className="bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] text-white px-2 py-1 rounded text-[10px] font-bold cursor-pointer"
                    >
                      + Ajouter
                    </button>
                  </div>
                  {editFullMatBrowsers.map((browser, bIdx) => (
                    <div key={bIdx} className="flex gap-2 items-center">
                      <select
                        value={browser.navigateur}
                        onChange={(e) => {
                          const updated = [...editFullMatBrowsers];
                          updated[bIdx].navigateur = e.target.value;
                          setEditFullMatBrowsers(updated);
                        }}
                        className="w-1/3 px-2 py-1.5 bg-[#0d1117] border border-[#30363d] rounded-lg text-white text-xs focus:outline-none"
                      >
                        <option>Google Chrome</option>
                        <option>Firefox</option>
                        <option>Safari</option>
                        <option>Microsoft Edge</option>
                        <option>Brave</option>
                        <option>Opera</option>
                      </select>
                      <input
                        type="text"
                        placeholder="Login / email..."
                        value={browser.login}
                        onChange={(e) => {
                          const updated = [...editFullMatBrowsers];
                          updated[bIdx].login = e.target.value;
                          setEditFullMatBrowsers(updated);
                        }}
                        className="flex-1 px-3 py-1.5 bg-[#0d1117] border border-[#30363d] rounded-lg text-white text-xs focus:outline-none"
                      />
                      <input
                        type="text"
                        placeholder="Mot de passe"
                        value={browser.pass}
                        onChange={(e) => {
                          const updated = [...editFullMatBrowsers];
                          updated[bIdx].pass = e.target.value;
                          setEditFullMatBrowsers(updated);
                        }}
                        className="flex-1 px-3 py-1.5 bg-[#0d1117] border border-[#30363d] rounded-lg text-white text-xs focus:outline-none"
                      />
                      {editFullMatBrowsers.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setEditFullMatBrowsers(prev => prev.filter((_, i) => i !== bIdx))}
                          className="text-red-400 hover:text-red-300 p-1 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {/* Sessions List */}
                <div className="space-y-2 pt-2 border-t border-[#30363d]/50">
                  <div className="flex justify-between items-center">
                    <span className="text-[10px] font-bold text-[#8b949e] uppercase">Sessions Utilisateurs</span>
                    <button
                      type="button"
                      onClick={() => setEditFullMatSessions(prev => [...prev, { login_session: "", pass_session: "" }])}
                      className="bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] text-white px-2 py-1 rounded text-[10px] font-bold cursor-pointer"
                    >
                      + Ajouter
                    </button>
                  </div>
                  {editFullMatSessions.map((session, sIdx) => (
                    <div key={sIdx} className="flex gap-2 items-center">
                      <input
                        type="text"
                        placeholder="Login Session"
                        value={session.login_session}
                        onChange={(e) => {
                          const updated = [...editFullMatSessions];
                          updated[sIdx].login_session = e.target.value;
                          setEditFullMatSessions(updated);
                        }}
                        className="flex-1 px-3 py-1.5 bg-[#0d1117] border border-[#30363d] rounded-lg text-white focus:outline-none"
                      />
                      <input
                        type="text"
                        placeholder="Pass Session"
                        value={session.pass_session}
                        onChange={(e) => {
                          const updated = [...editFullMatSessions];
                          updated[sIdx].pass_session = e.target.value;
                          setEditFullMatSessions(updated);
                        }}
                        className="flex-1 px-3 py-1.5 bg-[#0d1117] border border-[#30363d] rounded-lg text-white focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setEditFullMatSessions(prev => prev.filter((_, i) => i !== sIdx))}
                        className="text-red-400 hover:text-red-300 p-1 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>

                {/* Mails / Comptes List */}
                <div className="space-y-2 pt-2 border-t border-[#30363d]/50">
                  <div className="flex justify-between items-center">
                    <span className="text-[10px] font-bold text-[#8b949e] uppercase">Mails / Comptes</span>
                    <button
                      type="button"
                      onClick={() => setEditFullMatMails(prev => [...prev, { login: "", password: "" }])}
                      className="bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] text-white px-2 py-1 rounded text-[10px] font-bold cursor-pointer"
                    >
                      + Ajouter
                    </button>
                  </div>
                  {editFullMatMails.map((mail, mIdx) => (
                    <div key={mIdx} className="flex gap-2 items-center">
                      <input
                        type="email"
                        placeholder="Email"
                        value={mail.login}
                        onChange={(e) => {
                          const updated = [...editFullMatMails];
                          updated[mIdx].login = e.target.value;
                          setEditFullMatMails(updated);
                        }}
                        className="flex-1 px-3 py-1.5 bg-[#0d1117] border border-[#30363d] rounded-lg text-white focus:outline-none"
                      />
                      <input
                        type="text"
                        placeholder="Mot de passe"
                        value={mail.password || ""}
                        onChange={(e) => {
                          const updated = [...editFullMatMails];
                          updated[mIdx].password = e.target.value;
                          setEditFullMatMails(updated);
                        }}
                        className="flex-1 px-3 py-1.5 bg-[#0d1117] border border-[#30363d] rounded-lg text-white focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setEditFullMatMails(prev => prev.filter((_, i) => i !== mIdx))}
                        className="text-red-400 hover:text-red-300 p-1 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="space-y-1.5 border-t border-[#30363d]/50 pt-2">
                  <label className="block text-[10px] font-bold text-[#8b949e] uppercase">Notes</label>
                  <textarea
                    rows={2}
                    value={editFullMatForm.notes}
                    onChange={(e) => setEditFullMatForm(prev => ({ ...prev, notes: e.target.value }))}
                    className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-emerald-500 resize-none"
                  />
                </div>

                <div className="flex justify-end gap-3 pt-3 border-t border-[#30363d]/50">
                  <button
                    type="button"
                    onClick={() => setIsEditFullMaterialModalOpen(false)}
                    className="px-4 py-2 bg-[#21262d] border border-[#30363d] rounded-xl hover:bg-[#30363d] font-semibold text-white transition-all cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingEditFullMat || !editFullMatForm.reference.trim()}
                    className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 rounded-xl font-semibold text-white transition-all shadow-md cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Plus className="w-4 h-4" />
                    {isSavingEditFullMat ? "Création..." : "Créer et Lier cet appareil"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* ADD PRODUIT TYPE MODAL */}
      {isAddProduitTypeModalOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-55 p-4">
          <div className="bg-[#161b22] border border-[#30363d] w-full max-w-md rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="bg-[#0d1117] border-b border-[#30363d] px-6 py-4 flex justify-between items-center">
              <h3 className="font-bold text-white text-sm flex items-center gap-2">
                <Plus className="w-4 h-4 text-emerald-500" /> Ajouter un produit / appareil type
              </h3>
              <button type="button" onClick={() => setIsAddProduitTypeModalOpen(false)} className="text-[#8b949e] hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveNewProduitType} className="p-6 space-y-4">
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-[#8b949e] uppercase">Nom du Produit / Appareil Type</label>
                  <input
                    type="text"
                    value={produitTypeForm.nom}
                    onChange={(e) => setProduitTypeForm(prev => ({ ...prev, nom: e.target.value }))}
                    className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                    placeholder="Ex: SSD 1To Crucial MX500, RAM 16Go DDR4..."
                    required
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-[#8b949e] uppercase">Prix d'Achat HT (€)</label>
                    <NumericInput
                      value={produitTypeForm.prix_achat_ht}
                      onChange={val => setProduitTypeForm(prev => ({ ...prev, prix_achat_ht: val }))}
                      placeholder="0.00"
                      className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-xs text-amber-400 font-mono focus:outline-none focus:border-emerald-500"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-[#8b949e] uppercase">Prix de Vente HT (€)</label>
                    <NumericInput
                      value={produitTypeForm.prix_vente_ht}
                      onChange={val => setProduitTypeForm(prev => ({ ...prev, prix_vente_ht: val }))}
                      placeholder="0.00"
                      className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-xs text-emerald-400 font-mono focus:outline-none focus:border-emerald-500"
                      required
                    />
                  </div>
                </div>
                <div className="bg-[#0d1117] p-3 rounded-xl border border-[#30363d] flex justify-between items-center text-xs">
                  <span className="text-[#8b949e]">Marge unitaire estimée HT :</span>
                  <span className="font-mono font-bold text-blue-400">
                    {((produitTypeForm.prix_vente_ht || 0) - (produitTypeForm.prix_achat_ht || 0)).toFixed(2)} €
                  </span>
                </div>
              </div>
              <div className="flex justify-end gap-3 pt-4 border-t border-[#30363d]/50">
                <button
                  type="button"
                  onClick={() => setIsAddProduitTypeModalOpen(false)}
                  className="px-4 py-2 bg-[#21262d] border border-[#30363d] rounded-xl hover:bg-[#30363d] text-xs font-semibold text-white transition-all cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 rounded-xl text-xs font-semibold text-white transition-all shadow-md cursor-pointer"
                >
                  Créer le produit type
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT PRODUIT TYPE MODAL */}
      {isEditProduitTypeModalOpen && editingProduitType && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-55 p-4">
          <div className="bg-[#161b22] border border-[#30363d] w-full max-w-md rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="bg-[#0d1117] border-b border-[#30363d] px-6 py-4 flex justify-between items-center">
              <h3 className="font-bold text-white text-sm flex items-center gap-2">
                <Edit className="w-4 h-4 text-blue-500" /> Modifier le produit / appareil type
              </h3>
              <button type="button" onClick={() => setIsEditProduitTypeModalOpen(false)} className="text-[#8b949e] hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleUpdateProduitType} className="p-6 space-y-4">
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-[#8b949e] uppercase">Nom du Produit / Appareil Type</label>
                  <input
                    type="text"
                    value={produitTypeForm.nom}
                    onChange={(e) => setProduitTypeForm(prev => ({ ...prev, nom: e.target.value }))}
                    className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                    required
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-[#8b949e] uppercase">Prix d'Achat HT (€)</label>
                    <NumericInput
                      value={produitTypeForm.prix_achat_ht}
                      onChange={val => setProduitTypeForm(prev => ({ ...prev, prix_achat_ht: val }))}
                      placeholder="0.00"
                      className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-xs text-amber-400 font-mono focus:outline-none focus:border-blue-500"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-[#8b949e] uppercase">Prix de Vente HT (€)</label>
                    <NumericInput
                      value={produitTypeForm.prix_vente_ht}
                      onChange={val => setProduitTypeForm(prev => ({ ...prev, prix_vente_ht: val }))}
                      placeholder="0.00"
                      className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-xs text-emerald-400 font-mono focus:outline-none focus:border-blue-500"
                      required
                    />
                  </div>
                </div>
                <div className="bg-[#0d1117] p-3 rounded-xl border border-[#30363d] flex justify-between items-center text-xs">
                  <span className="text-[#8b949e]">Marge unitaire estimée HT :</span>
                  <span className="font-mono font-bold text-blue-400">
                    {((produitTypeForm.prix_vente_ht || 0) - (produitTypeForm.prix_achat_ht || 0)).toFixed(2)} €
                  </span>
                </div>
              </div>
              <div className="flex justify-end gap-3 pt-4 border-t border-[#30363d]/50">
                <button
                  type="button"
                  onClick={() => setIsEditProduitTypeModalOpen(false)}
                  className="px-4 py-2 bg-[#21262d] border border-[#30363d] rounded-xl hover:bg-[#30363d] text-xs font-semibold text-white transition-all cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded-xl text-xs font-semibold text-white transition-all shadow-md cursor-pointer"
                >
                  Enregistrer les modifications
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {deleteConfirmModal.isOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-[99990] p-4 animate-in fade-in duration-200">
          <div className="bg-[#161b22] border border-red-900/60 w-full max-w-md rounded-2xl shadow-2xl overflow-hidden p-6 space-y-5 text-left">
            <div className="flex items-start gap-4">
              <div className="p-3 bg-red-950/80 border border-red-800/80 text-red-400 rounded-2xl shrink-0 shadow-inner">
                <Trash2 className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h4 className="font-bold text-white text-base leading-tight">
                  {deleteConfirmModal.title || "Confirmer la suppression"}
                </h4>
                <p className="text-xs text-[#8b949e] leading-relaxed">
                  {deleteConfirmModal.message}
                </p>
              </div>
            </div>

            <div className="bg-red-950/30 border border-red-900/40 rounded-xl p-3 text-[11px] text-red-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
              <span>Les abonnements AntiVirus BDF et tickets Magic associés seront définitivement effacés.</span>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmModal(prev => ({ ...prev, isOpen: false }))}
                className="px-4 py-2.5 bg-[#21262d] border border-[#30363d] rounded-xl hover:bg-[#30363d] text-xs font-semibold text-white transition-all cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={async () => {
                  setDeleteConfirmModal(prev => ({ ...prev, isOpen: false }));
                  await deleteConfirmModal.onConfirm();
                }}
                className="px-5 py-2.5 bg-red-600 hover:bg-red-500 rounded-xl text-xs font-semibold text-white transition-all shadow-lg shadow-red-900/40 cursor-pointer flex items-center gap-1.5 font-bold"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Supprimer définitivement
              </button>
            </div>
          </div>
        </div>
      )}

      {/* HIGH PRIORITY FLOATING TOAST BANNER (Z-[99999] FLOATING ABOVE ALL MODALS & OVERLAYS) */}
      {toastNotification && (
        <div className={`fixed top-6 right-6 px-5 py-3.5 rounded-2xl border shadow-2xl z-[99999] text-xs font-semibold flex items-center gap-3 animate-in slide-in-from-top-5 duration-300 ${toastNotification.type === "error" ? "bg-red-950/95 border-red-700 text-red-200" :
            toastNotification.type === "info" ? "bg-indigo-950/95 border-indigo-700 text-indigo-200" :
              "bg-emerald-950/95 border-emerald-700 text-emerald-200"
          }`}>
          {toastNotification.type === "error" && <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />}
          {toastNotification.type === "info" && <Info className="w-4 h-4 text-indigo-400 shrink-0" />}
          {toastNotification.type === "success" && <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />}
          <span>{toastNotification.message}</span>
          <button
            type="button"
            onClick={() => setToastNotification(null)}
            className="ml-2 text-gray-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* UNIFIED CLIENT DETAILS MODAL */}
      {isClientDetailsOpen && selectedClientForModal && (
        <ClientDetailsModal
          isOpen={isClientDetailsOpen}
          client={selectedClientForModal as any}
          onClose={() => {
            setIsClientDetailsOpen(false);
            setSelectedClientForModal(null);
          }}
          onClientUpdated={() => {
            loadData();
          }}
          onClientDeleted={() => {
            loadData();
          }}
          allClients={clients as any}
        />
      )}

      {/* LINK MATERIAL MODAL */}
      {linkMaterialModalData && linkMaterialModalData.isOpen && (
        <LinkMaterialModal
          isOpen={linkMaterialModalData.isOpen}
          onClose={() => setLinkMaterialModalData(null)}
          interventionId={linkMaterialModalData.interventionId}
          clientId={linkMaterialModalData.clientId}
          clientName={linkMaterialModalData.clientName}
          onMaterialLinked={(mat) => {
            showToast(`Appareil ${mat.reference} lié avec succès !`);
            setLinkMaterialModalData(null);
            loadData();
          }}
        />
      )}

      {/* LOCK CONFIRMATION MODAL */}
      {lockConfirmData && (
        <LockConfirmationModal
          isOpen={lockConfirmData.isOpen}
          onClose={() => setLockConfirmData(null)}
          onConfirm={lockConfirmData.onConfirm}
          lockedByEmail={lockConfirmData.lockedByEmail}
          entityLabel={lockConfirmData.entityLabel}
          lockCreatedAt={lockConfirmData.lockCreatedAt}
          title="Intervention en cours de modification"
        />
      )}

      {/* UNSAVED CHANGES MODAL FOR INTERVENTION EDIT */}
      <UnsavedChangesModal
        isOpen={isUnsavedInterModalOpen}
        onSaveAndClose={async () => {
          setIsUnsavedInterModalOpen(false);
          if (editInterSaveRef.current) {
            await editInterSaveRef.current();
          } else {
            await handleSaveWithData({
              client_id: editClient?.id || editForm.client_id,
              notes: editForm.notes,
              date_du_bon: editForm.date_du_bon,
              date_retour_estimee: editForm.date_retour_estimee,
              vendeur_id: editForm.vendeur_id,
              beneficiaire_id: editForm.beneficiaire_id,
              technicien_id: editForm.technicien_id,
              is_trsh: isEditModeTrsh,
              is_paye: isEditModePaye,
              assignedMaterials: editAssignedMaterials,
              prestationsList: editInterLines,
              produitsList: editProduitsList,
              ventesAbonnementsList: editVentesAbonnementsList,
              abonnementsList: editAbonnementsList,
              ticketsList: editTicketsList,
              partenairesList: editPartenairesList
            });
          }
          setIsEditModalOpen(false);
        }}
        onDiscardAndClose={() => {
          setIsUnsavedInterModalOpen(false);
          setIsEditModalOpen(false);
          setEditOpenPaymentDrawerDirectly(false);
        }}
        onCancel={() => setIsUnsavedInterModalOpen(false)}
      />

      {/* CASCADE EDIT RECURRING INTERVENTIONS MODAL */}
      <RecurringEditCascadeModal
        isOpen={cascadeEditModal.isOpen}
        interventionDate={cascadeEditModal.targetInter?.date_du_bon || undefined}
        onClose={() => setCascadeEditModal({ isOpen: false, pendingData: null, targetInter: null })}
        onConfirm={executeCascadeEdit}
      />

      {/* CASCADE DELETE RECURRING INTERVENTIONS MODAL */}
      <RecurringDeleteCascadeModal
        isOpen={cascadeDeleteModal.isOpen}
        onClose={() => setCascadeDeleteModal({ isOpen: false, targetInter: null })}
        onConfirm={executeCascadeDelete}
      />

      {/* RECURRING DISABLE / SERIES DELETE MODAL */}
      <RecurringDisableModal
        isOpen={recurringDisableModal.isOpen}
        onClose={() => setRecurringDisableModal({ isOpen: false, pendingData: null, targetInter: null })}
        onConfirm={executeRecurringDisableAction}
      />

      {/* CLIENT RETRAIT MODAL */}
      {retraitModalData && (
        <ClientRetraitModal
          isOpen={!!retraitModalData}
          onClose={() => setRetraitModalData(null)}
          interventionId={retraitModalData.id}
          clientName={retraitModalData.clientName}
          totalTtc={retraitModalData.totalTtc}
          initialDateRetrait={retraitModalData.dateRetrait}
          onRetraitConfirmed={async (dateRetrait) => {
            showToast("Retrait client enregistré avec succès !", "success");
            await loadData();
          }}
        />
      )}

      {/* PAYMENT CHRONOLOGY MODAL (FOR MULTIPLE INSTALLMENTS) */}
      {paymentChronologyModal.isOpen && (
        <PaymentChronologyModal
          isOpen={paymentChronologyModal.isOpen}
          onClose={() => setPaymentChronologyModal(prev => ({ ...prev, isOpen: false }))}
          interventionId={paymentChronologyModal.interId}
          clientName={paymentChronologyModal.clientName}
          numeroFacture={paymentChronologyModal.numeroFacture}
          totalTtc={paymentChronologyModal.totalTtc}
          installments={paymentChronologyModal.installments}
          onSaved={async () => {
            showToast("Échéances de paiement mises à jour !", "success");
            await loadData();
          }}
        />
      )}

      {/* DUPLICATE INVOICE WARNING MODAL (INT090) */}
      {duplicateInvoiceWarning.isOpen && (
        <DuplicateInvoiceModal
          isOpen={duplicateInvoiceWarning.isOpen}
          existingInvoice={duplicateInvoiceWarning.match}
          onConfirmSave={async () => {
            if (duplicateInvoiceWarning.pendingSaveAction) {
              const act = duplicateInvoiceWarning.pendingSaveAction;
              setDuplicateInvoiceWarning({ isOpen: false, match: null, pendingSaveAction: null });
              await act();
            }
          }}
          onCancel={() => {
            setDuplicateInvoiceWarning({ isOpen: false, match: null, pendingSaveAction: null });
          }}
        />
      )}

      {/* TASKS INCOMPLETE WARNING MODAL (TERMINÉ STATUS) */}
      {tasksWarningModal.isOpen && tasksWarningModal.inter && (
        <div className="fixed inset-0 z-[99992] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-[#161b22] border border-amber-500/50 rounded-2xl max-w-md w-full p-6 shadow-2xl shadow-amber-950/50 space-y-4 animate-in zoom-in-95 duration-150 text-left">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0">
                <AlertCircle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Tâches non terminées</h3>
                <p className="text-xs text-[#8b949e]">Intervention #{tasksWarningModal.inter.id.substring(0, 8)}</p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-amber-950/20 border border-amber-500/30 text-amber-200 text-xs leading-relaxed">
              <p className="font-semibold text-amber-300 mb-1">
                Attention, il reste des tâches à réaliser sur cette intervention ({tasksWarningModal.completed} sur {tasksWarningModal.total} terminées).
              </p>
              <p className="text-amber-200/80">
                Êtes-vous sûr de vouloir marquer cette intervention comme terminée ?
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setTasksWarningModal({ isOpen: false, inter: null, completed: 0, total: 0 })}
                className="px-4 py-2 bg-[#21262d] hover:bg-[#30363d] text-gray-300 hover:text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer border border-[#30363d]"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => {
                  const targetInter = tasksWarningModal.inter;
                  setTasksWarningModal({ isOpen: false, inter: null, completed: 0, total: 0 });
                  if (targetInter) {
                    proceedToTermineDateCheck(targetInter);
                  }
                }}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-emerald-900/40 flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Oui, terminer l'intervention</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* NO MATERIAL WARNING MODAL */}
      {noMaterialWarningModal.isOpen && noMaterialWarningModal.inter && (
        <div className="fixed inset-0 z-[99993] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-[#161b22] border border-amber-500/50 rounded-2xl max-w-md w-full p-6 shadow-2xl shadow-amber-950/50 space-y-4 animate-in zoom-in-95 duration-150 text-left">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0">
                <PrinterX className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Aucun matériel assigné</h3>
                <p className="text-xs text-[#8b949e]">Intervention #{noMaterialWarningModal.inter.id.substring(0, 8)}</p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-amber-950/20 border border-amber-500/30 text-amber-200 text-xs leading-relaxed space-y-1">
              <p className="font-semibold text-amber-300">
                Vous n'avez pas assigné de matériel sur cette intervention.
              </p>
              <p className="text-amber-200/80 text-[11px]">
                Pour imprimer une étiquette ou un QR Code, vous devez d'abord assigner un appareil à cette intervention.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setNoMaterialWarningModal({ isOpen: false, inter: null })}
                className="px-4 py-2 bg-[#21262d] hover:bg-[#30363d] text-gray-300 hover:text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer border border-[#30363d]"
              >
                Fermer
              </button>
              <button
                type="button"
                onClick={() => {
                  const targetInter = noMaterialWarningModal.inter;
                  setNoMaterialWarningModal({ isOpen: false, inter: null });
                  if (targetInter) {
                    handleOpenEdit(targetInter);
                  }
                }}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-blue-900/40 flex items-center gap-1.5 cursor-pointer"
              >
                <Edit className="w-4 h-4" />
                <span>Ouvrir l'intervention</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RETRAIT DATE CHOICE MODAL (GARDER VS ÉCRASER) */}
      {retraitChoiceModal.isOpen && retraitChoiceModal.inter && (
        <div className="fixed inset-0 z-[99992] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-[#161b22] border border-[#30363d] rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 animate-in zoom-in-95 duration-150 text-left">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shrink-0">
                <PackageCheck className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Date de fin</h3>
                <p className="text-xs text-[#8b949e]">Clôture de l'intervention</p>
              </div>
            </div>

            {retraitChoiceModal.existingDate ? (
              <>
                <p className="text-xs text-gray-300 leading-relaxed">
                  Une date de fin estimée est déjà enregistrée : <span className="font-bold text-white font-mono bg-[#0d1117] px-2 py-0.5 rounded border border-[#30363d]">{formatParisDateTime(retraitChoiceModal.existingDate)}</span>.
                </p>
                <p className="text-xs text-[#8b949e]">
                  Quelle date souhaitez-vous définir comme date de fin officielle ?
                </p>
              </>
            ) : (
              <>
                <p className="text-xs text-gray-300 leading-relaxed">
                  Aucune date de fin n'est renseignée pour cette intervention.
                </p>
                <p className="text-xs text-[#8b949e]">
                  Souhaitez-vous appliquer la date de début de l'intervention ou la date et l'heure actuelles ?
                </p>
              </>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
              {retraitChoiceModal.existingDate ? (
                <button
                  type="button"
                  onClick={() => {
                    const targetInter = retraitChoiceModal.inter;
                    const chosen = retraitChoiceModal.existingDate;
                    setRetraitChoiceModal({ isOpen: false, inter: null, existingDate: "", dateDebut: "" });
                    if (targetInter) {
                      applyTermineFinal(targetInter, chosen);
                    }
                  }}
                  className="p-3 rounded-xl bg-blue-950/40 hover:bg-blue-900/60 border border-blue-700/60 text-blue-200 hover:text-white flex flex-col items-start gap-1 transition-all cursor-pointer group text-left"
                >
                  <div className="flex items-center gap-1.5 font-bold text-xs text-blue-300 group-hover:text-blue-100">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>Conserver date de fin</span>
                  </div>
                  <span className="text-[10px] text-blue-300/70 font-mono">
                    {formatParisDateTime(retraitChoiceModal.existingDate)}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    const targetInter = retraitChoiceModal.inter;
                    const chosen = retraitChoiceModal.dateDebut;
                    setRetraitChoiceModal({ isOpen: false, inter: null, existingDate: "", dateDebut: "" });
                    if (targetInter) {
                      applyTermineFinal(targetInter, chosen);
                    }
                  }}
                  className="p-3 rounded-xl bg-blue-950/40 hover:bg-blue-900/60 border border-blue-700/60 text-blue-200 hover:text-white flex flex-col items-start gap-1 transition-all cursor-pointer group text-left"
                >
                  <div className="flex items-center gap-1.5 font-bold text-xs text-blue-300 group-hover:text-blue-100">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>Mettre date de début</span>
                  </div>
                  <span className="text-[10px] text-blue-300/70 font-mono">
                    {formatParisDateTime(retraitChoiceModal.dateDebut)}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  const targetInter = retraitChoiceModal.inter;
                  setRetraitChoiceModal({ isOpen: false, inter: null, existingDate: "", dateDebut: "" });
                  if (targetInter) {
                    applyTermineFinal(targetInter, new Date().toISOString());
                  }
                }}
                className="p-3 rounded-xl bg-emerald-950/40 hover:bg-emerald-900/60 border border-emerald-700/60 text-emerald-200 hover:text-white flex flex-col items-start gap-1 transition-all cursor-pointer group text-left"
              >
                <div className="flex items-center gap-1.5 font-bold text-xs text-emerald-300 group-hover:text-emerald-100">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Maintenant (Date actuelle)</span>
                </div>
                <span className="text-[10px] text-emerald-300/70 font-mono">
                  {formatParisDateTime(new Date().toISOString())}
                </span>
              </button>
            </div>

            <div className="flex items-center justify-end pt-2">
              <button
                type="button"
                onClick={() => setRetraitChoiceModal({ isOpen: false, inter: null, existingDate: "", dateDebut: "" })}
                className="px-4 py-2 bg-[#21262d] hover:bg-[#30363d] text-gray-300 hover:text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer border border-[#30363d]"
              >
                Annuler
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CUSTOM BULK VALIDATE PAYMENTS MODAL (INT066) */}
      {bulkValidatePaymentsModal.isOpen && (
        <div className="fixed inset-0 z-[99998] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-[#161b22] border border-emerald-500/50 rounded-2xl max-w-md w-full p-6 shadow-2xl shadow-emerald-950/40 space-y-4 animate-in zoom-in-95 duration-150 text-left">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Valider les factures</h3>
                <p className="text-xs text-emerald-400/80">{bulkValidatePaymentsModal.count} intervention(s) sélectionnée(s)</p>
              </div>
            </div>

            <p className="text-xs text-gray-300 leading-relaxed">
              Voulez-vous marquer l'ensemble des échéances de facturation de ces <span className="font-bold text-white">{bulkValidatePaymentsModal.count} interventions</span> comme <span className="text-emerald-400 font-semibold">Payées</span> ?
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setBulkValidatePaymentsModal({ isOpen: false, count: 0, interventionIds: [] })}
                className="px-4 py-2 bg-[#21262d] hover:bg-[#30363d] text-gray-300 hover:text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer border border-[#30363d]"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleConfirmBulkValidatePayments}
                className="px-4 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl text-xs font-bold transition-all shadow-lg shadow-emerald-900/40 flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Confirmer le règlement</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CUSTOM BULK COMPLETE INTERVENTIONS MODAL (INT066) */}
      {bulkCompleteModal.isOpen && (
        <div className="fixed inset-0 z-[99998] flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
          <div className="bg-[#161b22] border border-cyan-500/50 rounded-3xl max-w-lg w-full p-6 shadow-2xl shadow-cyan-950/50 space-y-5 animate-in zoom-in-95 duration-150 text-left">
            <div className="flex items-center justify-between border-b border-[#30363d] pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center text-cyan-400 shrink-0">
                  <PackageCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">Terminer les interventions</h3>
                  <p className="text-xs text-cyan-300/80">{bulkCompleteModal.count} bon(s) sélectionné(s)</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBulkCompleteModal({ isOpen: false, count: 0, interventionIds: [], dateOption: "start_date" })}
                className="p-1.5 text-[#8b949e] hover:text-white rounded-xl hover:bg-[#21262d] transition-all cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-gray-300 uppercase tracking-wider block">
                Quelle date de fin appliquer pour ces {bulkCompleteModal.count} interventions ?
              </label>

              {/* Option 1: Date de début */}
              <div
                onClick={() => setBulkCompleteModal(prev => ({ ...prev, dateOption: "start_date" }))}
                className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between ${
                  bulkCompleteModal.dateOption === "start_date"
                    ? "bg-cyan-950/40 border-cyan-500 ring-2 ring-cyan-500/30 text-white"
                    : "bg-[#0d1117] border-[#30363d] text-gray-300 hover:border-gray-500"
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className={`p-2 rounded-xl ${bulkCompleteModal.dateOption === "start_date" ? "bg-cyan-500 text-black" : "bg-[#21262d] text-cyan-400"}`}>
                    <Calendar className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="font-bold text-xs text-white">Date de début de l'intervention</div>
                    <div className="text-[11px] text-[#8b949e]">Utilise la date de début propre à chaque bon (`date_du_bon`)</div>
                  </div>
                </div>
                <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${bulkCompleteModal.dateOption === "start_date" ? "border-cyan-400 bg-cyan-400" : "border-gray-600"}`}>
                  {bulkCompleteModal.dateOption === "start_date" && <div className="w-1.5 h-1.5 rounded-full bg-black" />}
                </div>
              </div>

              {/* Option 2: Date de fin prévue existante */}
              <div
                onClick={() => setBulkCompleteModal(prev => ({ ...prev, dateOption: "estimated_date" }))}
                className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between ${
                  bulkCompleteModal.dateOption === "estimated_date"
                    ? "bg-cyan-950/40 border-cyan-500 ring-2 ring-cyan-500/30 text-white"
                    : "bg-[#0d1117] border-[#30363d] text-gray-300 hover:border-gray-500"
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className={`p-2 rounded-xl ${bulkCompleteModal.dateOption === "estimated_date" ? "bg-cyan-500 text-black" : "bg-[#21262d] text-cyan-400"}`}>
                    <Clock className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="font-bold text-xs text-white">Date de fin prévue existante</div>
                    <div className="text-[11px] text-[#8b949e]">Utilise la date de retour estimée (`date_retour_estimee` ou date de début si vide)</div>
                  </div>
                </div>
                <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${bulkCompleteModal.dateOption === "estimated_date" ? "border-cyan-400 bg-cyan-400" : "border-gray-600"}`}>
                  {bulkCompleteModal.dateOption === "estimated_date" && <div className="w-1.5 h-1.5 rounded-full bg-black" />}
                </div>
              </div>

              {/* Option 3: Date et heure actuelles */}
              <div
                onClick={() => setBulkCompleteModal(prev => ({ ...prev, dateOption: "now" }))}
                className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between ${
                  bulkCompleteModal.dateOption === "now"
                    ? "bg-cyan-950/40 border-cyan-500 ring-2 ring-cyan-500/30 text-white"
                    : "bg-[#0d1117] border-[#30363d] text-gray-300 hover:border-gray-500"
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className={`p-2 rounded-xl ${bulkCompleteModal.dateOption === "now" ? "bg-cyan-500 text-black" : "bg-[#21262d] text-cyan-400"}`}>
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="font-bold text-xs text-white">Date et heure actuelles (Maintenant)</div>
                    <div className="text-[11px] text-emerald-400 font-mono">{formatParisDateTime(new Date().toISOString())}</div>
                  </div>
                </div>
                <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${bulkCompleteModal.dateOption === "now" ? "border-cyan-400 bg-cyan-400" : "border-gray-600"}`}>
                  {bulkCompleteModal.dateOption === "now" && <div className="w-1.5 h-1.5 rounded-full bg-black" />}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#30363d]">
              <button
                type="button"
                onClick={() => setBulkCompleteModal({ isOpen: false, count: 0, interventionIds: [], dateOption: "start_date" })}
                className="px-4 py-2 bg-[#21262d] hover:bg-[#30363d] text-gray-300 hover:text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer border border-[#30363d]"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleConfirmBulkCompleteInterventions}
                className="px-5 py-2 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white rounded-xl text-xs font-bold transition-all shadow-lg shadow-cyan-900/40 flex items-center gap-1.5 cursor-pointer"
              >
                <PackageCheck className="w-4 h-4" />
                <span>Valider et clôturer ({bulkCompleteModal.count})</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MULTI DEVICE PRINT MODAL */}
      {multiDevicePrintModalData?.isOpen && (
        <MultiDevicePrintModal
          isOpen={multiDevicePrintModalData.isOpen}
          onClose={() => setMultiDevicePrintModalData(null)}
          devices={multiDevicePrintModalData.devices}
          clientName={multiDevicePrintModalData.clientName}
          interventionRef={multiDevicePrintModalData.interventionRef}
          title={multiDevicePrintModalData.title}
        />
      )}

      {/* CLIENT INTERVENTION A4 PRINT MODAL */}
      {clientSheetPrintModalData?.isOpen && (
        <ClientInterventionPrintModal
          isOpen={clientSheetPrintModalData.isOpen}
          onClose={() => setClientSheetPrintModalData(null)}
          intervention={clientSheetPrintModalData.intervention}
          client={clientSheetPrintModalData.client}
          materiel={clientSheetPrintModalData.materiel}
          prestations={clientSheetPrintModalData.prestations}
          produits={clientSheetPrintModalData.produits}
          tickets={clientSheetPrintModalData.tickets}
          abonnements={clientSheetPrintModalData.abonnements}
          partenaires={clientSheetPrintModalData.partenaires}
          onPrintThermalLabel={() => {
            const inter = clientSheetPrintModalData.intervention;
            const mats = getInterventionDevices(inter);
            if (mats.length === 0) {
              showToast("Aucun appareil lié à cette intervention.", "error");
              return;
            }
            const client = clientSheetPrintModalData.client;
            const clientName = client
              ? (client.societe || [client.nom?.toUpperCase(), client.prenom].filter(Boolean).join(" "))
              : null;

            if (mats.length === 1) {
              printMaterialQrLabel({
                id: mats[0].id,
                reference: mats[0].reference,
                marque: mats[0].marque,
                modele: mats[0].modele,
                clientName
              });
            } else {
              setMultiDevicePrintModalData({
                isOpen: true,
                devices: mats,
                clientName,
                interventionRef: `Bon #${inter.id.slice(0, 8)}`
              });
            }
          }}
        />
      )}

      {/* HOVER POPOVERS (0.6s FOR MATERIAL, 0.8s FOR PAYMENT & STATUS) */}
      <InterventionHoverPopovers
        popover={hoverPopover}
        onClose={() => {
          isInsidePopoverRef.current = false;
          setHoverPopover(null);
        }}
        onMouseEnterPopover={handleMouseEnterPopover}
        onMouseLeavePopover={handleMouseLeavePopover}
        onOpenMaterial={(matId) => router.push(`/materiel/${matId}`)}
        onToggleInstallment={handleToggleInstallmentFromHover}
        onToggleSinglePayment={async (interId, currentIsPaid) => {
          await handleTogglePaymentStatus(interId, currentIsPaid);
          isInsidePopoverRef.current = false;
          setHoverPopover(null);
        }}
        onToggleTermineStatus={async (interId) => {
          const target = interventions.find(i => i.id === interId) || filteredPayments.find(p => p.intervention?.id === interId)?.intervention;
          if (target) {
            await handleToggleTermineStatus(target as Intervention);
          }
        }}
      />

      {/* PENNYLANE EXCEL RECONCILIATION MODAL */}
      {isPennylaneModalOpen && (
        <PennylaneReconciliationModal
          isOpen={isPennylaneModalOpen}
          onClose={() => setIsPennylaneModalOpen(false)}
          gipInvoices={gipReconciliationInvoices}
          onOpenIntervention={handleOpenInterventionById}
        />
      )}


      {/* Undo/Redo (CTRL+Z / CTRL+Y) on Transactions & List Filters */}
      <HistoryShortcuts
        undo={handleUndo}
        redo={handleRedo}
        enabled={
          !isPennylaneModalOpen &&
          !isSubcontractModalOpen &&
          !isEditModalOpen &&
          !isAddProduitTypeModalOpen &&
          !isEditProduitTypeModalOpen &&
          !isEditFullMaterialModalOpen &&
          !isPrestaEditModalOpen &&
          !isUnsavedInterModalOpen &&
          !isMaterialModalOpen &&
          !selectedClientForModal &&
          !bulkCompleteModal.isOpen &&
          !multiDevicePrintModalData?.isOpen
        }
      />
      {!isPennylaneModalOpen &&
        !isSubcontractModalOpen &&
        !isEditModalOpen &&
        !isAddProduitTypeModalOpen &&
        !isEditProduitTypeModalOpen &&
        !isEditFullMaterialModalOpen &&
        !isPrestaEditModalOpen &&
        !isUnsavedInterModalOpen &&
        !isMaterialModalOpen &&
        !selectedClientForModal &&
        !bulkCompleteModal.isOpen &&
        !multiDevicePrintModalData?.isOpen && (
          <HistoryFloatingButtons
            undo={handleUndo}
            redo={handleRedo}
            canUndo={canUndoAny}
            canRedo={canRedoAny}
          />
        )}
    </div>
  );
}

export default function InterventionsPage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex items-center justify-center min-h-[60vh]">
          <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <InterventionsPageContent />
    </React.Suspense>
  );
}


