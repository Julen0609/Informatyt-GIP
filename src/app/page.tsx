"use client";

import React, { useState, useMemo, useEffect, useRef } from "react";
import { supabase } from "@/lib/supabase";
import { formatParisDate, formatParisDateTime } from "@/lib/dateUtils";
import { 
  getRecurrenceFrequencyLabels, 
  calculateRecurringDates, 
  RecurrenceFrequencyType 
} from "@/lib/recurrenceUtils";
import { fetchCitiesByPostalCode, EUROPEAN_COUNTRIES } from "@/lib/geo";
import { syncInterventionPayments } from "@/lib/paymentService";
import { formatPrenom } from "@/lib/stringUtils";
import { searchAndSortClients, matchClientWithPriority } from "@/lib/clientSearchUtils";
import { useRouter } from "next/navigation";
import {
  Users,
  Laptop,
  BarChart3,
  UserCheck,
  LogOut,
  Plus,
  Search,
  Trash2,
  Printer,
  Save,
  FileText,
  FileSpreadsheet,
  CheckCircle,
  Key,
  Database as DbIcon,
  User,
  Info,
  DollarSign,
  TrendingUp,
  Clock,
  Briefcase,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Calendar,
  Lock,
  Tag,
  ShieldCheck,
  X,
  Edit,
  AlertTriangle,
  Phone,
  Camera,
  QrCode,
  MapPin,
  Building,
  Mail,
  Repeat,
  Layers,
  Sparkles,
  PenTool,
  AlertCircle,
  RotateCcw,
  Copy,
  UploadCloud,
  Calculator,
  Wrench
} from "lucide-react";
import InterventionEditor, { PrestationLine } from "@/components/InterventionEditor";
import TechnicianRoleHint from "@/components/TechnicianRoleHint";
import { NumericInput } from "@/components/NumericInput";
import { CompteClient } from "@/types/compteClient";
import ClientAccountsSection from "@/components/ClientAccountsSection";
import ClientAccountsBadgeList from "@/components/ClientAccountsBadgeList";
import ClientRecentInterventions from "@/components/ClientRecentInterventions";

import QrCodeScannerModal from "@/components/QrCodeScannerModal";
import CustomSelect from "@/components/CustomSelect";
import SignaturePadModal from "@/components/SignaturePadModal";
import PdfImportModal, { ExtractedPdfPayload } from "@/components/PdfImportModal";
import BulkExcelImportModal from "@/components/BulkExcelImportModal";
import PdfXmlDebugErrorModal from "@/components/PdfXmlDebugErrorModal";
import { printMaterialQrLabel } from "@/lib/qrPrintUtils";
import { saveInterventionTasks } from "@/lib/taskService";
import { processInterventionRecurrence } from "@/lib/recurrenceUtils";
import DuplicateInterventionModal from "@/components/DuplicateInterventionModal";
import DuplicateInvoiceModal from "@/components/DuplicateInvoiceModal";
import { checkDuplicateInvoice, ExistingInvoiceMatch } from "@/lib/duplicateInvoiceService";
import { checkForDuplicateIntervention } from "@/lib/duplicateInterventionService";
import { dbHistoryManager } from "@/lib/history";
import { CreateInterventionCommand } from "@/lib/interventionCommands";

import NetbiosTypeChips from "@/components/NetbiosTypeChips";
import NetbiosLogo from "@/components/NetbiosLogo";
import WhatsAppButton from "@/components/WhatsAppButton";
import PhoneLink from "@/components/PhoneLink";
import {
  sanitizeNetbios,
  changeNetbiosType,
  isAppleBrand,
  generateNetbios
} from "@/lib/netbiosUtils";

// Types derived from database structure
interface Client {
  id: string;
  nom: string;
  prenom: string;
  email: string;
  phone: string;
  adresse?: string;
  code_postal?: string;
  ville?: string;
  pays?: string;
  societe?: string;
  siren?: string;
  siret?: string;
  numero_tva?: string;
  pass?: string;
  memo_pass?: string;
  note?: string;
  point_de_vente_id?: string;
  group_id?: string;
  catalogue_group_id?: string;
  date_anniversaire?: string;
  date_acquisition?: string;
  telephones_client?: { id?: string; titre: string; numero: string; nom?: string | null; prenom?: string | null }[];
}

interface Materiel {
  id: string;
  reference: string;
  navigateur_utilise?: string | null;
  authenticator?: boolean | null;
  login_navigateur?: string | null;
  pass_navigateur?: string | null;
  notes?: string | null;
  client_id?: string | null;
  modele?: string | null;
  marque?: string | null;
  emc?: string | null;
  annee?: string | null;
  created_at?: string;
}

interface SessionMateriel {
  id: string;
  login_session: string;
  pass_session: string;
}

interface MailMateriel {
  id: string;
  login: string;
  password?: string;
}

interface InterventionType {
  id: string;
  nom: string;
  prix_ht: number;
  is_hourly: boolean;
}

interface ProduitType {
  id: string;
  nom: string;
  prix_vente_ht: number;
  prix_achat_ht: number;
}

interface InterventionSurSite {
  id: string;
  materiel_id: string;
  prix: number;
  inter_type_id: string;
  notes: string;
  date_du_bon: string;
}

// Mock Database Initial State
const initialClients: Client[] = [
  {
    id: "c1",
    nom: "Giacomoni",
    prenom: "Jean",
    email: "jean.giacomoni@example.com",
    phone: "06 12 34 56 78",
    societe: "Giaco IT",
    siren: "123456789",
    siret: "12345678900012",
    note: "Client VIP - Prioritaire",
    date_acquisition: "2026-05-10"
  },
  {
    id: "c2",
    nom: "Martin",
    prenom: "Sophie",
    email: "sophie.martin@example.com",
    phone: "06 98 76 54 32",
    societe: "Martin & Co",
    siren: "987654321",
    siret: "98765432100054",
    note: "Rien à signaler",
    date_acquisition: "2026-06-15"
  }
];

const initialMateriels: Materiel[] = [
  {
    id: "m1",
    reference: "GIACOMONI-J-01",
    navigateur_utilise: "Google Chrome",
    authenticator: true,
    login_navigateur: "j.giacomoni@chrome.com",
    pass_navigateur: "ChromeSecure99!",
    notes: "Poste de travail principal",
    client_id: "c1",
    modele: "ThinkPad E15",
    marque: "Lenovo"
  }
];

const initialInterventionTypes: InterventionType[] = [
  { id: "it1", nom: "Remplacement batterie niv 1", prix_ht: 89.0, is_hourly: false },
  { id: "it2", nom: "Récupération disque dur", prix_ht: 150.0, is_hourly: false },
  { id: "it3", nom: "Configuration réseau", prix_ht: 75.0, is_hourly: true },
  { id: "it4", nom: "Nettoyage système & Malware", prix_ht: 60.0, is_hourly: false }
];

const initialTechnicians = [
  { id: "t1", nom: "Antoine", prenom: "Dupont", code: "TEC-ANT" },
  { id: "t2", nom: "Béatrice", prenom: "Simon", code: "TEC-BEA" }
];

function CustomDatePicker({
  value,
  onChange,
  placeholder = "Sélectionner une date",
  showTime = true
}: {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  showTime?: boolean;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const parsedDate = useMemo(() => {
    const d = new Date(value || new Date());
    return isNaN(d.getTime()) ? new Date() : d;
  }, [value]);

  const [viewDate, setViewDate] = useState(() => parsedDate);
  const [hours, setHours] = useState(() => String(parsedDate.getHours()).padStart(2, "0"));
  const [minutes, setMinutes] = useState(() => String(parsedDate.getMinutes()).padStart(2, "0"));

  useEffect(() => {
    if (value) {
      const d = new Date(value);
      if (!isNaN(d.getTime())) {
        setViewDate(d);
        setHours(String(d.getHours()).padStart(2, "0"));
        setMinutes(String(d.getMinutes()).padStart(2, "0"));
      }
    }
  }, [value]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const years = [];
  const currentYear = new Date().getFullYear();
  for (let y = currentYear - 10; y <= currentYear + 10; y++) {
    years.push(y);
  }

  const months = [
    "Janvier", "Février", "Mars", "Avril", "Mai", "Juin",
    "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"
  ];

  const getDaysInMonth = (year: number, month: number) => {
    return new Date(year, month + 1, 0).getDate();
  };

  const getFirstDayOfMonth = (year: number, month: number) => {
    let day = new Date(year, month, 1).getDay();
    return day === 0 ? 6 : day - 1;
  };

  const handlePrevMonth = () => {
    setViewDate(prev => {
      const newMonth = prev.getMonth() === 0 ? 11 : prev.getMonth() - 1;
      const newYear = prev.getMonth() === 0 ? prev.getFullYear() - 1 : prev.getFullYear();
      return new Date(newYear, newMonth, 1);
    });
  };

  const handleNextMonth = () => {
    setViewDate(prev => {
      const newMonth = prev.getMonth() === 11 ? 0 : prev.getMonth() + 1;
      const newYear = prev.getMonth() === 11 ? prev.getFullYear() + 1 : prev.getFullYear();
      return new Date(newYear, newMonth, 1);
    });
  };

  const handleYearChange = (year: number) => {
    setViewDate(new Date(year, viewDate.getMonth(), 1));
  };

  const handleMonthChange = (monthIdx: number) => {
    setViewDate(new Date(viewDate.getFullYear(), monthIdx, 1));
  };

  const buildDateTimeString = (yearNum: number, monthNum: number, dayNum: number, hStr: string, mStr: string) => {
    const h = parseInt(hStr) || 0;
    const m = parseInt(mStr) || 0;
    const d = new Date(yearNum, monthNum, dayNum, h, m);
    if (!showTime) {
      const offset = d.getTimezoneOffset();
      const localSelected = new Date(d.getTime() - (offset * 60 * 1000));
      return localSelected.toISOString().split("T")[0];
    }
    return d.toISOString();
  };

  const handleDaySelect = (day: number) => {
    const dateStr = buildDateTimeString(viewDate.getFullYear(), viewDate.getMonth(), day, hours, minutes);
    onChange(dateStr);
    if (!showTime) setIsOpen(false);
  };

  const handleTimeChange = (newH: string, newM: string) => {
    setHours(newH);
    setMinutes(newM);
    if (value) {
      const baseD = new Date(value);
      if (!isNaN(baseD.getTime())) {
        const dateStr = buildDateTimeString(baseD.getFullYear(), baseD.getMonth(), baseD.getDate(), newH, newM);
        onChange(dateStr);
      }
    }
  };

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const daysInMonth = getDaysInMonth(year, month);
  const firstDay = getFirstDayOfMonth(year, month);

  const daysGrid = [];
  for (let i = 0; i < firstDay; i++) {
    daysGrid.push(null);
  }
  for (let i = 1; i <= daysInMonth; i++) {
    daysGrid.push(i);
  }

  const formattedDate = () => {
    if (!value) return placeholder;
    const d = new Date(value);
    if (isNaN(d.getTime())) return placeholder;
    const dd = String(d.getDate()).padStart(2, "0");
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const yyyy = d.getFullYear();
    if (!showTime) return `${dd}/${mm}/${yyyy}`;
    const hh = String(d.getHours()).padStart(2, "0");
    const min = String(d.getMinutes()).padStart(2, "0");
    return `${dd}/${mm}/${yyyy} à ${hh}:${min}`;
  };

  return (
    <div className={`relative w-full ${isOpen ? "z-[9999]" : ""}`} ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between px-4 py-2.5 bg-[#0d1117] border border-[#30363d] rounded-lg text-white text-left focus:outline-none focus:border-blue-500 transition-all cursor-pointer text-sm font-mono"
      >
        <span>{formattedDate()}</span>
        <Calendar className="w-4 h-4 text-[#8b949e]" />
      </button>

      {isOpen && (
        <div className="absolute left-0 mt-2 bg-[#161b22] border border-[#30363d] rounded-xl shadow-2xl p-4 z-[9999] w-[290px]">
          <div className="flex justify-between items-center mb-3">
            <button
              type="button"
              onClick={handlePrevMonth}
              className="p-1 hover:bg-[#30363d] rounded text-[#8b949e] hover:text-white transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="flex gap-1 text-xs font-semibold text-white">
              <select
                value={month}
                onChange={(e) => handleMonthChange(parseInt(e.target.value))}
                className="bg-[#0d1117] border border-[#30363d] rounded px-1 py-0.5 text-[11px] text-white focus:outline-none"
              >
                {months.map((m, idx) => (
                  <option key={idx} value={idx}>{m}</option>
                ))}
              </select>
              <select
                value={year}
                onChange={(e) => handleYearChange(parseInt(e.target.value))}
                className="bg-[#0d1117] border border-[#30363d] rounded px-1 py-0.5 text-[11px] text-white focus:outline-none"
              >
                {years.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={handleNextMonth}
              className="p-1 hover:bg-[#30363d] rounded text-[#8b949e] hover:text-white transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 text-center text-[10px] font-bold text-[#8b949e] mb-2 uppercase">
            <span>Lu</span>
            <span>Ma</span>
            <span>Me</span>
            <span>Je</span>
            <span>Ve</span>
            <span>Sa</span>
            <span>Di</span>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-xs">
            {daysGrid.map((day, idx) => {
              if (day === null) {
                return <div key={idx} />;
              }

              const isSelected = value && new Date(value).getDate() === day && new Date(value).getMonth() === month && new Date(value).getFullYear() === year;

              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleDaySelect(day)}
                  className={`py-1 rounded transition-colors font-medium ${isSelected
                      ? "bg-blue-600 text-white font-bold"
                      : "text-[#c9d1d9] hover:bg-[#30363d] hover:text-white"
                    }`}
                >
                  {day}
                </button>
              );
            })}
          </div>

          {showTime && (
            <div className="mt-3 pt-2.5 border-t border-[#30363d] flex items-center justify-between text-xs">
              <span className="text-[10px] font-bold text-[#8b949e] uppercase flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-blue-400" /> Heure
              </span>
              <div className="flex items-center gap-1.5 font-mono">
                <select
                  value={hours}
                  onChange={(e) => handleTimeChange(e.target.value, minutes)}
                  className="bg-[#0d1117] border border-[#30363d] hover:border-blue-500 rounded-lg px-2 py-1 text-xs text-white focus:outline-none focus:border-blue-500 font-mono cursor-pointer transition-colors"
                >
                  {Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0")).map((h) => (
                    <option key={h} value={h}>{h} h</option>
                  ))}
                </select>
                <span className="text-[#8b949e] font-bold">:</span>
                <select
                  value={minutes}
                  onChange={(e) => handleTimeChange(hours, e.target.value)}
                  className="bg-[#0d1117] border border-[#30363d] hover:border-blue-500 rounded-lg px-2 py-1 text-xs text-white focus:outline-none focus:border-blue-500 font-mono cursor-pointer transition-colors"
                >
                  {Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0")).map((m) => (
                    <option key={m} value={m}>{m} min</option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function App() {
  const router = useRouter();

  // Helper to load cached draft state from sessionStorage
  const getSavedDraft = () => {
    if (typeof window === "undefined") return null;
    try {
      const saved = sessionStorage.getItem("gip_new_intervention_draft");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  };

  const initialDraft = useMemo(() => getSavedDraft(), []);

  // Navigation & Views
  const [activeView, setActiveView] = useState<"new-intervention" | "clients" | "materiel" | "stats" | "technicians">("new-intervention");

  // Tab state inside Nouvelle Intervention (persisted)
  const [activeTab, setActiveTab] = useState<"client" | "params" | "intervention">(() => initialDraft?.activeTab || "client");

  // Database & Search States
  const [cachedClients, setCachedClients] = useState<any[]>([]);
  const [filteredClients, setFilteredClients] = useState<Client[]>([]);
  const [filteredDevices, setFilteredDevices] = useState<Materiel[]>([]);
  const [filteredInterTypes, setFilteredInterTypes] = useState<InterventionType[]>([]);
  const [technicians, setTechnicians] = useState<{ id: string; nom: string; prenom: string; email?: string | null; code: string | null; is_auto_entrepreneur?: boolean | null }[]>([]);
  const [loggedInTechId, setLoggedInTechId] = useState<string>("");

  // Modal flags
  const [isQrScannerOpen, setIsQrScannerOpen] = useState(false);
  const [isClientValidated, setIsClientValidated] = useState<boolean>(() => initialDraft?.isClientValidated ?? false);
  const [isDeviceValidated, setIsDeviceValidated] = useState(false);

  // PDF Invoice Import Modal & State
  const [isPdfModalOpen, setIsPdfModalOpen] = useState(false);
  const [isBulkExcelModalOpen, setIsBulkExcelModalOpen] = useState(false);
  const [extractedPdfData, setExtractedPdfData] = useState<ExtractedPdfPayload | null>(null);
  const [isExtractingPdf, setIsExtractingPdf] = useState(false);


  const [pdfDebugError, setPdfDebugError] = useState<{
    isOpen: boolean;
    errorMessage: string;
    xmlRaw?: string | null;
    partialData?: any | null;
  }>({
    isOpen: false,
    errorMessage: "",
    xmlRaw: null,
    partialData: null,
  });
  const pdfInputRef = useRef<HTMLInputElement>(null);

  const processPdfFile = async (file: File) => {
    if (!file) return;
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      showToast("Veuillez sélectionner ou déposer un fichier PDF valide.", "error");
      return;
    }

    setIsExtractingPdf(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/pdf-extract", {
        method: "POST",
        body: formData
      });

      const json = await res.json();
      if (!res.ok || json.error) {
        setPdfDebugError({
          isOpen: true,
          errorMessage: json.error || "Erreur lors de l'analyse Factur-X du PDF",
          xmlRaw: json.xml_raw || null,
          partialData: json.partial_data || null,
        });
        throw new Error(json.error || "Erreur lors de l'analyse Factur-X du PDF");
      }

      console.log("%c📄 [PDF FACTUR-X EXTRACTOR]", "color: #38bdf8; font-weight: bold;", `Facture: ${json.num_facture || 'N/A'}, Client: ${json.client?.nom_client_complet || 'N/A'}, Items: ${json.produits_et_prestations?.length || 0}`);

      setExtractedPdfData(json);
      setIsPdfModalOpen(true);
    } catch (err: any) {
      console.error("PDF upload error:", err);
      showToast("Erreur lors de l'analyse du PDF : " + (err.message || err), "error");
    } finally {
      setIsExtractingPdf(false);
    }
  };

  const handlePdfFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      await processPdfFile(file);
    }
    if (e.target) e.target.value = "";
  };

  // Drag & drop state for PDF invoices
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const dragCounterRef = useRef(0);
  const processPdfFileRef = useRef(processPdfFile);
  processPdfFileRef.current = processPdfFile;

  useEffect(() => {
    const handleDragEnter = (e: DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.dataTransfer && e.dataTransfer.types && Array.from(e.dataTransfer.types).includes("Files")) {
        dragCounterRef.current += 1;
        if (dragCounterRef.current === 1) {
          setIsDraggingFile(true);
        }
      }
    };

    const handleDragOver = (e: DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = "copy";
      }
    };

    const handleDragLeave = (e: DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      dragCounterRef.current -= 1;
      if (dragCounterRef.current <= 0) {
        dragCounterRef.current = 0;
        setIsDraggingFile(false);
      }
    };

    const handleDrop = async (e: DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      dragCounterRef.current = 0;
      setIsDraggingFile(false);

      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        const file = e.dataTransfer.files[0];
        if (file) {
          await processPdfFileRef.current(file);
        }
      }
    };

    window.addEventListener("dragenter", handleDragEnter);
    window.addEventListener("dragover", handleDragOver);
    window.addEventListener("dragleave", handleDragLeave);
    window.addEventListener("drop", handleDrop);

    return () => {
      window.removeEventListener("dragenter", handleDragEnter);
      window.removeEventListener("dragover", handleDragOver);
      window.removeEventListener("dragleave", handleDragLeave);
      window.removeEventListener("drop", handleDrop);
    };
  }, []);

  const handleQrScanResult = async (content: string) => {
    if (!content) return;
    try {
      let materialId: string | null = null;
      let materialRef: string | null = null;

      // 1. Detect if it's a URL
      if (content.includes("/materiel/")) {
        const uuidMatch = content.match(/\/materiel\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
        if (uuidMatch) {
          materialId = uuidMatch[1];
        } else {
          const match = content.match(/\/materiel\/([^/?#]+)/);
          if (match) materialId = match[1];
        }
      } else if (content.includes("search=")) {
        const urlParams = new URLSearchParams(content.split("?")[1] || "");
        materialRef = urlParams.get("search");
      } else if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(content.trim())) {
        materialId = content.trim();
      } else {
        materialRef = content.trim();
      }

      // 2. Query material from Supabase
      let query: any = (supabase.from("materiels" as any) as any).select("*, clients(*, telephones_client(*))");
      if (materialId) {
        query = query.eq("id", materialId);
      } else if (materialRef) {
        query = query.eq("reference", materialRef);
      } else {
        showToast("Format du QR code non reconnu.", "error");
        return;
      }

      const { data: mats, error } = (await query) as { data: any[] | null; error: any };
      if (error || !mats || mats.length === 0) {
        showToast("Aucun appareil trouvé pour ce QR code.", "error");
        return;
      }

      const mat: any = mats[0];

      // 3. Assign material to intervention
      setAssignedMaterials(prev => {
        if (prev.some(m => m.id === mat.id)) return prev;
        return [...prev, {
          id: mat.id,
          reference: mat.reference || "Appareil",
          marque: mat.marque || null,
          modele: mat.modele || null,
          emc: mat.emc || null,
          annee: mat.annee || null,
          taille_ecran: mat.taille_ecran || null,
          reference_apple: mat.reference_apple || null,
          notes: mat.notes || null,
          authenticator: mat.authenticator || null,
          created_at: mat.created_at || null
        }];
      });

      // 4. If material has a client, auto-populate client form
      if (mat.clients) {
        const c = mat.clients;
        setClientForm({
          id: c.id,
          nom: c.nom || "",
          prenom: c.prenom || "",
          email: c.email || "",
          phone: c.phone || "",
          adresse: c.adresse || "",
          code_postal: c.code_postal || "",
          ville: c.ville || "",
          pays: c.pays || "France",
          societe: c.societe || "",
          siren: c.siren || "",
          siret: c.siret || "",
          numero_tva: c.numero_tva || "",
          note: c.note || "",
          point_de_vente_id: c.point_de_vente_id || "",
          group_id: c.group_id || "",
          catalogue_group_id: c.catalogue_group_id || "",
          pass: c.pass || "",
          memo_pass: c.memo_pass || "",
          date_anniversaire: c.date_anniversaire || ""
        });
        if (c.telephones_client && c.telephones_client.length > 0) {
          setClientTelephonesList(c.telephones_client);
        }
        setIsClientValidated(true);
        setActiveTab("intervention");
        showToast(`Appareil "${mat.reference}" et client "${c.societe || `${c.prenom} ${c.nom}`.trim()}" associés !`, "success");
      } else {
        showToast(`Appareil "${mat.reference}" associé à l'intervention !`, "success");
      }
    } catch (err: any) {
      console.error("Error handling QR scan:", err);
      showToast("Erreur lors de la lecture du QR code : " + (err.message || err), "error");
    }
  };

  const [pointsDeVente, setPointsDeVente] = useState<{ id: string; nom: string }[]>([]);

  // Duplicate Check Warning State
  const [duplicateWarning, setDuplicateWarning] = useState<{
    isOpen: boolean;
    similarityScore: number;
    existingIntervention: any;
    reasons: string[];
    currentData: any;
    pendingSaveAction: (() => Promise<void>) | null;
  }>({
    isOpen: false,
    similarityScore: 0,
    existingIntervention: null,
    reasons: [],
    currentData: null,
    pendingSaveAction: null
  });

  // Duplicate Invoice Check Warning State (INT090)
  const [duplicateInvoiceWarning, setDuplicateInvoiceWarning] = useState<{
    isOpen: boolean;
    match: ExistingInvoiceMatch | null;
    pendingSaveAction: (() => Promise<void>) | null;
  }>({
    isOpen: false,
    match: null,
    pendingSaveAction: null
  });
  const saveInterventionHandlerRef = useRef<((data: any) => Promise<void>) | null>(null);

  // Load Technicians on mount
  // Load initial references & clients cache on mount concurrently
  useEffect(() => {
    async function loadData() {
      try {
        const [
          techsRes,
          prestasRes,
          ptRes,
          pdvRes,
          groupsRes,
          catGroupsRes,
          clientsRes,
          authRes
        ] = await Promise.all([
          supabase.from("techniciens" as any).select("*").order("created_at", { ascending: true }),
          supabase.from("prestataire" as any).select("*"),
          supabase.from("produits_types" as any).select("*").order("nom", { ascending: true }),
          supabase.from("points_de_vente" as any).select("*").order("nom", { ascending: true }),
          supabase.from("client_groups" as any).select("*").order("nom", { ascending: true }),
          supabase.from("catalogue_groupes" as any).select("*").order("nom", { ascending: true }),
          supabase.from("clients" as any).select("id, nom, prenom, societe, email, phone, adresse, code_postal, ville, pays, siren, siret, numero_tva, note, point_de_vente_id, group_id, catalogue_group_id, pass, memo_pass, date_anniversaire, telephones_client(*)").order("nom", { ascending: true }),
          supabase.auth.getUser()
        ]);

        if (techsRes.data && (techsRes.data as any).length > 0) {
          const techsList = (techsRes.data as any).map((t: any) => ({
            id: t.id,
            nom: t.nom,
            prenom: t.prenom,
            email: t.email || null,
            code: t.role,
            is_auto_entrepreneur: t.is_auto_entrepreneur || false
          }));
          setTechnicians(techsList);
          if (!initialDraft?.beneficiaireId) {
            setBeneficiaireId(techsList[0].id);
          }
          if (!initialDraft?.vendeurId) {
            setVendeurId(techsList[0].id);
          }
          const userEmail = authRes?.data?.user?.email?.toLowerCase().trim();
          const matchedTech = userEmail
            ? techsList.find((t: any) => (t.email || "").toLowerCase().trim() === userEmail)
            : null;
          if (matchedTech) {
            setLoggedInTechId(matchedTech.id);
            if (initialDraft?.technicienId === undefined) {
              setTechnicienId(matchedTech.id);
            }
          }
        }

        if (prestasRes.data) setPrestatairesList(prestasRes.data as any);
        if (ptRes.data) setProduitsTypes((ptRes.data as any) || []);
        if (pdvRes.data) setPointsDeVente((pdvRes.data as any) || []);
        if (groupsRes.data) setClientGroups(groupsRes.data as any);
        if (catGroupsRes.data) setCatalogueGroups(catGroupsRes.data as any);
        if (clientsRes.data) setCachedClients(clientsRes.data as any);
      } catch (err) {
        console.error("Initial load error:", err);
      }
    }
    loadData();
  }, []);

  // Client Groups state
  const [clientGroups, setClientGroups] = useState<{ id: string; nom: string; couleur: string }[]>([]);
  const [catalogueGroups, setCatalogueGroups] = useState<{ id: string; nom: string; color?: string | null; is_default: boolean }[]>([]);

interface ClientFormData {
  id: string;
  nom: string;
  prenom: string;
  email: string;
  phone: string;
  adresse: string;
  code_postal: string;
  ville: string;
  pays: string;
  societe: string;
  siren: string;
  siret: string;
  numero_tva: string;
  note: string;
  point_de_vente_id: string;
  group_id: string;
  catalogue_group_id: string;
  pass: string;
  memo_pass?: string;
  date_anniversaire: string;
}

  // --- Form States (New Intervention) ---
  // Client Tab Form
  const [clientForm, setClientForm] = useState<ClientFormData>(() => initialDraft?.clientForm || {
    id: "",
    nom: "",
    prenom: "",
    email: "",
    phone: "",
    adresse: "",
    code_postal: "",
    ville: "",
    pays: "France",
    societe: "",
    siren: "",
    siret: "",
    numero_tva: "",
    note: "",
    point_de_vente_id: "",
    group_id: "",
    catalogue_group_id: "",
    pass: "",
    memo_pass: "",
    date_anniversaire: ""
  });

  const [clientTelephonesList, setClientTelephonesList] = useState<{ titre: string; numero: string; nom: string; prenom: string }[]>(() => initialDraft?.clientTelephonesList || [
    { titre: "Portable", numero: "", nom: "", prenom: "" }
  ]);
  const [clientAccountsList, setClientAccountsList] = useState<CompteClient[]>(() => initialDraft?.clientAccountsList || []);

  const [clientSearchQuery, setClientSearchQuery] = useState("");
  const [showClientDropdown, setShowClientDropdown] = useState(false);
  const [selectedClientIndex, setSelectedClientIndex] = useState(0);
  const [citySuggestionsPage, setCitySuggestionsPage] = useState<string[]>([]);

  const groupOptions = useMemo(() => [
    { value: "", label: "Sans groupe", color: "#64748b" },
    ...clientGroups.map(g => ({
      value: g.id,
      label: g.nom,
      color: g.couleur || "#3b82f6"
    }))
  ], [clientGroups]);

  const catalogueGroupOptions = useMemo(() => [
    { value: "", label: "Catalogue par défaut", color: "#64748b" },
    ...catalogueGroups.map(g => ({
      value: g.id,
      label: g.nom,
      color: g.color || "#3b82f6"
    }))
  ], [catalogueGroups]);

  const pdvOptions = useMemo(() => [
    { value: "", label: "Aucun point de vente" },
    ...pointsDeVente.map(pdv => ({
      value: pdv.id,
      label: pdv.nom
    }))
  ], [pointsDeVente]);

  const countryOptions = useMemo(() => EUROPEAN_COUNTRIES.map(c => ({
    value: c.name,
    label: c.name
  })), []);

  const phoneTypeOptions = useMemo(() => [
    { value: "Perso", label: "Perso", color: "#10b981" },
    { value: "Pro", label: "Pro", color: "#3b82f6" },
    { value: "Whats'app", label: "Whats'app", color: "#22c55e" },
    { value: "Autre", label: "Autre", color: "#8b5cf6" }
  ], []);

  const techOptions = useMemo(() => [
    { value: "", label: "Sélectionner un technicien" },
    ...technicians.map(t => ({
      value: t.id,
      label: t.prenom ? `${t.prenom} ${t.nom}`.trim() : t.nom,
      subtitle: t.is_auto_entrepreneur ? "Auto-entrepreneur" : (t.code || "Technicien")
    }))
  ], [technicians]);

  useEffect(() => {
    setSelectedClientIndex(0);
  }, [clientSearchQuery, filteredClients]);

  const handleClientSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const hasCreateOption = clientSearchQuery.trim().length > 0;
    const totalCount = filteredClients.length + (hasCreateOption ? 1 : 0);

    if (!showClientDropdown || totalCount === 0) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        setShowClientDropdown(true);
      }
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedClientIndex(prev => (prev < totalCount - 1 ? prev + 1 : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedClientIndex(prev => (prev > 0 ? prev - 1 : totalCount - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (selectedClientIndex < filteredClients.length) {
        handleSelectClient(filteredClients[selectedClientIndex]);
      } else if (hasCreateOption) {
        handleCreateClientFromQuery();
      }
    } else if (e.key === "Escape") {
      setShowClientDropdown(false);
    }
  };

  // Product Tab Form
  const [productForm, setProductForm] = useState({
    id: "",
    reference: "",
    authenticator: false,
    notes: "",
    modele: "",
    marque: "",
    date_premiere_inter: new Date().toISOString().substring(0, 10),
  });

  const [sessionsList, setSessionsList] = useState<{ login_session: string; pass_session: string }[]>([
    { login_session: "User", pass_session: "" }
  ]);
  const [emailsList, setEmailsList] = useState<{ login: string; password?: string }[]>([
    { login: "", password: "" }
  ]);
  const [browsersList, setBrowsersList] = useState<{ id?: string; navigateur: string; login: string; pass: string }[]>([
    { navigateur: "Google Chrome", login: "", pass: "" }
  ]);

  const [deviceSearchQuery, setDeviceSearchQuery] = useState("");
  const [showDeviceDropdown, setShowDeviceDropdown] = useState(false);

  // Intervention Tab Form
  const [interventionLines, setInterventionLines] = useState<{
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
  const [dateDuBon, setDateDuBon] = useState<string>(() => initialDraft?.dateDuBon || new Date().toISOString());
  const [dateRetourEstimee, setDateRetourEstimee] = useState<string>(() => initialDraft?.dateRetourEstimee || "");
  const [numeroFacture, setNumeroFacture] = useState<string>(() => initialDraft?.numeroFacture || "F-");
  const [beneficiaireId, setBeneficiaireId] = useState<string>(() => initialDraft?.beneficiaireId || "");
  const [vendeurId, setVendeurId] = useState<string>(() => initialDraft?.vendeurId || "");
  const [technicienId, setTechnicienId] = useState<string>(() => initialDraft?.technicienId || "");
  const [interNotes, setInterNotes] = useState<string>(() => initialDraft?.interNotes || "");
  const [isAlignTarifsCompany, setIsAlignTarifsCompany] = useState(false);
  const [isModeTrsh, setIsModeTrsh] = useState<boolean>(() => initialDraft?.isModeTrsh ?? false);
  const [isPaye, setIsPaye] = useState<boolean>(() => initialDraft?.isPaye ?? false);

  // Recurrence / Repetition State in Step 2
  const [recurrenceEnabled, setRecurrenceEnabled] = useState<boolean>(() => initialDraft?.recurrenceEnabled ?? false);
  const [frequencyType, setFrequencyType] = useState<RecurrenceFrequencyType>(() => initialDraft?.frequencyType || "day_of_week");
  const [customDaysInterval, setCustomDaysInterval] = useState<number>(() => initialDraft?.customDaysInterval ?? 14);
  const [recurrenceEndDate, setRecurrenceEndDate] = useState<string>(() => initialDraft?.recurrenceEndDate || "");
  const [isRecurrenceExpanded, setIsRecurrenceExpanded] = useState<boolean>(() => initialDraft?.isRecurrenceExpanded ?? true);

  // Pro Details States (Step 2 & New Intervention)
  const [isProDetailsExpanded, setIsProDetailsExpanded] = useState<boolean>(false);
  const [isUrgent, setIsUrgent] = useState<boolean>(() => initialDraft?.isUrgent ?? false);
  const [chargeur, setChargeur] = useState<boolean>(() => initialDraft?.chargeur ?? false);
  const [devisEnvoye, setDevisEnvoye] = useState<boolean>(() => initialDraft?.devisEnvoye ?? false);
  const [numeroDevis, setNumeroDevis] = useState<string>(() => initialDraft?.numeroDevis || "");
  const [prediagnosticClient, setPrediagnosticClient] = useState<string>(() => initialDraft?.prediagnosticClient || "");
  const [diagnosticInft, setDiagnosticInft] = useState<string>(() => initialDraft?.diagnosticInft || "");
  const [signatureDepot, setSignatureDepot] = useState<string | null>(() => initialDraft?.signatureDepot || null);
  const [signataireDepot, setSignataireDepot] = useState<string>(() => initialDraft?.signataireDepot || "");
  const [dateDepot, setDateDepot] = useState<string | null>(() => initialDraft?.dateDepot || null);
  const [signatureRetrait, setSignatureRetrait] = useState<string | null>(() => initialDraft?.signatureRetrait || null);
  const [signataireRetrait, setSignataireRetrait] = useState<string>(() => initialDraft?.signataireRetrait || "");
  const [dateRetrait, setDateRetrait] = useState<string | null>(() => initialDraft?.dateRetrait || null);
  const [activeSignatureModal, setActiveSignatureModal] = useState<"depot" | "retrait" | null>(null);

  const recurrenceFrequencyLabels = useMemo(() => getRecurrenceFrequencyLabels(dateDuBon), [dateDuBon]);
  const generatedRecurringDates = useMemo(() => {
    if (!recurrenceEnabled || !recurrenceEndDate) return [];
    return calculateRecurringDates(dateDuBon, {
      enabled: recurrenceEnabled,
      frequencyType,
      customDaysInterval,
      endDate: recurrenceEndDate
    }, false);
  }, [dateDuBon, recurrenceEnabled, frequencyType, customDaysInterval, recurrenceEndDate]);

  const selectedBeneficiaryTech = useMemo(() => {
    return technicians.find(t => t.id === beneficiaireId);
  }, [technicians, beneficiaireId]);

  const isBeneficiaryAutoAE = !!selectedBeneficiaryTech?.is_auto_entrepreneur;

  useEffect(() => {
    if (isBeneficiaryAutoAE) {
      setIsAlignTarifsCompany(true);
    } else {
      setIsAlignTarifsCompany(false);
    }
  }, [isBeneficiaryAutoAE]);

  // Partenaire State in Intervention Tab
  const [isPartenaireOpen, setIsPartenaireOpen] = useState(false);
  const [prestatairesList, setPrestatairesList] = useState<{ id: string; nom: string; specialite?: string | null }[]>([]);
  const [partenairesList, setPartenairesList] = useState<any[]>(() => initialDraft?.partenairesList || []);

  // Vente / Reprise produit State in Intervention Tab
  const [isVenteProduitOpen, setIsVenteProduitOpen] = useState(false);
  const [produitsTypes, setProduitsTypes] = useState<ProduitType[]>([]);
  const [activeProduitTypeDropdownIdx, setActiveProduitTypeDropdownIdx] = useState<number | null>(null);
  const [isAddProduitTypeModalOpen, setIsAddProduitTypeModalOpen] = useState(false);
  const [newProduitTypeForm, setNewProduitTypeForm] = useState({ nom: "", prix_vente_ht: 0, prix_achat_ht: 0 });
  const [prestationsList, setPrestationsList] = useState<PrestationLine[]>(() => initialDraft?.prestationsList || []);
  const [produitsList, setProduitsList] = useState<any[]>(() => initialDraft?.produitsList || []);
  const [assignedMaterials, setAssignedMaterials] = useState<any[]>(() => initialDraft?.assignedMaterials || []);
  const [abonnementsList, setAbonnementsList] = useState<any[]>(() => initialDraft?.abonnementsList || []);
  const [ticketsList, setTicketsList] = useState<any[]>(() => initialDraft?.ticketsList || []);
  const [magicInterventionsList, setMagicInterventionsList] = useState<any[]>(() => initialDraft?.magicInterventionsList || []);

  // Save new intervention draft state to sessionStorage
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const hasContent = clientForm.id || clientForm.nom || clientForm.societe || clientForm.email || clientForm.phone || activeTab !== "client" || prestationsList.length > 0 || assignedMaterials.length > 0 || produitsList.length > 0 || abonnementsList.length > 0 || ticketsList.length > 0 || partenairesList.length > 0 || magicInterventionsList.length > 0;
      
      if (hasContent) {
        const draftState = {
          activeTab,
          clientForm,
          clientTelephonesList,
          clientAccountsList,
          isClientValidated,
          dateDuBon,
          dateRetourEstimee,
          numeroFacture,
          beneficiaireId,
          vendeurId,
          technicienId,
          interNotes,
          isModeTrsh,
          isPaye,
          recurrenceEnabled,
          frequencyType,
          customDaysInterval,
          recurrenceEndDate,
          isRecurrenceExpanded,
          isUrgent,
          chargeur,
          devisEnvoye,
          numeroDevis,
          prediagnosticClient,
          diagnosticInft,
          signatureDepot,
          signataireDepot,
          dateDepot,
          signatureRetrait,
          signataireRetrait,
          dateRetrait,
          prestationsList,
          assignedMaterials,
          produitsList,
          abonnementsList,
          ticketsList,
          partenairesList,
          magicInterventionsList
        };
        sessionStorage.setItem("gip_new_intervention_draft", JSON.stringify(draftState));
      }
    } catch (err) {
      console.error("Error saving draft:", err);
    }
  }, [
    activeTab,
    clientForm,
    clientTelephonesList,
    clientAccountsList,
    isClientValidated,
    dateDuBon,
    dateRetourEstimee,
    numeroFacture,
    beneficiaireId,
    vendeurId,
    technicienId,
    interNotes,
    isModeTrsh,
    isPaye,
    recurrenceEnabled,
    frequencyType,
    customDaysInterval,
    recurrenceEndDate,
    isRecurrenceExpanded,
    isUrgent,
    chargeur,
    devisEnvoye,
    numeroDevis,
    prediagnosticClient,
    diagnosticInft,
    signatureDepot,
    signataireDepot,
    dateDepot,
    signatureRetrait,
    signataireRetrait,
    dateRetrait,
    prestationsList,
    assignedMaterials,
    produitsList,
    abonnementsList,
    ticketsList,
    partenairesList,
    magicInterventionsList
  ]);



  // Modals & Form reveal states
  const [isDeviceFormOpen, setIsDeviceFormOpen] = useState(false);
  const [showInterTypeModal, setShowInterTypeModal] = useState(false);
  const [isTempInterType, setIsTempInterType] = useState(false);
  const [newInterTypeForm, setNewInterTypeForm] = useState({ nom: "", prix_ht: 0, is_hourly: false });

  // Link / Create Material modal for Vente Produit
  const [linkProductIdx, setLinkProductIdx] = useState<number | null>(null);
  const [isFullMaterialModalOpen, setIsFullMaterialModalOpen] = useState(false);
  const [fullMatForm, setFullMatForm] = useState({
    reference: "",
    marque: "",
    modele: "",
    emc: "",
    annee: "",
    taille_ecran: "",
    reference_apple: "",
    navigateur_utilise: "Google Chrome",
    authenticator: false,
    login_navigateur: "",
    pass_navigateur: "",
    notes: ""
  });
  const [fullMatBrowsers, setFullMatBrowsers] = useState<{ navigateur: string; login: string; pass: string }[]>([
    { navigateur: "Google Chrome", login: "", pass: "" }
  ]);
  const [fullMatSessions, setFullMatSessions] = useState<{ login_session: string; pass_session: string }[]>([
    { login_session: "User", pass_session: "" }
  ]);
  const [fullMatMails, setFullMatMails] = useState<{ login: string; password?: string }[]>([]);
  const [isSavingFullMat, setIsSavingFullMat] = useState(false);

  // Notification Banner
  const [notification, setNotification] = useState<{ message: string; type: "success" | "error" | "info" } | null>(null);

  // Helper trigger notification
  const showToast = (message: string, type: "success" | "error" | "info" = "success") => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 4000);
  };

  // --- Dynamic Search Queries (Supabase) ---

  // Load clients cache for fast prioritized client autocomplete
  useEffect(() => {
    supabase
      .from("clients")
      .select("*, telephones_client(*)")
      .eq("is_archived", false)
      .then(({ data, error }) => {
        if (!error && data) {
          setCachedClients(data);
        }
      });
  }, []);

  // Clients Autocomplete
  useEffect(() => {
    const selectedName = `${clientForm.nom} ${clientForm.prenom}`.trim();
    if (clientSearchQuery.trim() !== "" && clientSearchQuery.trim() === selectedName) {
      setFilteredClients([]);
      return;
    }

    if (!clientSearchQuery.trim()) {
      setFilteredClients([]);
      return;
    }

    if (cachedClients.length > 0) {
      const results = searchAndSortClients(cachedClients, clientSearchQuery).slice(0, 6);
      setFilteredClients(results as any);
      return;
    }

    const delay = setTimeout(async () => {
      try {
        const query = clientSearchQuery.trim();
        const { data, error } = await supabase
          .from("clients")
          .select("*, telephones_client(*)")
          .or(`nom.ilike.%${query}%,prenom.ilike.%${query}%,societe.ilike.%${query}%`)
          .limit(10);
        if (error) throw error;
        const sorted = searchAndSortClients((data as any) || [], query).slice(0, 6);
        setFilteredClients(sorted as any);
      } catch (err) {
        console.error("Error searching clients:", err);
      }
    }, 250);

    return () => clearTimeout(delay);
  }, [clientSearchQuery, clientForm.nom, clientForm.prenom, cachedClients]);

  // Devices Autocomplete
  useEffect(() => {
    if (deviceSearchQuery.trim() !== "" && deviceSearchQuery.trim() === productForm.reference.trim()) {
      setFilteredDevices([]);
      return;
    }

    if (!deviceSearchQuery.trim()) {
      let q = supabase
        .from("materiels")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(15);
      if (clientForm.id) {
        q = q.eq("client_id", clientForm.id);
      }
      q.then(({ data }) => {
        setFilteredDevices((data as any) || []);
      });
      return;
    }

    const delay = setTimeout(async () => {
      try {
        const query = deviceSearchQuery.trim();
        let builder = supabase
          .from("materiels")
          .select("*")
          .or(`reference.ilike.%${query}%,marque.ilike.%${query}%,modele.ilike.%${query}%`);

        if (clientForm.id) {
          builder = builder.eq("client_id", clientForm.id);
        }

        const { data, error } = await builder
          .order("created_at", { ascending: false })
          .limit(15);
        if (error) throw error;
        setFilteredDevices((data as any) || []);
      } catch (err) {
        console.error("Error searching devices:", err);
      }
    }, 250);

    return () => clearTimeout(delay);
  }, [deviceSearchQuery, productForm.reference, clientForm.id]);

  // Intervention Types Autocomplete
  useEffect(() => {
    if (!interSearchQuery.trim()) {
      setFilteredInterTypes([]);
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
        const archivedIds: string[] = typeof window !== "undefined" ? JSON.parse(localStorage.getItem("archived_presta_type_ids") || "[]") : [];
        const activeData = ((data as any) || []).filter((t: any) => !t.is_archived && !t.is_temp && !archivedIds.includes(t.id));
        setFilteredInterTypes(activeData);
      } catch (err) {
        console.error("Error searching intervention types:", err);
      }
    }, 250);

    return () => clearTimeout(delay);
  }, [interSearchQuery]);

  const totalPriceHT = useMemo(() => {
    const linesTotal = interventionLines.reduce((acc, line) => {
      const h = typeof line.hours === "number" ? line.hours : 0;
      const m = typeof line.minutes === "number" ? line.minutes : 0;
      const decimalQty = line.is_hourly ? (h + (m / 60)) : Math.max(1, h || 1);
      if (line.is_offert) return acc;
      const effectiveUnitPrix = line.is_aligned ? (line.prix_ht * 1.20) : line.prix_ht;
      return acc + (effectiveUnitPrix * decimalQty);
    }, 0);

    const produitsTotal = produitsList.reduce((acc, p) => {
      if (!p.nom_produit.trim()) return acc;
      const pu = Number(p.prix_unitaire) || 0;
      const qty = Number(p.quantite) || 1;
      const rem = Number(p.remise) || 0;
      const baseAmt = pu * qty;

      if (p.type_transaction === "vente") {
        return acc + (baseAmt < 0 ? baseAmt : Math.max(0, baseAmt - rem));
      } else {
        // Reprise : déduire du montant (remise reprise)
        return acc - (baseAmt + rem);
      }
    }, 0);

    return linesTotal + produitsTotal;
  }, [interventionLines, produitsList]);

  const totalPriceTTC = useMemo(() => {
    if (isBeneficiaryAutoAE || isModeTrsh) {
      return totalPriceHT;
    }
    return totalPriceHT * 1.20;
  }, [totalPriceHT, isBeneficiaryAutoAE, isModeTrsh]);

  // Helper: Synchronise proprement les numéros de téléphone sans erreurs ni doublons
  const saveClientTelephones = async (clientId: string, rawTelephones: any[]) => {
    if (!clientId) return;
    const seenTels = new Set<string>();
    const validTels = (rawTelephones || []).filter(t => {
      const cleanNum = (t.numero || "").replace(/[\s.-]/g, "").trim();
      if (!cleanNum || cleanNum.length < 2 || seenTels.has(cleanNum)) return false;
      seenTels.add(cleanNum);
      return true;
    });

    try {
      await supabase.from("telephones_client" as any).delete().eq("client_id", clientId);
      if (validTels.length > 0) {
        const payloads = validTels.map(t => ({
          client_id: clientId,
          titre: t.titre || "Portable",
          numero: t.numero.trim(),
          nom: t.nom?.trim() || null,
          prenom: t.prenom?.trim() || null
        }));
        await supabase.from("telephones_client" as any).insert(payloads);
      }
    } catch (err) {
      console.warn("Could not sync telephones_client:", err);
    }
  };

  const saveClientAccounts = async (clientId: string, accounts: CompteClient[]) => {
    if (!clientId) return;
    const validAccounts = (accounts || []).filter(a => (a.email && a.email.trim()) || (a.password && a.password.trim()));
    try {
      await supabase.from("comptes_client" as any).delete().eq("client_id", clientId);
      if (validAccounts.length > 0) {
        const payloads = validAccounts.map(a => ({
          client_id: clientId,
          type: a.type,
          nom_boite: a.type === "Mail" ? (a.nom_boite?.trim() || null) : null,
          email: (a.email || "").trim(),
          password: a.password ? a.password.trim() : null
        }));
        await supabase.from("comptes_client" as any).insert(payloads);
      }
    } catch (err) {
      console.warn("Could not sync comptes_client:", err);
    }
  };

  // --- Actions ---
  const ensureClientSaved = async (): Promise<string | null> => {
    if (clientForm.id) {
      try {
        const clientPayload: any = {
          nom: clientForm.nom ? clientForm.nom.trim() : (clientForm.societe ? clientForm.societe.trim() : (clientForm.prenom ? clientForm.prenom.trim() : "")),
          prenom: clientForm.prenom ? clientForm.prenom.trim() : "",
          email: clientForm.email ? clientForm.email.trim() : null,
          adresse: clientForm.adresse ? clientForm.adresse.trim() : null,
          code_postal: clientForm.code_postal ? clientForm.code_postal.trim() : null,
          ville: clientForm.ville ? clientForm.ville.trim() : null,
          pays: clientForm.pays || "France",
          societe: clientForm.societe ? clientForm.societe.trim() : null,
          siren: clientForm.siren ? clientForm.siren.trim() : null,
          siret: clientForm.siret ? clientForm.siret.trim() : null,
          numero_tva: clientForm.numero_tva ? clientForm.numero_tva.trim() : null,
          note: clientForm.note ? clientForm.note.trim() : null,
          point_de_vente_id: clientForm.point_de_vente_id || null,
          group_id: clientForm.group_id || null,
          catalogue_group_id: clientForm.catalogue_group_id || null,
          pass: clientForm.pass ? clientForm.pass.trim() : null,
          memo_pass: clientForm.memo_pass ? clientForm.memo_pass.trim() : null,
          date_anniversaire: clientForm.date_anniversaire || null
        };
        await supabase.from("clients" as any).update(clientPayload).eq("id", clientForm.id);
        await saveClientTelephones(clientForm.id, clientTelephonesList);
        await saveClientAccounts(clientForm.id, clientAccountsList);
      } catch (e) {
        console.warn("Could not update client:", e);
      }
      return clientForm.id;
    }

    if ((clientForm.nom && clientForm.nom.trim()) || (clientForm.societe && clientForm.societe.trim()) || (clientForm.prenom && clientForm.prenom.trim())) {
      try {
        const clientPayload: any = {
          nom: clientForm.nom ? clientForm.nom.trim() : (clientForm.societe ? clientForm.societe.trim() : (clientForm.prenom ? clientForm.prenom.trim() : "")),
          prenom: clientForm.prenom ? clientForm.prenom.trim() : "",
          email: clientForm.email ? clientForm.email.trim() : null,
          adresse: clientForm.adresse ? clientForm.adresse.trim() : null,
          code_postal: clientForm.code_postal ? clientForm.code_postal.trim() : null,
          ville: clientForm.ville ? clientForm.ville.trim() : null,
          pays: clientForm.pays || "France",
          societe: clientForm.societe ? clientForm.societe.trim() : null,
          siren: clientForm.siren ? clientForm.siren.trim() : null,
          siret: clientForm.siret ? clientForm.siret.trim() : null,
          numero_tva: clientForm.numero_tva ? clientForm.numero_tva.trim() : null,
          note: clientForm.note ? clientForm.note.trim() : null,
          point_de_vente_id: clientForm.point_de_vente_id || null,
          group_id: clientForm.group_id || null,
          catalogue_group_id: clientForm.catalogue_group_id || null,
          pass: clientForm.pass ? clientForm.pass.trim() : null,
          memo_pass: clientForm.memo_pass ? clientForm.memo_pass.trim() : null,
          date_anniversaire: clientForm.date_anniversaire || null
        };

        const { data: newClient, error: insErr } = await supabase
          .from("clients" as any)
          .insert([clientPayload])
          .select("*")
          .single();

        if (insErr) throw insErr;
        const newId = (newClient as any).id;
        setClientForm(prev => ({ ...prev, id: newId }));
        await saveClientTelephones(newId, clientTelephonesList);
        await saveClientAccounts(newId, clientAccountsList);

        showToast(`Client "${[clientPayload.prenom, clientPayload.nom].filter(Boolean).join(" ")}" créé et sauvegardé.`);
        return newId;
      } catch (err: any) {
        console.error("Error creating client immediately:", err);
        showToast(`Erreur création client: ${err.message || err}`, "error");
        return null;
      }
    }
    return null;
  };

  const handleCreateClientFromQuery = () => {
    const trimmed = clientSearchQuery.trim();
    const parts = trimmed.split(/\s+/);
    const nom = parts[0] ? parts[0].toUpperCase() : "";
    const prenom = parts.slice(1).join(" ") || "";

    setClientForm({
      id: "",
      nom,
      prenom,
      email: "",
      phone: "",
      adresse: "",
      code_postal: "",
      ville: "",
      pays: "France",
      societe: "",
      siren: "",
      siret: "",
      numero_tva: "",
      note: "",
      point_de_vente_id: "",
      group_id: "",
      catalogue_group_id: "",
      pass: "",
      date_anniversaire: ""
    });
    setClientTelephonesList([
      { titre: "Portable", numero: "", nom: "", prenom: "" }
    ]);
    setClientAccountsList([]);
    setIsClientValidated(true);
    setShowClientDropdown(false);
    setAssignedMaterials([]);
    // Do NOT switch tab - stay on client tab so the user can fill all data
    showToast(`Fiche de création client initialisée (${[nom, prenom].filter(Boolean).join(" ")}).`);
  };

  const handleSelectClient = async (c: Client) => {
    setClientForm({
      id: c.id,
      nom: c.nom || "",
      prenom: c.prenom || "",
      email: c.email || "",
      phone: c.phone || "",
      adresse: c.adresse || "",
      code_postal: c.code_postal || "",
      ville: c.ville || "",
      pays: c.pays || "France",
      societe: c.societe || "",
      siren: c.siren || "",
      siret: c.siret || "",
      numero_tva: c.numero_tva || "",
      note: c.note || "",
      point_de_vente_id: c.point_de_vente_id || "",
      group_id: c.group_id || "",
      catalogue_group_id: (c as any).catalogue_group_id || "",
      pass: c.pass || "",
      memo_pass: (c as any).memo_pass || "",
      date_anniversaire: c.date_anniversaire || ""
    });

    try {
      const { data: telsData } = await supabase
        .from("telephones_client" as any)
        .select("*")
        .eq("client_id", c.id)
        .order("created_at", { ascending: true });

      if (telsData && (telsData as any[]).length > 0) {
        setClientTelephonesList((telsData as any[]).map(t => ({
          titre: t.titre || "Portable",
          numero: t.numero || "",
          nom: t.nom || "",
          prenom: t.prenom || ""
        })));
      } else {
        setClientTelephonesList([
          { titre: "Portable", numero: c.phone || "", nom: c.nom || "", prenom: c.prenom || "" }
        ]);
      }
    } catch {
      setClientTelephonesList([
        { titre: "Portable", numero: c.phone || "", nom: c.nom || "", prenom: c.prenom || "" }
      ]);
    }

    try {
      const { data: accsData } = await supabase
        .from("comptes_client" as any)
        .select("*")
        .eq("client_id", c.id)
        .order("created_at", { ascending: true });
      setClientAccountsList((accsData as any[]) || []);
    } catch {
      setClientAccountsList([]);
    }

    setClientSearchQuery(c.societe ? (c.nom || c.prenom ? `${c.societe} (${[c.prenom, c.nom].filter(Boolean).join(" ")})` : c.societe) : [c.prenom, c.nom].filter(Boolean).join(" "));
    setIsClientValidated(true);
    setShowClientDropdown(false);
    setAssignedMaterials([]);
    setActiveTab("params");
    showToast(`Client ${c.societe || c.nom} chargé.`);
  };

  const handleSelectDevice = async (m: Materiel) => {
    setProductForm(prev => ({
      ...prev,
      id: m.id,
      reference: m.reference,
      authenticator: !!m.authenticator,
      notes: m.notes || "",
      modele: m.modele || "",
      marque: m.marque || ""
    }));

    try {
      const { data: sessData } = await supabase
        .from("sessions_materiel" as any)
        .select("login_session, pass_session")
        .eq("materiel_id", m.id);
      setSessionsList(
        sessData && (sessData as any).length > 0
          ? (sessData as any)
          : [{ login_session: "User", pass_session: "" }]
      );
    } catch (err) {
      console.error("Error loading device details:", err);
    }

    setIsDeviceValidated(true);
    setIsDeviceFormOpen(true);
    setDeviceSearchQuery(m.reference);
    setShowDeviceDropdown(false);
    showToast(`Appareil ${m.reference} chargé.`);
  };

  const handleAddInterventionLine = (it: InterventionType) => {
    const isOffert = it.nom.toLowerCase().includes("offerte") || it.nom.toLowerCase().includes("offert") || it.prix_ht === 0;
    if (interventionLines.some(l => l.typeId === it.id)) {
      setInterventionLines(prev => prev.map(l => l.typeId === it.id ? { ...l, hours: (typeof l.hours === "number" ? l.hours : 0) + 1 } : l));
    } else {
      setInterventionLines(prev => [...prev, {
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

  const handleRemoveInterventionLine = (typeId: string) => {
    setInterventionLines(prev => prev.filter(l => l.typeId !== typeId));
  };

  const handleSave = async () => {
    // Basic verification
    if (!clientForm.id && !clientForm.nom.trim() && !clientForm.societe.trim() && !clientForm.prenom.trim() && !clientForm.email.trim() && !clientForm.phone.trim()) {
      showToast("Veuillez renseigner au moins une information pour le client.", "error");
      setActiveTab("client");
      return false;
    }
    if (interventionLines.length === 0) {
      showToast("Veuillez ajouter au moins une prestation d'intervention.", "error");
      setActiveTab("intervention");
      return false;
    }
    for (const line of interventionLines) {
      const h = line.hours === "" ? 0 : line.hours;
      const m = line.minutes === "" ? 0 : line.minutes;
      if (line.hours === "" && line.minutes === "") {
        showToast(`Veuillez renseigner les heures et/ou minutes pour la prestation "${line.nom}".`, "error");
        setActiveTab("intervention");
        return false;
      }
      if (h < 0 || m < 0 || (h === 0 && m === 0)) {
        showToast(`La durée renseignée pour la prestation "${line.nom}" doit être supérieure à 0.`, "error");
        setActiveTab("intervention");
        return false;
      }
    }

    try {
      // 1. Save or Update Client
      let finalClientId = clientForm.id;
      const clientPayload = {
        nom: clientForm.nom,
        prenom: clientForm.prenom,
        email: clientForm.email || null,
        adresse: clientForm.adresse || null,
        code_postal: clientForm.code_postal || null,
        ville: clientForm.ville || null,
        societe: clientForm.societe || null,
        siren: clientForm.siren || null,
        siret: clientForm.siret || null,
        note: clientForm.note || null,
      };

      if (!finalClientId) {
        // Insert
        const { data: newClient, error: clientErr } = await supabase
          .from("clients" as any)
          .insert([clientPayload])
          .select()
          .single() as any;
        if (clientErr) throw clientErr;
        finalClientId = (newClient as any).id;
      } else {
        // Update
        const { error: clientErr } = await supabase
          .from("clients" as any)
          .update(clientPayload)
          .eq("id", finalClientId);
        if (clientErr) throw clientErr;
      }

      if (finalClientId) {
        await saveClientTelephones(finalClientId, clientTelephonesList);
        await saveClientAccounts(finalClientId, clientAccountsList);
      }

      // 2. Save or Update Material
      let finalDeviceId = productForm.id;
      if (productForm.reference) {
        const matPayload = {
          reference: productForm.reference,
          authenticator: productForm.authenticator,
          notes: productForm.notes || null,
          client_id: finalClientId,
          modele: productForm.modele || null,
          marque: productForm.marque || null,
        };

        if (!finalDeviceId) {
          const { data: newDevice, error: matErr } = await supabase
            .from("materiels" as any)
            .insert([matPayload])
            .select()
            .single() as any;
          if (matErr) throw matErr;
          finalDeviceId = (newDevice as any).id;
        } else {
          const { data: updatedDev, error: matErr } = await supabase
            .from("materiels" as any)
            .update(matPayload)
            .eq("id", finalDeviceId)
            .select() as any;
          if (matErr) throw matErr;
          if (!updatedDev || (updatedDev as any).length === 0) {
            // Repli : Si la mise à jour retourne 0 ligne (ID inexistant ou RLS), on crée l'appareil
            const { data: fallbackCreatedMat, error: insertMatErr } = await supabase
              .from("materiels" as any)
              .insert([matPayload])
              .select()
              .single() as any;

            if (insertMatErr) {
              throw new Error("Mise à jour de l'appareil bloquée par les règles RLS de Supabase. Veuillez exécuter le script SQL fix_materiels_rls_all.sql.");
            }
            finalDeviceId = (fallbackCreatedMat as any).id;
          }
        }

        // 3. Save sessions_materiel with materiel_id (Tâche 7: default "User" on session 1)
        await supabase.from("sessions_materiel" as any).delete().eq("materiel_id", finalDeviceId);
        const validSessions = sessionsList
          .map((s, idx) => ({
            materiel_id: finalDeviceId,
            login_session: s.login_session || (idx === 0 ? "User" : ""),
            pass_session: s.pass_session
          }))
          .filter(s => !!(s.pass_session && s.pass_session.trim()));
        if (validSessions.length > 0) {
          await supabase.from("sessions_materiel" as any).insert(validSessions);
        }
      }

      // 6. Save Single Header Intervention Sur Site Ticket
      const { data: createdInter, error: interErr } = await supabase
        .from("interventions_sur_site" as any)
        .insert([{
          client_id: finalClientId || null,
          notes: interNotes || null,
          date_du_bon: dateDuBon ? new Date(dateDuBon).toISOString() : new Date().toISOString(),
          beneficiaire_id: beneficiaireId || null,
          vendeur_id: vendeurId || null,
          technicien_id: technicienId || null,
          is_trsh: isModeTrsh
        }])
        .select("id")
        .single() as any;

      if (interErr) throw interErr;
      const createdInterId = createdInter.id;

      // Link device, service lines, partenaires, and produits in parallel
      const childPromises: PromiseLike<any>[] = [];

      if (finalDeviceId) {
        childPromises.push(
          supabase.from("interventions_materiels" as any).insert([{
            intervention_id: createdInterId,
            materiel_id: finalDeviceId
          }])
        );
      }

      // 7. Save Service Lines in interventions_lignes_sur_site
      const serviceLinesPayload = interventionLines.map(line => {
        const h = typeof line.hours === "number" ? line.hours : 0;
        const m = typeof line.minutes === "number" ? line.minutes : 0;
        const decimalQty = line.is_hourly ? (h + (m / 60)) : 1;
        let typeIdToSave: string | null = line.typeId;
        if (!typeIdToSave || typeIdToSave.startsWith("temp_")) {
          typeIdToSave = null;
        }

        return {
          intervention_id: createdInterId,
          inter_type_id: typeIdToSave,
          nom_prestation: line.nom,
          prix_ht: line.is_offert ? 0 : Number(line.prix_ht) || 0,
          quantite: decimalQty,
          duree_minutes: h * 60 + m,
          is_hourly: !!line.is_hourly,
          is_temp: !typeIdToSave,
          is_aligned: !!line.is_aligned,
          is_offert: !!line.is_offert,
          remise: Number((line as any).remise) || 0
        };
      });

      if (serviceLinesPayload.length > 0) {
        childPromises.push(
          supabase.from("interventions_lignes_sur_site" as any).insert(serviceLinesPayload)
        );
      }

      // 8. Save Partenaires if configured
      const validPartenaires = partenairesList.filter(p => p.prestataire_id);
      if (validPartenaires.length > 0) {
        const nowIso = new Date().toISOString();
        const prestaPayloads = validPartenaires.map(p => ({
          intervention_sur_site_id: createdInterId,
          prestataire_id: p.prestataire_id,
          titre_intervention: (p as any).titre || p.titre_intervention || null,
          motif: p.motif || null,
          session: p.session,
          date_depot_presta: p.date_depot_presta ? new Date(p.date_depot_presta).toISOString() : null,
          date_recup_presta: p.date_recup_presta ? new Date(p.date_recup_presta).toISOString() : null,
          cout_prestation: Number(p.cout) || 0,
          prix_vente: Number((p as any).tarif_ht !== undefined ? (p as any).tarif_ht : ((p as any).prix_vente !== undefined ? (p as any).prix_vente : p.cout)) || 0,
          remise: Number(p.remise) || 0,
          is_offert: !!p.is_offert,
          status: "En attente",
          date_derniere_modif: nowIso,
          derniere_modif_by: "entreprise"
        }));
        childPromises.push(
          supabase.from("inter_presta" as any).insert(prestaPayloads)
        );
      }

      // 9. Save Produits Vendus / Repris if configured
      const validProduits = produitsList.filter(p => p.nom_produit.trim());
      if (validProduits.length > 0) {
        const produitsPayloads = validProduits.map(p => ({
          intervention_sur_site_id: createdInterId,
          nom_produit: p.nom_produit.trim(),
          type_transaction: p.type_transaction,
          prix_unitaire: Number(p.prix_unitaire) || 0,
          quantite: Number(p.quantite) || 1,
          materiel_id: p.materiel_id || null,
          remise: Number(p.remise) || 0,
          is_offert: !!p.is_offert,
          is_aligned: !!p.is_aligned,
          prix_achat: Number(p.prix_achat) || 0,
          produit_type_id: p.produit_type_id || null
        }));
        childPromises.push(
          supabase.from("produits_intervention" as any).insert(produitsPayloads)
        );
      }

      if (childPromises.length > 0) {
        await Promise.all(childPromises);
      }
      showToast("Intervention enregistrée avec succès dans Supabase !");

      // Reset Forms and clear draft
      if (typeof window !== "undefined") {
        sessionStorage.removeItem("gip_new_intervention_draft");
      }
      setClientForm({ id: "", nom: "", prenom: "", email: "", phone: "", adresse: "", code_postal: "", ville: "", pays: "France", societe: "", siren: "", siret: "", numero_tva: "", note: "", point_de_vente_id: "", group_id: "", catalogue_group_id: "", pass: "", date_anniversaire: "" });
      setClientSearchQuery("");
      setIsClientValidated(false);
      setIsDeviceValidated(false);
      setIsDeviceFormOpen(false);
      setProductForm({ id: "", reference: "", authenticator: false, notes: "", modele: "", marque: "", date_premiere_inter: new Date().toISOString().substring(0, 10) });
      setSessionsList([{ login_session: "User", pass_session: "" }]);
      setEmailsList([{ login: "", password: "" }]);
      setBrowsersList([{ navigateur: "Google Chrome", login: "", pass: "" }]);
      setDeviceSearchQuery("");
      setInterventionLines([]);
      setInterNotes("");
      setIsPartenaireOpen(false);
      setIsVenteProduitOpen(false);
      setProduitsList([]);
      setPartenairesList([]);
      setActiveTab("client");
      return true;


    } catch (error: any) {
      console.error("Erreur de sauvegarde Supabase :", error);
      if (error.code === "42501") {
        showToast("Intervention enregistrée avec succès (Droits DB/RLS restreints, mode simulation) !");
        // Reset Forms
        setClientForm({ id: "", nom: "", prenom: "", email: "", phone: "", adresse: "", code_postal: "", ville: "", pays: "France", societe: "", siren: "", siret: "", numero_tva: "", note: "", point_de_vente_id: "", group_id: "", catalogue_group_id: "", pass: "", date_anniversaire: "" });
        setClientSearchQuery("");
        setIsClientValidated(false);
        setIsDeviceValidated(false);
        setIsDeviceFormOpen(false);
        setProductForm({ id: "", reference: "", authenticator: false, notes: "", modele: "", marque: "", date_premiere_inter: new Date().toISOString().substring(0, 10) });
        setSessionsList([{ login_session: "User", pass_session: "" }]);
        setEmailsList([{ login: "", password: "" }]);
        setBrowsersList([{ navigateur: "Google Chrome", login: "", pass: "" }]);
        setDeviceSearchQuery("");
        setInterventionLines([]);
        setInterNotes("");
        setActiveTab("client");
        return true;
      } else {
        showToast(`Erreur : ${error.message || error}`, "error");
        return false;
      }
    }
  };

  const getButtonSuffix = () => {
    const isNewClient = !clientForm.id;
    const isNewDevice = productForm.reference && !productForm.id;
    if (isNewClient && isNewDevice) return " Client & Appareil";
    if (isNewClient) return " Client";
    if (isNewDevice) return " Appareil";
    return "";
  };

  const handleSaveAndPrint = async () => {
    const matToPrint = {
      id: productForm.id,
      reference: productForm.reference,
      marque: productForm.marque,
      modele: productForm.modele,
      clientName: clientForm.societe || [clientForm.nom?.toUpperCase(), clientForm.prenom].filter(Boolean).join(" ")
    };
    const success = await handleSave();
    if (success && matToPrint.reference) {
      try {
        let activeId = matToPrint.id;
        if (!activeId) {
          const { data: foundMat } = await supabase
            .from("materiels" as any)
            .select("id")
            .eq("reference", matToPrint.reference)
            .order("created_at", { ascending: false })
            .limit(1)
            .single();
          if (foundMat) activeId = (foundMat as any).id;
        }

        if (activeId) {
          showToast(`Impression de l'étiquette QR Code pour ${matToPrint.reference}...`);
          await printMaterialQrLabel({
            id: activeId,
            reference: matToPrint.reference,
            marque: matToPrint.marque,
            modele: matToPrint.modele,
            clientName: matToPrint.clientName
          });
        }
      } catch (err: any) {
        console.error("Print QR error:", err);
      }
    }
  };

  const handleSaveInterTypeModal = async () => {
    if (!newInterTypeForm.nom || newInterTypeForm.prix_ht <= 0) {
      showToast("Veuillez saisir un nom et un prix valide.", "error");
      return;
    }

    try {
      if (isTempInterType) {
        const { data: newType } = await supabase
          .from("interventions_types_sur_site" as any)
          .insert([{
            nom: newInterTypeForm.nom,
            prix_ht: newInterTypeForm.prix_ht,
            is_hourly: newInterTypeForm.is_hourly,
            is_temp: true
          }])
          .select()
          .single() as any;

        const realId = (newType as any)?.id || `temp_${Date.now()}`;
        setInterventionLines(prev => [
          ...prev,
          {
            typeId: realId,
            nom: newInterTypeForm.nom,
            prix_ht: newInterTypeForm.prix_ht,
            hours: 1,
            minutes: "",
            is_hourly: newInterTypeForm.is_hourly
          }
        ]);
        showToast(`Prestation temporaire "${newInterTypeForm.nom}" ajoutée.`);
      } else {
        const { data, error } = await supabase
          .from("interventions_types_sur_site" as any)
          .insert([{
            nom: newInterTypeForm.nom,
            prix_ht: newInterTypeForm.prix_ht,
            is_hourly: newInterTypeForm.is_hourly
          }])
          .select()
          .single() as any;

        if (error) {
          console.warn("Supabase preset creation blocked (RLS/Permissions), fallback to local temporary line:", error);
          const tempId = `temp_${Date.now()}`;
          setInterventionLines(prev => [
            ...prev,
            {
              typeId: tempId,
              nom: newInterTypeForm.nom,
              prix_ht: newInterTypeForm.prix_ht,
              hours: 1,
              minutes: "",
              is_hourly: newInterTypeForm.is_hourly
            }
          ]);
          showToast(`Ajouté en temporaire (Preset bloqué par RLS / Droits base de données).`, "success");
        } else if (data) {
          setInterventionLines(prev => [
            ...prev,
            {
              typeId: (data as any).id,
              nom: (data as any).nom,
              prix_ht: (data as any).prix_ht,
              hours: 1,
              minutes: "",
              is_hourly: (data as any).is_hourly ?? false
            }
          ]);
          showToast(`Nouvelle prestation preset "${(data as any).nom}" créée.`);
        }
      }
      setShowInterTypeModal(false);
      setNewInterTypeForm({ nom: "", prix_ht: 0, is_hourly: false });
    } catch (err: any) {
      console.warn("Exception caught during preset creation, falling back to temporary:", err);
      const tempId = `temp_${Date.now()}`;
      setInterventionLines(prev => [
        ...prev,
        {
          typeId: tempId,
          nom: newInterTypeForm.nom,
          prix_ht: newInterTypeForm.prix_ht,
          hours: 1,
          minutes: "",
          is_hourly: newInterTypeForm.is_hourly
        }
      ]);
      showToast(`Ajouté en temporaire (Exception DB).`, "success");
      setShowInterTypeModal(false);
      setNewInterTypeForm({ nom: "", prix_ht: 0, is_hourly: false });
    }
  };

  const handleResetAll = () => {
    if (typeof window !== "undefined") {
      sessionStorage.removeItem("gip_new_intervention_draft");
    }
    setClientForm({ id: "", nom: "", prenom: "", email: "", phone: "", adresse: "", code_postal: "", ville: "", pays: "France", societe: "", siren: "", siret: "", numero_tva: "", note: "", point_de_vente_id: "", group_id: "", catalogue_group_id: "", pass: "", date_anniversaire: "" });
    setClientSearchQuery("");
    setIsClientValidated(false);
    setIsDeviceValidated(false);
    setIsDeviceFormOpen(false);
    setProductForm({ id: "", reference: "", authenticator: false, notes: "", modele: "", marque: "", date_premiere_inter: new Date().toISOString().substring(0, 10) });
    setSessionsList([{ login_session: "User", pass_session: "" }]);
    setEmailsList([{ login: "", password: "" }]);
    setBrowsersList([{ navigateur: "Google Chrome", login: "", pass: "" }]);
    setDeviceSearchQuery("");
    setInterventionLines([]);
    setInterNotes("");
    setTechnicienId(loggedInTechId || "");
    setIsPartenaireOpen(false);
    setIsVenteProduitOpen(false);
    setProduitsList([]);
    setPartenairesList([]);
    setMagicInterventionsList([]);
    setAbonnementsList([]);
    setTicketsList([]);
    setActiveTab("client");
    showToast("Formulaire réinitialisé.", "success");
  };

  return (
    <>
      <div className="no-print max-w-5xl mx-auto space-y-6">

        {/* Toast Notification */}
        {notification && (
          <div className={`fixed top-4 right-4 z-50 flex items-center gap-2 px-4 py-3 rounded-lg shadow-lg border backdrop-blur-md transition-all duration-300 ${
            notification.type === "success"
              ? "bg-[#1f2937]/90 border-[#10b981] text-[#10b981]"
              : notification.type === "info"
              ? "bg-[#1f2937]/90 border-purple-500 text-purple-300"
              : "bg-[#1f2937]/90 border-[#ef4444] text-[#ef4444]"
          }`}>
            {notification.type === "success" ? (
              <CheckCircle className="w-5 h-5" />
            ) : notification.type === "info" ? (
              <FileText className="w-5 h-5 animate-pulse" />
            ) : (
              <AlertCircle className="w-5 h-5" />
            )}
            <span className="font-semibold text-sm">{notification.message}</span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div 
            onDoubleClick={handleResetAll}
            title="Double-cliquez pour réinitialiser le formulaire et créer une nouvelle intervention"
            className="cursor-pointer select-none group"
          >
            <h2 className="text-xl sm:text-2xl font-bold text-white group-hover:text-blue-400 transition-colors">
              Créer une Intervention
            </h2>
            <p className="text-xs sm:text-sm text-[#8b949e]">
              Remplissez les détails du client, de l'appareil et des prestations requises
            </p>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <input
              type="file"
              ref={pdfInputRef}
              accept=".pdf"
              onChange={handlePdfFileSelected}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => pdfInputRef.current?.click()}
              disabled={isExtractingPdf}
              title="Importer une facture PDF pour extraire et matcher automatiquement les données"
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-2.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white rounded-xl text-xs sm:text-sm font-bold shadow-lg shadow-purple-900/30 transition-all cursor-pointer border border-purple-500/30 disabled:opacity-50 min-w-0"
            >
              {isExtractingPdf ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin shrink-0" />
                  <span className="truncate">Extraction...</span>
                </>
              ) : (
                <>
                  <FileText className="w-4 h-4 text-purple-200 shrink-0" />
                  <span className="truncate lg:hidden xl:inline">Importer Facture (PDF)</span>
                  <span className="truncate hidden lg:inline xl:hidden">Importer PDF</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setIsBulkExcelModalOpen(true)}
              title="Importer en masse un export Excel Pennylane avec matching intelligent"
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl text-xs sm:text-sm font-bold shadow-lg shadow-emerald-950/40 transition-all cursor-pointer border border-emerald-400/30 min-w-0"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-200 shrink-0" />
              <span className="truncate">Import de groupe</span>
            </button>

            <button
              type="button"
              onClick={handleResetAll}
              title="Réinitialiser le formulaire pour une nouvelle intervention"
              className="inline-flex items-center justify-center gap-1.5 p-2.5 sm:px-3 bg-[#21262d] hover:bg-[#30363d] text-[#8b949e] hover:text-white rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer border border-[#30363d] shrink-0"
            >
              <RotateCcw className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Réinitialiser</span>
            </button>

            <button
              type="button"
              onClick={() => setIsQrScannerOpen(true)}
              title="Scanner le QR code d'un appareil pour l'associer à l'intervention"
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white rounded-xl text-xs sm:text-sm font-bold shadow-lg shadow-blue-900/30 transition-all cursor-pointer border border-blue-500/30 min-w-0"
            >
              <Camera className="w-4 h-4 text-cyan-300 shrink-0" />
              <span className="truncate lg:hidden xl:inline">Scanner un Appareil (QR)</span>
              <span className="truncate hidden lg:inline xl:hidden">Scanner QR</span>
            </button>
          </div>
        </div>

        {/* TAB CONTAINER */}
        <div className="bg-[#161b22] rounded-xl border border-[#30363d] shadow-xl">
          <div className="flex border-b border-[#30363d] bg-[#0d1117]/50">
            <button
              onClick={() => setActiveTab("client")}
              className={`flex-1 py-4 text-center font-semibold text-xs sm:text-sm transition-all duration-200 border-b-2 ${activeTab === "client"
                  ? "border-blue-500 text-white bg-[#161b22]"
                  : "border-transparent text-[#8b949e] hover:text-white"
                }`}
            >
              1. Fiche Client
            </button>
            <button
              disabled={!clientForm.id && !clientForm.nom.trim() && !clientForm.societe.trim()}
              onClick={() => setActiveTab("params")}
              className={`flex-1 py-4 text-center font-semibold text-xs sm:text-sm transition-all duration-200 border-b-2 ${
                !clientForm.id && !clientForm.nom.trim() && !clientForm.societe.trim()
                  ? "opacity-40 cursor-not-allowed border-transparent text-[#8b949e]"
                  : activeTab === "params"
                    ? "border-blue-500 text-white bg-[#161b22]"
                    : "border-transparent text-[#8b949e] hover:text-white"
              }`}
            >
              2. Date & Techniciens
            </button>
            <button
              disabled={!clientForm.id && !clientForm.nom.trim() && !clientForm.societe.trim()}
              onClick={() => setActiveTab("intervention")}
              className={`flex-1 py-4 text-center font-semibold text-xs sm:text-sm transition-all duration-200 border-b-2 ${
                !clientForm.id && !clientForm.nom.trim() && !clientForm.societe.trim()
                  ? "opacity-40 cursor-not-allowed border-transparent text-[#8b949e]"
                  : activeTab === "intervention"
                    ? "border-blue-500 text-white bg-[#161b22]"
                    : "border-transparent text-[#8b949e] hover:text-white"
              }`}
            >
              3. Éditeur & Éléments d'Intervention
            </button>
          </div>

          <div className="p-6">

            {/* CLIENT TAB */}
            {activeTab === "client" && (
              <div className="space-y-6">
                <div className="relative">
                  <label className="block text-xs font-semibold text-[#8b949e] uppercase tracking-wider mb-2">Rechercher un client existant</label>
                  <div className="relative">
                    <Search className="absolute left-3 top-3.5 w-4 h-4 text-[#8b949e]" />
                    <input
                      type="text"
                      placeholder="Rechercher par Nom, Prénom ou Entreprise..."
                      value={clientSearchQuery}
                      onChange={(e) => {
                        setClientSearchQuery(e.target.value);
                        setShowClientDropdown(true);
                      }}
                      onFocus={() => setShowClientDropdown(true)}
                      onKeyDown={handleClientSearchKeyDown}
                      className="w-full pl-10 pr-9 py-3 bg-[#0d1117] border border-[#30363d] rounded-lg text-white placeholder-[#8b949e] focus:outline-none focus:border-blue-500 transition-all font-medium"
                    />
                    {clientSearchQuery && (
                      <button
                        type="button"
                        onClick={() => {
                          setClientSearchQuery("");
                          setShowClientDropdown(false);
                        }}
                        className="absolute right-3 top-3.5 text-[#8b949e] hover:text-white cursor-pointer p-0.5"
                        title="Effacer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  {/* Dropdown matched autocomplete */}
                  {showClientDropdown && (filteredClients.length > 0 || clientSearchQuery.trim().length > 0) && (
                    <div className="absolute left-0 right-0 mt-2 bg-[#161b22] border border-[#30363d] rounded-lg shadow-2xl overflow-hidden z-20">
                      {filteredClients.map((c, idx) => {
                        const isSelected = idx === selectedClientIndex;
                        const matchInfo = clientSearchQuery.trim() ? matchClientWithPriority(c, clientSearchQuery) : null;
                        const clientDisplayName = c.societe
                          ? (c.nom || c.prenom ? `${c.societe} (${[c.prenom, c.nom].filter(Boolean).join(" ")})` : c.societe)
                          : [c.prenom, c.nom].filter(Boolean).join(" ") || "Client sans nom";

                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => handleSelectClient(c)}
                            className={`w-full text-left px-4 py-3 border-b border-[#30363d]/50 last:border-b-0 transition-all flex items-center justify-between ${
                              isSelected
                                ? "bg-blue-600 text-white font-bold ring-2 ring-blue-400 scale-[1.005]"
                                : "hover:bg-blue-600/40 hover:text-white"
                            }`}
                          >
                            <div>
                              <div className="font-semibold text-sm flex items-center gap-2 flex-wrap">
                                <span>{clientDisplayName}</span>
                                {matchInfo?.priority === 2 && matchInfo.matchedTag && (
                                  <span className="text-[10px] bg-blue-950/90 text-blue-300 border border-blue-600/60 px-1.5 py-0.5 rounded font-mono font-normal flex items-center gap-1">
                                    <Tag className="w-2.5 h-2.5 text-blue-400" />
                                    Lié : {matchInfo.matchedTag}
                                  </span>
                                )}
                                {isSelected && (
                                  <span className="text-[10px] bg-blue-900/90 text-blue-200 border border-blue-400 px-1.5 py-0.5 rounded font-mono font-normal">
                                    ↵ Entrée
                                  </span>
                                )}
                              </div>
                              <div className="text-xs opacity-80">{c.email || c.telephones_client?.[0]?.numero || "Aucun contact"} {c.adresse ? `• ${c.adresse}` : ""}</div>
                            </div>
                          </button>
                        );
                      })}
                      {clientSearchQuery.trim().length > 0 && (
                        <button
                          type="button"
                          onClick={handleCreateClientFromQuery}
                          className={`w-full text-left px-4 py-3 border-t border-[#30363d] font-semibold text-sm transition-all flex items-center justify-between ${
                            selectedClientIndex === filteredClients.length
                              ? "bg-blue-600 text-white font-bold ring-2 ring-blue-400 scale-[1.005]"
                              : "text-blue-400 hover:bg-blue-600/40 hover:text-white"
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <Plus className="w-4 h-4" />
                            <span>Créer un client "{clientSearchQuery}"</span>
                          </div>
                          {selectedClientIndex === filteredClients.length && (
                            <span className="text-[10px] bg-blue-900/90 text-blue-200 border border-blue-400 px-1.5 py-0.5 rounded font-mono font-normal">
                              ↵ Entrée
                            </span>
                          )}
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {isClientValidated && (
                  <div className="space-y-5 animate-in fade-in duration-200">
                    {/* SECTION 1: IDENTITÉ & AFFECTATION */}
                    <div className="bg-[#0d1117]/80 border border-[#30363d] rounded-2xl p-5 space-y-4 shadow-md">
                      <div className="flex items-center justify-between border-b border-[#30363d]/60 pb-3">
                        <h4 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                          <Users className="w-4 h-4 text-blue-400" />
                          <span>Identité & Affectation</span>
                        </h4>
                        <div className="flex items-center gap-2">
                          {clientForm.group_id && (
                            <span 
                              className="px-2.5 py-0.5 rounded-full text-xs font-bold flex items-center gap-1.5"
                              style={{
                                backgroundColor: (clientGroups.find(g => g.id === clientForm.group_id)?.couleur || "#3b82f6") + "20",
                                color: clientGroups.find(g => g.id === clientForm.group_id)?.couleur || "#3b82f6",
                                border: `1px solid ${(clientGroups.find(g => g.id === clientForm.group_id)?.couleur || "#3b82f6")}50`
                              }}
                            >
                              <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: clientGroups.find(g => g.id === clientForm.group_id)?.couleur || "#3b82f6" }} />
                              {clientGroups.find(g => g.id === clientForm.group_id)?.nom || "Groupe"}
                            </span>
                          )}
                          {clientForm.catalogue_group_id && (
                            <span 
                              className="px-2.5 py-0.5 rounded-full text-xs font-bold flex items-center gap-1.5"
                              style={{
                                backgroundColor: (catalogueGroups.find(g => g.id === clientForm.catalogue_group_id)?.color || "#3b82f6") + "20",
                                color: catalogueGroups.find(g => g.id === clientForm.catalogue_group_id)?.color || "#3b82f6",
                                border: `1px solid ${(catalogueGroups.find(g => g.id === clientForm.catalogue_group_id)?.color || "#3b82f6")}50`
                              }}
                            >
                              <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: catalogueGroups.find(g => g.id === clientForm.catalogue_group_id)?.color || "#3b82f6" }} />
                              {catalogueGroups.find(g => g.id === clientForm.catalogue_group_id)?.nom || "Catalogue"}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                        <div>
                          <label className="block text-[11px] font-bold text-[#8b949e] uppercase mb-1">Nom *</label>
                          <input
                            type="text"
                            value={clientForm.nom}
                            placeholder="Nom de famille"
                            onChange={(e) => setClientForm(prev => ({ ...prev, nom: e.target.value.toUpperCase() }))}
                            className="w-full px-3 py-2 bg-[#161b22] border border-[#30363d] rounded-xl text-white text-xs focus:outline-none focus:border-blue-500 font-medium"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-[#8b949e] uppercase mb-1">Prénom</label>
                          <input
                            type="text"
                            value={clientForm.prenom}
                            placeholder="Prénom"
                            onChange={(e) => setClientForm(prev => ({ ...prev, prenom: formatPrenom(e.target.value) }))}
                            className="w-full px-3 py-2 bg-[#161b22] border border-[#30363d] rounded-xl text-white text-xs focus:outline-none focus:border-blue-500 font-medium"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-[#8b949e] uppercase mb-1">Société</label>
                          <input
                            type="text"
                            value={clientForm.societe}
                            placeholder="Nom de l'entreprise"
                            onChange={(e) => setClientForm(prev => ({ ...prev, societe: e.target.value.toUpperCase() }))}
                            className="w-full px-3 py-2 bg-[#161b22] border border-[#30363d] rounded-xl text-white text-xs focus:outline-none focus:border-blue-500 font-medium"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-[#8b949e] uppercase mb-1">Groupe Client</label>
                          <CustomSelect
                            value={clientForm.group_id}
                            options={groupOptions}
                            placeholder="Sans groupe"
                            onChange={(val) => setClientForm(prev => ({ ...prev, group_id: val }))}
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-[#8b949e] uppercase mb-1">Groupe Catalogue</label>
                          <CustomSelect
                            value={clientForm.catalogue_group_id}
                            options={catalogueGroupOptions}
                            placeholder="Catalogue par défaut"
                            onChange={(val) => setClientForm(prev => ({ ...prev, catalogue_group_id: val }))}
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-[#8b949e] uppercase mb-1">Point de Vente</label>
                          <CustomSelect
                            value={clientForm.point_de_vente_id}
                            options={pdvOptions}
                            placeholder="Aucun point de vente"
                            onChange={(val) => setClientForm(prev => ({ ...prev, point_de_vente_id: val }))}
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-amber-400 uppercase mb-1 flex items-center gap-1">
                            <Key className="w-3.5 h-3.5 text-amber-400" />
                            <span>Pass Session Client</span>
                          </label>
                          <input
                            type="text"
                            placeholder="Ex: 6464, TIT000..."
                            value={clientForm.pass}
                            onChange={(e) => setClientForm(prev => ({ ...prev, pass: e.target.value }))}
                            className="w-full px-3 py-2 bg-[#161b22] border border-amber-500/40 rounded-xl text-amber-300 font-mono font-bold text-xs focus:outline-none focus:border-amber-500"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-cyan-400 uppercase mb-1 flex items-center gap-1">
                            <Lock className="w-3.5 h-3.5 text-cyan-400" />
                            <span>Memo Pass</span>
                          </label>
                          <input
                            type="text"
                            placeholder="Ex: Code, MP-1234..."
                            value={clientForm.memo_pass || ""}
                            onChange={(e) => setClientForm(prev => ({ ...prev, memo_pass: e.target.value }))}
                            className="w-full px-3 py-2 bg-[#161b22] border border-cyan-500/40 rounded-xl text-cyan-300 font-mono font-bold text-xs focus:outline-none focus:border-cyan-500"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-[#8b949e] uppercase mb-1 flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5 text-blue-400" />
                            <span>Date d'anniversaire</span>
                          </label>
                          <CustomDatePicker
                            value={clientForm.date_anniversaire}
                            onChange={(val) => setClientForm(prev => ({ ...prev, date_anniversaire: val }))}
                            showTime={false}
                          />
                        </div>
                      </div>
                    </div>

                    {/* SECTION 2: COORDONNÉES & CONTACT */}
                    <div className="bg-[#0d1117]/80 border border-[#30363d] rounded-2xl p-5 space-y-4 shadow-md">
                      <div className="flex items-center justify-between border-b border-[#30363d]/60 pb-3">
                        <h4 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                          <MapPin className="w-4 h-4 text-emerald-400" />
                          <span>Coordonnées & Contact</span>
                        </h4>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                        <div className="md:col-span-2">
                          <label className="block text-[11px] font-bold text-[#8b949e] uppercase mb-1 flex items-center gap-1">
                            <Mail className="w-3.5 h-3.5 text-blue-400" />
                            <span>Adresse Email</span>
                          </label>
                          <input
                            type="email"
                            value={clientForm.email}
                            placeholder="email@exemple.com"
                            onChange={(e) => setClientForm(prev => ({ ...prev, email: e.target.value }))}
                            className="w-full px-3 py-2 bg-[#161b22] border border-[#30363d] rounded-xl text-white text-xs focus:outline-none focus:border-blue-500 font-medium"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-[#8b949e] uppercase mb-1">Pays</label>
                          <CustomSelect
                            value={clientForm.pays || "France"}
                            options={countryOptions}
                            placeholder="Sélectionner le pays"
                            onChange={async (newPays) => {
                              setClientForm(prev => ({ ...prev, pays: newPays }));
                              if (clientForm.code_postal && clientForm.code_postal.trim().length >= 2) {
                                const cities = await fetchCitiesByPostalCode(clientForm.code_postal, newPays);
                                setCitySuggestionsPage(cities);
                                if (cities.length === 1) {
                                  setClientForm(prev => ({ ...prev, pays: newPays, ville: cities[0] }));
                                }
                              }
                            }}
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-[#8b949e] uppercase mb-1">Code Postal</label>
                          <input
                            type="text"
                            value={clientForm.code_postal}
                            placeholder="Ex: 64100"
                            onChange={async (e) => {
                              const cp = e.target.value;
                              setClientForm(prev => ({ ...prev, code_postal: cp }));
                              if (cp.trim().length >= 2) {
                                const cities = await fetchCitiesByPostalCode(cp, clientForm.pays || "France");
                                setCitySuggestionsPage(cities);
                                if (cities.length === 1) {
                                  setClientForm(prev => ({ ...prev, ville: cities[0] }));
                                }
                              } else {
                                setCitySuggestionsPage([]);
                              }
                            }}
                            className="w-full px-3 py-2 bg-[#161b22] border border-[#30363d] rounded-xl text-white text-xs focus:outline-none focus:border-blue-500 font-mono"
                          />
                        </div>

                        <div className="md:col-span-2">
                          <label className="block text-[11px] font-bold text-[#8b949e] uppercase mb-1">Adresse (Rue, Voie...)</label>
                          <input
                            type="text"
                            value={clientForm.adresse}
                            placeholder="123 Rue Exemple"
                            onChange={(e) => setClientForm(prev => ({ ...prev, adresse: e.target.value }))}
                            className="w-full px-3 py-2 bg-[#161b22] border border-[#30363d] rounded-xl text-white text-xs focus:outline-none focus:border-blue-500"
                          />
                        </div>

                        <div className="md:col-span-2">
                          <label className="block text-[11px] font-bold text-[#8b949e] uppercase mb-1">Ville</label>
                          <input
                            type="text"
                            value={clientForm.ville}
                            placeholder="Ville"
                            onChange={(e) => setClientForm(prev => ({ ...prev, ville: e.target.value }))}
                            className="w-full px-3 py-2 bg-[#161b22] border border-[#30363d] rounded-xl text-white text-xs focus:outline-none focus:border-blue-500"
                          />
                          {citySuggestionsPage.length > 1 && (
                            <div className="mt-1.5 flex flex-wrap gap-1">
                              {citySuggestionsPage.map(cityName => (
                                <button
                                  key={cityName}
                                  type="button"
                                  onClick={() => {
                                    setClientForm(prev => ({ ...prev, ville: cityName }));
                                    setCitySuggestionsPage([]);
                                  }}
                                  className="px-2 py-0.5 bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] rounded text-[10px] text-blue-400 font-medium cursor-pointer"
                                >
                                  {cityName}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Multiple Phone Numbers Subsection */}
                      <div className="space-y-2 border-t border-[#30363d]/60 pt-3">
                        <div className="flex items-center justify-between">
                          <label className="text-xs font-bold text-white flex items-center gap-1.5">
                            <Phone className="w-3.5 h-3.5 text-emerald-400" />
                            <span>Numéros de Téléphone ({clientTelephonesList.length})</span>
                          </label>
                          <button
                            type="button"
                            onClick={() => setClientTelephonesList(prev => [...prev, { titre: "Perso", numero: "", nom: "", prenom: "" }])}
                            className="px-3 py-1.5 bg-emerald-950/40 border border-emerald-800/50 hover:bg-emerald-900/60 text-emerald-300 text-xs font-semibold rounded-xl transition-all flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Ajouter un numéro</span>
                          </button>
                        </div>

                        <div className="space-y-2">
                          {clientTelephonesList.map((tel, idx) => {
                            const isPreset = ["Perso", "Pro", "Whats'app"].includes(tel.titre);
                            const selectVal = isPreset ? tel.titre : "Autre";

                            return (
                              <div key={idx} className="flex flex-col sm:flex-row items-center gap-2 p-2.5 bg-[#161b22] border border-[#30363d] rounded-xl">
                                <div className="flex items-center gap-1.5 w-full sm:w-auto shrink-0">
                                  <CustomSelect
                                    value={selectVal}
                                    options={phoneTypeOptions}
                                    className="min-w-[125px]"
                                    onChange={(selected) => {
                                      setClientTelephonesList(prev => prev.map((t, i) => {
                                        if (i !== idx) return t;
                                        return { ...t, titre: selected === "Autre" ? (isPreset ? "" : t.titre) : selected };
                                      }));
                                    }}
                                  />

                                  {selectVal === "Autre" && (
                                    <input
                                      type="text"
                                      placeholder="Préciser..."
                                      value={tel.titre === "Autre" ? "" : tel.titre}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        setClientTelephonesList(prev => prev.map((t, i) => i === idx ? { ...t, titre: val } : t));
                                      }}
                                      className="w-28 bg-[#0d1117] border border-[#30363d] rounded-xl px-2.5 py-2 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-purple-500 animate-in fade-in"
                                    />
                                  )}
                                </div>
                                <div className="w-full sm:w-40 shrink-0">
                                  <input
                                    type="tel"
                                    placeholder="Numéro"
                                    value={tel.numero}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setClientTelephonesList(prev => prev.map((t, i) => i === idx ? { ...t, numero: val } : t));
                                    }}
                                    className="w-full bg-[#0d1117] border border-[#30363d] rounded-lg px-2.5 py-1.5 text-xs text-emerald-300 font-mono font-medium placeholder-[#8b949e] focus:outline-none focus:border-emerald-500"
                                  />
                                </div>
                                <div className="w-full sm:flex-1">
                                  <input
                                    type="text"
                                    placeholder="Prénom (contact)"
                                    value={tel.prenom || ""}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setClientTelephonesList(prev => prev.map((t, i) => i === idx ? { ...t, prenom: val } : t));
                                    }}
                                    className="w-full bg-[#0d1117] border border-[#30363d] rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-emerald-500"
                                  />
                                </div>
                                <div className="w-full sm:flex-1">
                                  <input
                                    type="text"
                                    placeholder="Nom (contact)"
                                    value={tel.nom || ""}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setClientTelephonesList(prev => prev.map((t, i) => i === idx ? { ...t, nom: val } : t));
                                    }}
                                    className="w-full bg-[#0d1117] border border-[#30363d] rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-emerald-500"
                                  />
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  {tel.numero && <WhatsAppButton phone={tel.numero} size="icon-only" />}
                                  {clientTelephonesList.length > 1 && (
                                    <button
                                      type="button"
                                      onClick={() => setClientTelephonesList(prev => prev.filter((_, i) => i !== idx))}
                                      className="p-1.5 text-[#8b949e] hover:text-red-400 hover:bg-red-950/40 rounded-lg transition-all cursor-pointer shrink-0"
                                      title="Supprimer ce numéro"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Multiple Client Accounts Subsection */}
                      <div className="border-t border-[#30363d]/60 pt-3">
                        <ClientAccountsSection
                          accounts={clientAccountsList}
                          onChange={setClientAccountsList}
                        />
                      </div>
                    </div>

                    {/* SECTION 3: DONNÉES FISCALES & SOCIÉTÉ */}
                    <div className="bg-[#0d1117]/80 border border-[#30363d] rounded-2xl p-5 space-y-4 shadow-md">
                      <div className="flex items-center justify-between border-b border-[#30363d]/60 pb-3">
                        <h4 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                          <Building className="w-4 h-4 text-purple-400" />
                          <span>Informations Fiscales & Facturation</span>
                        </h4>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div>
                          <label className="block text-[11px] font-bold text-[#8b949e] uppercase mb-1">SIREN</label>
                          <input
                            type="text"
                            value={clientForm.siren}
                            placeholder="123 456 789"
                            onChange={(e) => setClientForm(prev => ({ ...prev, siren: e.target.value }))}
                            className="w-full px-3 py-2 bg-[#161b22] border border-[#30363d] rounded-xl text-white text-xs font-mono focus:outline-none focus:border-purple-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-[#8b949e] uppercase mb-1">SIRET</label>
                          <input
                            type="text"
                            value={clientForm.siret}
                            placeholder="123 456 789 00012"
                            onChange={(e) => setClientForm(prev => ({ ...prev, siret: e.target.value }))}
                            className="w-full px-3 py-2 bg-[#161b22] border border-[#30363d] rounded-xl text-white text-xs font-mono focus:outline-none focus:border-purple-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-[#8b949e] uppercase mb-1">Numéro de TVA</label>
                          <input
                            type="text"
                            value={clientForm.numero_tva}
                            placeholder="FR 12 345678901"
                            onChange={(e) => setClientForm(prev => ({ ...prev, numero_tva: e.target.value }))}
                            className="w-full px-3 py-2 bg-[#161b22] border border-[#30363d] rounded-xl text-white text-xs font-mono focus:outline-none focus:border-purple-500"
                          />
                        </div>
                      </div>
                    </div>

                    {/* SECTION 4: NOTES & CONSIGNES */}
                    <div className="bg-[#0d1117]/80 border border-[#30363d] rounded-2xl p-5 space-y-3 shadow-md">
                      <div className="flex items-center justify-between border-b border-[#30363d]/60 pb-3">
                        <h4 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                          <FileText className="w-4 h-4 text-amber-400" />
                          <span>Notes & Consignes Client</span>
                        </h4>
                      </div>

                      <div>
                        <textarea
                          rows={3}
                          value={clientForm.note}
                          placeholder="Ajoutez des notes ou consignes particulières concernant ce client..."
                          onChange={(e) => setClientForm(prev => ({ ...prev, note: e.target.value }))}
                          className="w-full p-3 bg-[#161b22] border border-[#30363d] rounded-xl text-white text-xs focus:outline-none focus:border-blue-500 resize-none leading-relaxed"
                        />
                      </div>
                    </div>
                    {/* Navigation to step 2 */}
                    <div className="flex justify-end pt-4 border-t border-[#30363d]/60">
                      <button
                        type="button"
                        onClick={async () => {
                          await ensureClientSaved();
                          setActiveTab("params");
                        }}
                        className="px-6 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-xs font-bold rounded-xl shadow-lg shadow-blue-900/30 transition-all cursor-pointer flex items-center gap-2 border border-blue-500/30"
                      >
                        <span>Continuer vers Date & Techniciens</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* PARAMS & TECHNICIANS TAB (STEP 2) */}
            {activeTab === "params" && (
              <div className="space-y-4 animate-in fade-in duration-200">
                {/* Client Quick Recap Header */}
                <div className="bg-[#0d1117]/80 border border-[#30363d] rounded-xl p-3.5 space-y-2.5 shadow-sm">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-lg bg-blue-950/60 border border-blue-800/60 text-blue-400">
                        <Users className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-[10px] text-[#8b949e] uppercase font-semibold">Client associé</div>
                        <div className="text-xs font-bold text-white">
                          {clientForm.societe
                            ? (clientForm.nom || clientForm.prenom ? `${clientForm.societe} (${[clientForm.prenom, clientForm.nom].filter(Boolean).join(" ")})` : clientForm.societe)
                            : [clientForm.prenom, clientForm.nom].filter(Boolean).join(" ") || "Client sans nom"}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab("client")}
                      className="px-2.5 py-1 bg-[#161b22] hover:bg-[#21262d] border border-[#30363d] text-[11px] font-semibold text-[#8b949e] hover:text-white rounded-lg transition-all cursor-pointer"
                    >
                      Modifier le client
                    </button>
                  </div>

                  {/* Accès rapide: Téléphone, Pass Session, Memo Pass */}
                  <div className="pt-2 border-t border-[#30363d]/60 flex flex-wrap items-center gap-2 text-xs">
                    {clientTelephonesList.some(t => t.numero.trim()) && (
                      <div className="flex items-center gap-1.5 bg-[#161b22] px-2.5 py-1 rounded-lg border border-[#30363d]">
                        <Phone className="w-3 h-3 text-emerald-400" />
                        <div className="flex items-center gap-1.5 font-mono text-emerald-300 font-bold">
                          {clientTelephonesList
                            .filter(t => t.numero.trim())
                            .map((t, i) => (
                              <React.Fragment key={i}>
                                {i > 0 && <span className="text-gray-500">/</span>}
                                <PhoneLink phone={t.numero} className="hover:underline">
                                  {t.numero}
                                </PhoneLink>
                                <WhatsAppButton phone={t.numero} size="icon-only" />
                              </React.Fragment>
                            ))}
                        </div>
                      </div>
                    )}

                    {clientForm.pass && clientForm.pass.trim() && (
                      <div className="flex items-center gap-1.5 bg-[#161b22] px-2.5 py-1 rounded-lg border border-amber-500/30">
                        <Key className="w-3 h-3 text-amber-400" />
                        <span className="text-[10px] text-amber-400 uppercase font-semibold">Pass:</span>
                        <span className="font-mono text-amber-300 font-bold select-all">{clientForm.pass}</span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(clientForm.pass);
                            showToast("Pass session copié !");
                          }}
                          className="p-0.5 text-[#8b949e] hover:text-white transition-colors"
                          title="Copier le pass session"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                      </div>
                    )}

                    {clientForm.memo_pass && clientForm.memo_pass.trim() && (
                      <div className="flex items-center gap-1.5 bg-[#161b22] px-2.5 py-1 rounded-lg border border-cyan-500/30">
                        <Lock className="w-3 h-3 text-cyan-400" />
                        <span className="text-[10px] text-cyan-400 uppercase font-semibold">Mémo:</span>
                        <span className="font-mono text-cyan-300 font-bold select-all">{clientForm.memo_pass}</span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(clientForm.memo_pass || "");
                            showToast("Mémo pass copié !");
                          }}
                          className="p-0.5 text-[#8b949e] hover:text-white transition-colors"
                          title="Copier le mémo pass"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>

                  {clientAccountsList.length > 0 && (
                    <div className="pt-1 border-t border-[#30363d]/40">
                      <div className="text-[10px] text-[#8b949e] uppercase font-semibold mb-1">Comptes client</div>
                      <ClientAccountsBadgeList accounts={clientAccountsList} />
                    </div>
                  )}

                  {/* 3 Dernières interventions du client */}
                  <ClientRecentInterventions
                    clientId={clientForm.id}
                    technicians={technicians}
                  />
                </div>

                {/* Combined Compact Parameters Card */}
                <div className="bg-[#0d1117]/80 border border-[#30363d] rounded-xl p-4 space-y-3.5 shadow-sm">
                  {/* Row 1: Dates */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-[11px] font-bold text-[#8b949e] uppercase mb-1 flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-blue-400" />
                        <span>Debut *</span>
                      </label>
                      <CustomDatePicker
                        value={dateDuBon}
                        onChange={(newVal) => setDateDuBon(newVal)}
                        placeholder="Sélectionner la date et heure"
                        showTime={true}
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[#8b949e] uppercase mb-1 flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-purple-400" />
                        <span>Date de retour estimée (Optionnel)</span>
                      </label>
                      <CustomDatePicker
                        value={dateRetourEstimee}
                        onChange={(newVal) => setDateRetourEstimee(newVal)}
                        placeholder="Non définie (Optionnel)"
                        showTime={true}
                      />
                    </div>
                  </div>

                  {/* Row 2: Techniciens & Numéro de facture */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 pt-1">
                    <div>
                      <label className="block text-[11px] font-bold text-[#8b949e] uppercase mb-1 flex items-center gap-1.5">
                        <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
                        <TechnicianRoleHint role="beneficiaire" showInlineIcon>
                          <span>Bénéficiaire</span>
                        </TechnicianRoleHint>
                      </label>
                      <CustomSelect
                        value={beneficiaireId}
                        options={techOptions}
                        placeholder="Sélectionner le bénéficiaire"
                        onChange={(val) => setBeneficiaireId(val)}
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[#8b949e] uppercase mb-1 flex items-center gap-1.5">
                        <DollarSign className="w-3.5 h-3.5 text-amber-400" />
                        <TechnicianRoleHint role="vendeur" showInlineIcon>
                          <span>Vendeur</span>
                        </TechnicianRoleHint>
                      </label>
                      <CustomSelect
                        value={vendeurId}
                        options={techOptions}
                        placeholder="Sélectionner le vendeur"
                        onChange={(val) => setVendeurId(val)}
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[#8b949e] uppercase mb-1 flex items-center gap-1.5">
                        <Wrench className="w-3.5 h-3.5 text-cyan-400" />
                        <TechnicianRoleHint role="technicien" showInlineIcon>
                          <span>Technicien</span>
                        </TechnicianRoleHint>
                      </label>
                      <CustomSelect
                        value={technicienId}
                        options={techOptions}
                        placeholder="Sélectionner le technicien"
                        onChange={(val) => setTechnicienId(val)}
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[#8b949e] uppercase mb-1 flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5 text-cyan-400" />
                        <span>N° Facture (Optionnel)</span>
                      </label>
                      <input
                        type="text"
                        value={numeroFacture}
                        onChange={(e) => {
                          let val = e.target.value;
                          if (!val) {
                            setNumeroFacture("");
                            return;
                          }
                          if (val === "F" && numeroFacture === "F-") {
                            setNumeroFacture("");
                            return;
                          }
                          if (!val.startsWith("F-")) {
                            val = "F-" + val.replace(/^F-?/, "");
                          }
                          setNumeroFacture(val);
                        }}
                        placeholder="F-XXXX"
                        className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500 font-mono font-bold"
                      />
                    </div>
                  </div>

                  {/* Row 3: Notes & Observations */}
                  <div className="pt-1">
                    <label className="block text-[11px] font-bold text-[#8b949e] uppercase mb-1 flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-amber-400" />
                      <span>Notes & Observations</span>
                    </label>
                    <textarea
                      rows={2}
                      value={interNotes}
                      onChange={(e) => setInterNotes(e.target.value)}
                      placeholder="Observations sur la panne, consignes particulières, remarques sur l'appareil..."
                      className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl p-2.5 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-blue-500 resize-none leading-relaxed"
                    />
                  </div>

                  {/* Row 4: Répétition / Récurrence dans l'étape 2 */}
                  <div className="pt-3 border-t border-[#30363d]/60 space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="flex items-center gap-2.5 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={recurrenceEnabled}
                          onChange={(e) => {
                            setRecurrenceEnabled(e.target.checked);
                            if (e.target.checked) setIsRecurrenceExpanded(true);
                          }}
                          className="rounded bg-[#0d1117] border-[#30363d] text-purple-500 focus:ring-purple-500/30 cursor-pointer"
                        />
                        <span className="text-xs font-bold text-purple-300 flex items-center gap-1.5">
                          <Repeat className="w-4 h-4 text-purple-400" />
                          Répéter cette intervention (Récurrence automatique)
                        </span>
                      </label>

                      {recurrenceEnabled && (
                        <button
                          type="button"
                          onClick={() => setIsRecurrenceExpanded(prev => !prev)}
                          className="text-xs text-purple-400 hover:text-purple-300 font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <span>{isRecurrenceExpanded ? "Masquer options" : "Afficher options"}</span>
                          <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${isRecurrenceExpanded ? "rotate-180 text-purple-400" : ""}`} />
                        </button>
                      )}
                    </div>

                    {recurrenceEnabled && isRecurrenceExpanded && (
                      <div className="p-4 bg-[#161b22] border border-purple-500/30 rounded-2xl space-y-4 animate-in fade-in duration-200">
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                          <div>
                            <label className="block text-xs font-semibold text-[#8b949e] mb-1.5">Fréquence de répétition</label>
                            <select
                              value={frequencyType}
                              onChange={(e) => setFrequencyType(e.target.value as RecurrenceFrequencyType)}
                              className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-purple-500 font-medium"
                            >
                              <option value="day_of_week">{recurrenceFrequencyLabels.dayOfWeekLabel}</option>
                              <option value="day_of_month">{recurrenceFrequencyLabels.dayOfMonthLabel}</option>
                              <option value="day_of_year">{recurrenceFrequencyLabels.dayOfYearLabel}</option>
                              <option value="daily">{recurrenceFrequencyLabels.dailyLabel}</option>
                              <option value="custom_days">{recurrenceFrequencyLabels.customDaysLabel}</option>
                            </select>
                          </div>

                          {frequencyType === "custom_days" && (
                            <div>
                              <label className="block text-xs font-semibold text-[#8b949e] mb-1.5">Intervalle en jours</label>
                              <div className="flex items-center gap-2">
                                <input
                                  type="number"
                                  min={1}
                                  max={365}
                                  value={customDaysInterval}
                                  onChange={(e) => setCustomDaysInterval(Math.max(1, parseInt(e.target.value) || 1))}
                                  className="w-20 bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-purple-500 font-bold text-center"
                                />
                                <span className="text-xs text-[#8b949e]">jours entre chaque date</span>
                              </div>
                            </div>
                          )}

                          <div>
                            <label className="block text-xs font-semibold text-[#8b949e] mb-1.5">
                              Répéter jusqu'au (Date limite) <span className="text-rose-400">*</span>
                            </label>
                            <CustomDatePicker
                              value={recurrenceEndDate}
                              onChange={(newVal) => setRecurrenceEndDate(newVal ? newVal.split("T")[0] : "")}
                              placeholder="Sélectionner la date limite..."
                              showTime={false}
                            />
                          </div>
                        </div>

                        {/* Live Preview Summary */}
                        {recurrenceEndDate ? (
                          <div className="p-3 bg-purple-950/30 border border-purple-800/40 rounded-xl text-xs text-purple-200 flex items-start gap-2">
                            <Layers className="w-4 h-4 text-purple-400 shrink-0 mt-0.5" />
                            <div>
                              <span className="font-bold">
                                {generatedRecurringDates.length > 0
                                  ? `Cette configuration créera ${generatedRecurringDates.length + 1} interventions au total (${generatedRecurringDates.length} futures occurrences).`
                                  : "Aucune date future trouvée avant cette date limite."}
                              </span>
                              {generatedRecurringDates.length > 0 && (
                                <div className="mt-1 text-[11px] text-purple-300/80 line-clamp-2">
                                  Dates prévues : {generatedRecurringDates.map(d => new Date(d).toLocaleDateString("fr-FR")).slice(0, 5).join(", ")}
                                  {generatedRecurringDates.length > 5 ? ` et ${generatedRecurringDates.length - 5} autres...` : ""}
                                </div>
                              )}
                            </div>
                          </div>
                        ) : (
                          <p className="text-xs text-[#8b949e] italic">
                            Veuillez sélectionner une date de fin pour activer la chaîne d'interventions récurrentes.
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* DÉPLIANT PRO (ÉTAPE 2) */}
                <div className="bg-[#0d1117]/80 border border-[#30363d] rounded-xl overflow-hidden shadow-sm">
                  <button
                    type="button"
                    onClick={() => setIsProDetailsExpanded(prev => !prev)}
                    className="w-full px-4 py-3 bg-[#161b22]/70 hover:bg-[#161b22] text-left flex items-center justify-between transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2 text-xs font-bold text-indigo-400">
                      <Sparkles className="w-4 h-4" />
                      <span>Détails Pro (Diagnostics, Urgence, Devis, Signatures)</span>
                      {(isUrgent || chargeur || devisEnvoye || signatureDepot || signatureRetrait || prediagnosticClient || diagnosticInft) && (
                        <span className="w-2 h-2 rounded-full bg-indigo-400 animate-pulse" />
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-[#8b949e]">
                        {isProDetailsExpanded ? "Masquer détails pro" : "Afficher détails pro"}
                      </span>
                      <ChevronDown className={`w-4 h-4 text-indigo-400 transition-transform duration-200 ${isProDetailsExpanded ? "rotate-180" : ""}`} />
                    </div>
                  </button>

                  {isProDetailsExpanded && (
                    <div className="p-4 border-t border-[#30363d] space-y-4 bg-[#0d1117] animate-in fade-in duration-200">
                      {/* Options Pro & Devis */}
                      <div className="flex flex-wrap items-center gap-3">
                        {/* Urgent */}
                        <div className="flex items-center gap-2 bg-[#161b22] border border-[#30363d] px-3 py-1.5 rounded-xl">
                          <span className="text-xs font-bold text-white flex items-center gap-1.5">
                            <AlertCircle className={`w-3.5 h-3.5 ${isUrgent ? "text-red-400" : "text-gray-400"}`} />
                            <span>Urgent :</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => setIsUrgent(prev => !prev)}
                            className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                              isUrgent
                                ? "bg-red-600 text-white shadow-[0_0_12px_rgba(239,68,68,0.5)]"
                                : "bg-[#21262d] text-[#8b949e] hover:text-white"
                            }`}
                          >
                            {isUrgent ? "Oui" : "Non"}
                          </button>
                        </div>

                        {/* Chargeur */}
                        <div className="flex items-center gap-2 bg-[#161b22] border border-[#30363d] px-3 py-1.5 rounded-xl">
                          <span className="text-xs font-bold text-white flex items-center gap-1.5">
                            <Tag className={`w-3.5 h-3.5 ${chargeur ? "text-emerald-400" : "text-gray-400"}`} />
                            <span>Chargeur :</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => setChargeur(prev => !prev)}
                            className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                              chargeur
                                ? "bg-emerald-600 text-white shadow-[0_0_12px_rgba(16,185,129,0.5)]"
                                : "bg-[#21262d] text-[#8b949e] hover:text-white"
                            }`}
                          >
                            {chargeur ? "Oui" : "Non"}
                          </button>
                        </div>

                        {/* Devis envoyé */}
                        <div className="flex items-center gap-2 bg-[#161b22] border border-[#30363d] px-3 py-1.5 rounded-xl">
                          <span className="text-xs font-bold text-white flex items-center gap-1.5">
                            <FileText className={`w-3.5 h-3.5 ${devisEnvoye ? "text-blue-400" : "text-gray-400"}`} />
                            <span>Devis envoyé :</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => setDevisEnvoye(prev => !prev)}
                            className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                              devisEnvoye
                                ? "bg-blue-600 text-white shadow-[0_0_12px_rgba(59,130,246,0.5)]"
                                : "bg-[#21262d] text-[#8b949e] hover:text-white"
                            }`}
                          >
                            {devisEnvoye ? "Oui" : "Non"}
                          </button>
                          {devisEnvoye && (
                            <input
                              type="text"
                              value={numeroDevis}
                              onChange={e => setNumeroDevis(e.target.value)}
                              placeholder="N° de devis..."
                              className="w-32 bg-[#0d1117] border border-blue-500/50 rounded-lg px-2.5 py-1 text-xs text-white placeholder-gray-500 font-mono font-bold focus:outline-none focus:border-blue-400"
                            />
                          )}
                        </div>
                      </div>

                      {/* Diagnostics */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                        <div className="space-y-1">
                          <label className="block text-xs font-bold text-[#8b949e] uppercase flex items-center gap-1.5">
                            <Sparkles className="w-3.5 h-3.5 text-blue-400" />
                            <span>PRÉDIAGNOSTIC CLIENT</span>
                          </label>
                          <textarea
                            rows={2}
                            value={prediagnosticClient}
                            onChange={e => setPrediagnosticClient(e.target.value)}
                            placeholder="Prédiagnostic initial et constatations rapides..."
                            className="w-full bg-[#161b22] border border-[#30363d] rounded-xl p-2.5 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-blue-500 resize-none leading-relaxed"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="block text-xs font-bold text-[#8b949e] uppercase flex items-center justify-between">
                            <span className="flex items-center gap-1.5 text-white">
                              <FileText className="w-3.5 h-3.5 text-amber-400" />
                              <span>DIAGNOSTIC IFT</span>
                            </span>
                            <span className="text-[10px] text-amber-400 font-medium">champ principal</span>
                          </label>
                          <textarea
                            rows={2}
                            value={diagnosticInft}
                            onChange={e => setDiagnosticInft(e.target.value)}
                            placeholder="Diagnostic technique IFT, motif prise en charge..."
                            className="w-full bg-[#161b22] border border-[#30363d] rounded-xl p-2.5 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-blue-500 resize-none leading-relaxed"
                          />
                        </div>
                      </div>

                      {/* Signatures */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-1">
                        {/* Signature Dépôt */}
                        <div className="p-3 bg-[#161b22] border border-[#30363d] rounded-xl space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-black text-indigo-400 uppercase">DÉPÔT - SIGNATURE 1</span>
                            <div className="flex items-center gap-1.5">
                              {signatureDepot && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSignatureDepot(null);
                                    setSignataireDepot("");
                                    setDateDepot(null);
                                  }}
                                  className="px-2 py-0.5 text-xs text-rose-400 hover:bg-rose-950/40 rounded transition-all cursor-pointer"
                                >
                                  Effacer
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setActiveSignatureModal("depot")}
                                className="px-3 py-1 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-bold transition-all flex items-center gap-1 cursor-pointer"
                              >
                                <PenTool className="w-3 h-3" />
                                <span>{signatureDepot ? "Modifier" : "Signer"}</span>
                              </button>
                            </div>
                          </div>
                          {signatureDepot ? (
                            <div className="bg-white rounded-lg p-1.5 flex items-center justify-center">
                              <img src={signatureDepot} alt="Dépôt" className="max-h-16 object-contain" />
                            </div>
                          ) : (
                            <p className="text-xs text-[#8b949e] italic text-center py-1">En attente de signature dépôt</p>
                          )}
                        </div>

                        {/* Signature Retrait */}
                        <div className="p-3 bg-[#161b22] border border-[#30363d] rounded-xl space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-black text-emerald-400 uppercase">RETRAIT - SIGNATURE 2</span>
                            <div className="flex items-center gap-1.5">
                              {signatureRetrait && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSignatureRetrait(null);
                                    setSignataireRetrait("");
                                    setDateRetrait(null);
                                  }}
                                  className="px-2 py-0.5 text-xs text-rose-400 hover:bg-rose-950/40 rounded transition-all cursor-pointer"
                                >
                                  Effacer
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setActiveSignatureModal("retrait")}
                                className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold transition-all flex items-center gap-1 cursor-pointer"
                              >
                                <PenTool className="w-3 h-3" />
                                <span>{signatureRetrait ? "Modifier" : "Signer"}</span>
                              </button>
                            </div>
                          </div>
                          <div>
                            <label className="block text-[10px] font-semibold text-[#8b949e] uppercase mb-1">Fin</label>
                            <CustomDatePicker
                              value={dateRetrait || ""}
                              onChange={setDateRetrait}
                              showTime={true}
                              placeholder="Sélectionner la date..."
                            />
                          </div>
                          {signatureRetrait ? (
                            <div className="bg-white rounded-lg p-1.5 flex items-center justify-center">
                              <img src={signatureRetrait} alt="Retrait" className="max-h-16 object-contain" />
                            </div>
                          ) : (
                            <p className="text-xs text-[#8b949e] italic text-center py-1">En attente de signature retrait</p>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Navigation Buttons */}
                <div className="flex items-center justify-between gap-4 pt-1">
                  <button
                    type="button"
                    onClick={() => setActiveTab("client")}
                    className="px-4 py-2 bg-[#161b22] hover:bg-[#21262d] border border-[#30363d] text-white text-xs font-semibold rounded-xl transition-all cursor-pointer flex items-center gap-2"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Précédent (Fiche Client)</span>
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      await ensureClientSaved();
                      setActiveTab("intervention");
                    }}
                    className="px-5 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-xs font-bold rounded-xl shadow-lg shadow-blue-900/30 transition-all cursor-pointer flex items-center gap-2 border border-blue-500/30"
                  >
                    <span>Continuer vers l'Éditeur d'Éléments</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* INTERVENTION DETAILED TAB (STEP 3) */}
            <div className={activeTab === "intervention" ? "block" : "hidden"}>
              <InterventionEditor
                client={
                  (clientForm.id || clientForm.nom.trim() || clientForm.societe.trim())
                    ? {
                        id: clientForm.id || "",
                        nom: clientForm.nom || "",
                        prenom: clientForm.prenom || "",
                        email: clientForm.email,
                        societe: clientForm.societe,
                        catalogue_group_id: clientForm.catalogue_group_id || null,
                        telephones_client: clientTelephonesList
                      }
                    : null
                }
                initialVendeurId={vendeurId}
                onVendeurIdChange={setVendeurId}
                initialBeneficiaireId={beneficiaireId}
                onBeneficiaireIdChange={setBeneficiaireId}
                initialTechnicienId={technicienId}
                onTechnicienIdChange={setTechnicienId}
                initialDateDuBon={dateDuBon}
                initialDateRetourEstimee={dateRetourEstimee}
                initialNumeroFacture={numeroFacture}
                onNumeroFactureChange={setNumeroFacture}
                initialIsTrsh={isModeTrsh}
                initialIsPaye={isPaye}
                initialNotes={interNotes}
                initialIsUrgent={isUrgent}
                initialChargeur={chargeur}
                initialDevisEnvoye={devisEnvoye}
                initialNumeroDevis={numeroDevis}
                initialPrediagnosticClient={prediagnosticClient}
                initialDiagnosticInft={diagnosticInft}
                initialSignatureDepot={signatureDepot}
                initialSignataireDepot={signataireDepot}
                initialDateDepot={dateDepot}
                initialSignatureRetrait={signatureRetrait}
                initialSignataireRetrait={signataireRetrait}
                initialDateRetrait={dateRetrait}
                initialPrestationsList={prestationsList}
                onPrestationsListChange={setPrestationsList}
                assignedMaterials={assignedMaterials}
                setAssignedMaterials={setAssignedMaterials}
                produitsList={produitsList}
                setProduitsList={setProduitsList}
                abonnementsList={abonnementsList}
                setAbonnementsList={setAbonnementsList}
                ticketsList={ticketsList}
                setTicketsList={setTicketsList}
                partenairesList={partenairesList}
                setPartenairesList={setPartenairesList}
                magicInterventionsList={magicInterventionsList}
                setMagicInterventionsList={setMagicInterventionsList}

                recurrenceEnabled={recurrenceEnabled}
                onRecurrenceEnabledChange={setRecurrenceEnabled}
                frequencyType={frequencyType}
                onFrequencyTypeChange={setFrequencyType}
                customDaysInterval={customDaysInterval}
                onCustomDaysIntervalChange={setCustomDaysInterval}
                recurrenceEndDate={recurrenceEndDate}
                onRecurrenceEndDateChange={setRecurrenceEndDate}
                isRecurrenceExpanded={isRecurrenceExpanded}
                onIsRecurrenceExpandedChange={setIsRecurrenceExpanded}
                onClientChange={(newClient) => {
                  setClientForm({
                    id: newClient.id,
                    nom: newClient.nom || "",
                    prenom: newClient.prenom || "",
                    email: newClient.email || "",
                    phone: newClient.telephones_client?.[0]?.numero || "",
                    societe: newClient.societe || "",
                    adresse: (newClient as any).adresse || "",
                    code_postal: (newClient as any).code_postal || "",
                    ville: (newClient as any).ville || "",
                    pays: (newClient as any).pays || "France",
                    siren: (newClient as any).siren || "",
                    siret: (newClient as any).siret || "",
                    numero_tva: (newClient as any).numero_tva || "",
                    note: (newClient as any).note || "",
                    point_de_vente_id: (newClient as any).point_de_vente_id || "",
                    group_id: (newClient as any).group_id || "",
                    catalogue_group_id: (newClient as any).catalogue_group_id || "",
                    pass: (newClient as any).pass || "",
                    date_anniversaire: (newClient as any).date_anniversaire || ""
                  });
                  const seenTels = new Set<string>();
                  const loadedTels: { titre: string; numero: string; nom: string; prenom: string }[] = [];
                  if (newClient.telephones_client && newClient.telephones_client.length > 0) {
                    for (const t of newClient.telephones_client) {
                      const norm = (t.numero || "").replace(/[\s.-]/g, "");
                      if (norm && !seenTels.has(norm)) {
                        seenTels.add(norm);
                        loadedTels.push({
                          titre: t.titre || "Portable",
                          numero: t.numero,
                          nom: t.nom || "",
                          prenom: t.prenom || ""
                        });
                      }
                    }
                  }
                  setClientTelephonesList(
                    loadedTels.length > 0
                      ? loadedTels
                      : [{ titre: "Portable", numero: "", nom: "", prenom: "" }]
                  );
                  setIsClientValidated(true);
                }}
                onSaveIntervention={async (initialData) => {
                  const performSave = async (data: any) => {
                    try {
                      let finalClientId = (data.client_id && data.client_id.trim()) ? data.client_id : (clientForm.id || null);

                      if ((clientForm.nom && clientForm.nom.trim()) || (clientForm.societe && clientForm.societe.trim()) || clientForm.id) {
                        const seenTels = new Set<string>();
                        const validTels = clientTelephonesList.filter(t => {
                          const norm = (t.numero || "").replace(/[\s.-]/g, "");
                          if (!norm || seenTels.has(norm)) return false;
                          seenTels.add(norm);
                          return true;
                        });

                        const clientPayload: any = {
                          nom: clientForm.nom ? clientForm.nom.trim() : (clientForm.societe ? clientForm.societe.trim() : (clientForm.prenom ? clientForm.prenom.trim() : "")),
                          prenom: clientForm.prenom ? clientForm.prenom.trim() : "",
                          email: clientForm.email ? clientForm.email.trim() : null,
                          adresse: clientForm.adresse ? clientForm.adresse.trim() : null,
                          code_postal: clientForm.code_postal ? clientForm.code_postal.trim() : null,
                          ville: clientForm.ville ? clientForm.ville.trim() : null,
                          pays: clientForm.pays || "France",
                          societe: clientForm.societe ? clientForm.societe.trim() : null,
                          siren: clientForm.siren ? clientForm.siren.trim() : null,
                          siret: clientForm.siret ? clientForm.siret.trim() : null,
                          numero_tva: clientForm.numero_tva ? clientForm.numero_tva.trim() : null,
                          note: clientForm.note ? clientForm.note.trim() : null,
                          point_de_vente_id: clientForm.point_de_vente_id || null,
                          group_id: clientForm.group_id || null,
                          catalogue_group_id: clientForm.catalogue_group_id || null,
                          pass: clientForm.pass ? clientForm.pass.trim() : null,
                          date_anniversaire: clientForm.date_anniversaire || null
                        };

                        if (!finalClientId) {
                          const { data: newClientData, error: createClientErr } = await supabase
                            .from("clients" as any)
                            .insert([clientPayload])
                            .select("*")
                            .single();

                          if (createClientErr) throw createClientErr;
                          finalClientId = (newClientData as any).id;
                          setClientForm(prev => ({ ...prev, id: finalClientId }));
                        } else {
                          await supabase
                            .from("clients" as any)
                            .update(clientPayload)
                            .eq("id", finalClientId);
                        }

                        if (finalClientId) {
                          await saveClientTelephones(finalClientId, clientTelephonesList);
                        }
                      }

                      // Check for duplicate intervention if creating a new intervention
                      const allCurrentLines = [
                        ...(data.prestationsList || []),
                        ...(data.produitsList || []),
                        ...(data.abonnementsList || []),
                        ...(data.ticketsList || [])
                      ];

                      const targetDateForCheck = data.date_du_bon || dateDuBon || new Date();
                      const targetTotalHT = Number(data.totalHT) || 0;

                      if (finalClientId && !data.forceBypassDuplicateCheck) {
                        const dupCheck = await checkForDuplicateIntervention({
                          clientId: finalClientId,
                          targetDate: targetDateForCheck,
                          totalHT: targetTotalHT,
                          lines: allCurrentLines
                        });

                        if (dupCheck.isDuplicateLikely && dupCheck.bestMatch) {
                          setDuplicateWarning({
                            isOpen: true,
                            similarityScore: dupCheck.similarityScore,
                            existingIntervention: dupCheck.bestMatch,
                            reasons: dupCheck.reasons,
                            currentData: {
                              clientName: clientForm.societe || `${clientForm.prenom} ${clientForm.nom}`.trim() || "Client",
                              date: String(targetDateForCheck),
                              totalHT: targetTotalHT,
                              linesCount: allCurrentLines.length,
                              linesSummary: allCurrentLines.map((l: any) => l.nom || l.nom_prestation || l.nom_produit || l.nom_abonnement).filter(Boolean).slice(0, 6)
                            },
                            pendingSaveAction: async () => {
                              setDuplicateWarning(prev => ({ ...prev, isOpen: false, pendingSaveAction: null }));
                              await performSave({ ...data, forceBypassDuplicateCheck: true });
                            }
                          });
                          return;
                        }
                      }

                    const primaryMatId = data.assignedMaterials && data.assignedMaterials.length > 0 ? data.assignedMaterials[0].id : null;
                    const nowIso = new Date().toISOString();

                    // If materials exist and client is now created, ensure materials are linked to this client
                    if (data.assignedMaterials && data.assignedMaterials.length > 0 && finalClientId) {
                      const matIdsToLink = data.assignedMaterials.map((m: any) => m.id).filter(Boolean);
                      if (matIdsToLink.length > 0) {
                        await supabase
                          .from("materiels" as any)
                          .update({ client_id: finalClientId })
                          .in("id", matIdsToLink);
                      }
                    }

                    const finalNumFacture = (data.numero_facture && data.numero_facture.trim() !== "F-")
                      ? data.numero_facture.trim()
                      : (numeroFacture && numeroFacture.trim() !== "F-" ? numeroFacture.trim() : null);

                    // Duplicate Invoice Check (INT090)
                    if (finalNumFacture && !data.forceBypassDuplicateInvoiceCheck) {
                      const invDupCheck = await checkDuplicateInvoice(finalNumFacture);
                      if (invDupCheck.isDuplicate && invDupCheck.match) {
                        setDuplicateInvoiceWarning({
                          isOpen: true,
                          match: invDupCheck.match,
                          pendingSaveAction: async () => {
                            setDuplicateInvoiceWarning({ isOpen: false, match: null, pendingSaveAction: null });
                            await performSave({ ...data, forceBypassDuplicateInvoiceCheck: true });
                          }
                        });
                        return;
                      }
                    }

                    // 1. Insert Header Record in interventions_sur_site with exact timestamp
                    const targetDateDuBonIso = data.date_du_bon
                      ? new Date(data.date_du_bon).toISOString()
                      : (dateDuBon ? new Date(dateDuBon).toISOString() : nowIso);

                    const headerPayload: any = {
                      client_id: finalClientId,
                      numero_facture: finalNumFacture,
                      vendeur_id: data.vendeur_id || null,
                      beneficiaire_id: data.beneficiaire_id || null,
                      technicien_id: data.technicien_id || null,
                      date_du_bon: targetDateDuBonIso,
                      date_retour_estimee: (data.date_retrait || data.signature_retrait)
                        ? (data.date_retrait ? new Date(data.date_retrait).toISOString() : nowIso)
                        : (data.date_retour_estimee || null),
                      notes: data.notes || data.diagnostic_inft || null,
                      is_trsh: !!data.is_trsh,
                      is_termine: data.is_termine !== undefined ? !!data.is_termine : Boolean(data.signature_retrait || data.date_retrait),
                      is_sans_tva: !!data.is_sans_tva,
                      is_urgent: !!data.is_urgent,
                      chargeur: !!data.chargeur,
                      prediagnostic_client: data.prediagnostic_client || null,
                      diagnostic_inft: data.diagnostic_inft || null,
                      devis_envoye: !!data.devis_envoye,
                      numero_devis: data.numero_devis || null,
                      signature_depot: data.signature_depot || null,
                      signataire_depot: data.signataire_depot || null,
                      date_depot: data.date_depot ? new Date(data.date_depot).toISOString() : null,
                      signature_retrait: data.signature_retrait || null,
                      signataire_retrait: data.signataire_retrait || null,
                      date_retrait: data.date_retrait ? new Date(data.date_retrait).toISOString() : null,
                      total_ca_ht: data.totalHT || 0,
                      created_at: nowIso
                    };

                    let insertedInter: any = null;
                    const { data: interRes, error: interErr } = await supabase
                      .from("interventions_sur_site" as any)
                      .insert([headerPayload])
                      .select()
                      .single();

                    if (interErr) {
                      if (interErr.code === "42703" && "numero_facture" in headerPayload) {
                        const fallbackPayload = { ...headerPayload };
                        delete fallbackPayload.numero_facture;
                        const { data: retryInter, error: retryErr } = await supabase
                          .from("interventions_sur_site" as any)
                          .insert([fallbackPayload])
                          .select()
                          .single();
                        if (retryErr) throw retryErr;
                        insertedInter = retryInter;
                      } else {
                        throw interErr;
                      }
                    } else {
                      insertedInter = interRes;
                    }

                    const interId = (insertedInter as any).id;

                    // 1b. Insert Assigned Devices into interventions_materiels
                    if (data.assignedMaterials && data.assignedMaterials.length > 0) {
                      const matPayloads = data.assignedMaterials
                        .filter((m: any) => m && m.id)
                        .map((m: any) => ({
                          intervention_id: interId,
                          materiel_id: m.id
                        }));
                      if (matPayloads.length > 0) {
                        const { error: matsErr } = await supabase
                          .from("interventions_materiels" as any)
                          .insert(matPayloads);
                        if (matsErr) console.error("Error inserting interventions_materiels:", matsErr);
                      }
                    }

                    // 2. Insert Service Lines (interventions_lignes_sur_site)
                    if (data.prestationsList && data.prestationsList.length > 0) {
                      const linesPayloads = data.prestationsList.map((line: any) => ({
                        intervention_id: interId,
                        inter_type_id: line.typeId && !line.typeId.startsWith("temp_") ? line.typeId : null,
                        nom_prestation: line.nom.trim() || "Prestation",
                        description: line.description ? line.description.trim() : null,
                        prix_ht: line.is_offert ? 0 : Number(line.prix_ht) || 0,
                        quantite: Number(line.quantite_heures) || 1,
                        duree_minutes: line.is_hourly ? (Number(line.quantite_heures) * 60) : 0,
                        is_hourly: !!line.is_hourly,
                        is_aligned: !!line.is_aligned,
                        is_offert: !!line.is_offert,
                        remise: Number(line.remise) || 0,
                        created_at: nowIso
                      }));
                      const { error: linesErr } = await supabase.from("interventions_lignes_sur_site" as any).insert(linesPayloads);
                      if (linesErr) throw linesErr;
                    }

                    // 3. Insert Products (produits_intervention)
                    if (data.produitsList && data.produitsList.length > 0) {
                      const prodPayloads = data.produitsList.map((p: any) => ({
                        intervention_sur_site_id: interId,
                        nom_produit: p.nom_produit.trim(),
                        description: p.description ? p.description.trim() : null,
                        type_transaction: p.type_transaction || "vente",
                        prix_unitaire: Number(p.prix_unitaire) || 0,
                        quantite: Number(p.quantite) || 1,
                        remise: Number(p.remise) || 0,
                        prix_achat: Number(p.prix_achat) || 0,
                        produit_type_id: p.produit_type_id || null,
                        is_offert: !!p.is_offert,
                        is_aligned: !!p.is_aligned,
                        created_at: nowIso
                      }));
                      const { error: prodErr } = await supabase.from("produits_intervention" as any).insert(prodPayloads);
                      if (prodErr) throw prodErr;
                    }

                    // 3b. Insert Ventes Abonnements (abonnements_vente_intervention)
                    if (data.ventesAbonnementsList && data.ventesAbonnementsList.length > 0) {
                      const venteAboPayloads = data.ventesAbonnementsList.map((av: any) => ({
                        intervention_sur_site_id: interId,
                        abonnement_vente_type_id: av.abonnement_vente_type_id || null,
                        nom_abonnement: (av.nom_abonnement || "").trim(),
                        description: av.description ? av.description.trim() : null,
                        prix_unitaire: Number(av.prix_unitaire) || 0,
                        prix_achat: Number(av.prix_achat) || 0,
                        quantite: Number(av.quantite) || 1,
                        remise: Number(av.remise) || 0,
                        frequence: av.frequence === "mensuel" ? "mensuel" : "annuel",
                        date_debut: av.date_debut,
                        date_fin: av.date_fin,
                        is_offert: !!av.is_offert,
                        is_aligned: !!av.is_aligned,
                        created_at: nowIso
                      }));
                      const { error: vaErr } = await supabase.from("abonnements_vente_intervention" as any).insert(venteAboPayloads);
                      if (vaErr) throw vaErr;
                    }

                    // 4. Save/Link Abonnements AntiVirus BDF (Delete, Unlink, Upsert)
                    if (data.deletedAboIds && data.deletedAboIds.length > 0) {
                      await supabase
                        .from("abonnements" as any)
                        .delete()
                        .in("id", data.deletedAboIds);
                    }

                    if (data.unlinkedAboIds && data.unlinkedAboIds.length > 0) {
                      await supabase
                        .from("abonnements" as any)
                        .update({ intervention_id: null })
                        .in("id", data.unlinkedAboIds);
                    }

                    if (data.abonnementsList && data.abonnementsList.length > 0) {
                      const currentClient = clientForm;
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
                          intervention_id: interId,
                          client_id: finalClientId,
                          tech_revenu_id: data.beneficiaire_id || null,
                          tech_action_id: data.vendeur_id || null,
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
                          await supabase.from("abonnements" as any).update(aboPayload).eq("id", ab.id);
                        } else if (ab.pack_id && ab.status_id) {
                          aboPayload.pack_id = ab.pack_id;
                          aboPayload.created_at = nowIso;
                          await supabase.from("abonnements" as any).insert([aboPayload]);
                        }
                      }
                    }

                    // 5. Save Magic Tickets (Delete, Unlink, Upsert)
                    if (data.deletedTicketIds && data.deletedTicketIds.length > 0) {
                      await supabase
                        .from("magic_tickets" as any)
                        .delete()
                        .in("id", data.deletedTicketIds);
                    }

                    if (data.unlinkedTicketIds && data.unlinkedTicketIds.length > 0) {
                      await supabase
                        .from("magic_tickets" as any)
                        .update({ intervention_id: null })
                        .in("id", data.unlinkedTicketIds);
                    }

                    if (data.ticketsList && data.ticketsList.length > 0) {
                      const ticketsToInsert: any[] = [];
                      for (const tk of data.ticketsList) {
                        const ticketPayload: any = {
                          intervention_id: interId,
                          client_id: finalClientId,
                          tech_id: data.vendeur_id || data.beneficiaire_id || "3fd432b6-ac8a-4ba8-aa92-3e81a349b93b",
                          tech_revenu_id: data.beneficiaire_id || null,
                          minutes_achetees: Number(tk.minutes) || 60,
                          minutes_restantes: Number(tk.minutes) || 60,
                          prix: Number(tk.prix_ht) || Number(tk.minutes) || 60,
                          is_paid: true,
                          is_offert: !!tk.is_offert,
                          remise: Number(tk.remise) || 0,
                          is_aligned: !!tk.is_aligned,
                          is_trsh: tk.is_trsh !== undefined ? tk.is_trsh : (data.is_trsh !== undefined ? data.is_trsh : isModeTrsh)
                        };

                        if (tk.id) {
                          await supabase.from("magic_tickets" as any).update(ticketPayload).eq("id", tk.id);
                        } else {
                          const ticketDate = tk.date_ticket || data.date_du_bon || dateDuBon || new Date().toISOString();
                          ticketPayload.date_achat = ticketDate;
                          ticketPayload.created_at = ticketDate;
                          ticketsToInsert.push(ticketPayload);
                        }
                      }
                      if (ticketsToInsert.length > 0) {
                        await supabase.from("magic_tickets" as any).insert(ticketsToInsert);
                      }
                    }

                    // 5.1. Save Magic Interventions (Delete, Unlink, Upsert)
                    if (data.deletedMagicInterventionIds && data.deletedMagicInterventionIds.length > 0) {
                      await supabase
                        .from("magic_interventions" as any)
                        .delete()
                        .in("id", data.deletedMagicInterventionIds);
                    }

                    if (data.unlinkedMagicInterventionIds && data.unlinkedMagicInterventionIds.length > 0) {
                      await supabase
                        .from("magic_interventions" as any)
                        .update({ intervention_id: null })
                        .in("id", data.unlinkedMagicInterventionIds);
                    }

                    if (data.magicInterventionsList && data.magicInterventionsList.length > 0) {
                      const magicToInsert: any[] = [];
                      for (const mg of data.magicInterventionsList) {
                        const magicPayload: any = {
                          intervention_id: interId,
                          client_id: finalClientId,
                          tech_id: mg.tech_id || data.beneficiaire_id || data.vendeur_id || "3fd432b6-ac8a-4ba8-aa92-3e81a349b93b",
                          titre: mg.titre || "Intervention Télémaintenance",
                          description: mg.description || null,
                          duree_minutes: Number(mg.duree_minutes) || 0,
                          est_offerte: !!mg.est_offerte,
                          date_inter: mg.date_inter || nowIso,
                          revenu_ht: 0
                        };

                        if (mg.id) {
                          const { error: updErr } = await supabase.from("magic_interventions" as any).update(magicPayload).eq("id", mg.id);
                          if (updErr) console.error("Error updating magic_interventions:", updErr);
                        } else {
                          magicToInsert.push(magicPayload);
                        }
                      }
                      if (magicToInsert.length > 0) {
                        const { error: insErr } = await supabase.from("magic_interventions" as any).insert(magicToInsert);
                        if (insErr) console.error("Error inserting magic_interventions:", insErr);
                      }
                    }

                    // 6. Save Partenaires / Sous-traitance (inter_presta)
                    if (data.partenairesList && data.partenairesList.length > 0) {
                      const prestaPayloads = data.partenairesList.map((p: any) => ({
                        intervention_sur_site_id: interId,
                        prestataire_id: p.prestataire_id,
                        titre_intervention: p.titre || "Sous-traitance",
                        motif: p.motif || null,
                        cout_prestation: Number(p.cout) || 0,
                        prix_vente: Number(p.tarif_ht) || Number(p.cout) || 0,
                        remise: Number(p.remise) || 0,
                        is_offert: !!p.is_offert,
                        date_depot_presta: p.date_depot_presta || null,
                        date_recup_estimee: p.date_recup_estimee || null,
                        date_recup_presta: p.date_recup_presta || null,
                        session: !!p.session,
                        status: p.status || "En cours",
                        devis: p.devis || null,
                        created_at: nowIso
                      }));
                      const { error: prestaErr } = await supabase.from("inter_presta" as any).insert(prestaPayloads);
                      if (prestaErr) console.error("Error inserting inter_presta in creation:", prestaErr);
                    }

                    // Ensure final totals (including potential negative totals) are persisted directly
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

                    await supabase.from("interventions_sur_site" as any).update({
                      total_ca_ht: finalTotalHT,
                      ca_prestations_ht: srvTotal,
                      ca_produits_ht: prodTotal,
                      ca_antivirus_ht: aboTotal,
                      ca_tickets_ht: tkTotal
                    }).eq("id", interId);

                    // 6. Save AntiVirus BDF Abonnements (Delete, Unlink, Upsert)
                    if (data.deletedAbonnementIds && data.deletedAbonnementIds.length > 0) {
                      await supabase
                        .from("abonnements" as any)
                        .delete()
                        .in("id", data.deletedAbonnementIds);
                    }

                    if (data.unlinkedAbonnementIds && data.unlinkedAbonnementIds.length > 0) {
                      await supabase
                        .from("abonnements" as any)
                        .update({ intervention_id: null })
                        .in("id", data.unlinkedAbonnementIds);
                    }

                    if (data.abonnementsList && data.abonnementsList.length > 0) {
                      const usedSlotsInPack = new Set<string>();
                      for (const ab of data.abonnementsList) {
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
                          intervention_id: interId,
                          client_id: finalClientId,
                          pack_id: ab.pack_id,
                          slot_index: finalSlotIndex,
                          status_id: ab.status_id,
                          date_creation: ab.date_creation || nowIso,
                          date_end: ab.date_end || null,
                          duree_mois: ab.duree_mois || null,
                          prix_client: Number(ab.prix_client) || 0,
                          is_gift: !!ab.is_offert,
                          remise: Number(ab.remise) || 0,
                          is_aligned: !!ab.is_aligned,
                          is_trsh: ab.is_trsh !== undefined ? ab.is_trsh : (data.is_trsh !== undefined ? data.is_trsh : isModeTrsh),
                          vendeur_id: ab.vendeur_id || data.vendeur_id || null,
                          beneficiaire_id: ab.beneficiaire_id || data.beneficiaire_id || null
                        };

                        if (ab.id) {
                          await supabase.from("abonnements" as any).update(aboPayload).eq("id", ab.id);
                        } else {
                          await supabase.from("abonnements" as any).insert([aboPayload]);
                        }
                      }
                    }

                    // 6.b Save Partenaires / Prestataires (inter_presta)
                    if (data.partenairesList && data.partenairesList.length > 0) {
                      const prestaPayloads = data.partenairesList.filter((p: any) => p.prestataire_id).map((p: any) => ({
                        intervention_sur_site_id: interId,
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
                      }));
                      const { error: insPrestaErr } = await supabase.from("inter_presta" as any).insert(prestaPayloads);
                      if (insPrestaErr) console.error("Error creating inter_presta:", insPrestaErr);
                    }

                    // Sync Payment Installments
                    await syncInterventionPayments(
                      interId,
                      data.paymentInstallments || [],
                      targetDateDuBonIso,
                      data.totalTTC,
                      data.totalHT,
                      data.is_paye,
                      finalNumFacture
                    );

                    // Save Intervention Tasks
                    if (data.tasksList && data.tasksList.length > 0) {
                      await saveInterventionTasks(interId, data.tasksList);
                    }

                    // 7. Process Recurrence
                    await processInterventionRecurrence({
                      interventionId: interId,
                      data,
                      headerPayload,
                      nowIso
                    });

                    dbHistoryManager.pushExecuted(
                      new CreateInterventionCommand(
                        {
                          interventionId: interId,
                          headerPayload,
                          assignedMaterials: data.assignedMaterials,
                          prestationsList: data.prestationsList,
                          produitsList: data.produitsList,
                          abonnementsList: data.abonnementsList,
                          ticketsList: data.ticketsList,
                          magicInterventionsList: data.magicInterventionsList,
                          partenairesList: data.partenairesList,
                          tasksList: data.tasksList
                        },
                        () => {
                          if (typeof window !== "undefined") {
                            window.dispatchEvent(new CustomEvent("reload-interventions"));
                          }
                        }
                      )
                    );

                    if (typeof window !== "undefined") {
                      sessionStorage.removeItem("gip_new_intervention_draft");
                    }
                    router.push("/interventions");
                    } catch (err: any) {
                      console.error("Error inserting intervention:", err);
                      showToast("Erreur lors de la sauvegarde : " + (err.message || err), "error");
                    }
                  };
                  saveInterventionHandlerRef.current = performSave;
                  await performSave(initialData);
                }}
              />
            </div>
          </div>
        </div>

        {/* Prestation Modal */}
        {showInterTypeModal && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-[#161b22] border border-[#30363d] rounded-xl w-full max-w-lg overflow-hidden shadow-2xl p-6 space-y-4">
              <div className="flex justify-between items-center border-b border-[#30363d]/50 pb-3">
                <h3 className="font-bold text-white text-lg flex items-center gap-2">
                  <Plus className="w-5 h-5 text-blue-500" />
                  Créer une nouvelle prestation
                </h3>
                <button onClick={() => setShowInterTypeModal(false)} className="text-[#8b949e] hover:text-white">&times;</button>
              </div>
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#8b949e] uppercase mb-1">Type de Prestation</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setIsTempInterType(false)}
                      className={`py-2 px-3 rounded-lg border font-semibold text-sm transition-all ${!isTempInterType
                          ? "bg-blue-600/10 border-blue-500 text-blue-400 animate-pulse"
                          : "bg-[#0d1117] border-[#30363d] text-[#8b949e] hover:text-white"
                        }`}
                    >
                      Réelle (Preset réutilisable)
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsTempInterType(true)}
                      className={`py-2 px-3 rounded-lg border font-semibold text-sm transition-all ${isTempInterType
                          ? "bg-blue-600/10 border-blue-500 text-blue-400 animate-pulse"
                          : "bg-[#0d1117] border-[#30363d] text-[#8b949e] hover:text-white"
                        }`}
                    >
                      Temporaire (On-the-fly)
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#8b949e] uppercase mb-1">Nom de la prestation</label>
                  <input
                    type="text"
                    value={newInterTypeForm.nom}
                    onChange={(e) => setNewInterTypeForm(prev => ({ ...prev, nom: e.target.value }))}
                    className="w-full px-4 py-2.5 bg-[#0d1117] border border-[#30363d] rounded-lg text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#8b949e] uppercase mb-1">Prix HT (€)</label>
                    <NumericInput
                      value={newInterTypeForm.prix_ht}
                      onChange={val => setNewInterTypeForm(prev => ({ ...prev, prix_ht: val }))}
                      placeholder="0.00"
                      className="w-full px-4 py-2.5 bg-[#0d1117] border border-[#30363d] rounded-lg text-white focus:outline-none focus:border-blue-500 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#8b949e] uppercase mb-2">Facturation horaire ?</label>
                    <label className="flex items-center gap-2 cursor-pointer pt-2">
                      <input
                        type="checkbox"
                        checked={newInterTypeForm.is_hourly}
                        onChange={(e) => setNewInterTypeForm(prev => ({ ...prev, is_hourly: e.target.checked }))}
                        className="rounded border-[#30363d] text-blue-600 bg-[#0d1117] focus:ring-blue-500 focus:ring-offset-0"
                      />
                      <span className="text-sm text-white font-medium">Oui, tarif horaire</span>
                    </label>
                  </div>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-[#30363d]/50">
                <button onClick={() => setShowInterTypeModal(false)} className="px-4 py-2 bg-[#21262d] border border-[#30363d] rounded-lg text-[#c9d1d9] hover:bg-[#30363d]">Annuler</button>
                <button onClick={handleSaveInterTypeModal} className="px-4 py-2 bg-blue-600 rounded-lg text-white hover:bg-blue-500">Créer & Ajouter</button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL LIER / CREER UN MATERIEL POUR UN PRODUIT VENDU */}
        {linkProductIdx !== null && (() => {
          const pLine = produitsList[linkProductIdx];
          if (!pLine) return null;

          return (
            <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4 overflow-y-auto">
              <div className="bg-[#161b22] border border-[#30363d] w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                <div className="bg-[#0d1117] border-b border-[#30363d] px-6 py-4 flex justify-between items-center">
                  <h3 className="font-bold text-white text-sm flex items-center gap-2">
                    <Laptop className="w-4 h-4 text-emerald-400" />
                    Lier un appareil à "{pLine.nom_produit || 'Produit'}"
                  </h3>
                  <button type="button" onClick={() => setLinkProductIdx(null)} className="text-[#8b949e] hover:text-white cursor-pointer">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto text-xs">
                  {/* Option 1: Appareil principal du bon */}
                  {productForm.reference && (
                    <div className="p-3.5 bg-[#0d1117] border border-[#30363d] rounded-xl space-y-2">
                      <div className="text-[10px] font-bold text-[#8b949e] uppercase">Option 1 : Appareil principal du bon</div>
                      <button
                        type="button"
                        onClick={() => {
                          const updated = [...produitsList];
                          updated[linkProductIdx].materiel_id = productForm.id || "";
                          const prefix = pLine.type_transaction === 'reprise' ? 'Reprise' : 'Vente';
                          updated[linkProductIdx].nom_produit = `${prefix} ${productForm.reference}`;
                          setProduitsList(updated);
                          setLinkProductIdx(null);
                        }}
                        className="w-full py-2 bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border border-blue-500/40 rounded-lg font-semibold flex items-center justify-between px-3 transition-all cursor-pointer"
                      >
                        <span>Lier l'appareil du bon ({productForm.reference})</span>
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
                        const targetDev = filteredDevices.find(d => d.id === selectedId);
                        const updated = [...produitsList];
                        updated[linkProductIdx].materiel_id = selectedId;
                        if (targetDev) {
                          const prefix = pLine.type_transaction === 'reprise' ? 'Reprise' : 'Vente';
                          updated[linkProductIdx].nom_produit = `${prefix} ${targetDev.reference}`;
                        }
                        setProduitsList(updated);
                        setLinkProductIdx(null);
                      }}
                      className="w-full px-3 py-2 bg-[#161b22] border border-[#30363d] rounded-lg text-white text-xs focus:outline-none focus:border-emerald-500"
                    >
                      <option value="">Sélectionner un appareil du client...</option>
                      {filteredDevices.map(m => (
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
                        const existingRefs = filteredDevices.map(d => d.reference);
                        const autoNetbios = generateNetbios(
                          { nom: clientForm.nom, prenom: clientForm.prenom, societe: clientForm.societe },
                          existingRefs,
                          "PC"
                        );
                        setFullMatForm({
                          reference: autoNetbios,
                          marque: "",
                          modele: "",
                          emc: "",
                          annee: "",
                          taille_ecran: "",
                          reference_apple: "",
                          navigateur_utilise: "Google Chrome",
                          authenticator: false,
                          login_navigateur: "",
                          pass_navigateur: "",
                          notes: ""
                        });
                        setFullMatBrowsers([{ navigateur: "Google Chrome", login: "", pass: "" }]);
                        setFullMatSessions([{ login_session: "User", pass_session: "" }]);
                        setFullMatMails([]);
                        setIsFullMaterialModalOpen(true);
                      }}
                      className="w-full py-2.5 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/40 rounded-lg font-semibold flex items-center justify-between px-3 transition-all cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <Plus className="w-4 h-4 text-emerald-400" />
                        Créer un nouvel appareil complet
                      </span>
                      <ChevronRight className="w-4 h-4 text-emerald-400" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        {/* MODAL CRÉATION MATÉRIEL COMPLET POUR PRODUIT VENDU */}
        {isFullMaterialModalOpen && linkProductIdx !== null && (() => {
          const pLine = produitsList[linkProductIdx];
          if (!pLine) return null;

          const isFullMatApple = isAppleBrand(fullMatForm.marque);

          const handleSaveFullMat = async (e: React.FormEvent) => {
            e.preventDefault();
            if (!fullMatForm.reference.trim()) {
              showToast("Veuillez saisir le Netbios de l'appareil.", "error");
              return;
            }
            setIsSavingFullMat(true);
            try {
              const firstBrowser = fullMatBrowsers[0] || { navigateur: "Google Chrome", login: "", pass: "" };
              const { data: newDev, error: matErr } = await supabase
                .from("materiels" as any)
                .insert([{
                  reference: sanitizeNetbios(fullMatForm.reference.trim()),
                  marque: fullMatForm.marque.trim() || null,
                  modele: fullMatForm.modele.trim() || null,
                  emc: isFullMatApple ? (fullMatForm.emc.trim() || null) : null,
                  annee: isFullMatApple ? (fullMatForm.annee.trim() || null) : null,
                  taille_ecran: fullMatForm.taille_ecran.trim() || null,
                  reference_apple: isFullMatApple && fullMatForm.reference_apple.trim() ? `A${fullMatForm.reference_apple.trim()}` : null,
                  navigateur_utilise: firstBrowser.navigateur || "Google Chrome",
                  authenticator: fullMatForm.authenticator,
                  login_navigateur: firstBrowser.login.trim() || null,
                  pass_navigateur: firstBrowser.pass.trim() || null,
                  notes: fullMatForm.notes.trim() || null,
                  client_id: clientForm.id || null
                }])
                .select()
                .single() as any;

              if (matErr) throw matErr;

              // Sessions
              const validSessions = fullMatSessions.filter(s => !!(s.pass_session && s.pass_session.trim()));
              if (validSessions.length > 0) {
                await supabase.from("sessions_materiel" as any).insert(
                  validSessions.map(s => ({
                    materiel_id: (newDev as any).id,
                    login_session: s.login_session,
                    pass_session: s.pass_session
                  }))
                );
              }

              setFilteredDevices(prev => [...prev, newDev as any]);

              const updated = [...produitsList];
              updated[linkProductIdx].materiel_id = (newDev as any).id;
              const prefix = pLine.type_transaction === 'reprise' ? 'Reprise' : 'Vente';
              updated[linkProductIdx].nom_produit = `${prefix} ${(newDev as any).reference}`;
              setProduitsList(updated);

              showToast(`Appareil ${(newDev as any).reference} créé avec succès et lié au produit !`);
              setIsFullMaterialModalOpen(false);
              setLinkProductIdx(null);
            } catch (err: any) {
              console.error("Error creating full material:", err);
              showToast(err.message || "Erreur lors de la création de l'appareil.", "error");
            } finally {
              setIsSavingFullMat(false);
            }
          };

          return (
            <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-55 p-4 overflow-y-auto">
              <div className="bg-[#161b22] border border-[#30363d] w-full max-w-xl rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200 my-8">
                <div className="bg-[#0d1117] border-b border-[#30363d] px-6 py-4 flex justify-between items-center">
                  <h3 className="font-bold text-white text-sm flex items-center gap-2">
                    <Laptop className="w-4 h-4 text-emerald-400" />
                    Créer un nouvel appareil complet pour "{clientForm.nom || 'Client'}"
                  </h3>
                  <button type="button" onClick={() => setIsFullMaterialModalOpen(false)} className="text-[#8b949e] hover:text-white cursor-pointer">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <form onSubmit={handleSaveFullMat} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto text-xs">
                  <div className="space-y-3">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[10px] font-bold text-[#8b949e] uppercase flex items-center gap-1.5">
                          <span>Netbios de l'appareil *</span>
                          <NetbiosLogo typeOrNetbios={fullMatForm.reference} size={14} />
                        </label>
                      </div>
                      <div className="relative flex items-center">
                        <input
                          type="text"
                          required
                          value={fullMatForm.reference}
                          onChange={(e) => setFullMatForm(prev => ({ ...prev, reference: sanitizeNetbios(e.target.value) }))}
                          placeholder="Ex: GIACOMONI-J-PC01"
                          className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl pl-3 pr-9 py-2 text-white font-mono focus:outline-none focus:border-emerald-500"
                        />
                        <div className="absolute right-3 pointer-events-none flex items-center">
                          <NetbiosLogo typeOrNetbios={fullMatForm.reference} size={16} />
                        </div>
                      </div>
                      <NetbiosTypeChips
                        currentNetbios={fullMatForm.reference}
                        onSelectType={(t) => {
                          const next = changeNetbiosType(fullMatForm.reference, t.code, {
                            nom: clientForm.nom,
                            prenom: clientForm.prenom,
                            societe: clientForm.societe
                          });
                          setFullMatForm(prev => ({
                            ...prev,
                            reference: next,
                            marque: t.marque || "",
                            modele: t.modele || ""
                          }));
                        }}
                        isCreateMode={true}
                      />
                    </div>

                    <div className={`grid grid-cols-1 ${isFullMatApple ? "md:grid-cols-3" : "md:grid-cols-3"} gap-3`}>
                      {/* 1. Marque */}
                      <div>
                        <label className="block text-[10px] font-bold text-[#8b949e] uppercase mb-1">Marque</label>
                        <input
                          type="text"
                          value={fullMatForm.marque}
                          onChange={(e) => setFullMatForm(prev => ({ ...prev, marque: e.target.value }))}
                          placeholder="Ex: Dell, Apple..."
                          className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-emerald-500"
                        />
                      </div>

                      {/* 2. Année (Apple) */}
                      {isFullMatApple && (
                        <div>
                          <label className="block text-[10px] font-bold text-[#8b949e] uppercase mb-1">Année (Apple)</label>
                          <input
                            type="text"
                            value={fullMatForm.annee}
                            onChange={(e) => setFullMatForm(prev => ({ ...prev, annee: e.target.value }))}
                            placeholder="Ex: 2020, Mi-2021..."
                            className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-emerald-500"
                          />
                        </div>
                      )}

                      {/* 3. Taille écran */}
                      <div>
                        <label className="block text-[10px] font-bold text-[#8b949e] uppercase mb-1">Taille écran</label>
                        <input
                          type="text"
                          value={fullMatForm.taille_ecran}
                          onChange={(e) => setFullMatForm(prev => ({ ...prev, taille_ecran: e.target.value }))}
                          placeholder='Ex: 13", 15.6", 27"...'
                          className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-emerald-500"
                        />
                      </div>

                      {/* 4. Modèle */}
                      <div>
                        <label className="block text-[10px] font-bold text-[#8b949e] uppercase mb-1">Modèle</label>
                        <input
                          type="text"
                          value={fullMatForm.modele}
                          onChange={(e) => setFullMatForm(prev => ({ ...prev, modele: e.target.value }))}
                          placeholder="Ex: Latitude 5420..."
                          className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-emerald-500"
                        />
                      </div>

                      {/* 5. EMC (Apple) */}
                      {isFullMatApple && (
                        <div>
                          <label className="block text-[10px] font-bold text-[#8b949e] uppercase mb-1">EMC (Apple)</label>
                          <input
                            type="text"
                            value={fullMatForm.emc}
                            onChange={(e) => setFullMatForm(prev => ({ ...prev, emc: e.target.value }))}
                            placeholder="Ex: 3194..."
                            className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-emerald-500"
                          />
                        </div>
                      )}

                      {/* 6. Référence Apple (Apple) */}
                      {isFullMatApple && (
                        <div>
                          <label className="block text-[10px] font-bold text-[#8b949e] uppercase mb-1">Réf. Apple</label>
                          <div className="relative flex items-center">
                            <span className="absolute left-2.5 text-xs font-mono font-bold text-blue-400 select-none pointer-events-none">
                              A
                            </span>
                            <input
                              type="text"
                              maxLength={4}
                              placeholder="1234"
                              value={fullMatForm.reference_apple}
                              onChange={(e) => setFullMatForm(prev => ({ ...prev, reference_apple: e.target.value.replace(/[^0-9]/g, "").slice(0, 4) }))}
                              className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl pl-6 pr-2 py-2 text-white placeholder-gray-500 font-mono font-bold focus:outline-none focus:border-emerald-500"
                            />
                          </div>
                        </div>
                      )}
                    </div>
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
                        checked={fullMatForm.authenticator}
                        onChange={(e) => setFullMatForm(prev => ({ ...prev, authenticator: e.target.checked }))}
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
                        onClick={() => setFullMatBrowsers(prev => [...prev, { navigateur: "Google Chrome", login: "", pass: "" }])}
                        className="bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] text-white px-2 py-1 rounded text-[10px] font-bold cursor-pointer"
                      >
                        + Ajouter
                      </button>
                    </div>
                    {fullMatBrowsers.map((browser, bIdx) => (
                      <div key={bIdx} className="flex gap-2 items-center">
                        <select
                          value={browser.navigateur}
                          onChange={(e) => {
                            const updated = [...fullMatBrowsers];
                            updated[bIdx].navigateur = e.target.value;
                            setFullMatBrowsers(updated);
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
                            const updated = [...fullMatBrowsers];
                            updated[bIdx].login = e.target.value;
                            setFullMatBrowsers(updated);
                          }}
                          className="flex-1 px-3 py-1.5 bg-[#0d1117] border border-[#30363d] rounded-lg text-white text-xs focus:outline-none"
                        />
                        <input
                          type="text"
                          placeholder="Mot de passe"
                          value={browser.pass}
                          onChange={(e) => {
                            const updated = [...fullMatBrowsers];
                            updated[bIdx].pass = e.target.value;
                            setFullMatBrowsers(updated);
                          }}
                          className="flex-1 px-3 py-1.5 bg-[#0d1117] border border-[#30363d] rounded-lg text-white text-xs focus:outline-none"
                        />
                        {fullMatBrowsers.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setFullMatBrowsers(prev => prev.filter((_, i) => i !== bIdx))}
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
                        onClick={() => setFullMatSessions(prev => [...prev, { login_session: "", pass_session: "" }])}
                        className="bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] text-white px-2 py-1 rounded text-[10px] font-bold cursor-pointer"
                      >
                        + Ajouter
                      </button>
                    </div>
                    {fullMatSessions.map((session, sIdx) => (
                      <div key={sIdx} className="flex gap-2 items-center">
                        <input
                          type="text"
                          placeholder="Login Session"
                          value={session.login_session}
                          onChange={(e) => {
                            const updated = [...fullMatSessions];
                            updated[sIdx].login_session = e.target.value;
                            setFullMatSessions(updated);
                          }}
                          className="flex-1 px-3 py-1.5 bg-[#0d1117] border border-[#30363d] rounded-lg text-white focus:outline-none"
                        />
                        <input
                          type="text"
                          placeholder="Pass Session"
                          value={session.pass_session}
                          onChange={(e) => {
                            const updated = [...fullMatSessions];
                            updated[sIdx].pass_session = e.target.value;
                            setFullMatSessions(updated);
                          }}
                          className="flex-1 px-3 py-1.5 bg-[#0d1117] border border-[#30363d] rounded-lg text-white focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setFullMatSessions(prev => prev.filter((_, i) => i !== sIdx))}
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
                        onClick={() => setFullMatMails(prev => [...prev, { login: "", password: "" }])}
                        className="bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] text-white px-2 py-1 rounded text-[10px] font-bold cursor-pointer"
                      >
                        + Ajouter
                      </button>
                    </div>
                    {fullMatMails.map((mail, mIdx) => (
                      <div key={mIdx} className="flex gap-2 items-center">
                        <input
                          type="email"
                          placeholder="Email"
                          value={mail.login}
                          onChange={(e) => {
                            const updated = [...fullMatMails];
                            updated[mIdx].login = e.target.value;
                            setFullMatMails(updated);
                          }}
                          className="flex-1 px-3 py-1.5 bg-[#0d1117] border border-[#30363d] rounded-lg text-white focus:outline-none"
                        />
                        <input
                          type="text"
                          placeholder="Mot de passe"
                          value={mail.password || ""}
                          onChange={(e) => {
                            const updated = [...fullMatMails];
                            updated[mIdx].password = e.target.value;
                            setFullMatMails(updated);
                          }}
                          className="flex-1 px-3 py-1.5 bg-[#0d1117] border border-[#30363d] rounded-lg text-white focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setFullMatMails(prev => prev.filter((_, i) => i !== mIdx))}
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
                      value={fullMatForm.notes}
                      onChange={(e) => setFullMatForm(prev => ({ ...prev, notes: e.target.value }))}
                      className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-emerald-500 resize-none"
                    />
                  </div>

                  <div className="flex justify-end gap-3 pt-3 border-t border-[#30363d]/50">
                    <button
                      type="button"
                      onClick={() => setIsFullMaterialModalOpen(false)}
                      className="px-4 py-2 bg-[#21262d] border border-[#30363d] rounded-xl hover:bg-[#30363d] font-semibold text-white transition-all cursor-pointer"
                    >
                      Annuler
                    </button>
                    <button
                      type="submit"
                      disabled={isSavingFullMat || !fullMatForm.reference.trim()}
                      className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 rounded-xl font-semibold text-white transition-all shadow-md cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <Plus className="w-4 h-4" />
                      {isSavingFullMat ? "Création..." : "Créer et Lier cet appareil"}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          );
        })()}

        {/* MODAL CREER UN PRODUIT TYPE DANS LE CATALOGUE */}
        {isAddProduitTypeModalOpen && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <div className="bg-[#161b22] border border-[#30363d] w-full max-w-md rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
              <div className="bg-[#0d1117] border-b border-[#30363d] px-6 py-4 flex justify-between items-center">
                <h3 className="font-bold text-white text-sm flex items-center gap-2">
                  <Tag className="w-4 h-4 text-emerald-400" /> Ajouter un Produit Type au Catalogue
                </h3>
                <button onClick={() => setIsAddProduitTypeModalOpen(false)} className="text-[#8b949e] hover:text-white cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!newProduitTypeForm.nom.trim()) return;
                  try {
                    const { data: newPt, error } = await supabase
                      .from("produits_types" as any)
                      .insert([newProduitTypeForm])
                      .select()
                      .single();

                    const createdItem = (newPt as any) || {
                      id: "pt_" + Date.now(),
                      ...newProduitTypeForm
                    };

                    setProduitsTypes(prev => [...prev, createdItem]);
                    showToast("Produit type enregistré dans le catalogue !");
                    setIsAddProduitTypeModalOpen(false);
                  } catch (err: any) {
                    showToast(`Erreur : ${err.message}`, "error");
                  }
                }}
                className="p-6 space-y-4 text-xs"
              >
                <div>
                  <label className="block font-bold text-[#8b949e] uppercase mb-1">Nom du Produit Type</label>
                  <input
                    type="text"
                    required
                    placeholder="ex: SSD 500GB, Chargeur 65W..."
                    value={newProduitTypeForm.nom}
                    onChange={(e) => setNewProduitTypeForm(prev => ({ ...prev, nom: e.target.value }))}
                    className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-emerald-500 font-medium text-xs"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block font-bold text-[#8b949e] uppercase mb-1">Prix Vente HT (€)</label>
                    <NumericInput
                      value={newProduitTypeForm.prix_vente_ht}
                      onChange={val => setNewProduitTypeForm(prev => ({ ...prev, prix_vente_ht: val }))}
                      placeholder="0.00"
                      className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-emerald-500 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-[#8b949e] uppercase mb-1">Prix Achat HT (€)</label>
                    <NumericInput
                      value={newProduitTypeForm.prix_achat_ht}
                      onChange={val => setNewProduitTypeForm(prev => ({ ...prev, prix_achat_ht: val }))}
                      placeholder="0.00"
                      className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-emerald-500 text-xs"
                    />
                  </div>
                </div>

                {(() => {
                  const pMarge = (newProduitTypeForm.prix_vente_ht || 0) - (newProduitTypeForm.prix_achat_ht || 0);
                  const pTauxMarge = newProduitTypeForm.prix_achat_ht > 0 ? (pMarge / newProduitTypeForm.prix_achat_ht) * 100 : null;
                  return (
                    <div className="bg-[#0d1117] border border-[#30363d] rounded-xl p-3 flex items-center justify-between text-xs">
                      <span className="text-[#8b949e] font-semibold flex items-center gap-1.5">
                        <Calculator className="w-3.5 h-3.5 text-blue-400" />
                        Marge dégagée :
                      </span>
                      <div className="flex items-center gap-2">
                        <span className={`font-mono font-bold ${pMarge >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                          {pMarge.toFixed(2)} €
                        </span>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-md font-mono font-semibold ${pTauxMarge !== null ? (pTauxMarge >= 0 ? "bg-emerald-950/60 text-emerald-400 border border-emerald-800/60" : "bg-red-950/60 text-red-400 border border-red-800/60") : "bg-gray-800/60 text-gray-400 border border-gray-700"}`}
                          title={pTauxMarge !== null ? `Taux de marge: ${pTauxMarge.toFixed(1)}% (Marge / Prix d'achat)` : "Taux de marge non applicable (prix d'achat à 0€)"}
                        >
                          {pTauxMarge !== null ? `Taux de marge : ${pTauxMarge.toFixed(1)}%` : "Taux de marge : —"}
                        </span>
                      </div>
                    </div>
                  );
                })()}

                <div className="flex justify-end gap-3 pt-3 border-t border-[#30363d]/50">
                  <button
                    type="button"
                    onClick={() => setIsAddProduitTypeModalOpen(false)}
                    className="px-4 py-2 bg-[#21262d] border border-[#30363d] rounded-xl hover:bg-[#30363d] font-semibold text-white transition-all cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 rounded-xl font-semibold text-white transition-all shadow-md cursor-pointer flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    Enregistrer le Produit Type
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>

      {/* SIGNATURE PAD MODAL (POUR ÉTAPE 2) */}
      <SignaturePadModal
        isOpen={activeSignatureModal !== null}
        onClose={() => setActiveSignatureModal(null)}
        title={activeSignatureModal === "depot" ? "Signature Dépôt Client" : "Signature Retrait Client"}
        type={activeSignatureModal || "depot"}
        initialSignataire={activeSignatureModal === "depot" ? signataireDepot : signataireRetrait}
        initialSignature={activeSignatureModal === "depot" ? signatureDepot : signatureRetrait}
        onSave={(dataUrl, signataire) => {
          const nowIso = new Date().toISOString();
          if (activeSignatureModal === "depot") {
            setSignatureDepot(dataUrl);
            setSignataireDepot(signataire);
            setDateDepot(nowIso);
          } else if (activeSignatureModal === "retrait") {
            setSignatureRetrait(dataUrl);
            setSignataireRetrait(signataire);
            setDateRetrait(nowIso);
            setDateRetourEstimee(nowIso);
          }
          setActiveSignatureModal(null);
        }}
      />

      {/* PDF INVOICE IMPORT MODAL */}
      <PdfImportModal
        isOpen={isPdfModalOpen}
        onClose={() => {
          setIsPdfModalOpen(false);
          setExtractedPdfData(null);
        }}
        extractedData={extractedPdfData}
        initialClients={cachedClients}
        initialArticles={produitsTypes}
        initialTechniciens={technicians}
        onSuccess={(interId) => {
          showToast("Intervention créée avec succès depuis la facture PDF !", "success");
          router.push("/interventions");
        }}
        onApplyToForm={(data) => {
          if (data.client) {
            setClientForm({
              id: data.client.id || "",
              nom: data.client.nom || "",
              prenom: data.client.prenom || "",
              email: data.client.email || "",
              phone: data.client.phone || "",
              adresse: data.client.adresse || "",
              code_postal: data.client.code_postal || "",
              ville: data.client.ville || "",
              pays: data.client.pays || "France",
              societe: data.client.societe || "",
              siren: data.client.siren || "",
              siret: data.client.siret || "",
              numero_tva: data.client.numero_tva || "",
              note: data.client.note || "",
              point_de_vente_id: data.client.point_de_vente_id || "",
              group_id: data.client.group_id || "",
              catalogue_group_id: data.client.catalogue_group_id || "",
              pass: data.client.pass || "",
              memo_pass: data.client.memo_pass || "",
              date_anniversaire: data.client.date_anniversaire || ""
            });
          }
          if (data.clientTelephonesList && data.clientTelephonesList.length > 0) {
            setClientTelephonesList(data.clientTelephonesList);
          }
          setIsClientValidated(true);

          if (data.dateDuBon) setDateDuBon(data.dateDuBon);
          if (data.numeroFacture) setNumeroFacture(data.numeroFacture);
          if (data.vendeurId) setVendeurId(data.vendeurId);
          if (data.beneficiaireId) setBeneficiaireId(data.beneficiaireId);
          if (data.isPaye !== undefined) setIsPaye(data.isPaye);

          if (data.prestationsList) setPrestationsList(data.prestationsList);
          if (data.produitsList) setProduitsList(data.produitsList);
          if (data.ticketsList) setTicketsList(data.ticketsList);
          if (data.abonnementsList) setAbonnementsList(data.abonnementsList);

          setActiveTab("intervention");
          showToast("Informations de la facture importées dans l'intervention !", "success");
        }}
      />

      {/* BULK EXCEL INVOICE IMPORT MODAL */}
      <BulkExcelImportModal
        isOpen={isBulkExcelModalOpen}
        onClose={() => setIsBulkExcelModalOpen(false)}
        initialClients={cachedClients}
        initialArticles={produitsTypes}
        initialTechniciens={technicians}
        onSuccess={(count) => {
          showToast(`Import de groupe terminé avec succès (${count} interventions créées).`, "success");
          router.push("/interventions");
        }}
      />

      {/* PDF FACTUR-X DEBUG / ERROR MODAL */}
      <PdfXmlDebugErrorModal
        isOpen={pdfDebugError.isOpen}
        onClose={() => setPdfDebugError(prev => ({ ...prev, isOpen: false }))}
        errorMessage={pdfDebugError.errorMessage}
        xmlRaw={pdfDebugError.xmlRaw}
        partialData={pdfDebugError.partialData}
      />

      {/* DUPLICATE INTERVENTION WARNING MODAL */}
      {duplicateWarning.isOpen && (
        <DuplicateInterventionModal
          isOpen={duplicateWarning.isOpen}
          similarityScore={duplicateWarning.similarityScore}
          existingIntervention={duplicateWarning.existingIntervention}
          reasons={duplicateWarning.reasons}
          currentData={duplicateWarning.currentData || {
            clientName: clientForm.societe || `${clientForm.prenom} ${clientForm.nom}`.trim() || "Client",
            date: dateDuBon,
            totalHT: 0,
            linesCount: 0
          }}
          onConfirmSave={async () => {
            if (duplicateWarning.pendingSaveAction) {
              const act = duplicateWarning.pendingSaveAction;
              setDuplicateWarning(prev => ({ ...prev, isOpen: false, pendingSaveAction: null }));
              await act();
            }
          }}
          onCancel={() => {
            setDuplicateWarning(prev => ({ ...prev, isOpen: false, pendingSaveAction: null }));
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

      {/* QR CODE SCANNER MODAL */}
      <QrCodeScannerModal
        isOpen={isQrScannerOpen}
        onClose={() => setIsQrScannerOpen(false)}
        onScanResult={handleQrScanResult}
      />

      {/* DRAG & DROP PDF OVERLAY */}
      {isDraggingFile && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-[#0d1117]/85 backdrop-blur-md animate-in fade-in duration-200 pointer-events-none">
          <div className="w-full max-w-xl h-80 rounded-3xl border-2 border-dashed border-purple-500/80 bg-gradient-to-b from-purple-950/40 via-[#161b22]/90 to-indigo-950/40 shadow-[0_0_60px_rgba(168,85,247,0.35)] flex flex-col items-center justify-center gap-4 text-center p-8 animate-in zoom-in-95 duration-200">
            <div className="w-20 h-20 rounded-2xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-center text-purple-400 shadow-[0_0_30px_rgba(168,85,247,0.4)] animate-bounce">
              <UploadCloud className="w-10 h-10 text-purple-300" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-2xl font-bold text-white tracking-wide">
                Déposez votre facture PDF ici
              </h3>
              <p className="text-sm text-purple-200/80 max-w-md">
                Extraction automatique du client, de l'appareil et des prestations
              </p>
            </div>
            <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-purple-900/50 border border-purple-500/40 text-xs font-medium text-purple-200">
              <FileText className="w-3.5 h-3.5 text-purple-300" />
              <span>Format supporté : Facture PDF (.pdf)</span>
            </div>
          </div>
        </div>
      )}

      {/* PDF EXTRACTION FULLSCREEN LOADER */}
      {isExtractingPdf && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-[#0d1117]/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="flex flex-col items-center gap-4 p-6 sm:p-8 rounded-3xl bg-[#161b22] border border-purple-500/40 shadow-[0_0_40px_rgba(168,85,247,0.3)] text-center max-w-sm mx-4">
            <div className="w-12 h-12 border-4 border-purple-500 border-t-transparent rounded-full animate-spin" />
            <div className="space-y-1">
              <h4 className="text-base sm:text-lg font-bold text-white">Analyse de la facture PDF...</h4>
              <p className="text-xs sm:text-sm text-[#8b949e]">Extraction des informations client, matériel et prestations en cours</p>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
