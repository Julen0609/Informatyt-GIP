"use client";

import React, { useState, useEffect, useRef } from "react";
import { supabase } from "@/lib/supabase";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { 
  ChevronUp, ChevronDown, RotateCcw, Eye, EyeOff, 
  BarChart3, Users, User, Laptop, Briefcase, DollarSign, Calendar, 
  TrendingUp, RefreshCw, ChevronLeft, ChevronRight, Receipt, TrendingDown,
  PieChart, Target, Wrench, ShieldCheck, Ticket, Package, Percent, Save, X, Clock,
  ArrowUpRight, Flame, ShoppingCart, CreditCard, Euro, Palette, ArrowLeftRight, Check, GripVertical, Settings2
} from "lucide-react";
import { getGranularityForRange, generateDateBuckets, Granularity } from "@/lib/stats/granularity";
import { getParisNow, getParisDateString, getParisDatePresets, isDateInParisRange } from "@/lib/dateUtils";
import UnifiedFilterToolbar, { CustomSelect } from "@/components/UnifiedFilterToolbar";
import StatsDashboardSkeleton from "@/components/StatsDashboardSkeleton";
import AnimatedCounter from "@/components/AnimatedCounter";
import ScrollRevealChart from "@/components/ScrollRevealChart";

export const WIDGET_COLOR_PRESETS = [
  { label: 'Bleu Ciel', value: '#0284c7' },
  { label: 'Bleu Royal', value: '#2563eb' },
  { label: 'Indigo', value: '#4f46e5' },
  { label: 'Violet', value: '#7c3aed' },
  { label: 'Rose / Fushia', value: '#db2777' },
  { label: 'Émeraude', value: '#059669' },
  { label: 'Sarcelle (Teal)', value: '#0d9488' },
  { label: 'Cyan', value: '#0891b2' },
  { label: 'Ambre / Orange', value: '#d97706' },
  { label: 'Rouge', value: '#dc2626' },
  { label: 'Ardoise', value: '#475569' },
  { label: 'Anthracite', value: '#334155' }
];

export const DEFAULT_WIDGET_COLORS: Record<string, string> = {
  ca: '#10b981',
  charges: '#f43f5e',
  marge: '#10b981',
  interventions: '#f97316',
  pending: '#f59e0b',
  clients: '#3b82f6',
  panier_moyen: '#0ea5e9',
  objectifs: '#f59e0b',
  ltv: '#f59e0b',
  moy_journaliere: '#6366f1',
  chart_ca: '#10b981',
  chart_marge: '#10b981',
  chart_prod: '#6366f1',
  chart_services: '#a855f7',
  chart_groups: '#3b82f6',
  chart_marge_growth: '#10b981'
};

export const DEFAULT_STAT_ORDER = [
  'ca', 'charges', 'marge', 'interventions', 'pending', 'clients',
  'panier_moyen', 'objectifs', 'moy_journaliere'
];

export const DEFAULT_TOP_CHART_ORDER = [
  'chart_ca', 'chart_marge'
];

export const DEFAULT_BOTTOM_CHART_ORDER = [
  'chart_prod', 'chart_services', 'chart_groups', 'chart_marge_growth'
];

export const MONTHS_LIST = [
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
export const YEARS_LIST = [
  currentYearNum - 2,
  currentYearNum - 1,
  currentYearNum,
  currentYearNum + 1,
  currentYearNum + 2
];

interface ClientGroup {
  id: string;
  nom: string;
  couleur: string;
}

interface GroupDistributionItem {
  id: string;
  name: string;
  color: string;
  count: number;
  percentage: number;
}

interface Client {
  id: string;
  nom: string | null;
  prenom: string | null;
  group_id: string | null;
  created_at: string | null;
}

interface InterventionSurSite {
  id: string;
  prix?: number;
  total_ca_ht?: number;
  total_charges_ht?: number;
  created_at: string;
  date_du_bon: string | null;
  inter_type_id?: string | null;
  materiel_id: string | null;
  is_trsh?: boolean | null;
  materiels?: {
    client_id: string | null;
  } | null;
}

const getInterPrice = (i: InterventionSurSite) => Number(i.total_ca_ht) || Number(i.prix) || 0;

interface Technicien {
  id: string;
  nom: string;
  prenom: string;
  email?: string;
  role?: string | null;
  avatar_url?: string | null;
}

interface TechColorInfo {
  id: string;
  name: string;
  color: string;
  trshColor: string;
  badge: string;
}

const getTechColorInfo = (techId?: string | null, techniciansList: Technicien[] = []): TechColorInfo => {
  if (!techId || techId === "unassigned" || techId === "none") {
    return {
      id: "unassigned",
      name: "Non assigné",
      color: "#64748b",      // slate-500
      trshColor: "#334155",  // slate-700 (darker variation)
      badge: "bg-gray-800/40 text-gray-400 border-gray-700"
    };
  }

  const tech = techniciansList.find(t => t.id === techId);
  const name = tech?.prenom || tech?.nom || "Inconnu";
  const lower = name.toLowerCase();

  if (lower.includes("christophe") || lower.includes("chris")) {
    return {
      id: techId,
      name,
      color: "#3b82f6",      // blue-500
      trshColor: "#1d4ed8",  // blue-700 (darker variation)
      badge: "bg-blue-950/70 text-blue-300 border-blue-800/90"
    };
  } else if (lower.includes("diego")) {
    return {
      id: techId,
      name,
      color: "#f59e0b",      // amber-500
      trshColor: "#b45309",  // amber-700 (darker variation)
      badge: "bg-amber-950/70 text-amber-300 border-amber-800/90"
    };
  } else if (lower.includes("julen")) {
    return {
      id: techId,
      name,
      color: "#10b981",      // emerald-500
      trshColor: "#047857",  // emerald-700 (darker variation)
      badge: "bg-emerald-950/70 text-emerald-300 border-emerald-800/90"
    };
  } else if (lower.includes("damien")) {
    return {
      id: techId,
      name,
      color: "#a855f7",      // purple-500
      trshColor: "#7e22ce",  // purple-700 (darker variation)
      badge: "bg-purple-950/70 text-purple-300 border-purple-800/90"
    };
  }

  return {
    id: techId,
    name,
    color: "#0ea5e9",      // sky-500
    trshColor: "#0369a1",  // sky-700 (darker variation)
    badge: "bg-sky-950/70 text-sky-300 border-sky-800/90"
  };
};

const isChristopheTech = (name?: string, tech?: Technicien | null) => {
  const n = (name || tech?.prenom || tech?.nom || "").toLowerCase();
  return n.includes("christophe") || n.includes("chris");
};

interface TechBreakdownItem {
  techId: string;
  name: string;
  color: string;
  trshColor: string;
  total: number;
  pending?: number;
  normal: number;
  trsh: number;
}

export function countBusinessDays(startDate: string | Date, endDate: string | Date): number {
  const start = new Date(startDate);
  const end = new Date(endDate);
  if (isNaN(start.getTime()) || isNaN(end.getTime()) || end < start) return 1;
  let count = 0;
  const cur = new Date(start);
  while (cur <= end) {
    const day = cur.getDay();
    if (day !== 0 && day !== 6) {
      count++;
    }
    cur.setDate(cur.getDate() + 1);
  }
  return Math.max(1, count);
}

interface PartitionedChartBucket {
  label: string;
  startIso: string;
  endIso: string;
  total: number;
  pendingTotal?: number;
  potentialTotal?: number;
  normalTotal: number;
  trshTotal: number;
  isToday?: boolean;
  isSelected?: boolean;
  techs: TechBreakdownItem[];
}

interface ServiceCategoryBreakdown {
  label: string;
  startIso: string;
  endIso: string;
  total: number;
  prestation: number;
  remise: number;
  antivirus: number;
  venteAbonnement: number;
  ticket: number;
  produit: number;
  prestataire: number;
  isToday?: boolean;
}

const DEFAULT_GROUP_COLORS = [
  "#3b82f6", "#8b5cf6", "#ec4899", "#f59e0b", "#10b981", 
  "#06b6d4", "#6366f1", "#f97316", "#14b8a6", "#a855f7"
];

function isDateInBucket(dateStr: string, bucketDate: string, granularity: Granularity): boolean {
  if (!dateStr || !bucketDate) return false;
  if (granularity === 'day') return dateStr === bucketDate;
  if (granularity === 'month') return dateStr.slice(0, 7) === bucketDate.slice(0, 7);
  if (granularity === 'year') return dateStr.slice(0, 4) === bucketDate.slice(0, 4);
  if (granularity === 'quarter') {
    const y1 = dateStr.slice(0, 4);
    const y2 = bucketDate.slice(0, 4);
    if (y1 !== y2) return false;
    const m1 = parseInt(dateStr.slice(5, 7), 10) - 1;
    const m2 = parseInt(bucketDate.slice(5, 7), 10) - 1;
    return Math.floor(m1 / 3) === Math.floor(m2 / 3);
  }
  if (granularity === 'week') {
    const bDate = new Date(bucketDate);
    const endOfWeek = new Date(bDate);
    endOfWeek.setDate(bDate.getDate() + 6);
    const endStr = getParisDateString(endOfWeek);
    return dateStr >= bucketDate && dateStr <= endStr;
  }
  return dateStr === bucketDate;
}

export default function StatsPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [groups, setGroups] = useState<ClientGroup[]>([]);
  const [technicians, setTechnicians] = useState<Technicien[]>([]);
  const [groupDistribution, setGroupDistribution] = useState<GroupDistributionItem[]>([]);
  const [hoveredGroupIndex, setHoveredGroupIndex] = useState<number | null>(null);
  const [selectedTab, setSelectedTab] = useState<"global" | "group">("global");
  const [selectedGroupId, setSelectedGroupId] = useState<string>("none");
  const [selectedTechId, setSelectedTechId] = useState<string>("christophe");
  const [trshFilterMode, setTrshFilterMode] = useState<"standard" | "trsh" | "both">("standard");
  // Statut de paiement : toujours toutes les interventions (payées et non payées) par défaut
  const [paymentFilterMode] = useState<"all" | "paid" | "unpaid">("all");
  // Base temporelle des métriques : 'paiement' (par défaut) ou 'intervention'
  const [dateBasisMode, setDateBasisMode] = useState<"intervention" | "paiement">("paiement");

  // Raw fetched data
  const [clients, setClients] = useState<Client[]>([]);
  const [interventions, setInterventions] = useState<InterventionSurSite[]>([]);
  const [materials, setMaterials] = useState<any[]>([]);

  // Date Filters (Unified Europe/Paris timezone) - Default: "Ce mois"
  const [activeDatePreset, setActiveDatePreset] = useState<"today" | "this-week" | "this-month" | "last-month" | "this-quarter" | "this-year" | null>("this-month");
  const [selectedMonth, setSelectedMonth] = useState<string>(() => {
    const { month } = getParisNow();
    return String(month);
  });
  const [selectedYear, setSelectedYear] = useState<number>(() => {
    const { year } = getParisNow();
    return year;
  });
  const [dateFrom, setDateFrom] = useState(() => {
    const { year, month } = getParisNow();
    return `${year}-${String(month + 1).padStart(2, "0")}-01`;
  });
  const [dateTo, setDateTo] = useState(() => {
    const { year, month } = getParisNow();
    const lastDay = new Date(year, month + 1, 0);
    return getParisDateString(lastDay);
  });
  const [granularity, setGranularity] = useState<Granularity>("day");
  const [prodGranularity, setProdGranularity] = useState<Granularity>("month");

  const cachedSettingsRef = useRef<boolean>(false);
  const cachedTargetsRef = useRef<Record<string, { standardCA: number; standardMarge: number; trshCA: number; trshMarge: number }> | null>(null);
  const cachedGroupsRef = useRef<ClientGroup[] | null>(null);
  const cachedTechsRef = useRef<Technicien[] | null>(null);
  const cachedClientsRef = useRef<any[] | null>(null);
  const prevDateRangeRef = useRef<string>("");
  const lastLoadedParamsRef = useRef<string>("");

  // Computed indicators
  const [kpis, setKpis] = useState({
    totalMateriels: 0,
    caProduit: 0,
    caPending: 0,
    caTotalWithPending: 0,
    caNormal: 0,
    caTrsh: 0,
    caProduitsVente: 0,
    caPrestations: 0,
    caAntivirus: 0,
    caVenteAbonnements: 0,
    caTickets: 0,
    caPrestataires: 0,
    caRemises: 0,
    totalCharges: 0,
    chargesNormal: 0,
    chargesTrsh: 0,
    chargesMateriel: 0,
    chargesPrestations: 0,
    totalMarge: 0,
    margePending: 0,
    totalMargeWithPending: 0,
    panierMoyen: 0,
    nbInterventions: 0,
    nbInterventionsPending: 0,
    nbInterventionsTotal: 0,
    nbInterventionsDelta: 0,
    nbClients: 0,
    nbClientsDelta: 0,
    nbClientsConcernes: 0,
    nouveauxMaterielsDelta: 0,
    moy30j: 0
  });

  // Chart structures
  const [caGrowthChart, setCaGrowthChart] = useState<{ label: string; produit: number }[]>([]);
  const [clientGrowthChart, setClientGrowthChart] = useState<{ label: string; count: number; newClients?: number }[]>([]);
  const [margeGrowthChart, setMargeGrowthChart] = useState<{ label: string; marge: number; delta?: number }[]>([]);
  const [productionChart, setProductionChart] = useState<PartitionedChartBucket[]>([]);
  const [caBeneficiaireChart, setCaBeneficiaireChart] = useState<PartitionedChartBucket[]>([]);
  const [servicesChart, setServicesChart] = useState<ServiceCategoryBreakdown[]>([]);
  const [margeTechChart, setMargeTechChart] = useState<PartitionedChartBucket[]>([]);
  const [interventionsChart, setInterventionsChart] = useState<{ label: string; count: number }[]>([]);
  const [chargesChart, setChargesChart] = useState<{ label: string; charges: number; marge: number; total: number }[]>([]);

  // View modes (bars vs pie/camembert) for services and margin charts - Default "pie" (camembert)
  const [servicesViewMode, setServicesViewMode] = useState<"bars" | "pie">("pie");
  const [margeViewMode, setMargeViewMode] = useState<"bars" | "pie">("pie");
  const [hoveredServicesPieIndex, setHoveredServicesPieIndex] = useState<number | null>(null);
  const [hoveredMargePieIndex, setHoveredMargePieIndex] = useState<number | null>(null);

  // Widget colors & customization states (Analytyt-style direct inline customization)
  const [widgetColors, setWidgetColors] = useState<Record<string, string>>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('gip_stats_widget_colors');
        if (saved) return { ...DEFAULT_WIDGET_COLORS, ...JSON.parse(saved) };
      } catch (e) {}
    }
    return DEFAULT_WIDGET_COLORS;
  });
  const [activeColorPicker, setActiveColorPicker] = useState<string | null>(null);

  // Stat cards order & drag states
  const [statWidgets, setStatWidgets] = useState<string[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('gip_stats_stat_order');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) {
            const mapped = parsed.map((k: string) => k === 'ltv' ? 'objectifs' : k);
            const merged = [...mapped];
            DEFAULT_STAT_ORDER.forEach(k => {
              if (!merged.includes(k)) merged.push(k);
            });
            return merged;
          }
        }
      } catch (e) {}
    }
    return DEFAULT_STAT_ORDER;
  });
  const [draggedStatKey, setDraggedStatKey] = useState<string | null>(null);
  const [dragOverStatKey, setDragOverStatKey] = useState<string | null>(null);

  // Top & Bottom charts order & drag states
  const [topChartWidgets, setTopChartWidgets] = useState<string[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('gip_stats_top_chart_order');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length === 2) return parsed;
        }
      } catch (e) {}
    }
    return DEFAULT_TOP_CHART_ORDER;
  });

  const [bottomChartWidgets, setBottomChartWidgets] = useState<string[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('gip_stats_bottom_chart_order');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length === 4) return parsed;
        }
      } catch (e) {}
    }
    return DEFAULT_BOTTOM_CHART_ORDER;
  });

  const [draggedChartKey, setDraggedChartKey] = useState<string | null>(null);
  const [dragOverChartKey, setDragOverChartKey] = useState<string | null>(null);

  useEffect(() => {
    const handleClickOutside = () => {
      setActiveColorPicker(null);
    };
    window.addEventListener('click', handleClickOutside);
    return () => window.removeEventListener('click', handleClickOutside);
  }, []);

  // Targets State per technician (Standard CA/Marge & TRSH CA/Marge + Day/Month Period Mode)
  const [techTargets, setTechTargets] = useState<Record<string, {
    standardCA: number;
    standardMarge: number;
    trshCA: number;
    trshMarge: number;
    periodMode?: "day" | "month";
  }>>({});
  const [targetPeriodMode, setTargetPeriodMode] = useState<"day" | "month">("day");
  const [tempPeriodMode, setTempPeriodMode] = useState<"day" | "month">("day");

  const [isEditingTarget, setIsEditingTarget] = useState(false);
  const [tempTechTargets, setTempTechTargets] = useState<Record<string, {
    standardCA: string;
    standardMarge: string;
    trshCA: string;
    trshMarge: string;
  }>>({});
  const [savingTarget, setSavingTarget] = useState(false);
  const targetDropdownRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutsideTarget(event: MouseEvent) {
      if (targetDropdownRef.current && !targetDropdownRef.current.contains(event.target as Node)) {
        setIsEditingTarget(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutsideTarget);
    return () => document.removeEventListener("mousedown", handleClickOutsideTarget);
  }, []);

  const getInterventionsUrl = (customParams?: {
    payment?: "paid" | "unpaid" | "all";
    tab?: "interventions" | "paiements";
    techId?: string;
    isVendeur?: boolean;
    groupId?: string;
    dateFromOverride?: string;
    dateToOverride?: string;
  }) => {
    const params = new URLSearchParams();
    const from = customParams?.dateFromOverride || dateFrom;
    const to = customParams?.dateToOverride || dateTo;
    if (from) params.set("from", from);
    if (to) params.set("to", to);

    // Payment filter
    const activePayment = customParams?.payment !== undefined ? customParams.payment : paymentFilterMode;
    if (activePayment && activePayment !== "all") {
      params.set("payment", activePayment);
    }

    // Tab
    if (customParams?.tab) {
      params.set("tab", customParams.tab);
    }

    // Technician filter
    const techId = customParams?.techId || (selectedTechId !== "all" ? (
      selectedTechId === "christophe"
        ? (technicians.find(t => (t.prenom || t.nom || "").toLowerCase().includes("christophe"))?.id || "")
        : selectedTechId
    ) : "");

    if (techId) {
      if (customParams?.isVendeur) {
        params.set("vendeurId", techId);
      } else {
        params.set("beneficiaireId", techId);
      }
    }

    // TRSH mode
    if (trshFilterMode === "trsh") params.set("trsh", "trsh");
    else if (trshFilterMode === "standard") params.set("trsh", "standard");

    // Group
    const grp = customParams?.groupId || (selectedTab === "group" && selectedGroupId !== "none" ? selectedGroupId : "");
    if (grp) {
      params.set("groupId", grp);
    }

    // Default to completed interventions when navigating from stats
    params.set("status", "completed");

    return `/interventions?${params.toString()}`;
  };

  const renderVoirPlus = (href: string, title = "Voir les interventions", compact = false) => (
    <Link
      href={href}
      className={`inline-flex items-center gap-1 text-[10px] font-medium text-[#8b949e] hover:text-white bg-[#0d1117]/80 hover:bg-[#21262d] ${compact ? "p-1" : "px-2 py-0.5"} rounded-md border border-[#30363d]/60 hover:border-emerald-500/40 transition-all cursor-pointer shadow-xs group shrink-0`}
      title={title}
      onClick={(e) => e.stopPropagation()}
    >
      {!compact && <span>Voir plus</span>}
      <ArrowUpRight className="w-3 h-3 text-[#8b949e] group-hover:text-emerald-400 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
    </Link>
  );

  const loadData = async (forceReloadStatic: boolean = false, overrideGranularity?: Granularity) => {
    const activeGranularity = overrideGranularity || granularity;
    setLoading(true);
    try {
      let loadedTargets: Record<string, { standardCA: number; standardMarge: number; trshCA: number; trshMarge: number }> = cachedTargetsRef.current || {};
      let fetchedGroups: ClientGroup[] = cachedGroupsRef.current || [];
      let fetchedTechs: Technicien[] = cachedTechsRef.current || [];
      let allClientsRaw: any[] = cachedClientsRef.current || [];

      if (forceReloadStatic || !cachedSettingsRef.current || !cachedGroupsRef.current || !cachedTechsRef.current || !cachedClientsRef.current) {
        // 0. Fetch Targets from DB (app_settings key "dashboard_targets" or legacy fallback)
        try {
          const { data: settingRow } = await supabase
            .from("app_settings" as any)
            .select("value")
            .eq("key", "dashboard_targets")
            .maybeSingle();

          const settingVal = (settingRow as any)?.value;
          if (settingVal && typeof settingVal === "object") {
            if (settingVal.periodMode === "month" || settingVal.periodMode === "day") {
              setTargetPeriodMode(settingVal.periodMode);
              setTempPeriodMode(settingVal.periodMode);
            }
            if (settingVal.techs && typeof settingVal.techs === "object") {
              loadedTargets = settingVal.techs;
            } else {
              const cCA = Number(settingVal.chrisCA) || 500;
              const cMarge = Number(settingVal.chrisMarge) || 410;
              loadedTargets["_legacy_chris"] = { standardCA: cCA, standardMarge: cMarge, trshCA: 0, trshMarge: 0 };
            }
          } else if (typeof window !== "undefined") {
            const cached = localStorage.getItem("gip_stats_targets");
            if (cached) {
              try {
                const parsed = JSON.parse(cached);
                if (parsed.periodMode === "month" || parsed.periodMode === "day") {
                  setTargetPeriodMode(parsed.periodMode);
                  setTempPeriodMode(parsed.periodMode);
                }
                if (parsed.techs && typeof parsed.techs === "object") {
                  loadedTargets = parsed.techs;
                } else if (parsed.chrisCA) {
                  loadedTargets["_legacy_chris"] = {
                    standardCA: Number(parsed.chrisCA) || 500,
                    standardMarge: Number(parsed.chrisMarge) || 410,
                    trshCA: 0,
                    trshMarge: 0
                  };
                }
              } catch (e) {}
            }
          }
        } catch (err) {
          console.warn("Could not load targets config:", err);
        }

        // Fetch Widget layout & colors config from DB (Analytyt-style)
        try {
          const { data: settingsRows } = await supabase
            .from("app_settings" as any)
            .select("key, value")
            .in("key", ["stats_widget_colors", "stats_stat_order", "stats_top_chart_order", "stats_bottom_chart_order"]);

          if (settingsRows && settingsRows.length > 0) {
            settingsRows.forEach((row: any) => {
              if (row.key === "stats_widget_colors" && row.value) {
                setWidgetColors(prev => ({ ...prev, ...row.value }));
                if (typeof window !== "undefined") {
                  localStorage.setItem("gip_stats_widget_colors", JSON.stringify(row.value));
                }
              }
              if (row.key === "stats_stat_order" && Array.isArray(row.value)) {
                const merged = [...row.value];
                DEFAULT_STAT_ORDER.forEach(k => {
                  if (!merged.includes(k)) merged.push(k);
                });
                setStatWidgets(merged);
                if (typeof window !== "undefined") {
                  localStorage.setItem("gip_stats_stat_order", JSON.stringify(merged));
                }
              }
              if (row.key === "stats_top_chart_order" && Array.isArray(row.value)) {
                setTopChartWidgets(row.value);
                if (typeof window !== "undefined") {
                  localStorage.setItem("gip_stats_top_chart_order", JSON.stringify(row.value));
                }
              }
              if (row.key === "stats_bottom_chart_order" && Array.isArray(row.value)) {
                setBottomChartWidgets(row.value);
                if (typeof window !== "undefined") {
                  localStorage.setItem("gip_stats_bottom_chart_order", JSON.stringify(row.value));
                }
              }
            });
          }
        } catch (e) {
          console.warn("Could not load widget settings:", e);
        }

        // 1-3. Fetch Client Groups, Technicians, and Active Clients concurrently
        const [
          { data: grps },
          { data: techsData },
          { data: clientsRes }
        ] = await Promise.all([
          supabase
            .from("client_groups" as any)
            .select("*")
            .order("nom", { ascending: true }),
          supabase
            .from("techniciens" as any)
            .select("id, nom, prenom, email, role, avatar_url")
            .order("created_at", { ascending: true }),
          supabase
            .from("clients" as any)
            .select("id, group_id, created_at")
            .range(0, 99999)
        ]);

        fetchedGroups = (grps as any) || [];
        fetchedTechs = (techsData as any) || [];
        allClientsRaw = (clientsRes as any[]) || [];

        cachedSettingsRef.current = true;
        cachedTargetsRef.current = loadedTargets;
        cachedGroupsRef.current = fetchedGroups;
        cachedTechsRef.current = fetchedTechs;
        cachedClientsRef.current = allClientsRaw;

        setGroups(fetchedGroups);
        setTechnicians(fetchedTechs);
      }

      const chrisTech = fetchedTechs.find(t => (t.prenom || t.nom || "").toLowerCase().includes("christophe")) || fetchedTechs[0];

      if (chrisTech) {
        if (loadedTargets["_legacy_chris"]) {
          if (!loadedTargets[chrisTech.id]) {
            loadedTargets[chrisTech.id] = loadedTargets["_legacy_chris"];
          }
          delete loadedTargets["_legacy_chris"];
        }
        if (!loadedTargets[chrisTech.id]) {
          loadedTargets[chrisTech.id] = { standardCA: 500, standardMarge: 410, trshCA: 0, trshMarge: 0 };
        }
      }
      setTechTargets(loadedTargets);
      
      const activeClients = (allClientsRaw as any[]) || [];
      const totalActiveClients = activeClients.length;

      // Group counting
      const groupCountMap: Record<string, number> = {};
      let sansGroupeCount = 0;

      activeClients.forEach((c) => {
        if (!c.group_id) {
          sansGroupeCount++;
        } else {
          groupCountMap[c.group_id] = (groupCountMap[c.group_id] || 0) + 1;
        }
      });

      const distList: GroupDistributionItem[] = [];

      // Add custom groups
      fetchedGroups.forEach((g, idx) => {
        const count = groupCountMap[g.id] || 0;
        const color = g.couleur || DEFAULT_GROUP_COLORS[idx % DEFAULT_GROUP_COLORS.length];
        distList.push({
          id: g.id,
          name: g.nom || "Groupe",
          color: color,
          count: count,
          percentage: totalActiveClients > 0 ? (count / totalActiveClients) * 100 : 0
        });
      });

      // Always include "Sans groupe"
      distList.push({
        id: "none",
        name: "Sans groupe",
        color: "#64748b", // elegant slate
        count: sansGroupeCount,
        percentage: totalActiveClients > 0 ? (sansGroupeCount / totalActiveClients) * 100 : 0
      });

      // Sort with highest count first
      distList.sort((a, b) => b.count - a.count);
      setGroupDistribution(distList);

      // Default selectedGroupId to the first group that has clients (or 'none') only if group tab is active
      if (selectedTab === "group" && (!selectedGroupId || selectedGroupId === "none" || !distList.some(d => d.id === selectedGroupId && d.count > 0))) {
        const firstActive = distList.find(d => d.count > 0);
        if (firstActive) {
          setSelectedGroupId(firstActive.id);
        }
      }
      const targetGroupId = selectedTab === "group" ? (selectedGroupId || "none") : null;



      // Find Target Technician (selectedTechId: "all" or specific tech id or default "christophe")
      const activeTech = selectedTechId === "all"
        ? null
        : (selectedTechId === "christophe" 
            ? (fetchedTechs.find(t => (t.prenom || t.nom || "").toLowerCase().includes("christophe")) || fetchedTechs[0])
            : (fetchedTechs.find(t => t.id === selectedTechId) || fetchedTechs[0]));
      const targetTechId = activeTech?.id || null;

      // Determine TRSH mode filter (standard = false, trsh = true, both = null)
      const targetIsTrsh = trshFilterMode === "trsh" ? true : trshFilterMode === "standard" ? false : null;

      // Determine annual-minimum window for "Analyse de la Production" (at least 1 full year or multi-year span)
      const curYear = new Date().getFullYear();
      const yFrom = parseInt((dateFrom || "").slice(0, 4), 10) || curYear;
      const yTo = parseInt((dateTo || "").slice(0, 4), 10) || curYear;
      const minYear = Math.min(yFrom, yTo);
      const maxYear = Math.max(yFrom, yTo);

      // Lock to full year (Jan 1 to Dec 31) of minYear..maxYear
      const prodDateFrom = `${minYear}-01-01`;
      const prodDateTo = `${maxYear}-12-31`;

      // Minimum granularity is 'month' (never 'day' or 'week')
      const rawProdGran = getGranularityForRange(new Date(prodDateFrom), new Date(prodDateTo), false);
      const calculatedProdGran: Granularity = (rawProdGran === "day" || rawProdGran === "week") ? "month" : rawProdGran;
      setProdGranularity(calculatedProdGran);

      // 6. Call enhanced RPC get_unified_analytics_stats in parallel:
      // - rpcProdData: dimension = "vendeur" (partitionné par VENDEURS), mais filtré strictement sur le BENEFICIAIRE choisi, sur la fenêtre annuelle/pluriannuelle minimale
      // - rpcBenData: dimension = "beneficiaire", filtré strictement sur le BENEFICIAIRE choisi, sur la fenêtre sélectionnée
      const [
        { data: rpcProdData, error: rpcProdErr },
        { data: rpcBenData, error: rpcBenErr }
      ] = await Promise.all([
        supabase.rpc("get_unified_analytics_stats" as any, {
          p_from: prodDateFrom,
          p_to: prodDateTo,
          p_granularity: calculatedProdGran,
          p_dimension: "vendeur",
          p_group_ids: targetGroupId && targetGroupId !== "none" ? [targetGroupId] : null,
          p_vendeur_tech_ids: null,
          p_beneficiaire_tech_ids: targetTechId ? [targetTechId] : null,
          p_is_trsh: targetIsTrsh,
          p_only_interventions: true,
          p_payment_status: paymentFilterMode,
          p_date_basis: dateBasisMode,
          p_sources: null
        }),
        supabase.rpc("get_unified_analytics_stats" as any, {
          p_from: dateFrom,
          p_to: dateTo,
          p_granularity: activeGranularity,
          p_dimension: "beneficiaire",
          p_client_ids: null,
          p_group_ids: targetGroupId && targetGroupId !== "none" ? [targetGroupId] : null,
          p_vendeur_tech_ids: null,
          p_beneficiaire_tech_ids: targetTechId ? [targetTechId] : null,
          p_is_trsh: targetIsTrsh,
          p_only_interventions: true,
          p_payment_status: paymentFilterMode,
          p_date_basis: dateBasisMode,
          p_sources: null
        })
      ]);

      if (rpcProdErr) {
        console.error("RPC get_unified_analytics_stats (Prod) error:", rpcProdErr.message || rpcProdErr, {
          code: (rpcProdErr as any).code,
          details: (rpcProdErr as any).details,
          hint: (rpcProdErr as any).hint
        });
      }
      if (rpcBenErr) {
        console.error("RPC get_unified_analytics_stats (Ben) error:", rpcBenErr.message || rpcBenErr, {
          code: (rpcBenErr as any).code,
          details: (rpcBenErr as any).details,
          hint: (rpcBenErr as any).hint
        });
      }

      if (rpcProdData && rpcProdData.buckets && rpcBenData && rpcBenData.buckets) {
        // 7. Compute Client Growth & Scoped Totals
        const scopedClients = activeClients.filter(c => {
          if (selectedTab === "group") {
            if (!selectedGroupId || selectedGroupId === "none") return !c.group_id;
            return c.group_id === selectedGroupId;
          }
          return true;
        });

        const initialClientCount = scopedClients.filter(c => {
          if (!c.created_at) return true;
          return getParisDateString(c.created_at) < dateFrom;
        }).length;

        const newClientsInPeriod = scopedClients.filter(c => {
          if (!c.created_at) return false;
          return isDateInParisRange(c.created_at, dateFrom, dateTo);
        }).length;

        const benKpis = rpcBenData.kpis || rpcProdData.kpis || {};
        const totalVentes = Number(benKpis.total_ventes ?? benKpis.totalVentes) || 0;
        const totalVentesPending = Number(benKpis.total_ventes_pending ?? benKpis.totalVentesPending ?? benKpis.ca_pending ?? benKpis.caPending) || 0;
        const caNormal = Number(benKpis.ca_normal ?? benKpis.caNormal) || 0;
        const caTrsh = Number(benKpis.ca_trsh ?? benKpis.caTrsh) || 0;
        const caProduitsVente = Number(benKpis.ca_produits_vente ?? benKpis.caProduitsVente) || 0;
        const rawPrest = Number(benKpis.ca_prestations ?? benKpis.caPrestations) || 0;
        const grossPrest = Number(benKpis.ca_prestations_gross ?? benKpis.caPrestationsGross) || rawPrest;
        const remiseVal = Number(benKpis.ca_remises ?? benKpis.caRemises) || 0;
        const totalCharges = Number(benKpis.total_charges ?? benKpis.totalCharges) || 0;
        const chargesNormal = Number(benKpis.charges_normal ?? benKpis.chargesNormal) || 0;
        const chargesTrsh = Number(benKpis.charges_trsh ?? benKpis.chargesTrsh) || 0;
        const chargesMateriel = Number(benKpis.charges_materiel ?? benKpis.chargesMateriel) || 0;
        const chargesPrestations = Number(benKpis.charges_prestations ?? benKpis.chargesPrestations) || 0;
        const totalMarge = Number(benKpis.marge_globale ?? benKpis.margeGlobale) || 0;
        const margePending = Number(benKpis.marge_pending ?? benKpis.margePending) || 0;
        const nbInterventions = Number(benKpis.nb_interventions ?? benKpis.nbInterventions) || 0;
        const nbInterventionsPending = Number(benKpis.nb_interventions_pending ?? benKpis.nbInterventionsPending) || 0;
        const nbTotalInterventions = nbInterventions + nbInterventionsPending;
        const caTotalWithPending = totalVentes + totalVentesPending;
        const totalMargeWithPending = totalMarge + margePending;
        const panierMoyen = nbInterventions > 0
          ? (totalVentes / nbInterventions)
          : (Number(benKpis.panier_moyen ?? benKpis.panierMoyen) || 0);

        const caAntivirus = Number(benKpis.ca_antivirus ?? benKpis.caAntivirus) || 0;
        const caVenteAbonnements = Number(benKpis.ca_vente_abonnements ?? benKpis.caVenteAbonnements) || 0;
        const caTickets = Number(benKpis.ca_tickets ?? benKpis.caTickets) || 0;
        const caPrestataires = Number(benKpis.ca_prestataires ?? benKpis.caPrestataires) || 0;

        // Distinct clients with interventions in period (STA023)
        let interDistinctQuery = supabase
          .from("interventions_sur_site" as any)
          .select("client_id")
          .gte(dateBasisMode === "intervention" ? "date_effective" : "date_du_bon", dateFrom)
          .lte(dateBasisMode === "intervention" ? "date_effective" : "date_du_bon", dateTo);

        if (targetTechId) {
          interDistinctQuery = interDistinctQuery.eq("beneficiaire_id", targetTechId);
        }
        if (targetIsTrsh !== null) {
          interDistinctQuery = interDistinctQuery.eq("is_trsh", targetIsTrsh);
        }

        const { data: intersInPeriod } = await interDistinctQuery;
        const distinctClientsSet = new Set(
          (intersInPeriod || [])
            .map((i: any) => i.client_id)
            .filter((cid: any) => {
              if (!cid) return false;
              if (selectedTab === "group" && targetGroupId) {
                const matchedClient = activeClients.find(c => c.id === cid);
                if (targetGroupId === "none") return !matchedClient?.group_id;
                return matchedClient?.group_id === targetGroupId;
              }
              return true;
            })
        );
        const nbClientsConcernes = distinctClientsSet.size;

        setKpis(prev => ({
          ...prev,
          caProduit: totalVentes,
          caPending: totalVentesPending,
          caTotalWithPending,
          caNormal,
          caTrsh,
          caProduitsVente,
          caPrestations: grossPrest,
          caAntivirus,
          caVenteAbonnements,
          caTickets,
          caPrestataires,
          caRemises: remiseVal,
          totalCharges,
          chargesNormal,
          chargesTrsh,
          chargesMateriel,
          chargesPrestations,
          totalMarge,
          margePending,
          totalMargeWithPending,
          nbInterventions,
          nbInterventionsPending,
          nbInterventionsTotal: nbTotalInterventions,
          nbInterventionsDelta: nbInterventions,
          nbClients: scopedClients.length,
          nbClientsDelta: newClientsInPeriod,
          nbClientsConcernes,
          panierMoyen
        }));

        const prodBuckets = rpcProdData.buckets || [];
        const benBuckets = rpcBenData.buckets || [];

        const MN = ["Jan", "Fév", "Mar", "Avr", "Mai", "Jui", "Juil", "Août", "Sep", "Oct", "Nov", "Déc"];
        const formatBucketLabel = (isoDate: string, gran: Granularity): string => {
          const d = new Date(isoDate);
          if (gran === 'day') return `${d.getDate()} ${MN[d.getMonth()]}`;
          if (gran === 'week') return `Sém ${d.getDate()}/${d.getMonth() + 1}`;
          if (gran === 'month') return `${MN[d.getMonth()]} ${d.getFullYear()}`;
          if (gran === 'quarter') return `Q${Math.floor(d.getMonth() / 3) + 1} ${d.getFullYear()}`;
          return `${d.getFullYear()}`;
        };

        const todayStr = getParisNow().dateString;

        const getTechOrder = (tId: string) => {
          if (tId === "unassigned" || tId === "none") return 9999;
          const idx = fetchedTechs.findIndex(t => t.id === tId);
          return idx !== -1 ? idx : 999;
        };

        const builtProdChart: PartitionedChartBucket[] = [];
        const builtCaBenChart: PartitionedChartBucket[] = [];
        const builtServicesChart: ServiceCategoryBreakdown[] = [];
        const builtMargeTechChart: PartitionedChartBucket[] = [];
        const builtChargesChart: { label: string; charges: number; marge: number; total: number }[] = [];
        const builtCaGrowthChart: { label: string; produit: number }[] = [];
        const builtClientGrowthChart: { label: string; count: number; newClients?: number }[] = [];
        const builtMargeGrowthChart: { label: string; marge: number; delta?: number }[] = [];
        let runningCumulativeCA = 0;
        let runningCumulativeMarge = 0;
        let runningClientCount = initialClientCount;

        const getBucketEndIso = (isoDate: string, gran: Granularity): string => {
          const d = new Date(isoDate);
          if (gran === 'month') {
            const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0);
            return getParisDateString(lastDay);
          }
          if (gran === 'quarter') {
            const q = Math.floor(d.getMonth() / 3);
            const lastDay = new Date(d.getFullYear(), (q + 1) * 3, 0);
            return getParisDateString(lastDay);
          }
          if (gran === 'year') {
            return `${d.getFullYear()}-12-31`;
          }
          return isoDate;
        };

        const isBucketActive = (bStart: string, bEnd: string, currentFrom: string, currentTo: string) => {
          if (!currentFrom || !currentTo) return false;
          if (currentFrom >= bStart && currentFrom <= bEnd) return true;
          if (currentTo >= bStart && currentTo <= bEnd) return true;
          if (bStart >= currentFrom && bEnd <= currentTo) return true;
          return false;
        };

        // 1. Build Production Chart from prodBuckets (annual/multi-year window, month/quarter/year granularity)
        prodBuckets.forEach((pb: any) => {
          const startIso = pb.date;
          const endIso = getBucketEndIso(pb.date, calculatedProdGran);
          const label = formatBucketLabel(pb.date, calculatedProdGran);

          const isToday = Boolean(todayStr && (
            startIso === todayStr ||
            (todayStr >= startIso && todayStr <= endIso)
          ));

          const isSelected = isBucketActive(startIso, endIso, dateFrom, dateTo);

          const pbTbObj = pb.tech_breakdown || pb.techBreakdown || pb.breakdown || {};
          const salesTechs: TechBreakdownItem[] = Object.keys(pbTbObj).map(techName => {
            const matchingTech = fetchedTechs.find(t => 
              (t.prenom && techName.toLowerCase().includes(t.prenom.toLowerCase())) || 
              (t.nom && techName.toLowerCase().includes(t.nom.toLowerCase()))
            );
            const colorInfo = getTechColorInfo(matchingTech?.id || "unassigned", fetchedTechs);
            const techData = pbTbObj[techName];
            let total = 0;
            let normal = 0;
            let trsh = 0;

            if (techData && typeof techData === 'object') {
              normal = Number(techData.normal) || 0;
              trsh = Number(techData.trsh) || 0;
              total = Number(techData.total) || (normal + trsh);
            } else {
              total = Number(techData) || 0;
              normal = total;
            }

            return {
              techId: matchingTech?.id || techName,
              name: colorInfo.name !== "Non assigné" ? colorInfo.name : techName,
              color: trshFilterMode === "trsh" ? colorInfo.trshColor : colorInfo.color,
              trshColor: colorInfo.trshColor,
              total,
              pending: 0,
              normal,
              trsh
            };
          }).filter(t => t.total !== 0).sort((a, b) => getTechOrder(a.techId) - getTechOrder(b.techId));

          const bucketFullProd = salesTechs.reduce((acc, t) => acc + t.total, 0);

          builtProdChart.push({
            label,
            startIso,
            endIso,
            total: bucketFullProd,
            pendingTotal: 0,
            potentialTotal: bucketFullProd,
            normalTotal: salesTechs.reduce((acc, t) => acc + t.normal, 0),
            trshTotal: salesTechs.reduce((acc, t) => acc + t.trsh, 0),
            isToday,
            isSelected,
            techs: salesTechs
          });
        });

        // 2. Build Other Charts from benBuckets (scoped to user dateFrom..dateTo and granularity)
        benBuckets.forEach((bb: any) => {
          const startIso = bb.date;
          const endIso = bb.date;
          const label = formatBucketLabel(bb.date, activeGranularity);

          const isToday = Boolean(todayStr && (
            startIso === todayStr ||
            (todayStr >= startIso && todayStr <= endIso)
          ));

          const bbCaTotal = Number(bb.ca_total ?? bb.caTotal) || 0;
          const bbCaPending = Number(bb.ca_pending ?? bb.caPending) || 0;
          const bbCaNormal = Number(bb.ca_normal ?? bb.caNormal) || 0;
          const bbCaTrsh = Number(bb.ca_trsh ?? bb.caTrsh) || 0;
          const bbMarge = Number(bb.marge) || 0;
          const bbMargePending = Number(bb.marge_pending ?? bb.margePending) || 0;
          const bbCharges = Number(bb.charges) || 0;
          const bbCaPrestations = Number(bb.ca_prestations ?? bb.caPrestations) || 0;
          const bbCaAntivirus = Number(bb.ca_antivirus ?? bb.caAntivirus) || 0;
          const bbCaVenteAbonnements = Number(bb.ca_vente_abonnements ?? bb.caVenteAbonnements) || 0;
          const bbCaTickets = Number(bb.ca_tickets ?? bb.caTickets) || 0;
          const bbCaProduits = Number(bb.ca_produits ?? bb.caProduits) || 0;
          const bbCaPrestataires = Number(bb.ca_prestataires ?? bb.caPrestataires) || 0;

          const bbTbObj = bb.tech_breakdown || bb.techBreakdown || bb.breakdown || {};
          const benTechs: TechBreakdownItem[] = Object.keys(bbTbObj).map(techName => {
            const matchingTech = fetchedTechs.find(t => 
              (t.prenom && techName.toLowerCase().includes(t.prenom.toLowerCase())) || 
              (t.nom && techName.toLowerCase().includes(t.nom.toLowerCase()))
            );
            const colorInfo = getTechColorInfo(matchingTech?.id || "unassigned", fetchedTechs);
            const techData = bbTbObj[techName];
            let total = 0;
            let pending = 0;
            let normal = 0;
            let trsh = 0;

            if (techData && typeof techData === 'object') {
              const rawNormal = Number(techData.normal) || 0;
              const rawTrsh = Number(techData.trsh) || 0;
              const rawPending = Number(techData.pending) || 0;

              normal = rawNormal;
              trsh = rawTrsh;
              total = Number(techData.total) || (normal + trsh);
              pending = rawPending;
            } else {
              total = Number(techData) || 0;
              const isBucketTrsh = bbCaTrsh > 0 && bbCaNormal === 0;
              normal = isBucketTrsh ? 0 : total;
              trsh = isBucketTrsh ? total : 0;
            }

            return {
              techId: matchingTech?.id || techName,
              name: colorInfo.name !== "Non assigné" ? colorInfo.name : techName,
              color: trshFilterMode === "trsh" ? colorInfo.trshColor : colorInfo.color,
              trshColor: colorInfo.trshColor,
              total,
              pending,
              normal,
              trsh
            };
          }).filter(t => t.total !== 0 || (t.pending && t.pending !== 0)).sort((a, b) => getTechOrder(a.techId) - getTechOrder(b.techId));

          const margeTechs: TechBreakdownItem[] = Object.keys(bbTbObj).map(techName => {
            const matchingTech = fetchedTechs.find(t => 
              (t.prenom && techName.toLowerCase().includes(t.prenom.toLowerCase())) || 
              (t.nom && techName.toLowerCase().includes(t.nom.toLowerCase()))
            );
            const colorInfo = getTechColorInfo(matchingTech?.id || "unassigned", fetchedTechs);
            const techData = bbTbObj[techName];
            let marge = 0;
            let margePending = 0;
            let normal = 0;
            let trsh = 0;

            if (techData && typeof techData === 'object') {
              const rawChargesNormal = Number(techData.charges_normal ?? techData.chargesNormal) || 0;
              const rawChargesTrsh = Number(techData.charges_trsh ?? techData.chargesTrsh) || 0;
              const rawNormal = (Number(techData.normal) || 0) - rawChargesNormal;
              const rawTrsh = (Number(techData.trsh) || 0) - rawChargesTrsh;
              const rawMargePending = Number(techData.marge_pending ?? techData.margePending) || 0;

              normal = rawNormal;
              trsh = rawTrsh;
              marge = typeof techData.marge !== 'undefined' ? Number(techData.marge) : (rawNormal + rawTrsh);
              margePending = rawMargePending;
            } else {
              const ca = Number(techData) || 0;
              const charges = Number(bb.charges_breakdown?.[techName] ?? bb.chargesBreakdown?.[techName]) || 0;
              marge = ca - charges;
              const isBucketTrsh = bbCaTrsh > 0 && bbCaNormal === 0;
              normal = isBucketTrsh ? 0 : marge;
              trsh = isBucketTrsh ? marge : 0;
            }

            return {
              techId: matchingTech?.id || techName,
              name: colorInfo.name !== "Non assigné" ? colorInfo.name : techName,
              color: trshFilterMode === "trsh" ? colorInfo.trshColor : colorInfo.color,
              trshColor: colorInfo.trshColor,
              total: marge,
              pending: margePending,
              normal,
              trsh
            };
          }).filter(t => t.total !== 0 || (t.pending && t.pending !== 0)).sort((a, b) => getTechOrder(a.techId) - getTechOrder(b.techId));

          const effectiveBbCaTotal = bbCaTotal;
          const effectiveBbMarge = bbMarge;
          const effectiveBbCharges = bbCharges;

          const unifiedBenTechs: TechBreakdownItem[] = benTechs.map(t => ({
            ...t,
            total: t.total,
            pending: 0,
            normal: t.normal
          }));
          const bucketFullBenCa = effectiveBbCaTotal;

          builtCaBenChart.push({
            label,
            startIso,
            endIso,
            total: bucketFullBenCa,
            pendingTotal: 0,
            potentialTotal: bucketFullBenCa,
            normalTotal: bucketFullBenCa,
            trshTotal: 0,
            isToday,
            techs: unifiedBenTechs
          });

          let sPrestation = bbCaPrestations;
          const sRemise = 0;
          const sAntivirus = bbCaAntivirus;
          const sVenteAbonnement = bbCaVenteAbonnements;
          const sTicket = bbCaTickets;
          const sProduit = bbCaProduits;
          const sPrestataire = bbCaPrestataires;
          
          let sTotal = sPrestation + sAntivirus + sVenteAbonnement + sTicket + sProduit + sPrestataire;
          if (bucketFullBenCa > 0 && Math.abs(sTotal - bucketFullBenCa) > 0.01) {
            const diff = bucketFullBenCa - sTotal;
            sPrestation += diff;
            sTotal = bucketFullBenCa;
          }

          builtServicesChart.push({
            label,
            startIso,
            endIso,
            total: sTotal,
            prestation: sPrestation,
            remise: sRemise,
            antivirus: sAntivirus,
            venteAbonnement: sVenteAbonnement,
            ticket: sTicket,
            produit: sProduit,
            prestataire: sPrestataire,
            isToday
          });

          const unifiedMargeTechs: TechBreakdownItem[] = margeTechs.map(t => ({
            ...t,
            total: t.total,
            pending: 0,
            normal: t.normal
          }));
          const bucketFullMarge = effectiveBbMarge;

          builtMargeTechChart.push({
            label,
            startIso,
            endIso,
            total: bucketFullMarge,
            pendingTotal: 0,
            potentialTotal: bucketFullMarge,
            normalTotal: bucketFullMarge,
            trshTotal: 0,
            isToday,
            techs: unifiedMargeTechs
          });

          builtChargesChart.push({
            label,
            charges: effectiveBbCharges,
            marge: bucketFullMarge,
            total: effectiveBbCharges + Math.max(0, bucketFullMarge)
          });

          runningCumulativeCA += bucketFullBenCa;
          builtCaGrowthChart.push({
            label,
            produit: runningCumulativeCA
          });

          runningCumulativeMarge += bucketFullMarge;
          builtMargeGrowthChart.push({
            label,
            marge: runningCumulativeMarge,
            delta: bucketFullMarge
          });

          // Client growth progression
          const bStart = new Date(bb.date);
          let bEnd = new Date(bStart);
          if (activeGranularity === 'day') {
            bEnd.setHours(23, 59, 59, 999);
          } else if (activeGranularity === 'week') {
            bEnd.setDate(bEnd.getDate() + 6);
            bEnd.setHours(23, 59, 59, 999);
          } else if (activeGranularity === 'month') {
            bEnd = new Date(bStart.getFullYear(), bStart.getMonth() + 1, 0, 23, 59, 59, 999);
          } else if (activeGranularity === 'quarter') {
            bEnd = new Date(bStart.getFullYear(), bStart.getMonth() + 3, 0, 23, 59, 59, 999);
          } else {
            bEnd = new Date(bStart.getFullYear(), 12, 0, 23, 59, 59, 999);
          }

          const bucketNewClients = scopedClients.filter(c => {
            if (!c.created_at) return false;
            const t = new Date(c.created_at).getTime();
            return t >= bStart.getTime() && t <= bEnd.getTime();
          }).length;

          runningClientCount += bucketNewClients;

          builtClientGrowthChart.push({
            label,
            count: runningClientCount,
            newClients: bucketNewClients
          });
        });

        setProductionChart(builtProdChart);
        setCaBeneficiaireChart(builtCaBenChart);
        setServicesChart(builtServicesChart);
        setMargeTechChart(builtMargeTechChart);
        setChargesChart(builtChargesChart);
        setCaGrowthChart(builtCaGrowthChart);
        setClientGrowthChart(builtClientGrowthChart);
        setMargeGrowthChart(builtMargeGrowthChart);
      }
    } catch (err) {
      console.error("Error loading stats data:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const from = new Date(dateFrom);
    const to = new Date(dateTo);
    const dateRangeKey = `${dateFrom}|${dateTo}`;
    let effectiveGranularity = granularity;

    if (prevDateRangeRef.current !== dateRangeKey) {
      prevDateRangeRef.current = dateRangeKey;
      if (!isNaN(from.getTime()) && !isNaN(to.getTime())) {
        const computedGran = getGranularityForRange(from, to, false);
        if (computedGran !== granularity) {
          effectiveGranularity = computedGran;
          setGranularity(computedGran);
        }
      }
    }

    const currentParamsKey = `${dateRangeKey}|${effectiveGranularity}|${selectedTab}|${selectedGroupId}|${selectedTechId}|${trshFilterMode}|${dateBasisMode}`;
    if (lastLoadedParamsRef.current === currentParamsKey) {
      return;
    }
    lastLoadedParamsRef.current = currentParamsKey;

    loadData(false, effectiveGranularity);
  }, [dateFrom, dateTo, granularity, selectedTab, selectedGroupId, selectedTechId, trshFilterMode, dateBasisMode]);

  // Apply Date presets (Europe/Paris)
  const applyPreset = (preset: "today" | "this-month" | "last-month" | "this-quarter" | "this-week" | "this-year") => {
    setActiveDatePreset(preset);
    const { year, month, day, dayOfWeek } = getParisNow();

    if (preset === "today") {
      setSelectedMonth("");
      const todayStr = getParisNow().dateString;
      setDateFrom(todayStr);
      setDateTo(todayStr);
    } else if (preset === "this-month") {
      setSelectedMonth(String(month));
      setSelectedYear(year);
      const from = `${year}-${String(month + 1).padStart(2, "0")}-01`;
      const lastDay = new Date(year, month + 1, 0);
      const to = getParisDateString(lastDay);
      setDateFrom(from);
      setDateTo(to);
    } else if (preset === "last-month") {
      const lastMonthDate = new Date(year, month - 1, 1);
      setSelectedMonth(String(lastMonthDate.getMonth()));
      setSelectedYear(lastMonthDate.getFullYear());
      const from = getParisDateString(lastMonthDate);
      const lastDayPrevMonth = new Date(year, month, 0);
      const to = getParisDateString(lastDayPrevMonth);
      setDateFrom(from);
      setDateTo(to);
    } else if (preset === "this-quarter") {
      setSelectedMonth("");
      const q = Math.floor(month / 3);
      const from = `${year}-${String(q * 3 + 1).padStart(2, "0")}-01`;
      const lastDayQ = new Date(year, (q + 1) * 3, 0);
      const to = getParisDateString(lastDayQ);
      setDateFrom(from);
      setDateTo(to);
    } else if (preset === "this-week") {
      setSelectedMonth("");
      const diff = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
      const monday = new Date(year, month, day + diff);
      const sunday = new Date(year, month, day + diff + 6);
      setDateFrom(getParisDateString(monday));
      setDateTo(getParisDateString(sunday));
    } else if (preset === "this-year") {
      setSelectedMonth("");
      setDateFrom(`${year}-01-01`);
      setDateTo(`${year}-12-31`);
    }
  };

  const handleMonthYearChange = (mStr: string, yNum: number) => {
    setSelectedMonth(mStr);
    setSelectedYear(yNum);
    setActiveDatePreset(null);

    if (mStr === "") {
      return;
    }

    const m = parseInt(mStr, 10);
    const startStr = `${yNum}-${String(m + 1).padStart(2, "0")}-01`;
    const lastDay = new Date(yNum, m + 1, 0).getDate();
    const endStr = `${yNum}-${String(m + 1).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;

    setDateFrom(startStr);
    setDateTo(endStr);
    setGranularity("day");

    const { year: curYear, month: curMonth } = getParisNow();
    if (yNum === curYear && m === curMonth) {
      setActiveDatePreset("this-month");
    }
  };

  const totalDistributionClients = React.useMemo(() => {
    return groupDistribution.reduce((acc, item) => acc + item.count, 0);
  }, [groupDistribution]);

  const donutSlices = React.useMemo(() => {
    if (totalDistributionClients === 0) return [];
    let currentAngle = -Math.PI / 2; // Start from 12 o'clock
    return groupDistribution
      .filter((item) => item.count > 0)
      .map((item) => {
        const fraction = item.count / totalDistributionClients;
        const angleSpan = fraction * 2 * Math.PI;
        const startAngle = currentAngle;
        const endAngle = currentAngle + angleSpan;
        currentAngle = endAngle;

        const diff = endAngle - startAngle;
        let path = "";
        const cx = 110;
        const cy = 110;
        const rInner = 56;
        const rOuter = 92;

        if (diff >= 2 * Math.PI - 0.0001) {
          const midAngle = startAngle + Math.PI;
          const x1 = cx + rOuter * Math.cos(startAngle);
          const y1 = cy + rOuter * Math.sin(startAngle);
          const x2 = cx + rOuter * Math.cos(midAngle);
          const y2 = cy + rOuter * Math.sin(midAngle);
          const x3 = cx + rInner * Math.cos(midAngle);
          const y3 = cy + rInner * Math.sin(midAngle);
          const x4 = cx + rInner * Math.cos(startAngle);
          const y4 = cy + rInner * Math.sin(startAngle);
          path = `M ${x1} ${y1} A ${rOuter} ${rOuter} 0 0 1 ${x2} ${y2} A ${rOuter} ${rOuter} 0 0 1 ${x1} ${y1} M ${x4} ${y4} A ${rInner} ${rInner} 0 0 0 ${x3} ${y3} A ${rInner} ${rInner} 0 0 0 ${x4} ${y4} Z`;
        } else {
          const isLargeArc = diff > Math.PI ? 1 : 0;
          const x1 = cx + rOuter * Math.cos(startAngle);
          const y1 = cy + rOuter * Math.sin(startAngle);
          const x2 = cx + rOuter * Math.cos(endAngle);
          const y2 = cy + rOuter * Math.sin(endAngle);
          const x3 = cx + rInner * Math.cos(endAngle);
          const y3 = cy + rInner * Math.sin(endAngle);
          const x4 = cx + rInner * Math.cos(startAngle);
          const y4 = cy + rInner * Math.sin(startAngle);
          path = `M ${x1} ${y1} A ${rOuter} ${rOuter} 0 ${isLargeArc} 1 ${x2} ${y2} L ${x3} ${y3} A ${rInner} ${rInner} 0 ${isLargeArc} 0 ${x4} ${y4} Z`;
        }

        return {
          ...item,
          startAngle,
          endAngle,
          path
        };
      });
  }, [groupDistribution, totalDistributionClients]);

  // View modes (bars vs pie/camembert) for analysis graphs - Default "bars" for prod
  const [prodViewMode, setProdViewMode] = useState<"bars" | "pie">("bars");
  const [caViewMode, setCaViewMode] = useState<"bars" | "pie">("pie");
  const [hoveredProdPieIndex, setHoveredProdPieIndex] = useState<number | null>(null);
  const [hoveredCaPieIndex, setHoveredCaPieIndex] = useState<number | null>(null);

  // Business Days calculation (Monday-Friday) for selected range
  const businessDaysInPeriod = React.useMemo(() => {
    return countBusinessDays(dateFrom, dateTo);
  }, [dateFrom, dateTo]);

  // Actual business days in current month
  const businessDaysInMonth = React.useMemo(() => {
    const now = getParisNow();
    const startOfMonth = new Date(now.year, now.month, 1);
    const endOfMonth = new Date(now.year, now.month + 1, 0);
    return countBusinessDays(startOfMonth, endOfMonth);
  }, []);

  // Business days in selected month (or current month if none)
  const currentSelectedMonthBusinessDays = React.useMemo(() => {
    if (dateFrom) {
      const d = new Date(dateFrom);
      if (!isNaN(d.getTime())) {
        const y = d.getFullYear();
        const m = d.getMonth();
        const start = new Date(y, m, 1);
        const end = new Date(y, m + 1, 0);
        return Math.max(1, countBusinessDays(start, end));
      }
    }
    return Math.max(1, businessDaysInMonth);
  }, [dateFrom, businessDaysInMonth]);

  // Multiplier based on real business days in the selected period (adapts dynamically to day, week, month, quarter, year, or custom range)
  const businessDaysMultiplier = React.useMemo(() => {
    return Math.max(1, businessDaysInPeriod);
  }, [businessDaysInPeriod]);

  // Helpers to get and compute targets per technician and mode
  const getTechTarget = React.useCallback((tId: string) => {
    if (techTargets[tId]) return techTargets[tId];
    const t = technicians.find(item => item.id === tId);
    const isChris = (t?.prenom || t?.nom || "").toLowerCase().includes("christophe");
    const isMonth = targetPeriodMode === "month";
    return isChris
      ? { 
          standardCA: isMonth ? 11000 : 500, 
          standardMarge: isMonth ? 9020 : 410, 
          trshCA: 0, 
          trshMarge: 0,
          periodMode: targetPeriodMode
        }
      : { standardCA: 0, standardMarge: 0, trshCA: 0, trshMarge: 0, periodMode: targetPeriodMode };
  }, [techTargets, technicians, targetPeriodMode]);

  const getTargetForTechAndMode = React.useCallback((tId: string, mode: "standard" | "both" | "trsh") => {
    const t = getTechTarget(tId);
    let rawCA = 0;
    let rawMarge = 0;
    if (mode === "standard") {
      rawCA = t.standardCA || 0;
      rawMarge = t.standardMarge || 0;
    } else if (mode === "trsh") {
      rawCA = t.trshCA || 0;
      rawMarge = t.trshMarge || 0;
    } else {
      rawCA = (t.standardCA || 0) + (t.trshCA || 0);
      rawMarge = (t.standardMarge || 0) + (t.trshMarge || 0);
    }

    const monthDays = Math.max(1, currentSelectedMonthBusinessDays);

    if (targetPeriodMode === "month") {
      const monthlyCA = rawCA;
      const monthlyMarge = rawMarge;
      const dailyCA = monthlyCA / monthDays;
      const dailyMarge = monthlyMarge / monthDays;
      return { dailyCA, dailyMarge, monthlyCA, monthlyMarge };
    } else {
      const dailyCA = rawCA;
      const dailyMarge = rawMarge;
      const monthlyCA = dailyCA * monthDays;
      const monthlyMarge = dailyMarge * monthDays;
      return { dailyCA, dailyMarge, monthlyCA, monthlyMarge };
    }
  }, [getTechTarget, targetPeriodMode, currentSelectedMonthBusinessDays]);

  // Active targets based on view (Single technician vs Global team)
  const isGlobalTargetView = selectedTechId === "all";

  const { 
    activeDailyCATarget, 
    activeDailyMargeTarget, 
    activeMonthlyCATarget, 
    activeMonthlyMargeTarget 
  } = React.useMemo(() => {
    if (isGlobalTargetView) {
      // Cumul de tous les techniciens pour le mode actif
      let sumDailyCA = 0;
      let sumDailyMarge = 0;
      let sumMonthlyCA = 0;
      let sumMonthlyMarge = 0;
      technicians.forEach(t => {
        const res = getTargetForTechAndMode(t.id, trshFilterMode);
        sumDailyCA += res.dailyCA;
        sumDailyMarge += res.dailyMarge;
        sumMonthlyCA += res.monthlyCA;
        sumMonthlyMarge += res.monthlyMarge;
      });
      return { 
        activeDailyCATarget: Math.round(sumDailyCA * 100) / 100, 
        activeDailyMargeTarget: Math.round(sumDailyMarge * 100) / 100,
        activeMonthlyCATarget: Math.round(sumMonthlyCA),
        activeMonthlyMargeTarget: Math.round(sumMonthlyMarge)
      };
    } else {
      const activeTech = selectedTechId === "christophe" 
        ? technicians.find(t => (t.prenom || t.nom || "").toLowerCase().includes("christophe"))
        : technicians.find(t => t.id === selectedTechId);
      const tId = activeTech?.id || selectedTechId;
      const res = getTargetForTechAndMode(tId, trshFilterMode);
      return { 
        activeDailyCATarget: Math.round(res.dailyCA * 100) / 100, 
        activeDailyMargeTarget: Math.round(res.dailyMarge * 100) / 100,
        activeMonthlyCATarget: Math.round(res.monthlyCA),
        activeMonthlyMargeTarget: Math.round(res.monthlyMarge)
      };
    }
  }, [isGlobalTargetView, selectedTechId, trshFilterMode, technicians, getTargetForTechAndMode]);

  const activeCATarget = React.useMemo(() => {
    if (targetPeriodMode === "month" && businessDaysInPeriod === currentSelectedMonthBusinessDays) {
      return activeMonthlyCATarget;
    }
    return Math.round(activeDailyCATarget * businessDaysMultiplier);
  }, [targetPeriodMode, businessDaysInPeriod, currentSelectedMonthBusinessDays, activeMonthlyCATarget, activeDailyCATarget, businessDaysMultiplier]);

  const activeMargeTarget = React.useMemo(() => {
    if (targetPeriodMode === "month" && businessDaysInPeriod === currentSelectedMonthBusinessDays) {
      return activeMonthlyMargeTarget;
    }
    return Math.round(activeDailyMargeTarget * businessDaysMultiplier);
  }, [targetPeriodMode, businessDaysInPeriod, currentSelectedMonthBusinessDays, activeMonthlyMargeTarget, activeDailyMargeTarget, businessDaysMultiplier]);

  // Global entrance animation trigger for dashboard charts on data load
  const [chartAnimated, setChartAnimated] = useState(false);
  useEffect(() => {
    if (loading) {
      setChartAnimated(false);
      return;
    }
    setChartAnimated(false);
    const t = setTimeout(() => setChartAnimated(true), 350);
    return () => clearTimeout(t);
  }, [loading]);

  // Independent entrance animations for Donut / Pie view modes:
  // ONLY animate the specific chart that was switched back to "pie", without resetting other charts
  const [caPieAnimated, setCaPieAnimated] = useState(false);
  const [margePieAnimated, setMargePieAnimated] = useState(false);
  const [prodPieAnimated, setProdPieAnimated] = useState(false);
  const [servicesPieAnimated, setServicesPieAnimated] = useState(false);

  useEffect(() => {
    if (loading || caViewMode !== "pie") {
      setCaPieAnimated(false);
      return;
    }
    const t = setTimeout(() => setCaPieAnimated(true), 60);
    return () => clearTimeout(t);
  }, [loading, caViewMode]);

  useEffect(() => {
    if (loading || margeViewMode !== "pie") {
      setMargePieAnimated(false);
      return;
    }
    const t = setTimeout(() => setMargePieAnimated(true), 60);
    return () => clearTimeout(t);
  }, [loading, margeViewMode]);

  useEffect(() => {
    if (loading || prodViewMode !== "pie") {
      setProdPieAnimated(false);
      return;
    }
    const t = setTimeout(() => setProdPieAnimated(true), 60);
    return () => clearTimeout(t);
  }, [loading, prodViewMode]);

  useEffect(() => {
    if (loading || servicesViewMode !== "pie") {
      setServicesPieAnimated(false);
      return;
    }
    const t = setTimeout(() => setServicesPieAnimated(true), 60);
    return () => clearTimeout(t);
  }, [loading, servicesViewMode]);

  // Target benchmark scaled to the active chart bucket granularity
  const { bucketCATarget, bucketMargeTarget, bucketTargetLabelSuffix } = React.useMemo(() => {
    if (granularity === "day") {
      return {
        bucketCATarget: Math.round(activeDailyCATarget),
        bucketMargeTarget: Math.round(activeDailyMargeTarget),
        bucketTargetLabelSuffix: " / j"
      };
    }
    if (granularity === "week") {
      return {
        bucketCATarget: Math.round(activeDailyCATarget * 5),
        bucketMargeTarget: Math.round(activeDailyMargeTarget * 5),
        bucketTargetLabelSuffix: " / sem."
      };
    }
    if (granularity === "month") {
      return {
        bucketCATarget: targetPeriodMode === "month" ? activeMonthlyCATarget : Math.round(activeDailyCATarget * currentSelectedMonthBusinessDays),
        bucketMargeTarget: targetPeriodMode === "month" ? activeMonthlyMargeTarget : Math.round(activeDailyMargeTarget * currentSelectedMonthBusinessDays),
        bucketTargetLabelSuffix: " / mois"
      };
    }
    if (granularity === "quarter") {
      return {
        bucketCATarget: targetPeriodMode === "month" ? Math.round(activeMonthlyCATarget * 3) : Math.round(activeDailyCATarget * 65),
        bucketMargeTarget: targetPeriodMode === "month" ? Math.round(activeMonthlyMargeTarget * 3) : Math.round(activeDailyMargeTarget * 65),
        bucketTargetLabelSuffix: " / trim."
      };
    }
    // year
    return {
      bucketCATarget: targetPeriodMode === "month" ? Math.round(activeMonthlyCATarget * 12) : Math.round(activeDailyCATarget * 260),
      bucketMargeTarget: targetPeriodMode === "month" ? Math.round(activeMonthlyMargeTarget * 12) : Math.round(activeDailyMargeTarget * 260),
      bucketTargetLabelSuffix: " / an"
    };
  }, [granularity, activeDailyCATarget, activeDailyMargeTarget, targetPeriodMode, activeMonthlyCATarget, activeMonthlyMargeTarget, currentSelectedMonthBusinessDays]);

  // Target benchmark scaled specifically for the production chart (locked to prodGranularity: month/quarter/year)
  const { prodBucketCATarget, prodBucketTargetLabelSuffix } = React.useMemo(() => {
    if (prodGranularity === "month") {
      return {
        prodBucketCATarget: targetPeriodMode === "month" ? activeMonthlyCATarget : Math.round(activeDailyCATarget * currentSelectedMonthBusinessDays),
        prodBucketTargetLabelSuffix: " / mois"
      };
    }
    if (prodGranularity === "quarter") {
      return {
        prodBucketCATarget: targetPeriodMode === "month" ? Math.round(activeMonthlyCATarget * 3) : Math.round(activeDailyCATarget * 65),
        prodBucketTargetLabelSuffix: " / trim."
      };
    }
    return {
      prodBucketCATarget: targetPeriodMode === "month" ? Math.round(activeMonthlyCATarget * 12) : Math.round(activeDailyCATarget * 260),
      prodBucketTargetLabelSuffix: " / an"
    };
  }, [prodGranularity, activeDailyCATarget, targetPeriodMode, activeMonthlyCATarget, currentSelectedMonthBusinessDays]);

  const handleProdBucketClick = (bucket: PartitionedChartBucket) => {
    if (!bucket.startIso || !bucket.endIso) return;

    // Toggle: if clicking the already selected bucket, reset to full year of that bucket
    if (dateFrom === bucket.startIso && dateTo === bucket.endIso) {
      const year = bucket.startIso.substring(0, 4);
      setDateFrom(`${year}-01-01`);
      setDateTo(`${year}-12-31`);
      setActiveDatePreset("this-year");
      return;
    }

    setDateFrom(bucket.startIso);
    setDateTo(bucket.endIso);

    const { year, month } = getParisNow();
    const curMonthStart = `${year}-${String(month + 1).padStart(2, "0")}-01`;
    const curMonthEnd = getParisDateString(new Date(year, month + 1, 0));

    if (bucket.startIso === curMonthStart && bucket.endIso === curMonthEnd) {
      setActiveDatePreset("this-month");
      setSelectedMonth(String(month));
      setSelectedYear(year);
    } else {
      setActiveDatePreset(null);
      const bYear = parseInt(bucket.startIso.substring(0, 4), 10);
      const bMonth = parseInt(bucket.startIso.substring(5, 7), 10) - 1;
      const expectedEnd = `${bYear}-${String(bMonth + 1).padStart(2, "0")}-${String(new Date(bYear, bMonth + 1, 0).getDate()).padStart(2, "0")}`;
      if (bucket.startIso.endsWith("-01") && bucket.endIso === expectedEnd) {
        setSelectedMonth(String(bMonth));
        setSelectedYear(bYear);
      } else {
        setSelectedMonth("");
      }
    }
  };

  const daysInPeriod = React.useMemo(() => {
    if (!dateFrom || !dateTo) return 1;
    const tFrom = new Date(dateFrom).getTime();
    const tTo = new Date(dateTo).getTime();
    if (isNaN(tFrom) || isNaN(tTo) || tTo < tFrom) return 1;
    return Math.max(1, Math.round((tTo - tFrom) / (1000 * 60 * 60 * 24)) + 1);
  }, [dateFrom, dateTo]);

  const dailyAverageCA = React.useMemo(() => {
    return (kpis.caTotalWithPending || kpis.caProduit || 0) / businessDaysInPeriod;
  }, [kpis.caTotalWithPending, kpis.caProduit, businessDaysInPeriod]);

  const dailyAverageDelta = React.useMemo(() => {
    return dailyAverageCA - activeDailyCATarget;
  }, [dailyAverageCA, activeDailyCATarget]);

  const dailyAverageDeltaPercent = React.useMemo(() => {
    if (activeDailyCATarget <= 0) return 0;
    return (dailyAverageDelta / activeDailyCATarget) * 100;
  }, [dailyAverageDelta, activeDailyCATarget]);

  const dailyAverageMarge = React.useMemo(() => {
    return ((kpis.totalMargeWithPending || kpis.totalMarge) || 0) / businessDaysInPeriod;
  }, [kpis.totalMargeWithPending, kpis.totalMarge, businessDaysInPeriod]);

  const dailyMargeDelta = React.useMemo(() => {
    return dailyAverageMarge - activeDailyMargeTarget;
  }, [dailyAverageMarge, activeDailyMargeTarget]);

  const dailyMargeDeltaPercent = React.useMemo(() => {
    if (activeDailyMargeTarget <= 0) return 0;
    return (dailyMargeDelta / activeDailyMargeTarget) * 100;
  }, [dailyMargeDelta, activeDailyMargeTarget]);

  const handleSwitchPeriodMode = (newMode: "day" | "month") => {
    if (newMode === tempPeriodMode) return;
    const monthDays = Math.max(1, currentSelectedMonthBusinessDays);
    const updated: Record<string, { standardCA: string; standardMarge: string; trshCA: string; trshMarge: string }> = {};

    Object.keys(tempTechTargets).forEach(tId => {
      const cur = tempTechTargets[tId];
      const sCA = parseFloat(cur.standardCA) || 0;
      const sMg = parseFloat(cur.standardMarge) || 0;
      const tCA = parseFloat(cur.trshCA) || 0;
      const tMg = parseFloat(cur.trshMarge) || 0;

      if (newMode === "month") {
        // Conversion de journalier vers mensuel : jour * jours_ouvrés_du_mois
        updated[tId] = {
          standardCA: String(Math.round(sCA * monthDays)),
          standardMarge: String(Math.round(sMg * monthDays)),
          trshCA: String(Math.round(tCA * monthDays)),
          trshMarge: String(Math.round(tMg * monthDays))
        };
      } else {
        // Conversion de mensuel vers journalier : mois / jours_ouvrés_du_mois
        updated[tId] = {
          standardCA: String(Math.round((sCA / monthDays) * 10) / 10),
          standardMarge: String(Math.round((sMg / monthDays) * 10) / 10),
          trshCA: String(Math.round((tCA / monthDays) * 10) / 10),
          trshMarge: String(Math.round((tMg / monthDays) * 10) / 10)
        };
      }
    });

    setTempPeriodMode(newMode);
    setTempTechTargets(updated);
  };

  const handleSaveTargets = async () => {
    setSavingTarget(true);

    const parsedTargets: Record<string, { standardCA: number; standardMarge: number; trshCA: number; trshMarge: number; periodMode?: "day" | "month" }> = {};
    Object.keys(tempTechTargets).forEach(tId => {
      const cur = tempTechTargets[tId];
      parsedTargets[tId] = {
        standardCA: Math.max(0, parseFloat(cur.standardCA) || 0),
        standardMarge: Math.max(0, parseFloat(cur.standardMarge) || 0),
        trshCA: Math.max(0, parseFloat(cur.trshCA) || 0),
        trshMarge: Math.max(0, parseFloat(cur.trshMarge) || 0),
        periodMode: tempPeriodMode
      };
    });

    setTargetPeriodMode(tempPeriodMode);
    setTechTargets(parsedTargets);

    const chrisTech = technicians.find(t => (t.prenom || t.nom || "").toLowerCase().includes("christophe"));
    const chrisTargets = chrisTech ? parsedTargets[chrisTech.id] : undefined;

    const payload = {
      techs: parsedTargets,
      periodMode: tempPeriodMode,
      chrisCA: chrisTargets?.standardCA ?? (tempPeriodMode === "month" ? 11000 : 500),
      chrisMarge: chrisTargets?.standardMarge ?? (tempPeriodMode === "month" ? 9020 : 410),
      updated_at: new Date().toISOString()
    };

    if (typeof window !== "undefined") {
      localStorage.setItem("gip_stats_targets", JSON.stringify(payload));
    }

    try {
      await supabase
        .from("app_settings" as any)
        .upsert({
          key: "dashboard_targets",
          value: payload,
          updated_at: new Date().toISOString()
        });
    } catch (e) {
      console.error("Error saving targets:", e);
    } finally {
      setSavingTarget(false);
      setIsEditingTarget(false);
    }
  };

  // Global period technician aggregations for Donut Charts
  const globalProdByTech = React.useMemo(() => {
    const techMap: Record<string, { total: number; pending: number; normal: number; trsh: number }> = {};
    productionChart.forEach(b => {
      b.techs.forEach(t => {
        if (!techMap[t.techId]) techMap[t.techId] = { total: 0, pending: 0, normal: 0, trsh: 0 };
        techMap[t.techId].total += t.total;
        techMap[t.techId].pending += (t.pending || 0);
        techMap[t.techId].normal += t.normal;
        techMap[t.techId].trsh += t.trsh;
      });
    });

    const getTechOrder = (tId: string) => {
      if (tId === "unassigned" || tId === "none") return 9999;
      const idx = technicians.findIndex(t => t.id === tId);
      return idx !== -1 ? idx : 999;
    };

    const totalPaid = Object.values(techMap).reduce((acc, t) => acc + t.total, 0);
    const totalPending = Object.values(techMap).reduce((acc, t) => acc + t.pending, 0);
    const totalPotential = totalPaid + totalPending;

    return Object.keys(techMap)
      .map(tId => {
        const info = getTechColorInfo(tId, technicians);
        const t = techMap[tId];
        return {
          id: tId,
          name: info.name,
          color: info.color,
          trshColor: info.trshColor,
          total: t.total,
          pending: t.pending,
          potential: t.total + t.pending,
          normal: t.normal,
          trsh: t.trsh,
          percentage: totalPaid > 0 ? (t.total / totalPaid) * 100 : 0,
          potentialPercentage: totalPotential > 0 ? ((t.total + t.pending) / totalPotential) * 100 : 0
        };
      })
      .filter(t => t.total > 0 || t.pending > 0)
      .sort((a, b) => getTechOrder(a.id) - getTechOrder(b.id));
  }, [productionChart, technicians]);

  const totalProdAmount = React.useMemo(() => {
    return globalProdByTech.reduce((acc, item) => acc + item.total, 0);
  }, [globalProdByTech]);

  const totalProdPendingAmount = React.useMemo(() => {
    return globalProdByTech.reduce((acc, item) => acc + item.pending, 0);
  }, [globalProdByTech]);

  const totalProdPotentialAmount = React.useMemo(() => {
    return totalProdAmount + totalProdPendingAmount;
  }, [totalProdAmount, totalProdPendingAmount]);

  const prodDonutSlices = React.useMemo(() => {
    if (totalProdPotentialAmount === 0) return [];
    
    // Decompose each technician into Paid (Normal/Trsh) and Pending slices
    const rawItems: Array<{
      id: string;
      techId: string;
      name: string;
      baseName: string;
      color: string;
      total: number;
      pending: number;
      isTrsh: boolean;
      isPending: boolean;
      percentage: number;
    }> = [];

    // 1. Paid Slices
    globalProdByTech.forEach(item => {
      if (item.total > 0) {
        rawItems.push({
          id: item.id,
          techId: item.id,
          name: item.name,
          baseName: item.name,
          color: item.color,
          total: item.total,
          pending: item.pending,
          isTrsh: false,
          isPending: false,
          percentage: item.percentage
        });
      }
    });

    // 2. Pending Slices
    globalProdByTech.forEach(item => {
      if (item.pending > 0) {
        rawItems.push({
          id: `${item.id}-pending`,
          techId: item.id,
          name: `${item.name} (En attente)`,
          baseName: item.name,
          color: "#484f58",
          total: item.pending,
          pending: item.pending,
          isTrsh: false,
          isPending: true,
          percentage: (item.pending / totalProdPotentialAmount) * 100
        });
      }
    });

    let currentAngle = -Math.PI / 2;
    const cx = 110;
    const cy = 110;
    const rInner = 56;
    const rOuter = 92;

    return rawItems.map((item) => {
      const fraction = item.total / totalProdPotentialAmount;
      const angleSpan = fraction * 2 * Math.PI;
      const startAngle = currentAngle;
      const endAngle = currentAngle + angleSpan;
      currentAngle = endAngle;

      const diff = endAngle - startAngle;
      let path = "";

      if (diff >= 2 * Math.PI - 0.0001) {
        const midAngle = startAngle + Math.PI;
        const x1 = cx + rOuter * Math.cos(startAngle);
        const y1 = cy + rOuter * Math.sin(startAngle);
        const x2 = cx + rOuter * Math.cos(midAngle);
        const y2 = cy + rOuter * Math.sin(midAngle);
        const x3 = cx + rInner * Math.cos(midAngle);
        const y3 = cy + rInner * Math.sin(midAngle);
        const x4 = cx + rInner * Math.cos(startAngle);
        const y4 = cy + rInner * Math.sin(startAngle);
        path = `M ${x1} ${y1} A ${rOuter} ${rOuter} 0 0 1 ${x2} ${y2} A ${rOuter} ${rOuter} 0 0 1 ${x1} ${y1} M ${x4} ${y4} A ${rInner} ${rInner} 0 0 0 ${x3} ${y3} A ${rInner} ${rInner} 0 0 0 ${x4} ${y4} Z`;
      } else {
        const isLargeArc = diff > Math.PI ? 1 : 0;
        const x1 = cx + rOuter * Math.cos(startAngle);
        const y1 = cy + rOuter * Math.sin(startAngle);
        const x2 = cx + rOuter * Math.cos(endAngle);
        const y2 = cy + rOuter * Math.sin(endAngle);
        const x3 = cx + rInner * Math.cos(endAngle);
        const y3 = cy + rInner * Math.sin(endAngle);
        const x4 = cx + rInner * Math.cos(startAngle);
        const y4 = cy + rInner * Math.sin(startAngle);
        path = `M ${x1} ${y1} A ${rOuter} ${rOuter} 0 ${isLargeArc} 1 ${x2} ${y2} L ${x3} ${y3} A ${rInner} ${rInner} 0 ${isLargeArc} 0 ${x4} ${y4} Z`;
      }

      return {
        ...item,
        startAngle,
        endAngle,
        path
      };
    });
  }, [globalProdByTech, totalProdAmount, totalProdPotentialAmount]);

  const globalCaByTech = React.useMemo(() => {
    const techMap: Record<string, { total: number; normal: number; trsh: number }> = {};
    caBeneficiaireChart.forEach(b => {
      b.techs.forEach(t => {
        if (!techMap[t.techId]) techMap[t.techId] = { total: 0, normal: 0, trsh: 0 };
        const unified = t.total + (t.pending || 0);
        techMap[t.techId].total += unified;
        techMap[t.techId].normal += t.normal + (t.pending || 0);
        techMap[t.techId].trsh += t.trsh;
      });
    });

    const getTechOrder = (tId: string) => {
      if (tId === "unassigned" || tId === "none") return 9999;
      const idx = technicians.findIndex(t => t.id === tId);
      return idx !== -1 ? idx : 999;
    };

    const totalUnifiedCA = Object.values(techMap).reduce((acc, t) => acc + t.total, 0);

    return Object.keys(techMap)
      .map(tId => {
        const info = getTechColorInfo(tId, technicians);
        const t = techMap[tId];
        return {
          id: tId,
          name: info.name,
          color: info.color,
          trshColor: info.trshColor,
          total: t.total,
          pending: 0,
          potential: t.total,
          normal: t.normal,
          trsh: t.trsh,
          percentage: totalUnifiedCA > 0 ? (t.total / totalUnifiedCA) * 100 : 0,
          targetPercentage: activeCATarget > 0 ? (t.total / activeCATarget) * 100 : 0
        };
      })
      .filter(t => t.total > 0)
      .sort((a, b) => getTechOrder(a.id) - getTechOrder(b.id));
  }, [caBeneficiaireChart, technicians, activeCATarget]);

  const totalCaAmount = React.useMemo(() => {
    return globalCaByTech.reduce((acc, item) => acc + item.total, 0);
  }, [globalCaByTech]);

  const totalCaPendingAmount = 0;
  const totalCaPotentialAmount = totalCaAmount;

  const caTargetPct = React.useMemo(() => {
    if (activeCATarget <= 0) return 100;
    return (totalCaAmount / activeCATarget) * 100;
  }, [totalCaAmount, activeCATarget]);

  const isCaTargetMet = activeCATarget > 0 && totalCaAmount >= activeCATarget;

  const caDonutSlices = React.useMemo(() => {
    if (totalCaAmount <= 0) return [];

    const effectiveTarget = activeCATarget > 0 ? activeCATarget : totalCaAmount;
    // When >= 100%, circumference reference is totalCaAmount. When < 100%, circumference reference is activeCATarget.
    const referenceBase = totalCaAmount >= effectiveTarget ? totalCaAmount : effectiveTarget;

    const rawItems: Array<{
      id: string;
      techId: string;
      name: string;
      baseName: string;
      color: string;
      total: number;
      targetPct: number;
      sharePct: number;
      isTrsh: boolean;
      isPending: boolean;
    }> = [];

    globalCaByTech.forEach(item => {
      if (item.total > 0) {
        rawItems.push({
          id: item.id,
          techId: item.id,
          name: item.name,
          baseName: item.name,
          color: item.color,
          total: item.total,
          targetPct: item.targetPercentage,
          sharePct: item.percentage,
          isTrsh: false,
          isPending: false
        });
      }
    });

    let currentAngle = -Math.PI / 2;
    const cx = 110;
    const cy = 110;
    const rInner = 56;
    const rOuter = 92;

    return rawItems.map((item) => {
      const fraction = item.total / referenceBase;
      const angleSpan = fraction * 2 * Math.PI;
      const startAngle = currentAngle;
      const endAngle = currentAngle + angleSpan;
      currentAngle = endAngle;

      const diff = endAngle - startAngle;
      let path = "";

      if (diff >= 2 * Math.PI - 0.0001) {
        const midAngle = startAngle + Math.PI;
        const x1 = cx + rOuter * Math.cos(startAngle);
        const y1 = cy + rOuter * Math.sin(startAngle);
        const x2 = cx + rOuter * Math.cos(midAngle);
        const y2 = cy + rOuter * Math.sin(midAngle);
        const x3 = cx + rInner * Math.cos(midAngle);
        const y3 = cy + rInner * Math.sin(midAngle);
        const x4 = cx + rInner * Math.cos(startAngle);
        const y4 = cy + rInner * Math.sin(startAngle);
        path = `M ${x1} ${y1} A ${rOuter} ${rOuter} 0 0 1 ${x2} ${y2} A ${rOuter} ${rOuter} 0 0 1 ${x1} ${y1} M ${x4} ${y4} A ${rInner} ${rInner} 0 0 0 ${x3} ${y3} A ${rInner} ${rInner} 0 0 0 ${x4} ${y4} Z`;
      } else {
        const isLargeArc = diff > Math.PI ? 1 : 0;
        const x1 = cx + rOuter * Math.cos(startAngle);
        const y1 = cy + rOuter * Math.sin(startAngle);
        const x2 = cx + rOuter * Math.cos(endAngle);
        const y2 = cy + rOuter * Math.sin(endAngle);
        const x3 = cx + rInner * Math.cos(endAngle);
        const y3 = cy + rInner * Math.sin(endAngle);
        const x4 = cx + rInner * Math.cos(startAngle);
        const y4 = cy + rInner * Math.sin(startAngle);
        path = `M ${x1} ${y1} A ${rOuter} ${rOuter} 0 ${isLargeArc} 1 ${x2} ${y2} L ${x3} ${y3} A ${rInner} ${rInner} 0 ${isLargeArc} 0 ${x4} ${y4} Z`;
      }

      return {
        ...item,
        startAngle,
        endAngle,
        path
      };
    });
  }, [globalCaByTech, totalCaAmount, activeCATarget]);

  // Global Services Breakdown aggregations for Donut Chart
  const globalServicesSummary = React.useMemo(() => {
    let prestation = 0;
    let remise = 0;
    let antivirus = 0;
    let venteAbonnement = 0;
    let ticket = 0;
    let produit = 0;
    let prestataire = 0;

    servicesChart.forEach(b => {
      prestation += (b.prestation || 0);
      remise += (b.remise || 0);
      antivirus += (b.antivirus || 0);
      venteAbonnement += (b.venteAbonnement || 0);
      ticket += (b.ticket || 0);
      produit += (b.produit || 0);
      prestataire += (b.prestataire || 0);
    });

    const grossTotal = prestation + antivirus + venteAbonnement + ticket + produit + prestataire;
    const netTotal = grossTotal + remise;

    const items: Array<{
      id: string;
      name: string;
      displayName: string;
      color: string;
      darkColor: string;
      total: number;
      percentage: number;
      isNegative?: boolean;
    }> = [
      { 
        id: "prestation", 
        name: "Prestations", 
        displayName: "Vente service", 
        color: "#6366f1", 
        darkColor: "#4338ca", 
        total: prestation, 
        percentage: grossTotal > 0 ? (prestation / grossTotal) * 100 : 0 
      },
      ...(remise < 0 ? [{ 
        id: "remise", 
        name: "Remises", 
        displayName: "Remises", 
        color: "#f43f5e", 
        darkColor: "#be123c", 
        total: remise, 
        percentage: grossTotal > 0 ? (Math.abs(remise) / grossTotal) * 100 : 0, 
        isNegative: true 
      }] : []),
      { 
        id: "produit", 
        name: "Produits & Ventes", 
        displayName: "Produits & Ventes", 
        color: "#ec4899", 
        darkColor: "#be185d", 
        total: produit, 
        percentage: grossTotal > 0 ? (produit / grossTotal) * 100 : 0 
      },
      { 
        id: "prestataire", 
        name: "Prestataires", 
        displayName: "Prestataires", 
        color: "#06b6d4", 
        darkColor: "#0891b2", 
        total: prestataire, 
        percentage: grossTotal > 0 ? (prestataire / grossTotal) * 100 : 0 
      },
      { 
        id: "ticket", 
        name: "Tickets", 
        displayName: "Tickets", 
        color: "#f59e0b", 
        darkColor: "#b45309", 
        total: ticket, 
        percentage: grossTotal > 0 ? (ticket / grossTotal) * 100 : 0 
      },
      { 
        id: "antivirus", 
        name: "Antivirus (BDF)", 
        displayName: "Antivirus (BDF)", 
        color: "#10b981", 
        darkColor: "#047857", 
        total: antivirus, 
        percentage: grossTotal > 0 ? (antivirus / grossTotal) * 100 : 0 
      },
      { 
        id: "venteAbonnement", 
        name: "Ventes Abonnements", 
        displayName: "Ventes Abonnements", 
        color: "#8b5cf6", 
        darkColor: "#6d28d9", 
        total: venteAbonnement, 
        percentage: grossTotal > 0 ? (venteAbonnement / grossTotal) * 100 : 0 
      },
    ].filter(item => item.total !== 0);

    return {
      prestation,
      remise,
      antivirus,
      venteAbonnement,
      ticket,
      produit,
      prestataire,
      grossTotal,
      netTotal,
      total: netTotal,
      items
    };
  }, [servicesChart]);

  const servicesDonutSlices = React.useMemo(() => {
    const positiveItems = globalServicesSummary.items.filter(item => !item.isNegative && item.total > 0);
    const baseTotal = globalServicesSummary.grossTotal > 0 
      ? globalServicesSummary.grossTotal 
      : positiveItems.reduce((acc, i) => acc + i.total, 0);

    if (baseTotal === 0 || positiveItems.length === 0) return [];
    let currentAngle = -Math.PI / 2;
    const cx = 110;
    const cy = 110;
    const rInner = 56;
    const rOuter = 92;

    return positiveItems.map(item => {
      const fraction = item.total / baseTotal;
      const angleSpan = fraction * 2 * Math.PI;
      const startAngle = currentAngle;
      const endAngle = currentAngle + angleSpan;
      currentAngle = endAngle;

      const diff = endAngle - startAngle;
      let path = "";

      if (diff >= 2 * Math.PI - 0.0001) {
        const midAngle = startAngle + Math.PI;
        const x1 = cx + rOuter * Math.cos(startAngle);
        const y1 = cy + rOuter * Math.sin(startAngle);
        const x2 = cx + rOuter * Math.cos(midAngle);
        const y2 = cy + rOuter * Math.sin(midAngle);
        const x3 = cx + rInner * Math.cos(midAngle);
        const y3 = cy + rInner * Math.sin(midAngle);
        const x4 = cx + rInner * Math.cos(startAngle);
        const y4 = cy + rInner * Math.sin(startAngle);
        path = `M ${x1} ${y1} A ${rOuter} ${rOuter} 0 0 1 ${x2} ${y2} A ${rOuter} ${rOuter} 0 0 1 ${x1} ${y1} M ${x4} ${y4} A ${rInner} ${rInner} 0 0 0 ${x3} ${y3} A ${rInner} ${rInner} 0 0 0 ${x4} ${y4} Z`;
      } else {
        const isLargeArc = diff > Math.PI ? 1 : 0;
        const x1 = cx + rOuter * Math.cos(startAngle);
        const y1 = cy + rOuter * Math.sin(startAngle);
        const x2 = cx + rOuter * Math.cos(endAngle);
        const y2 = cy + rOuter * Math.sin(endAngle);
        const x3 = cx + rInner * Math.cos(endAngle);
        const y3 = cy + rInner * Math.sin(endAngle);
        const x4 = cx + rInner * Math.cos(startAngle);
        const y4 = cy + rInner * Math.sin(startAngle);
        path = `M ${x1} ${y1} A ${rOuter} ${rOuter} 0 ${isLargeArc} 1 ${x2} ${y2} L ${x3} ${y3} A ${rInner} ${rInner} 0 ${isLargeArc} 0 ${x4} ${y4} Z`;
      }

      // If this is Prestations and there are remises, calculate the inner negative overlay arc
      let remiseOverlayPath = "";
      if (item.id === "prestation" && globalServicesSummary.remise < 0 && item.total > 0) {
        const remiseRatio = Math.min(1, Math.abs(globalServicesSummary.remise) / item.total);
        const remiseAngleSpan = angleSpan * remiseRatio;
        const remiseEndAngle = startAngle + remiseAngleSpan;
        const rBiteInner = 56;
        const rBiteOuter = 76; // Inner half of the wedge eaten away
        const rDiff = remiseEndAngle - startAngle;
        const isRemiseLargeArc = rDiff > Math.PI ? 1 : 0;

        const rx1 = cx + rBiteOuter * Math.cos(startAngle);
        const ry1 = cy + rBiteOuter * Math.sin(startAngle);
        const rx2 = cx + rBiteOuter * Math.cos(remiseEndAngle);
        const ry2 = cy + rBiteOuter * Math.sin(remiseEndAngle);
        const rx3 = cx + rBiteInner * Math.cos(remiseEndAngle);
        const ry3 = cy + rBiteInner * Math.sin(remiseEndAngle);
        const rx4 = cx + rBiteInner * Math.cos(startAngle);
        const ry4 = cy + rBiteInner * Math.sin(startAngle);
        remiseOverlayPath = `M ${rx1} ${ry1} A ${rBiteOuter} ${rBiteOuter} 0 ${isRemiseLargeArc} 1 ${rx2} ${ry2} L ${rx3} ${ry3} A ${rBiteInner} ${rBiteInner} 0 ${isRemiseLargeArc} 0 ${rx4} ${ry4} Z`;
      }

      return {
        ...item,
        startAngle,
        endAngle,
        path,
        remiseOverlayPath
      };
    });
  }, [globalServicesSummary]);

  // Global period technician aggregations for Net Margin Donut Chart
  const globalMargeByTech = React.useMemo(() => {
    const techMap: Record<string, { total: number; normal: number; trsh: number }> = {};
    margeTechChart.forEach(b => {
      b.techs.forEach(t => {
        if (!techMap[t.techId]) techMap[t.techId] = { total: 0, normal: 0, trsh: 0 };
        const unified = t.total + (t.pending || 0);
        techMap[t.techId].total += unified;
        techMap[t.techId].normal += t.normal + (t.pending || 0);
        techMap[t.techId].trsh += t.trsh;
      });
    });

    const getTechOrder = (tId: string) => {
      if (tId === "unassigned" || tId === "none") return 9999;
      const idx = technicians.findIndex(t => t.id === tId);
      return idx !== -1 ? idx : 999;
    };

    const totalUnifiedMarge = Object.values(techMap).reduce((acc, t) => acc + Math.max(0, t.total), 0);

    return Object.keys(techMap)
      .map(tId => {
        const info = getTechColorInfo(tId, technicians);
        const t = techMap[tId];
        return {
          id: tId,
          name: info.name,
          color: info.color,
          trshColor: info.trshColor,
          total: t.total,
          pending: 0,
          potential: t.total,
          normal: t.normal,
          trsh: t.trsh,
          percentage: totalUnifiedMarge > 0 ? (Math.max(0, t.total) / totalUnifiedMarge) * 100 : 0,
          targetPercentage: activeMargeTarget > 0 ? (Math.max(0, t.total) / activeMargeTarget) * 100 : 0
        };
      })
      .filter(t => t.total > 0)
      .sort((a, b) => getTechOrder(a.id) - getTechOrder(b.id));
  }, [margeTechChart, technicians, activeMargeTarget]);

  const totalMargeAmount = React.useMemo(() => {
    return globalMargeByTech.reduce((acc, item) => acc + item.total, 0);
  }, [globalMargeByTech]);

  const totalMargePendingAmount = 0;
  const totalMargePotentialAmount = totalMargeAmount;

  const margeTargetPct = React.useMemo(() => {
    if (activeMargeTarget <= 0) return 100;
    return (totalMargeAmount / activeMargeTarget) * 100;
  }, [totalMargeAmount, activeMargeTarget]);

  const isMargeTargetMet = activeMargeTarget > 0 && totalMargeAmount >= activeMargeTarget;

  const margeDonutSlices = React.useMemo(() => {
    if (totalMargeAmount <= 0) return [];

    const effectiveTarget = activeMargeTarget > 0 ? activeMargeTarget : totalMargeAmount;
    const referenceBase = totalMargeAmount >= effectiveTarget ? totalMargeAmount : effectiveTarget;

    const rawItems: Array<{
      id: string;
      techId: string;
      name: string;
      baseName: string;
      color: string;
      total: number;
      targetPct: number;
      sharePct: number;
      isTrsh: boolean;
      isPending: boolean;
    }> = [];

    globalMargeByTech.forEach(item => {
      if (item.total > 0) {
        rawItems.push({
          id: item.id,
          techId: item.id,
          name: item.name,
          baseName: item.name,
          color: item.color,
          total: item.total,
          targetPct: item.targetPercentage,
          sharePct: item.percentage,
          isTrsh: false,
          isPending: false
        });
      }
    });

    let currentAngle = -Math.PI / 2;
    const cx = 110;
    const cy = 110;
    const rInner = 56;
    const rOuter = 92;

    return rawItems.map((item) => {
      const fraction = item.total / referenceBase;
      const angleSpan = fraction * 2 * Math.PI;
      const startAngle = currentAngle;
      const endAngle = currentAngle + angleSpan;
      currentAngle = endAngle;

      const diff = endAngle - startAngle;
      let path = "";

      if (diff >= 2 * Math.PI - 0.0001) {
        const midAngle = startAngle + Math.PI;
        const x1 = cx + rOuter * Math.cos(startAngle);
        const y1 = cy + rOuter * Math.sin(startAngle);
        const x2 = cx + rOuter * Math.cos(midAngle);
        const y2 = cy + rOuter * Math.sin(midAngle);
        const x3 = cx + rInner * Math.cos(midAngle);
        const y3 = cy + rInner * Math.sin(midAngle);
        const x4 = cx + rInner * Math.cos(startAngle);
        const y4 = cy + rInner * Math.sin(startAngle);
        path = `M ${x1} ${y1} A ${rOuter} ${rOuter} 0 0 1 ${x2} ${y2} A ${rOuter} ${rOuter} 0 0 1 ${x1} ${y1} M ${x4} ${y4} A ${rInner} ${rInner} 0 0 0 ${x3} ${y3} A ${rInner} ${rInner} 0 0 0 ${x4} ${y4} Z`;
      } else {
        const isLargeArc = diff > Math.PI ? 1 : 0;
        const x1 = cx + rOuter * Math.cos(startAngle);
        const y1 = cy + rOuter * Math.sin(startAngle);
        const x2 = cx + rOuter * Math.cos(endAngle);
        const y2 = cy + rOuter * Math.sin(endAngle);
        const x3 = cx + rInner * Math.cos(endAngle);
        const y3 = cy + rInner * Math.sin(endAngle);
        const x4 = cx + rInner * Math.cos(startAngle);
        const y4 = cy + rInner * Math.sin(startAngle);
        path = `M ${x1} ${y1} A ${rOuter} ${rOuter} 0 ${isLargeArc} 1 ${x2} ${y2} L ${x3} ${y3} A ${rInner} ${rInner} 0 ${isLargeArc} 0 ${x4} ${y4} Z`;
      }

      return {
        ...item,
        startAngle,
        endAngle,
        path
      };
    });
  }, [globalMargeByTech, totalMargeAmount, activeMargeTarget]);

  const updateWidgetColor = (key: string, color: string) => {
    setWidgetColors(prev => {
      const updated = { ...prev, [key]: color };
      if (typeof window !== "undefined") {
        localStorage.setItem("gip_stats_widget_colors", JSON.stringify(updated));
      }
      supabase.from("app_settings" as any).upsert({
        key: "stats_widget_colors",
        value: updated,
        updated_at: new Date().toISOString()
      }).then();
      return updated;
    });
  };

  const resetWidgetColor = (key: string) => {
    const def = DEFAULT_WIDGET_COLORS[key] || "#10b981";
    updateWidgetColor(key, def);
  };

  const handleMoveStat = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= statWidgets.length) return;
    const nextList = [...statWidgets];
    const [moved] = nextList.splice(index, 1);
    nextList.splice(targetIdx, 0, moved);
    setStatWidgets(nextList);
    if (typeof window !== "undefined") {
      localStorage.setItem("gip_stats_stat_order", JSON.stringify(nextList));
    }
    supabase.from("app_settings" as any).upsert({
      key: "stats_stat_order",
      value: nextList,
      updated_at: new Date().toISOString()
    }).then();
  };

  const handleDropStat = (targetKey: string) => {
    if (!draggedStatKey || draggedStatKey === targetKey) {
      setDraggedStatKey(null);
      setDragOverStatKey(null);
      return;
    }
    const fromIdx = statWidgets.indexOf(draggedStatKey);
    const toIdx = statWidgets.indexOf(targetKey);
    if (fromIdx === -1 || toIdx === -1) return;
    const nextList = [...statWidgets];
    nextList[fromIdx] = targetKey;
    nextList[toIdx] = draggedStatKey;
    setStatWidgets(nextList);
    if (typeof window !== "undefined") {
      localStorage.setItem("gip_stats_stat_order", JSON.stringify(nextList));
    }
    supabase.from("app_settings" as any).upsert({
      key: "stats_stat_order",
      value: nextList,
      updated_at: new Date().toISOString()
    }).then();
    setDraggedStatKey(null);
    setDragOverStatKey(null);
  };

  const handleDropChart = (targetKey: string, targetSection: 'top' | 'bottom') => {
    if (!draggedChartKey || draggedChartKey === targetKey) {
      setDraggedChartKey(null);
      setDragOverChartKey(null);
      return;
    }

    const isDraggedInTop = topChartWidgets.includes(draggedChartKey);
    const isTargetInTop = targetSection === 'top';

    if (isDraggedInTop && isTargetInTop) {
      const fromIdx = topChartWidgets.indexOf(draggedChartKey);
      const toIdx = topChartWidgets.indexOf(targetKey);
      const nextList = [...topChartWidgets];
      const [moved] = nextList.splice(fromIdx, 1);
      nextList.splice(toIdx, 0, moved);
      setTopChartWidgets(nextList);
      if (typeof window !== "undefined") localStorage.setItem("gip_stats_top_chart_order", JSON.stringify(nextList));
      supabase.from("app_settings" as any).upsert({ key: "stats_top_chart_order", value: nextList, updated_at: new Date().toISOString() }).then();
    } else if (!isDraggedInTop && !isTargetInTop) {
      const fromIdx = bottomChartWidgets.indexOf(draggedChartKey);
      const toIdx = bottomChartWidgets.indexOf(targetKey);
      const nextList = [...bottomChartWidgets];
      const [moved] = nextList.splice(fromIdx, 1);
      nextList.splice(toIdx, 0, moved);
      setBottomChartWidgets(nextList);
      if (typeof window !== "undefined") localStorage.setItem("gip_stats_bottom_chart_order", JSON.stringify(nextList));
      supabase.from("app_settings" as any).upsert({ key: "stats_bottom_chart_order", value: nextList, updated_at: new Date().toISOString() }).then();
    } else if (isDraggedInTop && !isTargetInTop) {
      const topIdx = topChartWidgets.indexOf(draggedChartKey);
      const bottomIdx = bottomChartWidgets.indexOf(targetKey);
      const nextTop = [...topChartWidgets];
      const nextBottom = [...bottomChartWidgets];
      nextTop[topIdx] = targetKey;
      nextBottom[bottomIdx] = draggedChartKey;
      setTopChartWidgets(nextTop);
      setBottomChartWidgets(nextBottom);
      if (typeof window !== "undefined") {
        localStorage.setItem("gip_stats_top_chart_order", JSON.stringify(nextTop));
        localStorage.setItem("gip_stats_bottom_chart_order", JSON.stringify(nextBottom));
      }
      supabase.from("app_settings" as any).upsert({ key: "stats_top_chart_order", value: nextTop, updated_at: new Date().toISOString() }).then();
      supabase.from("app_settings" as any).upsert({ key: "stats_bottom_chart_order", value: nextBottom, updated_at: new Date().toISOString() }).then();
    } else if (!isDraggedInTop && isTargetInTop) {
      const bottomIdx = bottomChartWidgets.indexOf(draggedChartKey);
      const topIdx = topChartWidgets.indexOf(targetKey);
      const nextTop = [...topChartWidgets];
      const nextBottom = [...bottomChartWidgets];
      nextTop[topIdx] = draggedChartKey;
      nextBottom[bottomIdx] = targetKey;
      setTopChartWidgets(nextTop);
      setBottomChartWidgets(nextBottom);
      if (typeof window !== "undefined") {
        localStorage.setItem("gip_stats_top_chart_order", JSON.stringify(nextTop));
        localStorage.setItem("gip_stats_bottom_chart_order", JSON.stringify(nextBottom));
      }
      supabase.from("app_settings" as any).upsert({ key: "stats_top_chart_order", value: nextTop, updated_at: new Date().toISOString() }).then();
      supabase.from("app_settings" as any).upsert({ key: "stats_bottom_chart_order", value: nextBottom, updated_at: new Date().toISOString() }).then();
    }

    setDraggedChartKey(null);
    setDragOverChartKey(null);
  };

  const renderChartHandle = (chartKey: string) => (
    <div 
      className="flex items-center gap-1.5 shrink-0 select-none"
      onClick={(e) => e.stopPropagation()}
    >
      <div 
        className="p-1 text-[#8b949e]/60 hover:text-white transition-colors cursor-grab active:cursor-grabbing rounded-md hover:bg-[#21262d]"
        title="Glisser pour déplacer ce graphique"
      >
        <GripVertical className="w-3.5 h-3.5" />
      </div>
      {renderWidgetColorButton(chartKey)}
    </div>
  );

  const renderWidgetColorButton = (key: string) => {
    const currentColor = widgetColors[key] || DEFAULT_WIDGET_COLORS[key] || "#10b981";
    const isOpen = activeColorPicker === key;

    return (
      <div className="relative inline-flex items-center" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setActiveColorPicker(isOpen ? null : key);
          }}
          title="Personnaliser la couleur du widget"
          className="w-5 h-5 rounded-md flex items-center justify-center cursor-pointer transition-all border shrink-0"
          style={{
            background: 'rgba(255, 255, 255, 0.05)',
            borderColor: isOpen ? currentColor : 'rgba(255, 255, 255, 0.12)',
            boxShadow: isOpen ? `0 0 10px ${currentColor}60` : 'none'
          }}
        >
          <span 
            className="w-2.5 h-2.5 rounded-full inline-block transition-transform hover:scale-125"
            style={{ 
              background: currentColor,
              boxShadow: `0 0 6px ${currentColor}aa`
            }} 
          />
        </button>

        {isOpen && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute top-8 right-0 z-50 bg-[#0f172a]/98 backdrop-blur-md border border-white/15 rounded-xl p-3 shadow-2xl w-56 flex flex-col gap-2.5 animate-in fade-in zoom-in-95 duration-150 select-none text-left"
          >
            <div className="flex justify-between items-center pb-1 border-b border-white/10">
              <span className="text-[10px] font-bold text-gray-300 uppercase tracking-wider">
                Couleur Accent
              </span>
              <button
                type="button"
                onClick={() => resetWidgetColor(key)}
                title="Rétablir la couleur par défaut"
                className="text-[10px] text-gray-400 hover:text-white flex items-center gap-1 cursor-pointer transition-colors"
              >
                <RotateCcw className="w-2.5 h-2.5" />
                Défaut
              </button>
            </div>

            <div className="grid grid-cols-6 gap-1.5">
              {WIDGET_COLOR_PRESETS.map((preset) => {
                const isSelected = currentColor.toLowerCase() === preset.value.toLowerCase();
                return (
                  <button
                    key={preset.value}
                    type="button"
                    onClick={() => updateWidgetColor(key, preset.value)}
                    title={preset.label}
                    className="w-6 h-6 rounded-md cursor-pointer transition-all border flex items-center justify-center"
                    style={{
                      background: preset.value,
                      borderColor: isSelected ? '#ffffff' : 'rgba(255, 255, 255, 0.2)',
                      boxShadow: isSelected ? `0 0 8px ${preset.value}` : 'none',
                      transform: isSelected ? 'scale(1.15)' : 'none'
                    }}
                  />
                );
              })}
            </div>

            <div className="flex items-center gap-2 pt-2 border-t border-white/10">
              <input
                type="color"
                value={currentColor}
                onChange={(e) => updateWidgetColor(key, e.target.value)}
                className="w-7 h-6 p-0 border-0 rounded bg-transparent cursor-pointer"
              />
              <span className="text-[11px] text-gray-400 font-mono font-medium">
                {currentColor.toUpperCase()}
              </span>
            </div>
          </div>
        )}
      </div>
    );
  };

  const formatCurrency = (val: number) => `${(val || 0).toFixed(2)} €`;

  const renderStatHandle = (key: string) => (
    <div 
      className="flex items-center gap-1 shrink-0 select-none"
      onClick={(e) => e.stopPropagation()}
    >
      <div 
        className="p-1 text-[#8b949e]/60 hover:text-white transition-colors cursor-grab active:cursor-grabbing rounded-md hover:bg-[#21262d]"
        title="Glisser pour déplacer cet indicateur"
      >
        <GripVertical className="w-3.5 h-3.5" />
      </div>
      {renderWidgetColorButton(key)}
    </div>
  );

  const renderStatCard = (cardKey: string, isWide = false, staggerIdx = 0) => {
    const cardColor = widgetColors[cardKey] || DEFAULT_WIDGET_COLORS[cardKey] || '#10b981';
    const staggerClass = `animate-stat-stagger-${Math.min(staggerIdx, 8)}`;

    const baseCardProps = {
      draggable: true,
      onDragStart: (e: React.DragEvent) => { e.dataTransfer.setData('text/plain', cardKey); setDraggedStatKey(cardKey); },
      onDragOver: (e: React.DragEvent) => { if (!draggedStatKey || draggedStatKey === cardKey) return; e.preventDefault(); if (dragOverStatKey !== cardKey) setDragOverStatKey(cardKey); },
      onDragLeave: () => { if (dragOverStatKey === cardKey) setDragOverStatKey(null); },
      onDrop: (e: React.DragEvent) => { e.preventDefault(); handleDropStat(cardKey); },
      onDragEnd: () => { setDraggedStatKey(null); setDragOverStatKey(null); },
      style: {
        borderColor: dragOverStatKey === cardKey ? cardColor : (cardColor ? `${cardColor}40` : '#30363d'),
        borderStyle: dragOverStatKey === cardKey ? ('dashed' as const) : ('solid' as const)
      }
    };

    if (cardKey === "ca") {
      return (
        <div 
          key={cardKey}
          {...baseCardProps}
          onClick={() => router.push(getInterventionsUrl())}
          className={`${isWide ? "2xl:col-span-2" : ""} stat-card-motion ${staggerClass} bg-[#161b22] border p-4 2xl:p-4 rounded-2xl space-y-2 shadow-lg cursor-pointer flex flex-col justify-between group hover:border-[#484f58] hover:shadow-[0_10px_25px_-5px_rgba(0,0,0,0.6)] ${
            dragOverStatKey === cardKey ? "scale-[1.03] ring-2 ring-emerald-500/80 shadow-2xl z-20" : ""
          } ${draggedStatKey === cardKey ? "opacity-50" : ""}`}
        >
          <div className="space-y-2">
            <div className="h-6 flex items-center justify-between gap-1.5 min-w-0">
              <span className="text-[10px] 2xl:text-[11px] font-bold text-[#8b949e] uppercase tracking-normal flex items-center gap-1.5 whitespace-nowrap truncate group-hover:brightness-125 transition-colors">
                <Euro className="w-3.5 h-3.5 shrink-0 group-hover:scale-110 group-hover:rotate-3 transition-transform duration-200" style={{ color: cardColor }} /> 
                Chiffre d'affaires
              </span>
              {renderStatHandle(cardKey)}
            </div>
            <div className="text-lg sm:text-xl font-black font-mono tracking-tight whitespace-nowrap overflow-hidden text-ellipsis" style={{ color: cardColor }}>
              <AnimatedCounter 
                value={kpis.caProduit} 
                decimals={2} 
                suffix={<span className="text-xs font-bold opacity-70 ml-1">€ HT</span>} 
              />
            </div>
          </div>
          <div className="pt-2 border-t border-[#30363d]/60 text-[10px] text-[#8b949e]">
            Sur la période
          </div>
        </div>
      );
    }

    if (cardKey === "charges") {
      return (
        <div 
          key={cardKey}
          {...baseCardProps}
          className={`${isWide ? "2xl:col-span-2" : ""} stat-card-motion ${staggerClass} bg-[#161b22] border p-4 2xl:p-4 rounded-2xl space-y-2 shadow-lg flex flex-col justify-between group hover:border-[#484f58] hover:shadow-[0_10px_25px_-5px_rgba(0,0,0,0.6)] ${
            dragOverStatKey === cardKey ? "scale-[1.03] ring-2 ring-emerald-500/80 shadow-2xl z-20" : ""
          } ${draggedStatKey === cardKey ? "opacity-50" : ""}`}
        >
          <div className="space-y-2">
            <div className="h-6 flex items-center justify-between gap-1.5 min-w-0">
              <span className="text-[10px] 2xl:text-[11px] font-bold text-[#8b949e] uppercase tracking-normal flex items-center gap-1.5 whitespace-nowrap truncate">
                <Receipt className="w-3.5 h-3.5 shrink-0 group-hover:scale-110 group-hover:rotate-3 transition-transform duration-200" style={{ color: cardColor }} /> 
                Charges
              </span>
              {renderStatHandle(cardKey)}
            </div>
            <div className="text-lg sm:text-xl font-black font-mono tracking-tight whitespace-nowrap overflow-hidden text-ellipsis" style={{ color: cardColor }}>
              <AnimatedCounter 
                value={kpis.totalCharges} 
                decimals={2} 
                suffix={<span className="text-xs font-bold opacity-70 ml-1">€ HT</span>} 
              />
            </div>
          </div>
          <div className="pt-2 border-t border-[#30363d]/60 text-[10px] text-[#8b949e]">
            Sur la période
          </div>
        </div>
      );
    }

    if (cardKey === "marge") {
      return (
        <div 
          key={cardKey}
          {...baseCardProps}
          onClick={() => router.push(getInterventionsUrl())}
          className={`${isWide ? "2xl:col-span-2" : ""} stat-card-motion ${staggerClass} bg-[#161b22] border p-4 2xl:p-4 rounded-2xl space-y-2 shadow-lg cursor-pointer flex flex-col justify-between group hover:border-[#484f58] hover:shadow-[0_10px_25px_-5px_rgba(0,0,0,0.6)] ${
            dragOverStatKey === cardKey ? "scale-[1.03] ring-2 ring-emerald-500/80 shadow-2xl z-20" : ""
          } ${draggedStatKey === cardKey ? "opacity-50" : ""}`}
        >
          <div className="space-y-2">
            <div className="h-6 flex items-center justify-between gap-1.5 min-w-0">
              <span className="text-[10px] 2xl:text-[11px] font-bold text-[#8b949e] uppercase tracking-normal flex items-center gap-1.5 whitespace-nowrap truncate group-hover:brightness-125 transition-colors">
                <TrendingUp className="w-3.5 h-3.5 shrink-0 group-hover:scale-110 group-hover:rotate-3 transition-transform duration-200" style={{ color: cardColor }} /> 
                Marge Brute
              </span>
              {renderStatHandle(cardKey)}
            </div>
            <div className="text-lg sm:text-xl font-black font-mono tracking-tight whitespace-nowrap overflow-hidden text-ellipsis" style={{ color: cardColor }}>
              <AnimatedCounter 
                value={kpis.totalMarge} 
                decimals={2} 
                suffix={<span className="text-xs font-bold opacity-70 ml-1">€ HT</span>} 
              />
            </div>
          </div>
          <div className="pt-2 border-t border-[#30363d]/60 text-[10px] text-[#8b949e] flex justify-between items-center">
            <span>Sur la période</span>
            {kpis.caProduit > 0 && (
              <span className="font-bold font-mono" style={{ color: cardColor }}>
                <AnimatedCounter 
                  value={(kpis.totalMarge / kpis.caProduit) * 100} 
                  decimals={1} 
                  suffix=" %" 
                />
              </span>
            )}
          </div>
        </div>
      );
    }

    if (cardKey === "interventions") {
      return (
        <div 
          key={cardKey}
          {...baseCardProps}
          onClick={() => router.push(getInterventionsUrl())}
          className={`${isWide ? "2xl:col-span-2" : ""} stat-card-motion ${staggerClass} bg-[#161b22] border p-4 2xl:p-4 rounded-2xl space-y-2 shadow-lg cursor-pointer flex flex-col justify-between group hover:border-[#484f58] hover:shadow-[0_10px_25px_-5px_rgba(0,0,0,0.6)] ${
            dragOverStatKey === cardKey ? "scale-[1.03] ring-2 ring-emerald-500/80 shadow-2xl z-20" : ""
          } ${draggedStatKey === cardKey ? "opacity-50" : ""}`}
        >
          <div className="space-y-2">
            <div className="h-6 flex items-center justify-between gap-1.5 min-w-0">
              <span className="text-[10px] 2xl:text-[11px] font-bold text-[#8b949e] uppercase tracking-normal flex items-center gap-1.5 whitespace-nowrap group-hover:brightness-125 transition-colors">
                <Briefcase className="w-3.5 h-3.5 shrink-0 group-hover:scale-110 group-hover:rotate-3 transition-transform duration-200" style={{ color: cardColor }} /> 
                Interventions
              </span>
              {renderStatHandle(cardKey)}
            </div>
            <div className="text-xl sm:text-2xl font-black text-white font-mono tracking-tight whitespace-nowrap">
              <AnimatedCounter 
                value={kpis.nbInterventionsTotal || 0} 
                decimals={0} 
              />
            </div>
          </div>
          <div className="pt-2 border-t border-[#30363d]/60 text-[10px] text-[#8b949e]">
            Total (payées &amp; en attente)
          </div>
        </div>
      );
    }

    if (cardKey === "pending") {
      return (
        <div 
          key={cardKey}
          {...baseCardProps}
          onClick={() => router.push(getInterventionsUrl({ payment: "unpaid" }))}
          className={`${isWide ? "2xl:col-span-2" : ""} stat-card-motion ${staggerClass} bg-[#161b22] border p-4 2xl:p-4 rounded-2xl space-y-2 shadow-lg cursor-pointer flex flex-col justify-between group hover:border-[#484f58] hover:shadow-[0_10px_25px_-5px_rgba(0,0,0,0.6)] ${
            dragOverStatKey === cardKey ? "scale-[1.03] ring-2 ring-emerald-500/80 shadow-2xl z-20" : ""
          } ${draggedStatKey === cardKey ? "opacity-50" : ""}`}
        >
          <div className="space-y-2">
            <div className="h-6 flex items-center justify-between gap-1.5 min-w-0">
              <span className="text-[10px] 2xl:text-[11px] font-bold text-[#8b949e] uppercase tracking-normal flex items-center gap-1.5 whitespace-nowrap group-hover:brightness-125 transition-colors">
                <Clock className="w-3.5 h-3.5 shrink-0 group-hover:scale-110 group-hover:rotate-3 transition-transform duration-200" style={{ color: cardColor }} />
                En attente
              </span>
              <div className="flex items-center gap-1 shrink-0">
                {renderVoirPlus(getInterventionsUrl({ payment: "unpaid" }), "Voir les interventions en attente", true)}
                {renderStatHandle(cardKey)}
              </div>
            </div>
            <div>
              <div className="text-xl sm:text-2xl font-black font-mono tracking-tight leading-none whitespace-nowrap" style={{ color: cardColor }}>
                <AnimatedCounter 
                  value={kpis.nbInterventionsPending || 0} 
                  decimals={0} 
                />
              </div>
              <div className="text-xs font-semibold mt-1.5 whitespace-nowrap" style={{ color: cardColor }}>
                <AnimatedCounter 
                  value={kpis.caPending} 
                  decimals={2} 
                  prefix="+" 
                  suffix=" € à encaisser" 
                />
              </div>
            </div>
          </div>
          <div className="pt-2 border-t border-[#30363d]/60 text-[10px] text-[#8b949e]">
            Non réglées sur la période
          </div>
        </div>
      );
    }

    if (cardKey === "clients") {
      return (
        <div 
          key={cardKey}
          {...baseCardProps}
          onClick={() => router.push(selectedTab === "group" && selectedGroupId !== "none" ? `/clients?group=${selectedGroupId}` : "/clients")}
          className={`${isWide ? "2xl:col-span-2" : ""} stat-card-motion ${staggerClass} bg-[#161b22] border p-4 2xl:p-4 rounded-2xl space-y-2 shadow-lg cursor-pointer flex flex-col justify-between group hover:border-[#484f58] hover:shadow-[0_10px_25px_-5px_rgba(0,0,0,0.6)] ${
            dragOverStatKey === cardKey ? "scale-[1.03] ring-2 ring-emerald-500/80 shadow-2xl z-20" : ""
          } ${draggedStatKey === cardKey ? "opacity-50" : ""}`}
        >
          <div className="space-y-2">
            <div className="h-6 flex items-center justify-between gap-1.5 min-w-0">
              <span className="text-[10px] 2xl:text-[11px] font-bold text-[#8b949e] uppercase tracking-normal flex items-center gap-1.5 whitespace-nowrap truncate group-hover:brightness-125 transition-colors">
                <Users className="w-3.5 h-3.5 shrink-0 group-hover:scale-110 group-hover:rotate-3 transition-transform duration-200" style={{ color: cardColor }} /> 
                Clients concernés
              </span>
              {renderStatHandle(cardKey)}
            </div>
            <div className="text-xl sm:text-2xl font-black text-white font-mono tracking-tight whitespace-nowrap">
              <AnimatedCounter 
                value={kpis.nbClientsConcernes || 0} 
                decimals={0} 
              />
            </div>
          </div>
          <div className="pt-2 border-t border-[#30363d]/60 text-[10px] text-[#8b949e]">
            Ayant au moins une intervention sur la période
          </div>
        </div>
      );
    }

    if (cardKey === "panier_moyen") {
      return (
        <div 
          key={cardKey}
          {...baseCardProps}
          onClick={() => router.push(getInterventionsUrl())}
          className={`${isWide ? "2xl:col-span-2" : ""} stat-card-motion ${staggerClass} bg-[#161b22] border p-4 2xl:p-4 rounded-2xl space-y-2 shadow-lg cursor-pointer flex flex-col justify-between group hover:border-[#484f58] hover:shadow-[0_10px_25px_-5px_rgba(0,0,0,0.6)] ${
            dragOverStatKey === cardKey ? "scale-[1.03] ring-2 ring-emerald-500/80 shadow-2xl z-20" : ""
          } ${draggedStatKey === cardKey ? "opacity-50" : ""}`}
        >
          <div className="space-y-2">
            <div className="h-6 flex items-center justify-between gap-1.5 min-w-0">
              <span className="text-[10px] 2xl:text-[11px] font-bold text-[#8b949e] uppercase tracking-normal flex items-center gap-1.5 whitespace-nowrap truncate group-hover:brightness-125 transition-colors">
                <ShoppingCart className="w-3.5 h-3.5 shrink-0 group-hover:scale-110 group-hover:rotate-3 transition-transform duration-200" style={{ color: cardColor }} /> 
                Panier Moyen
              </span>
              {renderStatHandle(cardKey)}
            </div>
            <div className="text-lg sm:text-xl font-black font-mono tracking-tight whitespace-nowrap overflow-hidden text-ellipsis" style={{ color: cardColor }}>
              <AnimatedCounter 
                value={kpis.panierMoyen} 
                decimals={2} 
                suffix={<span className="text-xs font-bold opacity-70 ml-1">€ HT</span>} 
              />
            </div>
          </div>
          <div className="pt-2 border-t border-[#30363d]/60 text-[10px] text-[#8b949e]">
            CA moyen par bon d'intervention
          </div>
        </div>
      );
    }
    if (cardKey === "objectifs" || cardKey === "ltv") {
      const cardColor = widgetColors.objectifs || widgetColors.ltv || "#f59e0b";
      const targetCAVal = activeCATarget || 0;
      const currentPeriodCA = kpis.caNormal + kpis.caTrsh;
      const targetPercent = targetCAVal > 0 ? (currentPeriodCA / targetCAVal) * 100 : 0;

      return (
        <div 
          key={cardKey}
          {...baseCardProps}
          onClick={() => {
            const init: Record<string, { standardCA: string; standardMarge: string; trshCA: string; trshMarge: string }> = {};
            technicians.forEach(t => {
              const cur = techTargets[t.id] || { standardCA: 0, standardMarge: 0, trshCA: 0, trshMarge: 0 };
              init[t.id] = {
                standardCA: String(cur.standardCA ?? 0),
                standardMarge: String(cur.standardMarge ?? 0),
                trshCA: String(cur.trshCA ?? 0),
                trshMarge: String(cur.trshMarge ?? 0)
              };
            });
            setTempTechTargets(init);
            setTempPeriodMode(targetPeriodMode);
            setIsEditingTarget(prev => !prev);
          }}
          className={`${isWide ? "2xl:col-span-2" : ""} stat-card-motion ${staggerClass} bg-[#161b22] border p-4 2xl:p-4 rounded-2xl space-y-2 shadow-lg cursor-pointer flex flex-col justify-between group hover:border-[#484f58] hover:shadow-[0_10px_25px_-5px_rgba(0,0,0,0.6)] ${
            dragOverStatKey === cardKey ? "scale-[1.03] ring-2 ring-emerald-500/80 shadow-2xl z-20" : ""
          } ${draggedStatKey === cardKey ? "opacity-50" : ""}`}
          style={{
            borderColor: dragOverStatKey === cardKey ? cardColor : (widgetColors.objectifs ? `${cardColor}40` : undefined)
          }}
          title="Cliquer pour configurer les objectifs"
        >
          <div className="space-y-2">
            <div className="h-6 flex items-center justify-between gap-1.5 min-w-0">
              <span className="text-[10px] 2xl:text-[11px] font-bold text-[#8b949e] uppercase tracking-normal flex items-center gap-1.5 whitespace-nowrap truncate group-hover:brightness-125 transition-colors">
                <Target className="w-3.5 h-3.5 shrink-0 group-hover:scale-110 group-hover:rotate-3 transition-transform duration-200" style={{ color: cardColor }} /> 
                Objectifs
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <span 
                  className="text-[10px] text-amber-300 font-mono font-bold bg-amber-950/80 px-2 py-0.5 rounded-full border border-amber-800/60 shadow-inner"
                >
                  {targetPeriodMode === "month" ? `${Math.round(activeMonthlyCATarget).toLocaleString("fr-FR")}€/m` : `${Math.round(activeDailyCATarget).toLocaleString("fr-FR")}€/j`}
                </span>
                {renderStatHandle(cardKey)}
              </div>
            </div>
            <div className="text-lg sm:text-xl font-black font-mono tracking-tight whitespace-nowrap overflow-hidden text-ellipsis" style={{ color: cardColor }}>
              {targetCAVal > 0 ? (
                <AnimatedCounter 
                  value={targetCAVal} 
                  decimals={0} 
                  suffix={<span className="text-xs font-bold opacity-70 ml-1">€ HT</span>} 
                />
              ) : (
                <span className="text-sm font-semibold text-gray-400">Non configuré</span>
              )}
            </div>

            {/* Smooth animated progress bar */}
            {targetCAVal > 0 && (
              <div className="w-full bg-[#0d1117] h-1.5 rounded-full overflow-hidden border border-[#30363d]/50">
                <div 
                  className="h-full rounded-full transition-all duration-700 ease-out"
                  style={{ 
                    width: `${Math.min(targetPercent, 100)}%`, 
                    backgroundColor: targetPercent >= 100 ? '#10b981' : cardColor 
                  }} 
                />
              </div>
            )}
          </div>
          <div className="pt-2 border-t border-[#30363d]/60 text-[10px] text-[#8b949e] flex items-center justify-between font-mono">
            <span className={targetPercent >= 100 ? "text-emerald-400 font-bold" : "text-amber-300 font-bold"}>
              <AnimatedCounter value={targetPercent} decimals={0} suffix="% atteint (" />
              <AnimatedCounter value={currentPeriodCA} decimals={0} suffix=" €)" />
              {targetCAVal > 0 && targetPercent < 100 && (
                <span className="text-amber-400 font-semibold ml-1.5">
                  · Reste : {Math.max(0, targetCAVal - currentPeriodCA).toLocaleString("fr-FR")} €
                </span>
              )}
            </span>
            <span className="text-amber-400/80 group-hover:text-amber-300 text-[9px] underline transition-colors">
              Gérer ⚙
            </span>
          </div>
        </div>
      );
    }

    if (cardKey === "moy_journaliere") {
      return (
        <div 
          key={cardKey}
          {...baseCardProps}
          onClick={() => router.push(getInterventionsUrl())}
          className={`${isWide ? "2xl:col-span-2" : ""} stat-card-motion ${staggerClass} bg-[#161b22] border p-4 2xl:p-4 rounded-2xl space-y-2 shadow-lg cursor-pointer flex flex-col justify-between group hover:border-[#484f58] hover:shadow-[0_10px_25px_-5px_rgba(0,0,0,0.6)] ${
            dragOverStatKey === cardKey ? "scale-[1.03] ring-2 ring-emerald-500/80 shadow-2xl z-20" : ""
          } ${draggedStatKey === cardKey ? "opacity-50" : ""}`}
        >
          <div className="space-y-2">
            <div className="h-6 flex items-center justify-between gap-1.5 min-w-0">
              <span className="text-[10px] 2xl:text-[11px] font-bold text-[#8b949e] uppercase tracking-normal flex items-center gap-1.5 whitespace-nowrap truncate group-hover:brightness-125 transition-colors">
                <Calendar className="w-3.5 h-3.5 shrink-0 group-hover:scale-110 group-hover:rotate-3 transition-transform duration-200" style={{ color: cardColor }} /> 
                Moy. Journalière
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-[10px] text-[#8b949e] font-mono whitespace-nowrap">{businessDaysInPeriod} j ouvrés</span>
                {renderStatHandle(cardKey)}
              </div>
            </div>
            <div className="text-lg sm:text-xl font-black font-mono tracking-tight whitespace-nowrap overflow-hidden text-ellipsis" style={{ color: cardColor }}>
              <AnimatedCounter 
                value={dailyAverageCA} 
                decimals={0} 
                suffix={<span className="text-xs font-bold opacity-70 ml-1">€ HT</span>} 
              />
            </div>
          </div>
          <div className="pt-2 border-t border-[#30363d]/60 text-[10px] text-[#8b949e] flex items-center gap-1.5 font-mono font-bold flex-wrap">
            {dailyAverageDelta >= 0 ? (
              <span className="text-emerald-400 flex items-center gap-0.5">
                <AnimatedCounter value={dailyAverageDelta} decimals={0} prefix="▲ +" suffix=" €/j" />
                <AnimatedCounter value={dailyAverageDeltaPercent} decimals={0} prefix={dailyAverageDeltaPercent >= 0 ? " (+" : " ("} suffix="%)" className="font-normal text-emerald-500/80" />
              </span>
            ) : (
              <span className="text-rose-400 flex items-center gap-0.5">
                <AnimatedCounter value={Math.abs(dailyAverageDelta)} decimals={0} prefix="▼ -" suffix=" €/j" />
                <AnimatedCounter value={dailyAverageDeltaPercent} decimals={0} prefix=" (" suffix="%)" className="font-normal text-rose-500/80" />
              </span>
            )}
            <span className="text-[#8b949e] font-sans font-normal text-[9px]">vs obj. ({targetPeriodMode === "month" ? `${Math.round(activeMonthlyCATarget).toLocaleString("fr-FR")}€/m` : `${Math.round(activeDailyCATarget)}€/j`})</span>
          </div>
        </div>
      );
    }

    return null;
  };


  const renderChartCA = (section: 'top' | 'bottom', inView: boolean = true) => (
    <div 
              key={`${section}-chart_ca`}
              draggable={true}
              onDragStart={(e) => { e.dataTransfer.setData('text/plain', 'chart_ca'); setDraggedChartKey('chart_ca'); }}
              onDragOver={(e) => { if (!draggedChartKey || draggedChartKey === 'chart_ca') return; e.preventDefault(); if (dragOverChartKey !== 'chart_ca') setDragOverChartKey('chart_ca'); }}
              onDragLeave={() => { if (dragOverChartKey === 'chart_ca') setDragOverChartKey(null); }}
              onDrop={(e) => { e.preventDefault(); handleDropChart('chart_ca', section); }}
              onDragEnd={() => { setDraggedChartKey(null); setDragOverChartKey(null); }}
              className={`bg-[#161b22] border rounded-2xl p-6 shadow-xl space-y-4 flex flex-col justify-between transition-all ${
                dragOverChartKey === 'chart_ca' ? "scale-[1.01] ring-2 ring-emerald-500/80 shadow-2xl z-20" : ""
              } ${draggedChartKey === 'chart_ca' ? "opacity-50" : ""}`}
              style={{
                borderColor: dragOverChartKey === 'chart_ca' ? (widgetColors.chart_ca || '#10b981') : (widgetColors.chart_ca ? `${widgetColors.chart_ca}40` : '#30363d'),
                borderStyle: dragOverChartKey === 'chart_ca' ? 'dashed' : 'solid'
              }}
            >
              <div>
                <div className="flex justify-between items-start">
                  <div>
                    <h4 className="font-bold text-white text-sm flex items-center gap-1.5">
                      <Euro className="w-4 h-4" style={{ color: widgetColors.chart_ca || "#10b981" }} /> Chiffre d'Affaires
                    </h4>
                    <p className="text-xs text-[#8b949e]">Chiffre d'affaires présentiel par période — basé sur les <strong className="text-emerald-300 font-semibold">Bénéficiaires (Réalisation)</strong></p>
                  </div>
                  <div className="flex items-center gap-2">
                    {renderVoirPlus(getInterventionsUrl())}
                    {renderChartHandle("chart_ca")}
                    <div className="flex items-center gap-1 bg-[#0d1117] border border-[#30363d] p-1 rounded-xl">
                      <button
                        type="button"
                        onClick={() => setCaViewMode("bars")}
                        className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                          caViewMode === "bars" ? "bg-emerald-600 text-white shadow-md" : "text-[#8b949e] hover:text-white"
                        }`}
                        title="Vue Barres chronologiques"
                      >
                        <BarChart3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setCaViewMode("pie")}
                        className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                          caViewMode === "pie" ? "bg-emerald-600 text-white shadow-md" : "text-[#8b949e] hover:text-white"
                        }`}
                        title="Vue Camembert global (Période)"
                      >
                        <PieChart className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {caViewMode === "bars" ? (
                (() => {
                  const maxPos = Math.max(0, ...caBeneficiaireChart.map(c => c.total + (c.pendingTotal || 0)));
                  const minNeg = Math.min(0, ...caBeneficiaireChart.map(c => c.total));
                  
                  // Compute nice round scale (e.g. 500, 1000, 1500, 2000, 2500)
                  const highest = Math.max(bucketCATarget || 0, maxPos, 100);
                  let step = 100;
                  if (highest > 10000) step = 2000;
                  else if (highest > 5000) step = 1000;
                  else if (highest > 2000) step = 500;
                  else if (highest > 800) step = 250;
                  else if (highest > 300) step = 100;
                  else if (highest > 100) step = 50;
                  else step = 25;

                  const yMax = Math.ceil(highest / step) * step;
                  const yMin = minNeg < 0 ? Math.floor(minNeg / step) * step : 0;
                  const totalSpan = Math.max(1, yMax - yMin);
                  const zeroBaselinePct = yMin < 0 ? ((-yMin) / totalSpan) * 100 : 0;
                  const getPct = (val: number) => ((val - yMin) / totalSpan) * 100;
                  const getBarHeightPct = (val: number) => (Math.abs(val) / totalSpan) * 100;

                  const ticks: number[] = [];
                  for (let v = yMin; v <= yMax; v += step) {
                    ticks.push(v);
                  }

                  const targetPct = getPct(bucketCATarget);

                  return (
                    <div className="flex items-stretch h-56 mt-6 mb-8 border-b border-[#30363d] overflow-visible">
                      {/* Dedicated Left Y-Axis Gutter */}
                      <div className="w-12 sm:w-14 shrink-0 relative select-none pointer-events-none pr-1.5 text-right">
                        <div className="relative w-full h-full">
                          {ticks.map((tVal) => (
                            <span
                              key={tVal}
                              style={{ bottom: `${getPct(tVal)}%` }}
                              className={`absolute right-0 text-[8px] font-mono -translate-y-1/2 ${
                                tVal === 0 ? "text-[#8b949e] font-bold" : tVal < 0 ? "text-rose-400" : "text-[#8b949e]/80"
                              }`}
                            >
                              {tVal >= 1000 || tVal <= -1000 ? `${(tVal / 1000).toFixed(1)}k` : tVal} €
                            </span>
                          ))}
                        </div>
                      </div>

                      {/* Main Chart Plotting Area */}
                      <div className="flex-1 relative border-l border-[#30363d] px-3 overflow-visible">
                        <div className="relative w-full h-full">
                          {/* Background Horizontal Grid Lines */}
                          {ticks.filter(t => t !== 0).map((tVal) => (
                            <div
                              key={tVal}
                              style={{ bottom: `${getPct(tVal)}%` }}
                              className="absolute left-0 right-0 border-t border-[#30363d]/25 border-dashed z-0 pointer-events-none"
                            />
                          ))}

                          {bucketCATarget > 0 ? (
                            <div 
                              style={{ bottom: `${targetPct}%` }}
                              className="absolute left-0 right-0 h-0 border-t-2 border-dashed border-amber-400/80 z-20 pointer-events-none flex items-center justify-between px-3 transition-all duration-300 overflow-visible"
                            >
                              <div className="bg-amber-950/90 text-amber-300 text-[10px] font-mono font-bold px-2 py-0.5 rounded border border-amber-500/50 shadow-lg flex items-center gap-1.5 -translate-y-1/2 backdrop-blur-sm pointer-events-auto select-none ml-2">
                                <Target className="w-3 h-3 text-amber-400" />
                                <span>Objectif : {bucketCATarget.toLocaleString("fr-FR")} € HT{bucketTargetLabelSuffix}</span>
                              </div>
                              <span className="text-[9px] text-amber-400/80 font-mono -translate-y-1/2 bg-[#161b22]/90 px-1.5 py-0.5 rounded border border-[#30363d] select-none mr-1">
                                {targetPeriodMode === "month" ? `${Math.round(activeMonthlyCATarget).toLocaleString("fr-FR")} €/m` : `${Math.round(activeDailyCATarget)} €/j`}
                              </span>
                            </div>
                          ) : null}

                          <div className="absolute inset-0 flex items-stretch gap-1.5">

                  {caBeneficiaireChart.map((d, idx) => {
                    const isNegative = d.total < 0;
                    const paidAmount = d.total > 0 ? d.total : 0;
                    const pendingAmount = d.pendingTotal && d.pendingTotal > 0 ? d.pendingTotal : 0;
                    const potentialAmount = paidAmount + pendingAmount;

                    const paidPct = paidAmount > 0 ? getBarHeightPct(paidAmount) : 0;
                    const pendingPct = pendingAmount > 0 ? getBarHeightPct(pendingAmount) : 0;
                    const negPct = isNegative ? getBarHeightPct(d.total) : 0;

                    return (
                      <div 
                        key={idx} 
                        className={`flex-1 relative h-full group cursor-pointer hover:z-40 ${
                          d.isToday ? "bg-blue-500/10 rounded-t-lg border-x border-blue-500/30" : ""
                        }`}
                      >
                        {/* Today Marker */}
                        {d.isToday && (
                          <div className="absolute -top-7 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded-full bg-blue-600 border border-blue-400 text-white text-[9px] font-bold shadow-lg shadow-blue-500/40 flex items-center gap-1 z-30 select-none pointer-events-none animate-pulse">
                            <span className="w-1.5 h-1.5 rounded-full bg-cyan-300"></span>
                            <span>Aujourd'hui</span>
                          </div>
                        )}
                        {/* Hover Tooltip */}
                        <div className="absolute -top-12 left-1/2 -translate-x-1/2 bg-[#1c2128] border border-[#30363d] px-2.5 py-1.5 rounded-xl text-[10px] text-white font-mono opacity-0 group-hover:opacity-100 transition-opacity z-50 whitespace-nowrap shadow-2xl pointer-events-none space-y-1 min-w-[175px]">
                          <div className={`font-bold border-b border-[#30363d]/60 pb-0.5 flex items-center justify-between gap-3 ${isNegative ? "text-rose-400 font-black" : "text-white"}`}>
                            <span>{d.label}</span>
                            <span className="text-cyan-400 font-black">
                              {potentialAmount > 0 ? `${potentialAmount.toFixed(2)} €` : `${d.total.toFixed(2)} €`}
                            </span>
                          </div>

                          {pendingAmount > 0 && (
                            <div className="bg-[#0d1117]/80 rounded-lg px-2 py-1 border border-[#30363d]/50 space-y-0.5 text-[9px]">
                              <div className="flex items-center justify-between text-emerald-400">
                                <span className="flex items-center gap-1 font-medium">✓ Encaissé :</span>
                                <span className="font-bold">{paidAmount.toFixed(2)} €</span>
                              </div>
                              <div className="flex items-center justify-between text-[#8b949e]">
                                <span className="flex items-center gap-1 font-medium">⏳ En attente :</span>
                                <span className="font-bold text-amber-300">+{pendingAmount.toFixed(2)} €</span>
                              </div>
                            </div>
                          )}

                          {d.techs.length > 0 ? (
                            <div className="space-y-0.5">
                              {d.techs.map((t, ti) => (
                                <div key={ti} className="flex items-center justify-between gap-2 text-[9px]">
                                  <div className="flex items-center gap-1">
                                    <span className="w-2 h-2 rounded-full inline-block shrink-0" style={{ backgroundColor: t.color }} />
                                    <span className="truncate">{t.name}:</span>
                                  </div>
                                  <span className={`font-bold ${t.total < 0 ? "text-rose-400" : ""}`}>
                                    {t.total.toFixed(2)}€
                                    {t.pending && t.pending > 0 ? (
                                      <span className="text-[#8b949e] font-normal text-[8px] ml-1">
                                        (+{t.pending.toFixed(2)}€ att.)
                                      </span>
                                    ) : null}
                                  </span>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="text-[#8b949e] text-[9px]">Aucun CA bénéficiaire</div>
                          )}
                        </div>

                        {/* Positive Stacked Bar Container (Paid) */}
                        {!isNegative && paidPct > 0 && (
                          <div 
                            style={{ 
                              height: `${paidPct}%`,
                              bottom: `${zeroBaselinePct}%`
                            }} 
                            className={`absolute left-0 right-0 flex flex-col-reverse justify-start overflow-hidden transition-all ${
                              pendingPct > 0 ? "rounded-b" : "rounded-t"
                            }`}
                          >
                            {d.techs.filter(t => t.total > 0).map((t, ti) => {
                              const techSliceHeight = paidAmount > 0 ? (t.total / paidAmount) * 100 : 0;
                              return (
                                <div
                                  key={ti}
                                  style={{ height: `${techSliceHeight}%` }}
                                  className="w-full flex flex-col justify-end transition-all"
                                >
                                  <div
                                    style={{ backgroundColor: t.color }}
                                    className="w-full h-full min-h-[2px] transition-all hover:brightness-125"
                                    title={`${t.name}: ${t.total.toFixed(2)}€`}
                                  />
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* Positive Ghost/Pending Bar (Unpaid Extension) */}
                        {!isNegative && pendingPct > 0 && (
                          <div 
                            style={{ 
                              height: `${pendingPct}%`,
                              bottom: `${zeroBaselinePct + paidPct}%`
                            }} 
                            className="absolute left-0 right-0 rounded-t overflow-hidden border-x border-t border-amber-400/80 border-dashed bg-gradient-to-t from-amber-500/20 to-amber-400/35 backdrop-blur-xs flex items-center justify-center transition-all group-hover:border-amber-300 group-hover:bg-amber-400/30"
                            title={`En attente (Non payé): +${pendingAmount.toFixed(2)}€`}
                          >
                            <div 
                              className="absolute inset-0 opacity-25 pointer-events-none"
                              style={{
                                backgroundImage: 'repeating-linear-gradient(45deg, transparent, transparent 4px, rgba(255,255,255,0.15) 4px, rgba(255,255,255,0.15) 8px)'
                              }}
                            />
                            {pendingPct >= 10 && (
                              <span className="text-[7px] text-amber-300 font-mono font-bold select-none opacity-90 z-10">
                                ⏳
                              </span>
                            )}
                          </div>
                        )}

                        {/* Negative Bar Container */}
                        {isNegative && (
                          <div 
                            style={{ 
                              height: `${negPct}%`,
                              top: `${100 - zeroBaselinePct}%`
                            }} 
                            className="absolute left-0 right-0 flex flex-col justify-start rounded-b overflow-hidden transition-all bg-gradient-to-b from-rose-500 to-rose-700 border border-rose-400 shadow-[0_0_12px_rgba(244,63,94,0.6)] z-20 group-hover:brightness-125"
                            title={`Journée négative: ${d.total.toFixed(2)} €`}
                          >
                            <div className="w-full h-full flex items-center justify-center font-mono font-black text-[9px] text-white select-none">
                              -
                            </div>
                          </div>
                        )}

                        {/* Hover Date Indicator */}
                        <span className="absolute -bottom-6 left-1/2 -translate-x-1/2 text-[9px] text-cyan-300 font-mono text-center font-bold bg-[#161b22] px-1 py-0.5 rounded border border-cyan-500/40 z-40 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none shadow-lg whitespace-nowrap">
                          {d.label}
                        </span>

                        {(() => {
                          let showLabel = false;
                          if (granularity === "day") showLabel = idx % 7 === 0;
                          else if (granularity === "week") showLabel = idx % 4 === 0;
                          else if (granularity === "month") showLabel = idx % 3 === 0;
                          else if (granularity === "quarter") showLabel = idx % 4 === 0;
                          else showLabel = true;

                          return showLabel ? (
                            <span className="absolute -bottom-6 left-1/2 -translate-x-1/2 text-[8px] text-[#8b949e] font-mono text-center rotate-12 origin-left truncate w-8 group-hover:opacity-0">
                              {d.label}
                            </span>
                          ) : null;
                        })()}
                      </div>
                    );
                  })}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()
              ) : (
                /* Mode Camembert / Donut Chart Global Bénéficiaires */
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center py-2 min-h-[240px]">
                  <div className="sm:col-span-6 flex justify-center items-center">
                    <div className="relative w-48 h-48 flex items-center justify-center">
                      <svg 
                        viewBox="0 0 220 220" 
                        className={`w-48 h-48 overflow-visible relative transition-all duration-300 ${
                          isCaTargetMet ? "drop-shadow-[0_0_7px_rgba(16,185,129,0.40)]" : ""
                        }`}
                      >
                        <defs>
                          <mask id={`ca-donut-mask-${section}`}>
                            <rect width="220" height="220" fill="black" />
                            <circle
                              cx="110"
                              cy="110"
                              r="74"
                              fill="none"
                              stroke="white"
                              strokeWidth="42"
                              strokeDasharray="465"
                              strokeDashoffset={(caPieAnimated && inView) ? Math.max(0, 465 - (Math.min(caTargetPct, 100) / 100) * 465) : 465}
                              transform="rotate(-90 110 110)"
                              strokeLinecap="round"
                              style={{ transition: 'stroke-dashoffset 900ms cubic-bezier(0.16, 1, 0.3, 1)' }}
                            />
                          </mask>
                        </defs>

                        {/* Concentric Green Radiation Glow when Objective >= 100% */}
                        {isCaTargetMet && (
                          <g 
                            className={`pointer-events-none select-none transition-all duration-700 ${(caPieAnimated && inView) ? "animate-radiation-unlock" : "opacity-0"}`} 
                            style={{ transformOrigin: "110px 110px", transformBox: "fill-box" }}
                          >
                            <circle
                              cx="110"
                              cy="110"
                              r="96"
                              fill="#10b981"
                              fillOpacity="0.10"
                              className="animate-pulse"
                            />
                            <circle
                              cx="110"
                              cy="110"
                              r="97"
                              fill="none"
                              stroke="#10b981"
                              strokeWidth="1.5"
                              strokeOpacity="0.35"
                              className="animate-pulse"
                              style={{ filter: "drop-shadow(0 0 8px rgba(16,185,129,0.45))" }}
                            />
                          </g>
                        )}

                        {/* Dark unfilled track for completion bar */}
                        <circle cx="110" cy="110" r="74" fill="none" stroke="#21262d" strokeWidth="36">
                          {activeCATarget > 0 && !isCaTargetMet && (
                            <title>Reste à réaliser : {(Math.max(0, activeCATarget - totalCaAmount)).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} € HT</title>
                          )}
                        </circle>

                        <g mask={`url(#ca-donut-mask-${section})`}>
                          {caDonutSlices.map((slice, idx) => (
                            <path
                              key={slice.id}
                              d={slice.path}
                              fill={slice.color}
                              className="cursor-pointer transition-all duration-200 hover:opacity-90"
                              style={{
                                transformOrigin: "110px 110px",
                                transform: hoveredCaPieIndex === idx ? "scale(1.05)" : "scale(1)",
                                filter: hoveredCaPieIndex === idx ? `drop-shadow(0 0 10px ${slice.color}95)` : "none"
                              }}
                              onMouseEnter={() => setHoveredCaPieIndex(idx)}
                              onMouseLeave={() => setHoveredCaPieIndex(null)}
                            />
                          ))}
                        </g>

                        <g className="pointer-events-none select-none">
                          {hoveredCaPieIndex !== null && caDonutSlices[hoveredCaPieIndex] ? (
                            <>
                              <text x="110" y="86" textAnchor="middle" fill="#ffffff" fontSize="11" fontWeight="bold">
                                {caDonutSlices[hoveredCaPieIndex].name}
                              </text>
                              <text x="110" y="108" textAnchor="middle" fill={caDonutSlices[hoveredCaPieIndex].color} fontSize="21" fontWeight="900" fontFamily="monospace">
                                {caDonutSlices[hoveredCaPieIndex].targetPct.toFixed(0)}%
                              </text>
                              <text x="110" y="126" textAnchor="middle" fill="#ffffff" fontSize="12.5" fontWeight="800" fontFamily="monospace">
                                {caDonutSlices[hoveredCaPieIndex].total.toFixed(2)} € HT
                              </text>
                              <text x="110" y="140" textAnchor="middle" fill="#8b949e" fontSize="8.5" fontFamily="monospace">
                                ({caDonutSlices[hoveredCaPieIndex].sharePct.toFixed(1)}% du CA total)
                              </text>
                            </>
                          ) : (
                            <>
                              <text 
                                x="110" 
                                y="102" 
                                textAnchor="middle" 
                                fill={isCaTargetMet ? "#34d399" : "#ffffff"} 
                                fontSize="24" 
                                fontWeight="900" 
                                fontFamily="monospace"
                              >
                                {caTargetPct.toFixed(0)}%
                              </text>
                              <text 
                                x="110" 
                                y="124" 
                                textAnchor="middle" 
                                fill={isCaTargetMet ? "#10b981" : "#e2e8f0"} 
                                fontSize="13" 
                                fontWeight="800" 
                                fontFamily="monospace"
                              >
                                {totalCaAmount.toFixed(2)} € HT
                              </text>
                            </>
                          )}
                        </g>
                      </svg>
                    </div>
                  </div>

                  <div className="sm:col-span-6 flex flex-col justify-between gap-3 min-h-[192px]">
                    <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                      {globalCaByTech.map((item) => {
                        const sliceIdx = caDonutSlices.findIndex(s => s.techId === item.id);
                        const isHovered = hoveredCaPieIndex !== null && caDonutSlices[hoveredCaPieIndex]?.techId === item.id;
                        return (
                          <div
                            key={item.id}
                            onClick={() => router.push(getInterventionsUrl({ techId: item.id }))}
                            onMouseEnter={() => { if (sliceIdx !== -1) setHoveredCaPieIndex(sliceIdx); }}
                            onMouseLeave={() => setHoveredCaPieIndex(null)}
                            className={`flex items-center justify-between p-2 rounded-xl border text-xs cursor-pointer transition-all group/tech ${
                              isHovered
                                ? "bg-[#21262d] border-[#484f58] text-white shadow-md"
                                : "bg-[#0d1117] border-[#30363d]/60 text-gray-300 hover:border-[#484f58]"
                            }`}
                          >
                            <div className="flex items-center gap-2 truncate">
                              <span
                                className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                                style={{ backgroundColor: item.color }}
                              />
                              <span className="truncate font-medium">
                                {item.name}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 flex-shrink-0 font-mono">
                              <div className="flex items-center gap-1.5">
                                <span className="font-bold text-white">{item.total.toFixed(2)} €</span>
                                <span className={`text-[10px] font-bold ${item.targetPercentage >= 100 ? "text-emerald-400" : "text-[#8b949e]"}`}>
                                  ({item.targetPercentage.toFixed(0)}% obj)
                                </span>
                              </div>
                              <Link
                                href={getInterventionsUrl({ techId: item.id })}
                                className="p-1 text-[#8b949e] hover:text-emerald-400 opacity-60 hover:opacity-100 hover:bg-[#161b22] rounded transition-all"
                                title={`Voir les interventions de ${item.name}`}
                                onClick={(e) => e.stopPropagation()}
                              >
                                <ArrowUpRight className="w-3.5 h-3.5" />
                              </Link>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Encart Reste à gagner sur le côté */}
                    {activeCATarget > 0 && (
                      <div className={`p-3 rounded-xl border transition-all ${
                        !isCaTargetMet
                          ? "bg-amber-950/25 border-amber-800/50 shadow-[0_4px_20px_-4px_rgba(245,158,11,0.15)]"
                          : "bg-emerald-950/25 border-emerald-800/50 shadow-[0_4px_20px_-4px_rgba(16,185,129,0.15)]"
                      }`}>
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className={`w-2 h-2 rounded-full shrink-0 ${!isCaTargetMet ? "bg-amber-400 animate-pulse" : "bg-emerald-400"}`} />
                            <span className="text-[11px] font-bold text-gray-200 uppercase tracking-wider truncate">
                              {!isCaTargetMet ? "Reste à gagner" : "Objectif de la période"}
                            </span>
                          </div>
                          <span className={`text-[11px] font-mono font-bold shrink-0 ${!isCaTargetMet ? "text-amber-400" : "text-emerald-400"}`}>
                            {caTargetPct.toFixed(0)}% atteint
                          </span>
                        </div>

                        <div className="mt-1.5 flex items-baseline justify-between gap-2 font-mono">
                          <div className="text-base sm:text-lg font-black tracking-tight" style={{ color: !isCaTargetMet ? "#fbbf24" : "#34d399" }}>
                            {!isCaTargetMet ? (
                              <>
                                {(Math.max(0, activeCATarget - totalCaAmount)).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} <span className="text-xs font-bold opacity-75">€ HT</span>
                              </>
                            ) : (
                              <span className="text-sm font-bold text-emerald-300">Objectif atteint ! 🎉</span>
                            )}
                          </div>
                          <div className="text-[10px] text-[#8b949e] shrink-0">
                            sur {activeCATarget.toLocaleString("fr-FR")} € HT
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Technicians Color Legend */}
              <div className="pt-2 border-t border-[#30363d]/40 flex flex-wrap items-center justify-center gap-3 text-[10px] text-[#8b949e]">
                {technicians.map(t => {
                  const info = getTechColorInfo(t.id, technicians);
                  return (
                    <div key={t.id} className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: info.color }} />
                      <span className="font-medium text-gray-300">{info.name}</span>
                    </div>
                  );
                })}
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-slate-500" />
                  <span className="font-medium text-[#8b949e]">Non assigné</span>
                </div>
              </div>
            </div>
  );

  const renderChartMarge = (section: 'top' | 'bottom', inView: boolean = true) => (
    <div 
              key={`${section}-chart_marge`}
              draggable={true}
              onDragStart={(e) => { e.dataTransfer.setData('text/plain', 'chart_marge'); setDraggedChartKey('chart_marge'); }}
              onDragOver={(e) => { if (!draggedChartKey || draggedChartKey === 'chart_marge') return; e.preventDefault(); if (dragOverChartKey !== 'chart_marge') setDragOverChartKey('chart_marge'); }}
              onDragLeave={() => { if (dragOverChartKey === 'chart_marge') setDragOverChartKey(null); }}
              onDrop={(e) => { e.preventDefault(); handleDropChart('chart_marge', section); }}
              onDragEnd={() => { setDraggedChartKey(null); setDragOverChartKey(null); }}
              className={`bg-[#161b22] border rounded-2xl p-6 shadow-xl space-y-4 flex flex-col justify-between transition-all ${
                dragOverChartKey === 'chart_marge' ? "scale-[1.01] ring-2 ring-emerald-500/80 shadow-2xl z-20" : ""
              } ${draggedChartKey === 'chart_marge' ? "opacity-50" : ""}`}
              style={{
                borderColor: dragOverChartKey === 'chart_marge' ? (widgetColors.chart_marge || '#10b981') : (widgetColors.chart_marge ? `${widgetColors.chart_marge}40` : '#30363d'),
                borderStyle: dragOverChartKey === 'chart_marge' ? 'dashed' : 'solid'
              }}
            >
              <div>
                <div className="flex justify-between items-start">
                  <div>
                    <h4 className="font-bold text-white text-sm flex items-center gap-1.5">
                      <Percent className="w-4 h-4" style={{ color: widgetColors.chart_marge || "#10b981" }} /> Marge Brute
                    </h4>
                    <p className="text-xs text-[#8b949e]">Marge dégagée par technicien (100% Presta/Ticket, Marge Produit &amp; Coût Antivirus déduit)</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {renderVoirPlus(getInterventionsUrl())}
                    {renderChartHandle("chart_marge")}
                    <div className="flex items-center gap-1 bg-[#0d1117] border border-[#30363d] p-1 rounded-xl">
                      <button
                        type="button"
                        onClick={() => setMargeViewMode("bars")}
                        className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                          margeViewMode === "bars" ? "bg-emerald-600 text-white shadow-md" : "text-[#8b949e] hover:text-white"
                        }`}
                        title="Vue Barres chronologiques"
                      >
                        <BarChart3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setMargeViewMode("pie")}
                        className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                          margeViewMode === "pie" ? "bg-emerald-600 text-white shadow-md" : "text-[#8b949e] hover:text-white"
                        }`}
                        title="Vue Camembert global (Période)"
                      >
                        <PieChart className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {margeViewMode === "bars" ? (
                (() => {
                  const maxPos = Math.max(0, ...margeTechChart.map(c => c.total + (c.pendingTotal || 0)));
                  const minNeg = Math.min(0, ...margeTechChart.map(c => c.total));

                  const highest = Math.max(bucketMargeTarget || 0, maxPos, 100);
                  let step = 100;
                  if (highest > 10000) step = 2000;
                  else if (highest > 5000) step = 1000;
                  else if (highest > 2000) step = 500;
                  else if (highest > 800) step = 250;
                  else if (highest > 300) step = 100;
                  else if (highest > 100) step = 50;
                  else step = 25;

                  const yMax = Math.ceil(highest / step) * step;
                  const yMin = minNeg < 0 ? Math.floor(minNeg / step) * step : 0;
                  const totalSpan = Math.max(1, yMax - yMin);
                  const zeroBaselinePct = yMin < 0 ? ((-yMin) / totalSpan) * 100 : 0;
                  const getPct = (val: number) => ((val - yMin) / totalSpan) * 100;
                  const getBarHeightPct = (val: number) => (Math.abs(val) / totalSpan) * 100;

                  const ticks: number[] = [];
                  for (let v = yMin; v <= yMax; v += step) {
                    ticks.push(v);
                  }

                  const targetPct = getPct(bucketMargeTarget);

                  return (
                    <div className="flex items-stretch h-56 mt-6 mb-8 border-b border-[#30363d] overflow-visible">
                      {/* Dedicated Left Y-Axis Gutter */}
                      <div className="w-12 sm:w-14 shrink-0 relative select-none pointer-events-none pr-1.5 text-right">
                        <div className="relative w-full h-full">
                          {ticks.map((tVal) => (
                            <span
                              key={tVal}
                              style={{ bottom: `${getPct(tVal)}%` }}
                              className={`absolute right-0 text-[8px] font-mono -translate-y-1/2 ${
                                tVal === 0 ? "text-[#8b949e] font-bold" : tVal < 0 ? "text-rose-400" : "text-[#8b949e]/80"
                              }`}
                            >
                              {tVal >= 1000 || tVal <= -1000 ? `${(tVal / 1000).toFixed(1)}k` : tVal} €
                            </span>
                          ))}
                        </div>
                      </div>

                      {/* Main Chart Plotting Area */}
                      <div className="flex-1 relative border-l border-[#30363d] px-3 overflow-visible">
                        <div className="relative w-full h-full">
                          {/* Background Horizontal Grid Lines */}
                          {ticks.filter(t => t !== 0).map((tVal) => (
                            <div
                              key={tVal}
                              style={{ bottom: `${getPct(tVal)}%` }}
                              className="absolute left-0 right-0 border-t border-[#30363d]/25 border-dashed z-0 pointer-events-none"
                            />
                          ))}

                          {bucketMargeTarget > 0 ? (
                            <div 
                              style={{ bottom: `${targetPct}%` }}
                              className="absolute left-0 right-0 h-0 border-t-2 border-dashed border-emerald-400/80 z-20 pointer-events-none flex items-center justify-between px-3 transition-all duration-300 overflow-visible"
                            >
                              <div className="bg-emerald-950/90 text-emerald-300 text-[10px] font-mono font-bold px-2 py-0.5 rounded border border-emerald-500/50 shadow-lg flex items-center gap-1.5 -translate-y-1/2 backdrop-blur-sm pointer-events-auto select-none ml-2">
                                <Target className="w-3 h-3 text-emerald-400" />
                                <span>Objectif Marge : {bucketMargeTarget.toLocaleString("fr-FR")} € HT{bucketTargetLabelSuffix}</span>
                              </div>
                              <span className="text-[9px] text-emerald-400/80 font-mono -translate-y-1/2 bg-[#161b22]/90 px-1.5 py-0.5 rounded border border-[#30363d] select-none mr-1">
                                {activeDailyMargeTarget} €/j
                              </span>
                            </div>
                          ) : null}

                          <div className="absolute inset-0 flex items-stretch gap-1.5">

                  {margeTechChart.map((d, idx) => {
                    const isNegative = d.total < 0;
                    const paidAmount = d.total > 0 ? d.total : 0;
                    const pendingAmount = d.pendingTotal && d.pendingTotal > 0 ? d.pendingTotal : 0;
                    const potentialAmount = paidAmount + pendingAmount;

                    const paidPct = paidAmount > 0 ? getBarHeightPct(paidAmount) : 0;
                    const pendingPct = pendingAmount > 0 ? getBarHeightPct(pendingAmount) : 0;
                    const negPct = isNegative ? getBarHeightPct(d.total) : 0;

                    return (
                      <div 
                        key={idx} 
                        className={`flex-1 relative h-full group cursor-pointer hover:z-40 ${
                          d.isToday ? "bg-blue-500/10 rounded-t-lg border-x border-blue-500/30" : ""
                        }`}
                      >
                        {/* Today Marker */}
                        {d.isToday && (
                          <div className="absolute -top-7 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded-full bg-blue-600 border border-blue-400 text-white text-[9px] font-bold shadow-lg shadow-blue-500/40 flex items-center gap-1 z-30 select-none pointer-events-none animate-pulse">
                            <span className="w-1.5 h-1.5 rounded-full bg-cyan-300"></span>
                            <span>Aujourd'hui</span>
                          </div>
                        )}
                        {/* Hover Tooltip */}
                        <div className="absolute -top-12 left-1/2 -translate-x-1/2 bg-[#1c2128] border border-[#30363d] px-2.5 py-1.5 rounded-xl text-[10px] text-white font-mono opacity-0 group-hover:opacity-100 transition-opacity z-50 whitespace-nowrap shadow-2xl pointer-events-none space-y-1 min-w-[175px]">
                          <div className={`font-bold border-b border-[#30363d]/60 pb-0.5 flex items-center justify-between gap-3 ${isNegative ? "text-rose-400 font-black" : "text-white"}`}>
                            <span>{d.label}</span>
                            <span className="text-emerald-400 font-black">
                              {potentialAmount > 0 ? `${potentialAmount.toFixed(2)} €` : `${d.total.toFixed(2)} €`}
                            </span>
                          </div>

                          {pendingAmount > 0 && (
                            <div className="bg-[#0d1117]/80 rounded-lg px-2 py-1 border border-[#30363d]/50 space-y-0.5 text-[9px]">
                              <div className="flex items-center justify-between text-emerald-400">
                                <span className="flex items-center gap-1 font-medium">✓ Encaissé :</span>
                                <span className="font-bold">{paidAmount.toFixed(2)} €</span>
                              </div>
                              <div className="flex items-center justify-between text-[#8b949e]">
                                <span className="flex items-center gap-1 font-medium">⏳ En attente :</span>
                                <span className="font-bold text-amber-300">+{pendingAmount.toFixed(2)} €</span>
                              </div>
                            </div>
                          )}

                          {d.techs.length > 0 ? (
                            <div className="space-y-0.5">
                              {d.techs.map((t, ti) => (
                                <div key={ti} className="flex items-center justify-between gap-2 text-[9px]">
                                  <div className="flex items-center gap-1">
                                    <span className="w-2 h-2 rounded-full inline-block shrink-0" style={{ backgroundColor: t.color }} />
                                    <span className="truncate">{t.name}:</span>
                                  </div>
                                  <span className={`font-bold ${t.total < 0 ? "text-rose-400" : "text-emerald-300"}`}>
                                    {t.total.toFixed(2)}€
                                    {t.pending && t.pending > 0 ? (
                                      <span className="text-[#8b949e] font-normal text-[8px] ml-1">
                                        (+{t.pending.toFixed(2)}€ att.)
                                      </span>
                                    ) : null}
                                  </span>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="text-[#8b949e] text-[9px]">Aucune marge</div>
                          )}
                        </div>

                        {/* Positive Stacked Bar Container (Paid) */}
                        {!isNegative && paidPct > 0 && (
                          <div 
                            style={{ 
                              height: `${paidPct}%`,
                              bottom: `${zeroBaselinePct}%`
                            }} 
                            className={`absolute left-0 right-0 flex flex-col-reverse justify-start overflow-hidden transition-all ${
                              pendingPct > 0 ? "rounded-b" : "rounded-t"
                            }`}
                          >
                            {d.techs.filter(t => t.total > 0).map((t, ti) => {
                              const techSliceHeight = paidAmount > 0 ? (t.total / paidAmount) * 100 : 0;
                              return (
                                <div
                                  key={ti}
                                  style={{ height: `${techSliceHeight}%` }}
                                  className="w-full flex flex-col justify-end transition-all"
                                >
                                  <div
                                    style={{ backgroundColor: t.color }}
                                    className="w-full h-full min-h-[2px] transition-all hover:brightness-125"
                                    title={`${t.name}: ${t.total.toFixed(2)}€`}
                                  />
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* Positive Ghost/Pending Bar (Unpaid Extension) */}
                        {!isNegative && pendingPct > 0 && (
                          <div 
                            style={{ 
                              height: `${pendingPct}%`,
                              bottom: `${zeroBaselinePct + paidPct}%`
                            }} 
                            className="absolute left-0 right-0 rounded-t overflow-hidden border-x border-t border-amber-400/80 border-dashed bg-gradient-to-t from-amber-500/20 to-amber-400/35 backdrop-blur-xs flex items-center justify-center transition-all group-hover:border-amber-300 group-hover:bg-amber-400/30"
                            title={`En attente (Non payé): +${pendingAmount.toFixed(2)}€`}
                          >
                            <div 
                              className="absolute inset-0 opacity-25 pointer-events-none"
                              style={{
                                backgroundImage: 'repeating-linear-gradient(45deg, transparent, transparent 4px, rgba(255,255,255,0.15) 4px, rgba(255,255,255,0.15) 8px)'
                              }}
                            />
                            {pendingPct >= 10 && (
                              <span className="text-[7px] text-amber-300 font-mono font-bold select-none opacity-90 z-10">
                                ⏳
                              </span>
                            )}
                          </div>
                        )}

                        {/* Negative Bar Container */}
                        {isNegative && (
                          <div 
                            style={{ 
                              height: `${negPct}%`,
                              top: `${100 - zeroBaselinePct}%`
                            }} 
                            className="absolute left-0 right-0 flex flex-col justify-start rounded-b overflow-hidden transition-all bg-gradient-to-b from-rose-500 to-rose-700 border border-rose-400 shadow-[0_0_12px_rgba(244,63,94,0.6)] z-20 group-hover:brightness-125"
                            title={`Marge négative: ${d.total.toFixed(2)} €`}
                          >
                            <div className="w-full h-full flex items-center justify-center font-mono font-black text-[9px] text-white select-none">
                              -
                            </div>
                          </div>
                        )}

                        {/* Hover Date Indicator */}
                        <span className="absolute -bottom-6 left-1/2 -translate-x-1/2 text-[9px] text-emerald-300 font-mono text-center font-bold bg-[#161b22] px-1 py-0.5 rounded border border-emerald-500/40 z-40 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none shadow-lg whitespace-nowrap">
                          {d.label}
                        </span>

                        {(() => {
                          let showLabel = false;
                          if (granularity === "day") showLabel = idx % 7 === 0;
                          else if (granularity === "week") showLabel = idx % 4 === 0;
                          else if (granularity === "month") showLabel = idx % 3 === 0;
                          else if (granularity === "quarter") showLabel = idx % 4 === 0;
                          else showLabel = true;

                          return showLabel ? (
                            <span className="absolute -bottom-6 left-1/2 -translate-x-1/2 text-[8px] text-[#8b949e] font-mono text-center rotate-12 origin-left truncate w-8 group-hover:opacity-0">
                              {d.label}
                            </span>
                          ) : null;
                        })()}
                      </div>
                    );
                  })}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()
              ) : (
                /* Mode Camembert / Donut Chart Global Marge Techniciens */
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center py-2 min-h-[240px]">
                  <div className="sm:col-span-6 flex justify-center items-center">
                    <div className="relative w-48 h-48 flex items-center justify-center">
                      <svg 
                        viewBox="0 0 220 220" 
                        className={`w-48 h-48 overflow-visible relative transition-all duration-300 ${
                          isMargeTargetMet ? "drop-shadow-[0_0_7px_rgba(16,185,129,0.40)]" : ""
                        }`}
                      >
                        <defs>
                          <mask id={`marge-donut-mask-${section}`}>
                            <rect width="220" height="220" fill="black" />
                            <circle
                              cx="110"
                              cy="110"
                              r="74"
                              fill="none"
                              stroke="white"
                              strokeWidth="42"
                              strokeDasharray="465"
                              strokeDashoffset={(margePieAnimated && inView) ? Math.max(0, 465 - (Math.min(margeTargetPct, 100) / 100) * 465) : 465}
                              transform="rotate(-90 110 110)"
                              strokeLinecap="round"
                              style={{ transition: 'stroke-dashoffset 900ms cubic-bezier(0.16, 1, 0.3, 1)' }}
                            />
                          </mask>
                        </defs>

                        {/* Concentric Green Radiation Glow when Objective >= 100% */}
                        {isMargeTargetMet && (
                          <g 
                            className={`pointer-events-none select-none transition-all duration-700 ${(margePieAnimated && inView) ? "animate-radiation-unlock" : "opacity-0"}`} 
                            style={{ transformOrigin: "110px 110px", transformBox: "fill-box" }}
                          >
                            <circle
                              cx="110"
                              cy="110"
                              r="96"
                              fill="#10b981"
                              fillOpacity="0.10"
                              className="animate-pulse"
                            />
                            <circle
                              cx="110"
                              cy="110"
                              r="97"
                              fill="none"
                              stroke="#10b981"
                              strokeWidth="1.5"
                              strokeOpacity="0.35"
                              className="animate-pulse"
                              style={{ filter: "drop-shadow(0 0 8px rgba(16,185,129,0.45))" }}
                            />
                          </g>
                        )}

                        {/* Dark unfilled track for completion bar */}
                        <circle cx="110" cy="110" r="74" fill="none" stroke="#21262d" strokeWidth="36">
                          {activeMargeTarget > 0 && !isMargeTargetMet && (
                            <title>Reste à réaliser : {(Math.max(0, activeMargeTarget - totalMargeAmount)).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} € HT</title>
                          )}
                        </circle>

                        <g mask={`url(#marge-donut-mask-${section})`}>
                          {margeDonutSlices.map((slice, idx) => (
                            <path
                              key={slice.id}
                              d={slice.path}
                              fill={slice.color}
                              className="cursor-pointer transition-all duration-200 hover:opacity-90"
                              style={{
                                transformOrigin: "110px 110px",
                                transform: hoveredMargePieIndex === idx ? "scale(1.05)" : "scale(1)",
                                filter: hoveredMargePieIndex === idx ? `drop-shadow(0 0 10px ${slice.color}95)` : "none"
                              }}
                              onMouseEnter={() => setHoveredMargePieIndex(idx)}
                              onMouseLeave={() => setHoveredMargePieIndex(null)}
                            />
                          ))}
                        </g>

                        <g className="pointer-events-none select-none">
                          {hoveredMargePieIndex !== null && margeDonutSlices[hoveredMargePieIndex] ? (
                            <>
                              <text x="110" y="86" textAnchor="middle" fill="#ffffff" fontSize="11" fontWeight="bold">
                                {margeDonutSlices[hoveredMargePieIndex].name}
                              </text>
                              <text x="110" y="108" textAnchor="middle" fill={margeDonutSlices[hoveredMargePieIndex].color} fontSize="21" fontWeight="900" fontFamily="monospace">
                                {margeDonutSlices[hoveredMargePieIndex].targetPct.toFixed(0)}%
                              </text>
                              <text x="110" y="126" textAnchor="middle" fill="#ffffff" fontSize="12.5" fontWeight="800" fontFamily="monospace">
                                {margeDonutSlices[hoveredMargePieIndex].total.toFixed(2)} € HT
                              </text>
                              <text x="110" y="140" textAnchor="middle" fill="#8b949e" fontSize="8.5" fontFamily="monospace">
                                ({margeDonutSlices[hoveredMargePieIndex].sharePct.toFixed(1)}% du total)
                              </text>
                            </>
                          ) : (
                            <>
                              <text 
                                x="110" 
                                y="102" 
                                textAnchor="middle" 
                                fill={isMargeTargetMet ? "#34d399" : "#ffffff"} 
                                fontSize="24" 
                                fontWeight="900" 
                                fontFamily="monospace"
                              >
                                {margeTargetPct.toFixed(0)}%
                              </text>
                              <text 
                                x="110" 
                                y="124" 
                                textAnchor="middle" 
                                fill={isMargeTargetMet ? "#10b981" : "#e2e8f0"} 
                                fontSize="13" 
                                fontWeight="800" 
                                fontFamily="monospace"
                              >
                                {totalMargeAmount.toFixed(2)} € HT
                              </text>
                            </>
                          )}
                        </g>
                      </svg>
                    </div>
                  </div>

                  <div className="sm:col-span-6 flex flex-col justify-between gap-3 min-h-[192px]">
                    <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                      {globalMargeByTech.map((item) => {
                        const sliceIdx = margeDonutSlices.findIndex(s => s.techId === item.id);
                        const isHovered = hoveredMargePieIndex !== null && margeDonutSlices[hoveredMargePieIndex]?.techId === item.id;
                        return (
                          <div
                            key={item.id}
                            onClick={() => router.push(getInterventionsUrl({ techId: item.id }))}
                            onMouseEnter={() => { if (sliceIdx !== -1) setHoveredMargePieIndex(sliceIdx); }}
                            onMouseLeave={() => setHoveredMargePieIndex(null)}
                            className={`flex items-center justify-between p-2 rounded-xl border text-xs cursor-pointer transition-all group/tech ${
                              isHovered
                                ? "bg-[#21262d] border-[#484f58] text-white shadow-md"
                                : "bg-[#0d1117] border-[#30363d]/60 text-gray-300 hover:border-[#484f58]"
                            }`}
                          >
                            <div className="flex items-center gap-2 truncate">
                              <span
                                className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                                style={{ backgroundColor: item.color }}
                              />
                              <span className="truncate font-medium">
                                {item.name}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 flex-shrink-0 font-mono">
                              <div className="flex items-center gap-1.5">
                                <span className="font-bold text-white">{item.total.toFixed(2)} €</span>
                                <span className={`text-[10px] font-bold ${item.targetPercentage >= 100 ? "text-emerald-400" : "text-[#8b949e]"}`}>
                                  ({item.targetPercentage.toFixed(0)}% obj)
                                </span>
                              </div>
                              <Link
                                href={getInterventionsUrl({ techId: item.id })}
                                className="p-1 text-[#8b949e] hover:text-emerald-400 opacity-60 hover:opacity-100 hover:bg-[#161b22] rounded transition-all"
                                title={`Voir les interventions de ${item.name}`}
                                onClick={(e) => e.stopPropagation()}
                              >
                                <ArrowUpRight className="w-3.5 h-3.5" />
                              </Link>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Encart Reste à gagner sur le côté */}
                    {activeMargeTarget > 0 && (
                      <div className={`p-3 rounded-xl border transition-all ${
                        !isMargeTargetMet
                          ? "bg-amber-950/25 border-amber-800/50 shadow-[0_4px_20px_-4px_rgba(245,158,11,0.15)]"
                          : "bg-emerald-950/25 border-emerald-800/50 shadow-[0_4px_20px_-4px_rgba(16,185,129,0.15)]"
                      }`}>
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className={`w-2 h-2 rounded-full shrink-0 ${!isMargeTargetMet ? "bg-amber-400 animate-pulse" : "bg-emerald-400"}`} />
                            <span className="text-[11px] font-bold text-gray-200 uppercase tracking-wider truncate">
                              {!isMargeTargetMet ? "Reste à gagner" : "Objectif de la période"}
                            </span>
                          </div>
                          <span className={`text-[11px] font-mono font-bold shrink-0 ${!isMargeTargetMet ? "text-amber-400" : "text-emerald-400"}`}>
                            {margeTargetPct.toFixed(0)}% atteint
                          </span>
                        </div>

                        <div className="mt-1.5 flex items-baseline justify-between gap-2 font-mono">
                          <div className="text-base sm:text-lg font-black tracking-tight" style={{ color: !isMargeTargetMet ? "#fbbf24" : "#34d399" }}>
                            {!isMargeTargetMet ? (
                              <>
                                {(Math.max(0, activeMargeTarget - totalMargeAmount)).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} <span className="text-xs font-bold opacity-75">€ HT</span>
                              </>
                            ) : (
                              <span className="text-sm font-bold text-emerald-300">Objectif atteint ! 🎉</span>
                            )}
                          </div>
                          <div className="text-[10px] text-[#8b949e] shrink-0">
                            sur {activeMargeTarget.toLocaleString("fr-FR")} € HT
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Technicians Color Legend */}
              <div className="pt-2 border-t border-[#30363d]/40 flex flex-wrap items-center justify-center gap-3 text-[10px] text-[#8b949e]">
                {technicians.map(t => {
                  const info = getTechColorInfo(t.id, technicians);
                  return (
                    <div key={t.id} className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: info.color }} />
                      <span className="font-medium text-gray-300">{info.name}</span>
                    </div>
                  );
                })}
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-slate-500" />
                  <span className="font-medium text-[#8b949e]">Non assigné</span>
                </div>
              </div>
            </div>
  );

  const renderChartProd = (section: 'top' | 'bottom', inView: boolean = true) => (
    <div 
                key={`${section}-chart_prod`}
                draggable={true}
                onDragStart={(e) => { e.dataTransfer.setData('text/plain', 'chart_prod'); setDraggedChartKey('chart_prod'); }}
                onDragOver={(e) => { if (!draggedChartKey || draggedChartKey === 'chart_prod') return; e.preventDefault(); if (dragOverChartKey !== 'chart_prod') setDragOverChartKey('chart_prod'); }}
                onDragLeave={() => { if (dragOverChartKey === 'chart_prod') setDragOverChartKey(null); }}
                onDrop={(e) => { e.preventDefault(); handleDropChart('chart_prod', section); }}
                onDragEnd={() => { setDraggedChartKey(null); setDragOverChartKey(null); }}
                className={`bg-[#161b22] border rounded-2xl p-6 shadow-xl space-y-4 flex flex-col justify-between transition-all ${
                  dragOverChartKey === 'chart_prod' ? "scale-[1.01] ring-2 ring-emerald-500/80 shadow-2xl z-20" : ""
                } ${draggedChartKey === 'chart_prod' ? "opacity-50" : ""}`}
                style={{
                  borderColor: dragOverChartKey === 'chart_prod' ? (widgetColors.chart_prod || '#6366f1') : (widgetColors.chart_prod ? `${widgetColors.chart_prod}40` : '#30363d'),
                  borderStyle: dragOverChartKey === 'chart_prod' ? 'dashed' : 'solid'
                }}
              >
                <div>
                  <div className="flex justify-between items-start">
                    <div>
                      <h4 className="font-bold text-white text-sm flex items-center gap-1.5">
                        <BarChart3 className="w-4 h-4" style={{ color: widgetColors.chart_prod || "#6366f1" }} /> Analyse de la Production
                      </h4>
                      <p className="text-xs text-[#8b949e]">Interventions du bénéficiaire sélectionné — partitionnées par <strong className="text-indigo-300 font-semibold">Vendeurs</strong></p>
                    </div>
                    <div className="flex items-center gap-2">
                      {renderVoirPlus(getInterventionsUrl({ isVendeur: true }))}
                      {renderChartHandle("chart_prod")}
                      <div className="flex items-center gap-1 bg-[#0d1117] border border-[#30363d] p-1 rounded-xl">
                        <button
                          type="button"
                          onClick={() => setProdViewMode("bars")}
                          className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                            prodViewMode === "bars" ? "bg-indigo-600 text-white shadow-md" : "text-[#8b949e] hover:text-white"
                          }`}
                          title="Vue Barres chronologiques"
                        >
                          <BarChart3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setProdViewMode("pie")}
                          className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                            prodViewMode === "pie" ? "bg-indigo-600 text-white shadow-md" : "text-[#8b949e] hover:text-white"
                          }`}
                          title="Vue Camembert global (Période)"
                        >
                          <PieChart className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {prodViewMode === "bars" ? (
                  (() => {
                    const maxPos = Math.max(0, ...productionChart.map(c => c.total + (c.pendingTotal || 0)));
                    const minNeg = Math.min(0, ...productionChart.map(c => c.total));

                    const highest = Math.max(prodBucketCATarget || 0, maxPos, 100);
                    let step = 100;
                    if (highest > 10000) step = 2000;
                    else if (highest > 5000) step = 1000;
                    else if (highest > 2000) step = 500;
                    else if (highest > 800) step = 250;
                    else if (highest > 300) step = 100;
                    else if (highest > 100) step = 50;
                    else step = 25;

                    const yMax = Math.ceil(highest / step) * step;
                    const yMin = minNeg < 0 ? Math.floor(minNeg / step) * step : 0;
                    const totalSpan = Math.max(1, yMax - yMin);
                    const zeroBaselinePct = yMin < 0 ? ((-yMin) / totalSpan) * 100 : 0;
                    const getPct = (val: number) => ((val - yMin) / totalSpan) * 100;
                    const getBarHeightPct = (val: number) => (Math.abs(val) / totalSpan) * 100;

                    const ticks: number[] = [];
                    for (let v = yMin; v <= yMax; v += step) {
                      ticks.push(v);
                    }

                    const targetPct = getPct(prodBucketCATarget);

                    return (
                      <div className="flex items-stretch h-56 mt-6 mb-8 border-b border-[#30363d] overflow-visible">
                        {/* Dedicated Left Y-Axis Gutter */}
                        <div className="w-12 sm:w-14 shrink-0 relative select-none pointer-events-none pr-1.5 text-right">
                          <div className="relative w-full h-full">
                            {ticks.map((tVal) => (
                              <span
                                key={tVal}
                                style={{ bottom: `${getPct(tVal)}%` }}
                                className={`absolute right-0 text-[8px] font-mono -translate-y-1/2 ${
                                  tVal === 0 ? "text-[#8b949e] font-bold" : tVal < 0 ? "text-rose-400" : "text-[#8b949e]/80"
                                }`}
                              >
                                {tVal >= 1000 || tVal <= -1000 ? `${(tVal / 1000).toFixed(1)}k` : tVal} €
                              </span>
                            ))}
                          </div>
                        </div>

                        {/* Main Chart Plotting Area */}
                        <div className="flex-1 relative border-l border-[#30363d] px-3 overflow-visible">
                          <div className="relative w-full h-full">
                            {/* Background Horizontal Grid Lines */}
                            {ticks.filter(t => t !== 0).map((tVal) => (
                              <div
                                key={tVal}
                                style={{ bottom: `${getPct(tVal)}%` }}
                                className="absolute left-0 right-0 border-t border-[#30363d]/25 border-dashed z-0 pointer-events-none"
                              />
                            ))}

                            {prodBucketCATarget > 0 ? (
                              <div 
                                style={{ 
                                  bottom: `${targetPct}%`,
                                  opacity: inView ? 1 : 0,
                                  transform: inView ? "scaleX(1)" : "scaleX(0)",
                                  transformOrigin: "left center",
                                  transition: "transform 700ms cubic-bezier(0.16, 1, 0.3, 1) 300ms, opacity 400ms ease 300ms"
                                }}
                                className="absolute left-0 right-0 h-0 border-t-2 border-dashed border-amber-400/80 z-20 pointer-events-none flex items-center justify-between px-3 overflow-visible"
                              >
                                <div className="bg-amber-950/90 text-amber-300 text-[10px] font-mono font-bold px-2 py-0.5 rounded border border-amber-500/50 shadow-lg flex items-center gap-1.5 -translate-y-1/2 backdrop-blur-sm pointer-events-auto select-none ml-2">
                                  <Target className="w-3 h-3 text-amber-400" />
                                  <span>Objectif : {prodBucketCATarget.toLocaleString("fr-FR")} € HT{prodBucketTargetLabelSuffix}</span>
                                </div>
                                <span className="text-[9px] text-amber-400/80 font-mono -translate-y-1/2 bg-[#161b22]/90 px-1.5 py-0.5 rounded border border-[#30363d] select-none mr-1">
                                  {activeDailyCATarget} €/j
                                </span>
                              </div>
                            ) : null}

                            <div className="absolute inset-0 flex items-stretch gap-1.5">
                    {(() => {
                      const hasActiveSelection = productionChart.some(b => b.isSelected) && !productionChart.every(b => b.isSelected);

                      return productionChart.map((d, idx) => {
                        const isNegative = d.total < 0;
                        const totalAmount = d.total > 0 ? d.total : 0;
                        const barPct = totalAmount > 0 ? getBarHeightPct(totalAmount) : 0;
                        const negPct = isNegative ? getBarHeightPct(d.total) : 0;
                        const isItemActive = hasActiveSelection && d.isSelected;

                        return (
                          <div 
                            key={idx} 
                            onClick={() => handleProdBucketClick(d)}
                            title={`Cliquer pour filtrer sur ${d.label}`}
                            className={`flex-1 relative h-full group cursor-pointer hover:z-40 transition-all ${
                              d.isToday 
                                ? "bg-blue-500/10 rounded-t-lg border-x border-blue-500/30" 
                                : "hover:bg-white/[0.04] rounded-t-lg"
                            }`}
                          >
                            {/* Today Marker */}
                            {d.isToday && (
                              <div className="absolute -top-7 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded-full bg-blue-600 border border-blue-400 text-white text-[9px] font-bold shadow-lg shadow-blue-500/40 flex items-center gap-1 z-30 select-none pointer-events-none animate-pulse">
                                <span className="w-1.5 h-1.5 rounded-full bg-cyan-300"></span>
                                <span>Aujourd'hui</span>
                              </div>
                            )}

                            {/* Hover Tooltip */}
                            <div className="absolute -top-12 left-1/2 -translate-x-1/2 bg-[#1c2128] border border-[#30363d] px-2.5 py-1.5 rounded-xl text-[10px] text-white font-mono opacity-0 group-hover:opacity-100 transition-opacity z-50 whitespace-nowrap shadow-2xl pointer-events-none space-y-1 min-w-[175px]">
                              <div className={`font-bold border-b border-[#30363d]/60 pb-0.5 flex items-center justify-between gap-3 ${isNegative ? "text-rose-400 font-black" : "text-white"}`}>
                                <span>{d.label}</span>
                                <span className="text-indigo-300 font-black">
                                  {d.total.toFixed(2)} €
                                </span>
                              </div>

                              {d.techs.length > 0 ? (
                                <div className="space-y-0.5">
                                  {d.techs.map((t, ti) => (
                                    <div key={ti} className="flex items-center justify-between gap-2 text-[9px]">
                                      <div className="flex items-center gap-1">
                                        <span className="w-2 h-2 rounded-full inline-block shrink-0" style={{ backgroundColor: t.color }} />
                                        <span className="truncate">{t.name}:</span>
                                      </div>
                                      <span className={`font-bold ${t.total < 0 ? "text-rose-400" : ""}`}>
                                        {t.total.toFixed(2)} €
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <div className="text-[#8b949e] text-[9px]">Aucune vente</div>
                              )}
                            </div>

                            {/* Stacked Bar Container */}
                            {!isNegative && barPct > 0 && (
                              <div 
                                style={{ 
                                  height: `${barPct}%`,
                                  bottom: `${zeroBaselinePct}%`,
                                  transformOrigin: "bottom center",
                                  transform: inView ? "scaleY(1)" : "scaleY(0)",
                                  opacity: inView ? 1 : 0,
                                  transition: `transform 650ms cubic-bezier(0.16, 1, 0.3, 1) ${idx * 45}ms, opacity 400ms ease ${idx * 45}ms`
                                }} 
                                className={`absolute left-0 right-0 flex flex-col-reverse justify-start rounded-t overflow-hidden ${
                                  hasActiveSelection
                                    ? (isItemActive 
                                        ? "ring-2 ring-cyan-400/80 shadow-[0_0_14px_rgba(56,189,248,0.4)] z-30" 
                                        : "opacity-55 brightness-90 hover:opacity-85")
                                    : "hover:brightness-110"
                                }`}
                              >
                                {d.techs.filter(t => t.total > 0).map((t, ti) => {
                                  const techSliceHeight = totalAmount > 0 ? (t.total / totalAmount) * 100 : 0;
                                  return (
                                    <div
                                      key={ti}
                                      style={{ height: `${techSliceHeight}%` }}
                                      className="w-full flex flex-col justify-end transition-all"
                                    >
                                      <div
                                        style={{ backgroundColor: t.color }}
                                        className="w-full h-full min-h-[2px] transition-all hover:brightness-125"
                                        title={`${t.name}: ${t.total.toFixed(2)}€`}
                                      />
                                    </div>
                                  );
                                })}

                                {/* Lighter highlight overlay on selected bar ("couleur plus claire sur le bâton") */}
                                {isItemActive && (
                                  <div className="absolute inset-0 bg-gradient-to-t from-white/15 via-white/20 to-white/30 pointer-events-none rounded-t" />
                                )}
                              </div>
                            )}

                            {/* Negative Bar Container */}
                            {isNegative && (
                              <div 
                                style={{ 
                                  height: `${negPct}%`,
                                  top: `${100 - zeroBaselinePct}%`
                                }} 
                                className={`absolute left-0 right-0 flex flex-col justify-start rounded-b overflow-hidden transition-all bg-gradient-to-b from-rose-500 to-rose-700 border border-rose-400 z-20 ${
                                  hasActiveSelection 
                                    ? (isItemActive ? "ring-2 ring-rose-400 shadow-[0_0_12px_rgba(244,63,94,0.6)]" : "opacity-55 brightness-90") 
                                    : "group-hover:brightness-125"
                                }`}
                                title={`Journée négative: ${d.total.toFixed(2)} €`}
                              >
                                <div className="w-full h-full flex items-center justify-center font-mono font-black text-[9px] text-white select-none">
                                  -
                                </div>
                                {isItemActive && (
                                  <div className="absolute inset-0 bg-white/20 pointer-events-none rounded-b" />
                                )}
                              </div>
                            )}

                            {/* Hover Date Indicator */}
                            <span className="absolute -bottom-6 left-1/2 -translate-x-1/2 text-[9px] text-cyan-300 font-mono text-center font-bold bg-[#161b22] px-1 py-0.5 rounded border border-cyan-500/40 z-40 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none shadow-lg whitespace-nowrap">
                              {d.label}
                            </span>

                            {(() => {
                              const shortLabel = d.label.split(" ")[0];
                              const showLabel = prodGranularity === "month" ? true : (idx % 2 === 0);
                              return showLabel ? (
                                <span className={`absolute -bottom-6 left-1/2 -translate-x-1/2 text-[8px] font-mono text-center rotate-12 origin-left truncate w-8 group-hover:opacity-0 transition-all ${
                                  isItemActive ? "text-cyan-300 font-bold scale-110 drop-shadow-[0_0_6px_rgba(56,189,248,0.5)]" : "text-[#8b949e]"
                                }`}>
                                  {shortLabel}
                                </span>
                              ) : null;
                            })()}
                          </div>
                        );
                      });
                    })()}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })()
                ) : (
                  /* Mode Camembert / Donut Chart Global Ventes */
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center py-2 min-h-[240px]">
                    <div className="sm:col-span-6 flex justify-center items-center relative">
                      <svg viewBox="0 0 220 220" className="w-48 h-48 overflow-visible">
                        <defs>
                          <pattern id={`donut-pending-pattern-prod-${section}`} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                            <rect width="8" height="8" fill="#21262d" />
                            <line x1="0" y1="0" x2="0" y2="8" stroke="#484f58" strokeWidth="2.5" />
                          </pattern>
                          <mask id={`prod-donut-mask-${section}`}>
                            <rect width="220" height="220" fill="black" />
                            <circle
                              cx="110"
                              cy="110"
                              r="74"
                              fill="none"
                              stroke="white"
                              strokeWidth="42"
                              strokeDasharray="465"
                              strokeDashoffset={(prodPieAnimated && inView) ? 0 : 465}
                              transform="rotate(-90 110 110)"
                              strokeLinecap="round"
                              style={{ transition: 'stroke-dashoffset 850ms cubic-bezier(0.16, 1, 0.3, 1)' }}
                            />
                          </mask>
                        </defs>
                        <g mask={`url(#prod-donut-mask-${section})`}>
                          {prodDonutSlices.length === 0 ? (
                            <circle cx="110" cy="110" r="74" fill="none" stroke="#30363d" strokeWidth="36" />
                          ) : (
                            prodDonutSlices.map((slice, idx) => (
                              <path
                                key={slice.id}
                                d={slice.path}
                                fill={slice.isPending ? `url(#donut-pending-pattern-prod-${section})` : slice.color}
                                stroke={slice.isPending ? "#8b949e" : "none"}
                                strokeDasharray={slice.isPending ? "3 2" : undefined}
                                strokeWidth={slice.isPending ? 1.5 : undefined}
                                className="cursor-pointer transition-all duration-200 hover:opacity-90"
                                style={{
                                  transformOrigin: "110px 110px",
                                  transform: hoveredProdPieIndex === idx ? "scale(1.05)" : "scale(1)",
                                  filter: hoveredProdPieIndex === idx ? `drop-shadow(0 0 8px ${slice.isPending ? '#8b949e' : slice.color}90)` : "none"
                                }}
                                onMouseEnter={() => setHoveredProdPieIndex(idx)}
                                onMouseLeave={() => setHoveredProdPieIndex(null)}
                              />
                            ))
                          )}
                        </g>
                        <g className="pointer-events-none select-none" style={{ opacity: inView ? 1 : 0, transition: 'opacity 500ms ease 350ms' }}>
                          {hoveredProdPieIndex !== null && prodDonutSlices[hoveredProdPieIndex] ? (
                            <>
                              <text x="110" y="98" textAnchor="middle" fill={prodDonutSlices[hoveredProdPieIndex].isPending ? "#8b949e" : "#ffffff"} fontSize="11" fontWeight="bold">
                                {prodDonutSlices[hoveredProdPieIndex].name}
                              </text>
                              <text x="110" y="120" textAnchor="middle" fill={prodDonutSlices[hoveredProdPieIndex].isPending ? "#8b949e" : prodDonutSlices[hoveredProdPieIndex].color} fontSize="14" fontWeight="900" fontFamily="monospace">
                                {prodDonutSlices[hoveredProdPieIndex].isPending ? `+${prodDonutSlices[hoveredProdPieIndex].total.toFixed(2)} €` : `${prodDonutSlices[hoveredProdPieIndex].total.toFixed(2)} €`}
                              </text>
                              <text x="110" y="136" textAnchor="middle" fill="#8b949e" fontSize="10" fontFamily="monospace">
                                ({prodDonutSlices[hoveredProdPieIndex].percentage.toFixed(1)}%)
                              </text>
                            </>
                          ) : (
                            <>
                              <text x="110" y="100" textAnchor="middle" fill="#8b949e" fontSize="10" fontWeight="700">
                                Total Ventes :
                              </text>
                              <text x="110" y="124" textAnchor="middle" fill="#ffffff" fontSize="17" fontWeight="900" fontFamily="monospace">
                                {totalProdAmount.toFixed(2)} €
                              </text>
                            </>
                          )}
                        </g>
                      </svg>
                    </div>

                    <div className="sm:col-span-6 space-y-1 overflow-visible pr-1">
                      {globalProdByTech.map((item) => {
                        const isChris = (item.name || "").toLowerCase().includes("christophe");
                        const sliceIdx = prodDonutSlices.findIndex(s => s.techId === item.id && !s.isPending);
                        const isHovered = hoveredProdPieIndex !== null && prodDonutSlices[hoveredProdPieIndex]?.techId === item.id;
                        return (
                          <div
                            key={item.id}
                            onClick={() => router.push(getInterventionsUrl({ techId: item.id, isVendeur: true }))}
                            onMouseEnter={() => { if (sliceIdx !== -1) setHoveredProdPieIndex(sliceIdx); }}
                            onMouseLeave={() => setHoveredProdPieIndex(null)}
                            className={`flex items-center justify-between py-1 px-2.5 rounded-lg border text-xs cursor-pointer transition-all group/tech ${
                              isHovered
                                ? "bg-[#21262d] border-[#484f58] text-white shadow-md"
                                : "bg-[#0d1117] border-[#30363d]/60 text-gray-300 hover:border-[#484f58]"
                            }`}
                          >
                            <div className="flex items-center gap-2 truncate">
                              <span
                                className="w-2 h-2 rounded-full flex-shrink-0"
                                style={{ backgroundColor: item.color }}
                              />
                              <span className="truncate text-[11px] font-medium">
                                {item.name}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 flex-shrink-0 font-mono text-[11px]">
                              <span className="font-bold text-white">{item.total.toFixed(2)} €</span>
                              <span className="text-[9.5px] text-[#8b949e]">({item.percentage.toFixed(1)}%)</span>
                              <Link
                                href={getInterventionsUrl({ techId: item.id, isVendeur: true })}
                                className="p-0.5 text-[#8b949e] hover:text-indigo-400 opacity-60 hover:opacity-100 hover:bg-[#161b22] rounded transition-all ml-0.5"
                                title={`Voir les interventions vendues par ${item.name}`}
                                onClick={(e) => e.stopPropagation()}
                              >
                                <ArrowUpRight className="w-3 h-3" />
                              </Link>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Technicians Color Legend */}
                <div className="pt-2 border-t border-[#30363d]/40 flex flex-wrap items-center justify-center gap-3 text-[10px] text-[#8b949e]">
                  {technicians.map(t => {
                    const info = getTechColorInfo(t.id, technicians);
                    return (
                      <div key={t.id} className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: info.color }} />
                        <span className="font-medium text-gray-300">{info.name}</span>
                      </div>
                    );
                  })}
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-slate-500" />
                    <span className="font-medium text-[#8b949e]">Non assigné</span>
                  </div>
                </div>
              </div>
  );

  const renderChartGroups = (section: 'top' | 'bottom', inView: boolean = true) => (
    <div 
        key={`${section}-chart_groups`}
        draggable={true}
        onDragStart={(e) => { e.dataTransfer.setData('text/plain', 'chart_groups'); setDraggedChartKey('chart_groups'); }}
        onDragOver={(e) => { if (!draggedChartKey || draggedChartKey === 'chart_groups') return; e.preventDefault(); if (dragOverChartKey !== 'chart_groups') setDragOverChartKey('chart_groups'); }}
        onDragLeave={() => { if (dragOverChartKey === 'chart_groups') setDragOverChartKey(null); }}
        onDrop={(e) => { e.preventDefault(); handleDropChart('chart_groups', section); }}
        onDragEnd={() => { setDraggedChartKey(null); setDragOverChartKey(null); }}
        className={`bg-[#161b22] border rounded-2xl p-6 shadow-xl space-y-4 flex flex-col justify-between transition-all ${
          dragOverChartKey === 'chart_groups' ? "scale-[1.01] ring-2 ring-emerald-500/80 shadow-2xl z-20" : ""
        } ${draggedChartKey === 'chart_groups' ? "opacity-50" : ""}`}
        style={{
          borderColor: dragOverChartKey === 'chart_groups' ? (widgetColors.chart_groups || '#3b82f6') : (widgetColors.chart_groups ? `${widgetColors.chart_groups}40` : '#30363d'),
          borderStyle: dragOverChartKey === 'chart_groups' ? 'dashed' : 'solid'
        }}
      >
                <div className="flex justify-between items-center">
                  <div>
                    <h4 className="font-bold text-white text-sm flex items-center gap-2">
                      <PieChart className="w-4 h-4" style={{ color: widgetColors.chart_groups || "#3b82f6" }} /> Répartition du Total des Clients (Base de données)
                    </h4>
                    <p className="text-xs text-[#8b949e]">Visualisation globale de l'ensemble du parc de clients enregistrés en base</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {renderVoirPlus(selectedTab === "group" && selectedGroupId !== "none" ? `/clients?group=${selectedGroupId}` : "/clients", "Voir les clients")}
                    <span className="text-xs font-mono font-bold text-blue-400 bg-blue-500/10 border border-blue-500/20 px-2.5 py-1 rounded-lg">
                      {totalDistributionClients} client(s)
                    </span>
                    {renderChartHandle("chart_groups")}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center py-2">
                  {/* SVG Donut */}
                  <div className="sm:col-span-6 flex justify-center items-center relative">
                    <svg viewBox="0 0 220 220" className="w-48 h-48 overflow-visible">
                      <defs>
                        <mask id={`groups-donut-mask-${section}`}>
                          <rect width="220" height="220" fill="black" />
                          <circle
                            cx="110"
                            cy="110"
                            r="74"
                            fill="none"
                            stroke="white"
                            strokeWidth="42"
                            strokeDasharray="465"
                            strokeDashoffset={inView ? 0 : 465}
                            transform="rotate(-90 110 110)"
                            strokeLinecap="round"
                            style={{ transition: 'stroke-dashoffset 850ms cubic-bezier(0.16, 1, 0.3, 1)' }}
                          />
                        </mask>
                      </defs>
                      <g mask={`url(#groups-donut-mask-${section})`}>
                        {donutSlices.length === 0 ? (
                          <circle cx="110" cy="110" r="74" fill="none" stroke="#30363d" strokeWidth="36" />
                        ) : (
                          donutSlices.map((slice, idx) => (
                            <path
                              key={slice.id}
                              d={slice.path}
                              fill={slice.color}
                              className="cursor-pointer transition-all duration-200 hover:opacity-90"
                              style={{
                                transformOrigin: "110px 110px",
                                transform: hoveredGroupIndex === idx ? "scale(1.05)" : "scale(1)",
                                filter: hoveredGroupIndex === idx ? `drop-shadow(0 0 8px ${slice.color}90)` : "none"
                              }}
                              onMouseEnter={() => setHoveredGroupIndex(idx)}
                              onMouseLeave={() => setHoveredGroupIndex(null)}
                              onClick={() => {
                                setSelectedTab("group");
                                setSelectedGroupId(slice.id);
                              }}
                            />
                          ))
                        )}
                      </g>
                      {/* Center text / stats */}
                      <g className="pointer-events-none select-none" style={{ opacity: inView ? 1 : 0, transition: 'opacity 500ms ease 350ms' }}>
                        {hoveredGroupIndex !== null && donutSlices[hoveredGroupIndex] ? (
                          <>
                            <text x="110" y="100" textAnchor="middle" fill="#ffffff" fontSize="12" fontWeight="bold">
                              {donutSlices[hoveredGroupIndex].name.length > 14 ? donutSlices[hoveredGroupIndex].name.substring(0, 13) + "…" : donutSlices[hoveredGroupIndex].name}
                            </text>
                            <text x="110" y="122" textAnchor="middle" fill={donutSlices[hoveredGroupIndex].color} fontSize="14" fontWeight="900" fontFamily="monospace">
                              {donutSlices[hoveredGroupIndex].count}
                            </text>
                            <text x="110" y="138" textAnchor="middle" fill="#8b949e" fontSize="10" fontFamily="monospace">
                              ({donutSlices[hoveredGroupIndex].percentage.toFixed(1)}%)
                            </text>
                          </>
                        ) : (
                          <>
                            <text x="110" y="102" textAnchor="middle" fill="#8b949e" fontSize="9" fontWeight="700" letterSpacing="1">
                              TOTAL
                            </text>
                            <text x="110" y="125" textAnchor="middle" fill="#ffffff" fontSize="18" fontWeight="900" fontFamily="monospace">
                              {totalDistributionClients}
                            </text>
                            <text x="110" y="140" textAnchor="middle" fill="#8b949e" fontSize="9">
                              clients
                            </text>
                          </>
                        )}
                      </g>
                    </svg>
                  </div>

                  {/* Legend list (only groups with > 0 clients) */}
                  <div className="sm:col-span-6 space-y-1 max-h-56 overflow-y-auto pr-1">
                    {groupDistribution.filter(item => item.count > 0).map((item, idx) => {
                      const isHovered = hoveredGroupIndex === idx;
                      const isSelected = selectedTab === "group" && selectedGroupId === item.id;
                      return (
                        <div
                          key={item.id}
                          onMouseEnter={() => setHoveredGroupIndex(idx)}
                          onMouseLeave={() => setHoveredGroupIndex(null)}
                          onClick={() => {
                            setSelectedTab("group");
                            setSelectedGroupId(item.id);
                          }}
                          style={{
                            transform: inView ? "translateX(0)" : "translateX(12px)",
                            opacity: inView ? 1 : 0,
                            transition: `transform 450ms cubic-bezier(0.16, 1, 0.3, 1) ${idx * 40 + 200}ms, opacity 450ms ease ${idx * 40 + 200}ms`
                          }}
                          className={`flex items-center justify-between py-1 px-2.5 rounded-lg border text-xs cursor-pointer transition-all ${
                            isSelected
                              ? "bg-blue-600/20 border-blue-500/70 text-white"
                              : isHovered
                              ? "bg-[#21262d] border-[#484f58] text-white"
                              : "bg-[#0d1117] border-[#30363d]/60 text-gray-300 hover:border-[#484f58]"
                          }`}
                          title="Cliquer pour filtrer les statistiques par ce groupe"
                        >
                          <div className="flex items-center gap-1.5 truncate">
                            <span
                              className="w-2 h-2 rounded-full flex-shrink-0"
                              style={{ backgroundColor: item.color }}
                            />
                            <span className="truncate text-[11px] font-medium">{item.name}</span>
                          </div>
                          <div className="flex items-center gap-1.5 flex-shrink-0 font-mono">
                            <span className="font-bold text-white">{item.count}</span>
                            <span className="text-[10px] text-[#8b949e]">({item.percentage.toFixed(1)}%)</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
  );

  const renderChartServices = (section: 'top' | 'bottom', inView: boolean = true) => (
    <div 
                key={`${section}-chart_services`}
                draggable={true}
                onDragStart={(e) => { e.dataTransfer.setData('text/plain', 'chart_services'); setDraggedChartKey('chart_services'); }}
                onDragOver={(e) => { if (!draggedChartKey || draggedChartKey === 'chart_services') return; e.preventDefault(); if (dragOverChartKey !== 'chart_services') setDragOverChartKey('chart_services'); }}
                onDragLeave={() => { if (dragOverChartKey === 'chart_services') setDragOverChartKey(null); }}
                onDrop={(e) => { e.preventDefault(); handleDropChart('chart_services', section); }}
                onDragEnd={() => { setDraggedChartKey(null); setDragOverChartKey(null); }}
                className={`bg-[#161b22] border rounded-2xl p-6 shadow-xl space-y-4 flex flex-col justify-between transition-all ${
                  dragOverChartKey === 'chart_services' ? "scale-[1.01] ring-2 ring-emerald-500/80 shadow-2xl z-20" : ""
                } ${draggedChartKey === 'chart_services' ? "opacity-50" : ""}`}
                style={{
                  borderColor: dragOverChartKey === 'chart_services' ? (widgetColors.chart_services || '#a855f7') : (widgetColors.chart_services ? `${widgetColors.chart_services}40` : '#30363d'),
                  borderStyle: dragOverChartKey === 'chart_services' ? 'dashed' : 'solid'
                }}
              >
                <div>
                  <div className="flex justify-between items-start">
                    <div>
                      <h4 className="font-bold text-white text-sm flex items-center gap-1.5">
                        <Package className="w-4 h-4" style={{ color: widgetColors.chart_services || "#a855f7" }} /> Volume par type de services
                      </h4>
                      <p className="text-xs text-[#8b949e]">Chiffre d&apos;affaires réparti par nature d&apos;offre (<strong className="text-indigo-300">Prestations</strong>, <strong className="text-pink-300">Produits</strong>, <strong className="text-violet-300">Ventes Abos</strong>, <strong className="text-amber-300">Tickets</strong>, <strong className="text-emerald-300">Antivirus BDF</strong>)</p>
                    </div>
                    <div className="flex items-center gap-2">
                      {renderVoirPlus(getInterventionsUrl())}
                      {renderChartHandle("chart_services")}
                      <div className="flex items-center gap-1 bg-[#0d1117] border border-[#30363d] p-1 rounded-xl">
                        <button
                          type="button"
                          onClick={() => setServicesViewMode("bars")}
                          className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                            servicesViewMode === "bars" ? "bg-indigo-600 text-white shadow-md" : "text-[#8b949e] hover:text-white"
                          }`}
                          title="Vue Barres chronologiques"
                        >
                          <BarChart3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setServicesViewMode("pie")}
                          className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                            servicesViewMode === "pie" ? "bg-indigo-600 text-white shadow-md" : "text-[#8b949e] hover:text-white"
                          }`}
                          title="Vue Camembert global (Période)"
                        >
                          <PieChart className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {servicesViewMode === "bars" ? (
                  <div className="relative h-60 flex items-end gap-1.5 pt-6 border-b border-l border-[#30363d] px-4 overflow-visible">
                    {servicesChart.map((d, idx) => {
                      const maxVal = Math.max(1, ...servicesChart.map(c => c.total));
                      const pct = d.total > 0 ? Math.max(4, (d.total / maxVal) * 90) : 0;

                      return (
                        <div 
                          key={idx} 
                          className={`flex-1 flex flex-col justify-end items-center h-full group relative cursor-pointer hover:z-40 ${
                            d.isToday ? "bg-blue-500/10 rounded-t-lg border-x border-blue-500/30" : ""
                          }`}
                        >
                          {/* Today Marker */}
                          {d.isToday && (
                            <div className="absolute -top-7 px-1.5 py-0.5 rounded-full bg-blue-600 border border-blue-400 text-white text-[9px] font-bold shadow-lg shadow-blue-500/40 flex items-center gap-1 z-10 select-none pointer-events-none animate-pulse">
                              <span className="w-1.5 h-1.5 rounded-full bg-cyan-300"></span>
                              <span>Aujourd'hui</span>
                            </div>
                          )}
                          {/* Hover Tooltip */}
                          <div className="absolute -top-10 bg-[#21262d] border border-[#30363d] px-2.5 py-1.5 rounded-lg text-[10px] text-white font-mono opacity-0 group-hover:opacity-100 transition-opacity z-50 whitespace-nowrap shadow-2xl pointer-events-none space-y-1">
                            <div className="font-bold text-white border-b border-[#30363d]/60 pb-0.5">
                              {d.label} — Total: {d.total.toFixed(2)} €
                            </div>
                            <div className="space-y-0.5 text-[9px]">
                              {d.antivirus > 0 && (
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-1">
                                    <span className="w-2 h-2 rounded-full inline-block bg-emerald-500" />
                                    <span>Antivirus BDF:</span>
                                  </div>
                                  <span className="font-bold text-emerald-300">{d.antivirus.toFixed(2)} €</span>
                                </div>
                              )}
                              {d.venteAbonnement > 0 && (
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-1">
                                    <span className="w-2 h-2 rounded-full inline-block bg-violet-500" />
                                    <span>Ventes Abonnements:</span>
                                  </div>
                                  <span className="font-bold text-violet-300">{d.venteAbonnement.toFixed(2)} €</span>
                                </div>
                              )}
                              {d.ticket > 0 && (
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-1">
                                    <span className="w-2 h-2 rounded-full inline-block bg-amber-500" />
                                    <span>Tickets:</span>
                                  </div>
                                  <span className="font-bold text-amber-300">{d.ticket.toFixed(2)} €</span>
                                </div>
                              )}
                              {d.prestataire > 0 && (
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-1">
                                    <span className="w-2 h-2 rounded-full inline-block bg-cyan-500" />
                                    <span>Prestataires:</span>
                                  </div>
                                  <span className="font-bold text-cyan-300">{d.prestataire.toFixed(2)} €</span>
                                </div>
                              )}
                              {d.produit !== 0 && (
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-1">
                                    <span className={`w-2 h-2 rounded-full inline-block ${d.produit < 0 ? "bg-rose-500" : "bg-pink-500"}`} />
                                    <span>{d.produit < 0 ? "Produits (Remboursements):" : "Produits:"}</span>
                                  </div>
                                  <span className={`font-bold ${d.produit < 0 ? "text-rose-400" : "text-pink-300"}`}>{d.produit.toFixed(2)} €</span>
                                </div>
                              )}
                              {d.prestation > 0 && (
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-1">
                                    <span className="w-2 h-2 rounded-full inline-block bg-indigo-500" />
                                    <span>Vente service:</span>
                                  </div>
                                  <span className="font-bold text-indigo-300">{d.prestation.toFixed(2)} €</span>
                                </div>
                              )}
                              {d.remise < 0 && (
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-1">
                                    <span className="w-2 h-2 rounded-full inline-block bg-rose-500" />
                                    <span className="text-rose-400">Remises:</span>
                                  </div>
                                  <span className="font-bold text-rose-400">{d.remise.toFixed(2)} €</span>
                                </div>
                              )}
                              {d.total === 0 && <div className="text-[#8b949e]">Aucune activité</div>}
                            </div>
                          </div>

                          {/* Stacked Bar Container (Fixed Order: 1. Prestations, 2. Prestataires, 3. Produits, 4. Tickets, 5. Antivirus) */}
                          <div 
                            style={{ 
                              height: `${pct}%`,
                              transformOrigin: "bottom center",
                              transform: inView ? "scaleY(1)" : "scaleY(0)",
                              opacity: inView ? 1 : 0,
                              transition: `transform 650ms cubic-bezier(0.16, 1, 0.3, 1) ${idx * 45}ms, opacity 400ms ease ${idx * 45}ms`
                            }} 
                            className="w-full flex flex-col-reverse justify-start rounded-t overflow-hidden"
                          >
                            {/* 1. Prestations / Vente service (Tout en bas) */}
                            {d.prestation > 0 && (
                              <div
                                style={{ height: `${d.total > 0 ? (d.prestation / d.total) * 100 : 0}%` }}
                                className="w-full bg-indigo-500 min-h-[2px] transition-all hover:brightness-125"
                                title={`Vente service: ${d.prestation.toFixed(2)}€`}
                              />
                            )}
                            {/* 2. Prestataires Externes */}
                            {d.prestataire > 0 && (
                              <div
                                style={{ height: `${d.total > 0 ? (d.prestataire / d.total) * 100 : 0}%` }}
                                className="w-full bg-cyan-500 min-h-[2px] transition-all hover:brightness-125"
                                title={`Prestataires: ${d.prestataire.toFixed(2)}€`}
                              />
                            )}
                            {/* 3. Produits */}
                            {d.produit > 0 && (
                              <div
                                style={{ height: `${d.total > 0 ? (d.produit / d.total) * 100 : 0}%` }}
                                className="w-full bg-pink-500 min-h-[2px] transition-all hover:brightness-125"
                                title={`Produits: ${d.produit.toFixed(2)}€`}
                              />
                            )}
                            {/* 4. Magic Tickets */}
                            {d.ticket > 0 && (
                              <div
                                style={{ height: `${d.total > 0 ? (d.ticket / d.total) * 100 : 0}%` }}
                                className="w-full bg-amber-500 min-h-[2px] transition-all hover:brightness-125"
                                title={`Tickets: ${d.ticket.toFixed(2)}€`}
                              />
                            )}
                            {/* 5. Antivirus BDF */}
                            {d.antivirus > 0 && (
                              <div
                                style={{ height: `${d.total > 0 ? (d.antivirus / d.total) * 100 : 0}%` }}
                                className="w-full bg-emerald-500 min-h-[2px] transition-all hover:brightness-125"
                                title={`Antivirus: ${d.antivirus.toFixed(2)}€`}
                              />
                            )}
                            {/* 6. Ventes Abonnements (Tout en haut) */}
                            {d.venteAbonnement > 0 && (
                              <div
                                style={{ height: `${d.total > 0 ? (d.venteAbonnement / d.total) * 100 : 0}%` }}
                                className="w-full bg-violet-500 min-h-[2px] transition-all hover:brightness-125"
                                title={`Ventes Abonnements: ${d.venteAbonnement.toFixed(2)}€`}
                              />
                            )}
                          </div>

                          {(() => {
                            let showLabel = false;
                            if (granularity === "day") showLabel = idx % 7 === 0;
                            else if (granularity === "week") showLabel = idx % 4 === 0;
                            else if (granularity === "month") showLabel = idx % 3 === 0;
                            else if (granularity === "quarter") showLabel = idx % 4 === 0;
                            else showLabel = true;

                            return showLabel ? (
                              <span className="absolute -bottom-6 text-[8px] text-[#8b949e] font-mono text-center rotate-12 origin-left truncate w-8">
                                {d.label}
                              </span>
                            ) : null;
                          })()}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  /* Mode Camembert / Donut Chart Global Services */
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center py-2 min-h-[240px]">
                    <div className="sm:col-span-6 flex justify-center items-center relative">
                      <svg viewBox="0 0 220 220" className="w-48 h-48 overflow-visible">
                        <defs>
                          <pattern id="remiseHatch" width="8" height="8" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
                            <line x1="0" y1="0" x2="0" y2="8" stroke="#f43f5e" strokeWidth="4" />
                            <line x1="4" y1="0" x2="4" y2="8" stroke="#be123c" strokeWidth="4" />
                          </pattern>
                          <mask id={`services-donut-mask-${section}`}>
                            <circle
                              cx="110"
                              cy="110"
                              r="74"
                              fill="none"
                              stroke="white"
                              strokeWidth="42"
                              strokeDasharray="465"
                              strokeDashoffset={(servicesPieAnimated && inView) ? 0 : 465}
                              transform="rotate(-90 110 110)"
                              style={{
                                transition: "stroke-dashoffset 850ms cubic-bezier(0.16, 1, 0.3, 1)"
                              }}
                            />
                          </mask>
                        </defs>
                        <g mask={`url(#services-donut-mask-${section})`}>
                          {servicesDonutSlices.length === 0 ? (
                            <circle cx="110" cy="110" r="74" fill="none" stroke="#30363d" strokeWidth="36" />
                          ) : (
                            servicesDonutSlices.map((slice, idx) => (
                              <g key={slice.id}>
                                {/* Main Positive Slice */}
                                <path
                                  d={slice.path}
                                  fill={slice.color}
                                  className="cursor-pointer transition-all duration-200 hover:opacity-95"
                                  style={{
                                    transformOrigin: "110px 110px",
                                    transform: hoveredServicesPieIndex === idx ? "scale(1.05)" : "scale(1)",
                                    filter: hoveredServicesPieIndex === idx ? `drop-shadow(0 0 8px ${slice.color}90)` : "none"
                                  }}
                                  onMouseEnter={() => setHoveredServicesPieIndex(idx)}
                                  onMouseLeave={() => setHoveredServicesPieIndex(null)}
                                />
                                {/* Negative Remises Overlay Arc (Eats into Prestation without shrinking its gross size) */}
                                {slice.remiseOverlayPath && (
                                  <path
                                    d={slice.remiseOverlayPath}
                                    fill="url(#remiseHatch)"
                                    stroke="#f43f5e"
                                    strokeWidth="1"
                                    className="cursor-pointer transition-all duration-200 pointer-events-auto"
                                    style={{
                                      transformOrigin: "110px 110px",
                                      transform: hoveredServicesPieIndex === 999 ? "scale(1.06)" : "scale(1)",
                                      filter: "drop-shadow(0 0 4px rgba(244,63,94,0.6))"
                                    }}
                                    onMouseEnter={() => setHoveredServicesPieIndex(999)}
                                    onMouseLeave={() => setHoveredServicesPieIndex(null)}
                                  >
                                    <title>{`Remises: ${globalServicesSummary.remise.toFixed(2)} €`}</title>
                                  </path>
                                )}
                              </g>
                            ))
                          )}
                        </g>
                        <g 
                          className="pointer-events-none select-none"
                          style={{
                            opacity: inView ? 1 : 0,
                            transition: "opacity 500ms ease 350ms"
                          }}
                        >
                          {hoveredServicesPieIndex === 999 ? (
                            <>
                              <text x="110" y="98" textAnchor="middle" fill="#f43f5e" fontSize="12" fontWeight="bold">
                                Remises
                              </text>
                              <text x="110" y="120" textAnchor="middle" fill="#f43f5e" fontSize="14" fontWeight="900" fontFamily="monospace">
                                {globalServicesSummary.remise.toFixed(2)} €
                              </text>
                              <text x="110" y="136" textAnchor="middle" fill="#fda4af" fontSize="10" fontFamily="monospace">
                                (Déduction)
                              </text>
                            </>
                          ) : hoveredServicesPieIndex !== null && servicesDonutSlices[hoveredServicesPieIndex] ? (
                            <>
                              <text x="110" y="98" textAnchor="middle" fill="#ffffff" fontSize="12" fontWeight="bold">
                                {servicesDonutSlices[hoveredServicesPieIndex].name}
                              </text>
                              <text x="110" y="120" textAnchor="middle" fill={servicesDonutSlices[hoveredServicesPieIndex].color} fontSize="14" fontWeight="900" fontFamily="monospace">
                                {servicesDonutSlices[hoveredServicesPieIndex].total.toFixed(2)} €
                              </text>
                              <text x="110" y="136" textAnchor="middle" fill="#8b949e" fontSize="10" fontFamily="monospace">
                                ({servicesDonutSlices[hoveredServicesPieIndex].percentage.toFixed(1)}%)
                              </text>
                            </>
                          ) : (
                            <>
                              <text x="110" y="96" textAnchor="middle" fill="#8b949e" fontSize="10" fontWeight="bold" letterSpacing="1">
                                {globalServicesSummary.remise < 0 ? "TOTAL NET" : "TOTAL CA"}
                              </text>
                              <text x="110" y="118" textAnchor="middle" fill="#ffffff" fontSize="16" fontWeight="900" fontFamily="monospace">
                                {globalServicesSummary.netTotal.toFixed(2)} €
                              </text>
                              {globalServicesSummary.remise < 0 && (
                                <text x="110" y="136" textAnchor="middle" fill="#8b949e" fontSize="9" fontFamily="monospace">
                                  Brut: {globalServicesSummary.grossTotal.toFixed(2)} €
                                </text>
                              )}
                            </>
                          )}
                        </g>
                      </svg>
                    </div>

                    {/* Breakdown list on the right */}
                    <div className="sm:col-span-6 space-y-1 overflow-visible pr-1">
                      {globalServicesSummary.items.map((item, idx) => {
                        const isHovered = item.isNegative 
                          ? hoveredServicesPieIndex === 999 
                          : hoveredServicesPieIndex === servicesDonutSlices.findIndex(s => s.id === item.id);
                        
                        return (
                          <div
                            key={item.id}
                            style={{
                              transform: inView ? "translateX(0)" : "translateX(12px)",
                              opacity: inView ? 1 : 0,
                              transition: `transform 450ms cubic-bezier(0.16, 1, 0.3, 1) ${idx * 40 + 200}ms, opacity 450ms ease ${idx * 40 + 200}ms`
                            }}
                            onMouseEnter={() => {
                              if (item.isNegative) setHoveredServicesPieIndex(999);
                              else {
                                const sIdx = servicesDonutSlices.findIndex(s => s.id === item.id);
                                if (sIdx !== -1) setHoveredServicesPieIndex(sIdx);
                              }
                            }}
                            onMouseLeave={() => setHoveredServicesPieIndex(null)}
                            className={`flex items-center justify-between py-1 px-2.5 rounded-lg border text-xs cursor-pointer transition-all ${
                              isHovered
                                ? "bg-[#21262d] border-[#484f58] text-white shadow-md"
                                : item.isNegative 
                                  ? "bg-rose-950/20 border-rose-900/40 text-rose-300 hover:border-rose-700/60"
                                  : "bg-[#0d1117] border-[#30363d]/60 text-gray-300 hover:border-[#484f58]"
                            }`}
                          >
                            <div className="flex items-center gap-1.5 truncate">
                              <span
                                className="w-2 h-2 rounded-full flex-shrink-0"
                                style={{ backgroundColor: item.color }}
                              />
                              <span className={`truncate text-[11px] font-medium ${item.isNegative ? "text-rose-400 font-bold" : ""}`}>
                                {item.name === "Prestations" ? "Vente service" : item.displayName || item.name}
                              </span>
                            </div>
                            <div className="flex flex-col items-end flex-shrink-0 font-mono">
                              <div className="flex items-center gap-1.5 text-[11px]">
                                <span className={`font-bold ${item.isNegative ? "text-rose-400 font-black" : "text-white"}`}>
                                  {item.total.toFixed(2)} €
                                </span>
                                <span className={`text-[9.5px] ${item.isNegative ? "text-rose-400/80" : "text-[#8b949e]"}`}>
                                  ({item.percentage.toFixed(1)}%)
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Services Color Legend */}
                <div className="pt-2 border-t border-[#30363d]/40 flex flex-wrap items-center justify-center gap-3 text-[10px] text-[#8b949e]">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-indigo-500" />
                    <span className="font-medium text-gray-300">Vente service</span>
                  </div>
                  {globalServicesSummary.remise < 0 && (
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shadow-[0_0_6px_rgba(244,63,94,0.8)]" />
                      <span className="font-bold text-rose-400">Remises</span>
                    </div>
                  )}
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-cyan-500" />
                    <span className="font-medium text-gray-300">Prestataires</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-pink-500" />
                    <span className="font-medium text-gray-300">Produits & Ventes</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                    <span className="font-medium text-gray-300">Tickets</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                    <span className="font-medium text-gray-300">Antivirus BDF</span>
                  </div>
                </div>
              </div>
  );

  const renderChartMargeGrowth = (section: 'top' | 'bottom', inView: boolean = true) => (
    <div 
                key={`${section}-chart_marge_growth`}
                draggable={true}
                onDragStart={(e) => { e.dataTransfer.setData('text/plain', 'chart_marge_growth'); setDraggedChartKey('chart_marge_growth'); }}
                onDragOver={(e) => { if (!draggedChartKey || draggedChartKey === 'chart_marge_growth') return; e.preventDefault(); if (dragOverChartKey !== 'chart_marge_growth') setDragOverChartKey('chart_marge_growth'); }}
                onDragLeave={() => { if (dragOverChartKey === 'chart_marge_growth') setDragOverChartKey(null); }}
                onDrop={(e) => { e.preventDefault(); handleDropChart('chart_marge_growth', section); }}
                onDragEnd={() => { setDraggedChartKey(null); setDragOverChartKey(null); }}
                className={`bg-[#161b22] border rounded-2xl p-6 shadow-xl space-y-4 flex flex-col justify-between transition-all ${
                  dragOverChartKey === 'chart_marge_growth' ? "scale-[1.01] ring-2 ring-emerald-500/80 shadow-2xl z-20" : ""
                } ${draggedChartKey === 'chart_marge_growth' ? "opacity-50" : ""}`}
                style={{
                  borderColor: dragOverChartKey === 'chart_marge_growth' ? (widgetColors.chart_marge_growth || '#10b981') : (widgetColors.chart_marge_growth ? `${widgetColors.chart_marge_growth}40` : '#30363d'),
                  borderStyle: dragOverChartKey === 'chart_marge_growth' ? 'dashed' : 'solid'
                }}
              >
                <div className="flex justify-between items-center">
                  <div>
                    <h4 className="font-bold text-white text-sm flex items-center gap-2">
                      <TrendingUp className="w-4 h-4" style={{ color: widgetColors.chart_marge_growth || "#10b981" }} /> Évolution de la Marge Brute
                    </h4>
                    <p className="text-xs text-[#8b949e]">Progression de la marge sur la période ({granularity})</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {renderVoirPlus(getInterventionsUrl(), "Voir les interventions")}
                    {renderChartHandle("chart_marge_growth")}
                    <span className="text-xs font-mono font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 rounded-lg">
                      {formatCurrency(kpis.totalMarge)} totale
                    </span>
                  </div>
                </div>

                {margeGrowthChart.length > 0 ? (
                  <div className="relative pt-2">
                    <svg className="w-full h-52 overflow-visible" viewBox="0 0 500 190">
                      <defs>
                        <linearGradient id={`gradMargeTop-${section}`} x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#10b981" stopOpacity="0.30" />
                          <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
                        </linearGradient>
                        <clipPath id={`clip-growth-curve-${section}`}>
                          <rect
                            x="0"
                            y="0"
                            width={inView ? "500" : "0"}
                            height="190"
                            style={{
                              transition: "width 950ms cubic-bezier(0.16, 1, 0.3, 1)"
                            }}
                          />
                        </clipPath>
                      </defs>

                      {/* SVG Grid lines */}
                      <line x1="45" y1="30" x2="490" y2="30" stroke="#30363d" strokeDasharray="3 3" />
                      <line x1="45" y1="70" x2="490" y2="70" stroke="#30363d" strokeDasharray="3 3" />
                      <line x1="45" y1="110" x2="490" y2="110" stroke="#30363d" strokeDasharray="3 3" />
                      <line x1="45" y1="150" x2="490" y2="150" stroke="#30363d" />

                      {(() => {
                        const marges = margeGrowthChart.map(d => d.marge);
                        const minVal = Math.min(0, ...marges);
                        const maxVal = Math.max(...marges, 1);
                        const delta = maxVal - minVal;

                        const scaleMin = minVal;
                        const scaleMax = delta === 0 ? minVal + 100 : maxVal;
                        const scaleRange = Math.max(1, scaleMax - scaleMin);

                        const chartLeft = 45;
                        const chartRight = 490;
                        const chartTop = 30;
                        const chartBottom = 150;
                        const chartHeight = chartBottom - chartTop; // 120

                        const getY = (val: number) => chartBottom - ((val - scaleMin) / scaleRange) * chartHeight;

                        const points = margeGrowthChart.map((d, i) => {
                          const x = chartLeft + (i / Math.max(1, margeGrowthChart.length - 1)) * (chartRight - chartLeft);
                          const y = getY(d.marge);
                          return `${x},${y}`;
                        }).join(" ");

                        const area = `${chartLeft},${chartBottom} ${points} ${chartRight},${chartBottom}`;

                        const yLabelTop = formatCurrency(scaleMax);
                        const yLabelMidHigh = formatCurrency(scaleMin + (scaleRange * 2) / 3);
                        const yLabelMidLow = formatCurrency(scaleMin + (scaleRange * 1) / 3);
                        const yLabelBottom = formatCurrency(scaleMin);

                        return (
                          <>
                            {/* Y Scales */}
                            <text x="38" y="33" fill="#8b949e" fontSize="7" fontFamily="monospace" fontWeight="bold" textAnchor="end">{yLabelTop}</text>
                            <text x="38" y="73" fill="#8b949e" fontSize="7" fontFamily="monospace" fontWeight="bold" textAnchor="end">{yLabelMidHigh}</text>
                            <text x="38" y="113" fill="#8b949e" fontSize="7" fontFamily="monospace" fontWeight="bold" textAnchor="end">{yLabelMidLow}</text>
                            <text x="38" y="153" fill="#8b949e" fontSize="7" fontFamily="monospace" fontWeight="bold" textAnchor="end">{yLabelBottom}</text>

                            <g clipPath={`url(#clip-growth-curve-${section})`}>
                              <polygon points={area} fill={`url(#gradMargeTop-${section})`} />
                              <polyline points={points} fill="none" stroke="#10b981" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                            </g>

                            <g style={{ opacity: inView ? 1 : 0, transition: "opacity 500ms ease 500ms" }}>
                              {margeGrowthChart.map((d, i) => {
                                const x = chartLeft + (i / Math.max(1, margeGrowthChart.length - 1)) * (chartRight - chartLeft);
                                const y = getY(d.marge);
                                return (
                                  <g key={i} className="group/point cursor-pointer">
                                    <circle cx={x} cy={y} r="14" fill="transparent" />
                                    <circle cx={x} cy={y} r="4" fill="#10b981" stroke="#161b22" strokeWidth="2" className="transition-all group-hover/point:r-6" />
                                    <g className="opacity-0 group-hover/point:opacity-100 pointer-events-none transition-opacity duration-200 z-30">
                                      <rect x={Math.min(370, Math.max(0, x - 65))} y={Math.max(2, y - 36)} width="130" height="28" rx="5" fill="#21262d" stroke="#30363d" strokeWidth="1" />
                                      <text x={Math.min(370, Math.max(0, x - 65)) + 65} y={Math.max(2, y - 36) + 13} fill="#ffffff" fontSize="8.5" textAnchor="middle" fontFamily="monospace" fontWeight="bold">
                                        {formatCurrency(d.marge)} (cumul)
                                      </text>
                                      <text x={Math.min(370, Math.max(0, x - 65)) + 65} y={Math.max(2, y - 36) + 23} fill="#10b981" fontSize="7.5" textAnchor="middle" fontFamily="monospace">
                                        +{formatCurrency(d.delta || 0)} ({d.label})
                                      </text>
                                    </g>
                                  </g>
                                );
                              })}
                            </g>

                            {/* X-axis labels */}
                            {margeGrowthChart.map((d, i) => {
                              const x = chartLeft + (i / Math.max(1, margeGrowthChart.length - 1)) * (chartRight - chartLeft);
                              const total = margeGrowthChart.length;
                              let showLabel = false;
                              if (total <= 12) showLabel = true;
                              else if (total <= 31) showLabel = i % 3 === 0 || i === total - 1;
                              else if (total <= 60) showLabel = i % 5 === 0 || i === total - 1;
                              else showLabel = i % 10 === 0 || i === total - 1;

                              if (!showLabel) return null;

                              return (
                                <text key={`top-lbl-${i}`} x={x} y={166} fill="#8b949e" fontSize="7" textAnchor="middle" fontFamily="monospace">
                                  {d.label}
                                </text>
                              );
                            })}
                          </>
                        );
                      })()}
                    </svg>
                  </div>
                ) : (
                  <div className="text-center py-12 text-xs text-[#8b949e]">Aucun historique de marge disponible</div>
                )}
              </div>
  );

  const renderChartByKey = (chartKey: string, section: 'top' | 'bottom', inView: boolean = true) => {
    switch (chartKey) {
      case "chart_ca": return renderChartCA(section, inView);
      case "chart_marge": return renderChartMarge(section, inView);
      case "chart_prod": return renderChartProd(section, inView);
      case "chart_groups": return renderChartGroups(section, inView);
      case "chart_services": return renderChartServices(section, inView);
      case "chart_marge_growth": return renderChartMargeGrowth(section, inView);
      default: return null;
    }
  };


  return (
    <div className="w-full max-w-[1600px] mx-auto space-y-6">
      {/* HEADER SECTION */}
      <div className="sticky top-3 sm:top-4 z-40 bg-[#161b22]/95 backdrop-blur-md border border-[#30363d] p-4 sm:p-5 rounded-2xl shadow-2xl space-y-4 min-w-0 transition-all">
        {/* Top: Title + Granularity badge */}
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3 shrink-0">
            <div>
              <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight select-none whitespace-nowrap">
                Tableau de bord
              </h2>
              <span className="text-[10px] font-bold text-[#8b949e] uppercase tracking-wider block">
                Granularité : {granularity}
              </span>
            </div>

            {trshFilterMode !== "standard" && (
              <span 
                onClick={() => setTrshFilterMode(prev => prev === "standard" ? "both" : prev === "both" ? "trsh" : "standard")}
                className="text-amber-400 text-xs font-mono font-bold border border-amber-500/50 px-2.5 py-1 rounded-xl bg-amber-500/15 flex items-center gap-1.5 shadow-md shadow-amber-950/40 cursor-pointer hover:bg-amber-500/25 hover:border-amber-400 transition-all select-none shrink-0"
                title={`Mode actif : ${trshFilterMode === "trsh" ? "TRSH uniquement" : "Tout (Standard + TRSH)"} — Cliquez pour changer`}
              >
                <Flame className="w-4 h-4 text-amber-400 shrink-0 animate-pulse" />
                <span>{trshFilterMode === "trsh" ? "Trsh" : "Tout"}</span>
              </span>
            )}
          </div>
        </div>

        {/* Unified Filter Toolbar */}
        <UnifiedFilterToolbar
          fastSelector={{
            activePreset: activeDatePreset,
            presets: [
              { id: "today", label: "Aujourd'hui", colorClass: "bg-emerald-600 text-white font-bold shadow-md shadow-emerald-950/50" },
              { id: "this-week", label: "Ce sem.", colorClass: "bg-emerald-600 text-white font-bold shadow-md shadow-emerald-950/50" },
              { id: "this-month", label: "Ce mois", colorClass: "bg-emerald-600 text-white font-bold shadow-md shadow-emerald-950/50" },
              { id: "last-month", label: "Mois dern.", colorClass: "bg-emerald-600 text-white font-bold shadow-md shadow-emerald-950/50" },
              { id: "this-quarter", label: "Ce trim.", colorClass: "bg-emerald-600 text-white font-bold shadow-md shadow-emerald-950/50" },
              { id: "this-year", label: "Cette année", colorClass: "bg-emerald-600 text-white font-bold shadow-md shadow-emerald-950/50" }
            ],
            onSelect: (presetId) => applyPreset(presetId as any)
          }}
          monthlySelector={{
            month: selectedMonth,
            year: selectedYear,
            onChange: (m, y) => handleMonthYearChange(m, y)
          }}
          preciseSelector={{
            startDate: dateFrom,
            endDate: dateTo,
            onChange: (start, end) => {
              setDateFrom(start);
              setDateTo(end);
              setActiveDatePreset(null);

              if (start && end) {
                const sYear = parseInt(start.substring(0, 4), 10);
                const sMonth = parseInt(start.substring(5, 7), 10) - 1;
                const expectedEnd = `${sYear}-${String(sMonth + 1).padStart(2, "0")}-${String(new Date(sYear, sMonth + 1, 0).getDate()).padStart(2, "0")}`;
                if (start.endsWith("-01") && end === expectedEnd) {
                  setSelectedMonth(String(sMonth));
                  setSelectedYear(sYear);
                  const { year: curYear, month: curMonth } = getParisNow();
                  if (sYear === curYear && sMonth === curMonth) {
                    setActiveDatePreset("this-month");
                  }
                  return;
                }
              }
              setSelectedMonth("");
            }
          }}
          dropdowns={{
            items: [
              {
                id: "technicien",
                value: selectedTechId === "christophe" 
                  ? (technicians.find(t => (t.prenom || t.nom || "").toLowerCase().includes("christophe"))?.id || "")
                  : selectedTechId,
                placeholder: "Tous les techniciens",
                icon: <User className="w-4 h-4" />,
                iconBgClass: "bg-blue-950/60",
                iconBorderClass: "border-blue-800/60",
                iconColorClass: "text-blue-400",
                options: [
                  { value: "all", label: "Tous les techniciens" },
                  ...technicians.map(t => ({ value: t.id, label: `${t.prenom} ${t.nom}` }))
                ],
                onChange: (val) => setSelectedTechId(val)
              }
            ]
          }}
          stateMachines={{
            items: [
              {
                id: "trsh",
                value: trshFilterMode,
                options: [
                  { value: "standard", label: "Standard", colorClass: "bg-blue-600" },
                  { value: "trsh", label: "TRSH", colorClass: "bg-purple-600" },
                  { value: "both", label: "Tous", colorClass: "bg-gray-600" }
                ],
                onChange: (val) => setTrshFilterMode(val as any)
              },
              {
                id: "dateBasis",
                value: dateBasisMode,
                options: [
                  { value: "paiement", label: "Date Facture", colorClass: "bg-emerald-600" },
                  { value: "intervention", label: "Date Inter.", colorClass: "bg-blue-600" }
                ],
                onChange: (val) => setDateBasisMode(val as any)
              }
            ]
          }}
          extraControls={
            <button 
              type="button"
              onClick={() => loadData(true)} 
              title="Rafraîchir les données"
              className="p-2 sm:p-2.5 ml-1 bg-[#0d1117] border border-[#30363d] rounded-xl hover:bg-[#161b22] text-white transition-all cursor-pointer shrink-0 hover:border-emerald-500/50 shadow-sm"
            >
              <RefreshCw className="w-4 h-4 text-gray-300 hover:text-white" />
            </button>
          }
        />
      </div>

      {loading ? (
        <StatsDashboardSkeleton />
      ) : (
        <div className="space-y-6">
          {/* TOP SECTION: 2 GRAPH SLOTS ABOVE STATS */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 min-w-0">
            {topChartWidgets.map((chartKey, idx) => (
              <div key={`top-${chartKey}`} className={idx === 0 ? "animate-stat-chart-1" : "animate-stat-chart-2"}>
                {renderChartByKey(chartKey, 'top', chartAnimated)}
              </div>
            ))}
          </div>

          {/* PRIMARY METRICS GRID (6 Compact Slots) - Analytyt-style Inline Drag & Colors */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-3 sm:gap-4">
            {statWidgets.slice(0, 6).map((cardKey, idx) => renderStatCard(cardKey, false, idx))}
          </div>

          {/* SECONDARY METRICS GRID (3 Wide Slots) - Interchangeable & Stretching */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-4">
            {statWidgets.slice(6, 9).map((cardKey, idx) => renderStatCard(cardKey, true, idx + 6))}
          </div>


                    {/* DETAILED ANALYSIS TABS HEADER */}
          <div className="flex flex-wrap justify-between items-center pt-4 border-t border-[#30363d]/50 gap-4">
            <div>
              <h3 className="text-xl font-extrabold text-white">Analyses Détaillées</h3>
              <p className="text-xs text-[#8b949e]">Visualisez les performances et la production par périmètre</p>
            </div>

            {/* Controls: Target config and Group filtering toggles */}
            <div className="flex items-center gap-4">
              {/* Daily Target Configuration Popover (4 Objectives) */}
              <div className="relative" ref={targetDropdownRef}>
                <button
                  type="button"
                  onClick={() => {
                    setTempPeriodMode(targetPeriodMode);
                    const init: Record<string, { standardCA: string; standardMarge: string; trshCA: string; trshMarge: string }> = {};
                    technicians.forEach(t => {
                      const cur = getTechTarget(t.id);
                      init[t.id] = {
                        standardCA: String(cur.standardCA ?? 0),
                        standardMarge: String(cur.standardMarge ?? 0),
                        trshCA: String(cur.trshCA ?? 0),
                        trshMarge: String(cur.trshMarge ?? 0)
                      };
                    });
                    setTempTechTargets(init);
                    setIsEditingTarget(prev => !prev);
                  }}
                  className="flex items-center gap-2.5 bg-[#161b22] hover:bg-[#21262d] border border-amber-500/40 hover:border-amber-400 px-3.5 py-2 rounded-xl text-xs text-amber-300 font-semibold transition-all cursor-pointer shadow-lg shadow-amber-950/20 group"
                  title="Configurer les objectifs"
                >
                  <div className="p-1 rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/20 group-hover:scale-105 transition-transform">
                    <Target className="w-3.5 h-3.5" />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[#8b949e] font-normal">Obj. CA :</span>
                    <span className="font-mono font-bold text-white">
                      {targetPeriodMode === "month" 
                        ? `${Math.round(activeMonthlyCATarget).toLocaleString("fr-FR")} €/m` 
                        : `${Math.round(activeDailyCATarget).toLocaleString("fr-FR")} €/j`}
                    </span>
                  </div>
                  <span className="text-[10px] text-amber-300 font-mono font-bold bg-amber-950/80 px-2 py-0.5 rounded-full border border-amber-800/60 shadow-inner">
                    {activeCATarget.toLocaleString("fr-FR")} € (période)
                  </span>
                </button>

                {isEditingTarget && (() => {
                  const activeTech = selectedTechId === "christophe" 
                    ? technicians.find(t => (t.prenom || t.nom || "").toLowerCase().includes("christophe"))
                    : technicians.find(t => t.id === selectedTechId);
                  const activeTechName = activeTech ? `${activeTech.prenom} ${activeTech.nom}` : "Technicien";

                  // Compute live totals for projection
                  let liveTotalCA = 0;
                  let liveTotalMarge = 0;

                  if (isGlobalTargetView) {
                    technicians.forEach(t => {
                      const cur = tempTechTargets[t.id] || { standardCA: "0", standardMarge: "0", trshCA: "0", trshMarge: "0" };
                      const sCA = parseFloat(cur.standardCA) || 0;
                      const sMarge = parseFloat(cur.standardMarge) || 0;
                      const tCA = parseFloat(cur.trshCA) || 0;
                      const tMarge = parseFloat(cur.trshMarge) || 0;
                      if (trshFilterMode === "standard") {
                        liveTotalCA += sCA;
                        liveTotalMarge += sMarge;
                      } else if (trshFilterMode === "trsh") {
                        liveTotalCA += tCA;
                        liveTotalMarge += tMarge;
                      } else {
                        liveTotalCA += sCA + tCA;
                        liveTotalMarge += sMarge + tMarge;
                      }
                    });
                  } else if (activeTech) {
                    const cur = tempTechTargets[activeTech.id] || { standardCA: "0", standardMarge: "0", trshCA: "0", trshMarge: "0" };
                    const sCA = parseFloat(cur.standardCA) || 0;
                    const sMarge = parseFloat(cur.standardMarge) || 0;
                    const tCA = parseFloat(cur.trshCA) || 0;
                    const tMarge = parseFloat(cur.trshMarge) || 0;
                    if (trshFilterMode === "standard") {
                      liveTotalCA = sCA;
                      liveTotalMarge = sMarge;
                    } else if (trshFilterMode === "trsh") {
                      liveTotalCA = tCA;
                      liveTotalMarge = tMarge;
                    } else {
                      liveTotalCA = sCA + tCA;
                      liveTotalMarge = sMarge + tMarge;
                    }
                  }

                  const updateTechField = (techId: string, field: "standardCA" | "standardMarge" | "trshCA" | "trshMarge", val: string) => {
                    setTempTechTargets(prev => ({
                      ...prev,
                      [techId]: {
                        standardCA: prev[techId]?.standardCA ?? "0",
                        standardMarge: prev[techId]?.standardMarge ?? "0",
                        trshCA: prev[techId]?.trshCA ?? "0",
                        trshMarge: prev[techId]?.trshMarge ?? "0",
                        [field]: val
                      }
                    }));
                  };

                  return (
                    <div className="absolute right-0 top-full mt-2.5 w-[380px] sm:w-[490px] max-h-[85vh] overflow-y-auto bg-[#161b22]/95 backdrop-blur-xl border border-amber-500/30 rounded-3xl shadow-2xl p-5 z-50 space-y-4 animate-in fade-in zoom-in-95 duration-200 text-left custom-scrollbar">
                      {/* Header */}
                      <div className="flex justify-between items-start pb-3 border-b border-[#30363d]/80">
                        <div className="flex items-center gap-2.5">
                          <div className="p-2 rounded-xl text-black shadow-md bg-gradient-to-tr from-amber-600 to-amber-500 shadow-amber-900/30">
                            <Target className="w-4 h-4 text-white" />
                          </div>
                          <div>
                            <h4 className="text-xs font-bold text-white">
                              {isGlobalTargetView ? "Objectifs d'Équipe (Tous les techniciens)" : `Objectifs — ${activeTechName}`}
                            </h4>
                            <div className="flex items-center gap-1.5 mt-1">
                              {trshFilterMode === "standard" ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[9px] font-mono font-bold bg-blue-500/15 border border-blue-500/40 text-blue-300">
                                  <span className="w-1.5 h-1.5 rounded-full bg-blue-400" /> Standard (non-TRSH)
                                </span>
                              ) : trshFilterMode === "trsh" ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[9px] font-mono font-bold bg-purple-500/20 border border-purple-500/40 text-purple-300">
                                  <span className="w-1.5 h-1.5 rounded-full bg-purple-400" /> Mode TRSH
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[9px] font-mono font-bold bg-gray-500/20 border border-gray-400/40 text-gray-300">
                                  <span className="w-1.5 h-1.5 rounded-full bg-gray-400" /> Cumulé (Standard + TRSH)
                                </span>
                              )}
                              <span className="text-[10px] text-[#8b949e]">basés sur les jours ouvrés</span>
                            </div>
                          </div>
                        </div>
                        <button 
                          type="button" 
                          onClick={() => setIsEditingTarget(false)}
                          className="p-1.5 text-[#8b949e] hover:text-white rounded-lg hover:bg-[#21262d] transition-all cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      {/* Switcher Mode: Journalier vs Mensuel */}
                      <div className="bg-[#0d1117] p-2 rounded-2xl border border-[#30363d]">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5" />
                            Base de saisie
                          </span>
                          <div className="flex items-center p-0.5 bg-[#161b22] border border-[#30363d] rounded-xl text-[10px]">
                            <button
                              type="button"
                              onClick={() => handleSwitchPeriodMode("day")}
                              className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                                tempPeriodMode === "day"
                                  ? "bg-amber-500 text-black shadow-md shadow-amber-500/20"
                                  : "text-[#8b949e] hover:text-white"
                              }`}
                            >
                              📅 Par Jour
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSwitchPeriodMode("month")}
                              className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                                tempPeriodMode === "month"
                                  ? "bg-amber-500 text-black shadow-md shadow-amber-500/20"
                                  : "text-[#8b949e] hover:text-white"
                              }`}
                            >
                              🗓️ Par Mois
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Content: Single Tech Mode */}
                      {!isGlobalTargetView && activeTech && (() => {
                        const cur = tempTechTargets[activeTech.id] || { standardCA: "0", standardMarge: "0", trshCA: "0", trshMarge: "0" };

                        if (trshFilterMode === "standard") {
                          return (
                            <div className="grid grid-cols-2 gap-3">
                              <div className="bg-[#0d1117] p-3 rounded-2xl border border-blue-500/30 space-y-1.5">
                                <label className="text-[10px] font-bold text-blue-300 uppercase tracking-wider block">
                                  {tempPeriodMode === "month" ? "CA Standard (€/mois)" : "CA Standard (€/j)"}
                                </label>
                                <input
                                  type="number"
                                  min="0"
                                  step={tempPeriodMode === "month" ? "500" : "50"}
                                  value={cur.standardCA}
                                  onChange={(e) => updateTechField(activeTech.id, "standardCA", e.target.value)}
                                  className="w-full bg-[#161b22] border border-[#30363d] focus:border-blue-500 rounded-xl px-3 py-1.5 text-sm font-mono font-bold text-white focus:outline-none"
                                />
                                <span className="text-[9px] text-[#8b949e] block">
                                  {tempPeriodMode === "month"
                                    ? `CA non-TRSH / mois (≈ ${(parseFloat(cur.standardCA) / currentSelectedMonthBusinessDays || 0).toFixed(0)} €/j)`
                                    : `CA non-TRSH / jour (≈ ${Math.round((parseFloat(cur.standardCA) || 0) * currentSelectedMonthBusinessDays).toLocaleString("fr-FR")} €/mois)`}
                                </span>
                              </div>
                              <div className="bg-[#0d1117] p-3 rounded-2xl border border-emerald-500/30 space-y-1.5">
                                <label className="text-[10px] font-bold text-emerald-300 uppercase tracking-wider block">
                                  {tempPeriodMode === "month" ? "Marge Standard (€/mois)" : "Marge Standard (€/j)"}
                                </label>
                                <input
                                  type="number"
                                  min="0"
                                  step={tempPeriodMode === "month" ? "100" : "10"}
                                  value={cur.standardMarge}
                                  onChange={(e) => updateTechField(activeTech.id, "standardMarge", e.target.value)}
                                  className="w-full bg-[#161b22] border border-[#30363d] focus:border-emerald-500 rounded-xl px-3 py-1.5 text-sm font-mono font-bold text-white focus:outline-none"
                                />
                                <span className="text-[9px] text-emerald-400 block font-semibold">
                                  {tempPeriodMode === "month"
                                    ? `Marge non-TRSH / mois (≈ ${(parseFloat(cur.standardMarge) / currentSelectedMonthBusinessDays || 0).toFixed(0)} €/j)`
                                    : `Marge non-TRSH / jour (≈ ${Math.round((parseFloat(cur.standardMarge) || 0) * currentSelectedMonthBusinessDays).toLocaleString("fr-FR")} €/mois)`}
                                </span>
                              </div>
                            </div>
                          );
                        }

                        if (trshFilterMode === "trsh") {
                          return (
                            <div className="grid grid-cols-2 gap-3">
                              <div className="bg-[#0d1117] p-3 rounded-2xl border border-purple-500/30 space-y-1.5">
                                <label className="text-[10px] font-bold text-purple-300 uppercase tracking-wider block">
                                  {tempPeriodMode === "month" ? "CA TRSH (€/mois)" : "CA TRSH (€/j)"}
                                </label>
                                <input
                                  type="number"
                                  min="0"
                                  step={tempPeriodMode === "month" ? "500" : "50"}
                                  value={cur.trshCA}
                                  onChange={(e) => updateTechField(activeTech.id, "trshCA", e.target.value)}
                                  className="w-full bg-[#161b22] border border-[#30363d] focus:border-purple-500 rounded-xl px-3 py-1.5 text-sm font-mono font-bold text-white focus:outline-none"
                                />
                                <span className="text-[9px] text-[#8b949e] block">
                                  {tempPeriodMode === "month"
                                    ? `CA TRSH / mois (≈ ${(parseFloat(cur.trshCA) / currentSelectedMonthBusinessDays || 0).toFixed(0)} €/j)`
                                    : `CA TRSH / jour (≈ ${Math.round((parseFloat(cur.trshCA) || 0) * currentSelectedMonthBusinessDays).toLocaleString("fr-FR")} €/mois)`}
                                </span>
                              </div>
                              <div className="bg-[#0d1117] p-3 rounded-2xl border border-purple-500/30 space-y-1.5">
                                <label className="text-[10px] font-bold text-purple-300 uppercase tracking-wider block">
                                  {tempPeriodMode === "month" ? "Marge TRSH (€/mois)" : "Marge TRSH (€/j)"}
                                </label>
                                <input
                                  type="number"
                                  min="0"
                                  step={tempPeriodMode === "month" ? "100" : "10"}
                                  value={cur.trshMarge}
                                  onChange={(e) => updateTechField(activeTech.id, "trshMarge", e.target.value)}
                                  className="w-full bg-[#161b22] border border-[#30363d] focus:border-purple-500 rounded-xl px-3 py-1.5 text-sm font-mono font-bold text-white focus:outline-none"
                                />
                                <span className="text-[9px] text-purple-400 block font-semibold">
                                  {tempPeriodMode === "month"
                                    ? `Marge TRSH / mois (≈ ${(parseFloat(cur.trshMarge) / currentSelectedMonthBusinessDays || 0).toFixed(0)} €/j)`
                                    : `Marge TRSH / jour (≈ ${Math.round((parseFloat(cur.trshMarge) || 0) * currentSelectedMonthBusinessDays).toLocaleString("fr-FR")} €/mois)`}
                                </span>
                              </div>
                            </div>
                          );
                        }

                        // trshFilterMode === "both" (cumulé)
                        const sumCA = (parseFloat(cur.standardCA) || 0) + (parseFloat(cur.trshCA) || 0);
                        const sumMarge = (parseFloat(cur.standardMarge) || 0) + (parseFloat(cur.trshMarge) || 0);

                        return (
                          <div className="space-y-3">
                            <div className="grid grid-cols-2 gap-2.5 text-xs">
                              <div className="bg-[#0d1117] p-2.5 rounded-xl border border-blue-500/30 space-y-2">
                                <span className="text-[10px] font-bold text-blue-300 block">🟦 Standard (non-TRSH)</span>
                                <div>
                                  <label className="text-[9px] text-[#8b949e] block">
                                    CA ({tempPeriodMode === "month" ? "€/mois" : "€/j"})
                                  </label>
                                  <input
                                    type="number"
                                    min="0"
                                    step={tempPeriodMode === "month" ? "500" : "50"}
                                    value={cur.standardCA}
                                    onChange={(e) => updateTechField(activeTech.id, "standardCA", e.target.value)}
                                    className="w-full bg-[#161b22] border border-[#30363d] rounded-lg px-2 py-1 text-xs font-mono font-bold text-white focus:outline-none focus:border-blue-500"
                                  />
                                </div>
                                <div>
                                  <label className="text-[9px] text-[#8b949e] block">
                                    Marge ({tempPeriodMode === "month" ? "€/mois" : "€/j"})
                                  </label>
                                  <input
                                    type="number"
                                    min="0"
                                    step={tempPeriodMode === "month" ? "100" : "10"}
                                    value={cur.standardMarge}
                                    onChange={(e) => updateTechField(activeTech.id, "standardMarge", e.target.value)}
                                    className="w-full bg-[#161b22] border border-[#30363d] rounded-lg px-2 py-1 text-xs font-mono font-bold text-white focus:outline-none focus:border-blue-500"
                                  />
                                </div>
                              </div>

                              <div className="bg-[#0d1117] p-2.5 rounded-xl border border-purple-500/30 space-y-2">
                                <span className="text-[10px] font-bold text-purple-300 block">🟪 TRSH</span>
                                <div>
                                  <label className="text-[9px] text-[#8b949e] block">
                                    CA ({tempPeriodMode === "month" ? "€/mois" : "€/j"})
                                  </label>
                                  <input
                                    type="number"
                                    min="0"
                                    step={tempPeriodMode === "month" ? "500" : "50"}
                                    value={cur.trshCA}
                                    onChange={(e) => updateTechField(activeTech.id, "trshCA", e.target.value)}
                                    className="w-full bg-[#161b22] border border-[#30363d] rounded-lg px-2 py-1 text-xs font-mono font-bold text-white focus:outline-none focus:border-purple-500"
                                  />
                                </div>
                                <div>
                                  <label className="text-[9px] text-[#8b949e] block">
                                    Marge ({tempPeriodMode === "month" ? "€/mois" : "€/j"})
                                  </label>
                                  <input
                                    type="number"
                                    min="0"
                                    step={tempPeriodMode === "month" ? "100" : "10"}
                                    value={cur.trshMarge}
                                    onChange={(e) => updateTechField(activeTech.id, "trshMarge", e.target.value)}
                                    className="w-full bg-[#161b22] border border-[#30363d] rounded-lg px-2 py-1 text-xs font-mono font-bold text-white focus:outline-none focus:border-purple-500"
                                  />
                                </div>
                              </div>
                            </div>

                            <div className="bg-[#0d1117] border border-amber-500/40 rounded-xl p-2.5 flex items-center justify-between text-xs font-mono shadow-inner">
                              <span className="font-sans text-[10px] text-amber-300 font-bold uppercase tracking-wider">
                                Cumul {tempPeriodMode === "month" ? "Mensuel" : "Journalier"} :
                              </span>
                              <div className="flex items-center gap-3">
                                <span className="text-white font-bold">{sumCA.toFixed(0)} € CA</span>
                                <span className="text-emerald-400 font-bold">{sumMarge.toFixed(0)} € Marge</span>
                              </div>
                            </div>
                          </div>
                        );
                      })()}

                      {/* Content: Team Mode (All Technicians) */}
                      {isGlobalTargetView && (
                        <div className="space-y-3">
                          <div className="bg-[#0d1117] border border-amber-500/50 rounded-2xl p-3 flex items-center justify-between shadow-inner">
                            <div>
                              <span className="text-[10px] font-bold text-amber-300 uppercase tracking-wider block">
                                Cumul Équipe ({trshFilterMode === "standard" ? "Standard" : trshFilterMode === "trsh" ? "TRSH" : "Standard + TRSH"}) :
                              </span>
                              <span className="text-[9px] text-[#8b949e]">
                                {tempPeriodMode === "month" ? "Somme mensuelle de tous les techniciens" : "Somme journalière de tous les techniciens"}
                              </span>
                            </div>
                            <div className="text-right font-mono">
                              <div className="text-white font-black text-sm">
                                {liveTotalCA.toFixed(0)} € CA/{tempPeriodMode === "month" ? "m" : "j"}
                              </div>
                              <div className="text-emerald-400 font-bold text-xs">
                                {liveTotalMarge.toFixed(0)} € Mg/{tempPeriodMode === "month" ? "m" : "j"}
                              </div>
                            </div>
                          </div>

                          <div className="space-y-2 max-h-56 overflow-y-auto pr-1 custom-scrollbar">
                            {technicians.map(t => {
                              const cur = tempTechTargets[t.id] || { standardCA: "0", standardMarge: "0", trshCA: "0", trshMarge: "0" };
                              const tInfo = getTechColorInfo(t.id, technicians);

                              if (trshFilterMode === "standard") {
                                return (
                                  <div key={t.id} className="bg-[#0d1117] border border-[#30363d] rounded-xl p-2 flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-1.5 min-w-[100px] truncate">
                                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: tInfo.color }} />
                                      <span className="text-xs font-bold text-white truncate">{t.prenom} {t.nom}</span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                      <div className="flex items-center gap-1">
                                        <span className="text-[9px] text-[#8b949e]">CA:</span>
                                        <input
                                          type="number"
                                          min="0"
                                          step={tempPeriodMode === "month" ? "500" : "50"}
                                          value={cur.standardCA}
                                          onChange={(e) => updateTechField(t.id, "standardCA", e.target.value)}
                                          className="w-20 bg-[#161b22] border border-[#30363d] rounded px-1.5 py-0.5 text-xs font-mono font-bold text-white text-right focus:outline-none focus:border-blue-500"
                                        />
                                      </div>
                                      <div className="flex items-center gap-1">
                                        <span className="text-[9px] text-[#8b949e]">Mg:</span>
                                        <input
                                          type="number"
                                          min="0"
                                          step={tempPeriodMode === "month" ? "100" : "10"}
                                          value={cur.standardMarge}
                                          onChange={(e) => updateTechField(t.id, "standardMarge", e.target.value)}
                                          className="w-20 bg-[#161b22] border border-[#30363d] rounded px-1.5 py-0.5 text-xs font-mono font-bold text-emerald-400 text-right focus:outline-none focus:border-emerald-500"
                                        />
                                      </div>
                                    </div>
                                  </div>
                                );
                              }

                              if (trshFilterMode === "trsh") {
                                return (
                                  <div key={t.id} className="bg-[#0d1117] border border-[#30363d] rounded-xl p-2 flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-1.5 min-w-[100px] truncate">
                                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: tInfo.trshColor || tInfo.color }} />
                                      <span className="text-xs font-bold text-white truncate">{t.prenom} {t.nom}</span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                      <div className="flex items-center gap-1">
                                        <span className="text-[9px] text-purple-300">CA:</span>
                                        <input
                                          type="number"
                                          min="0"
                                          step={tempPeriodMode === "month" ? "500" : "50"}
                                          value={cur.trshCA}
                                          onChange={(e) => updateTechField(t.id, "trshCA", e.target.value)}
                                          className="w-20 bg-[#161b22] border border-[#30363d] rounded px-1.5 py-0.5 text-xs font-mono font-bold text-white text-right focus:outline-none focus:border-purple-500"
                                        />
                                      </div>
                                      <div className="flex items-center gap-1">
                                        <span className="text-[9px] text-purple-300">Mg:</span>
                                        <input
                                          type="number"
                                          min="0"
                                          step={tempPeriodMode === "month" ? "100" : "10"}
                                          value={cur.trshMarge}
                                          onChange={(e) => updateTechField(t.id, "trshMarge", e.target.value)}
                                          className="w-20 bg-[#161b22] border border-[#30363d] rounded px-1.5 py-0.5 text-xs font-mono font-bold text-purple-300 text-right focus:outline-none focus:border-purple-500"
                                        />
                                      </div>
                                    </div>
                                  </div>
                                );
                              }

                              // trshFilterMode === "both"
                              const tSumCA = (parseFloat(cur.standardCA) || 0) + (parseFloat(cur.trshCA) || 0);
                              const tSumMarge = (parseFloat(cur.standardMarge) || 0) + (parseFloat(cur.trshMarge) || 0);

                              return (
                                <div key={t.id} className="bg-[#0d1117] border border-[#30363d] rounded-xl p-2.5 space-y-1.5">
                                  <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-1.5">
                                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: tInfo.color }} />
                                      <span className="text-xs font-bold text-white">{t.prenom} {t.nom}</span>
                                    </div>
                                    <div className="text-[10px] font-mono text-amber-300 font-bold">
                                      Total : {tSumCA.toFixed(0)}€ CA | {tSumMarge.toFixed(0)}€ Mg
                                    </div>
                                  </div>
                                  <div className="grid grid-cols-2 gap-2 text-[10px]">
                                    <div className="bg-[#161b22] p-1.5 rounded-lg border border-blue-500/20 flex items-center justify-between gap-1">
                                      <span className="text-blue-300 font-bold">Std</span>
                                      <input
                                        type="number"
                                        value={cur.standardCA}
                                        onChange={(e) => updateTechField(t.id, "standardCA", e.target.value)}
                                        placeholder="CA"
                                        className="w-16 bg-[#0d1117] border border-[#30363d] rounded px-1 py-0.5 text-right font-mono text-white text-[10px]"
                                      />
                                      <input
                                        type="number"
                                        value={cur.standardMarge}
                                        onChange={(e) => updateTechField(t.id, "standardMarge", e.target.value)}
                                        placeholder="Mg"
                                        className="w-16 bg-[#0d1117] border border-[#30363d] rounded px-1 py-0.5 text-right font-mono text-emerald-400 text-[10px]"
                                      />
                                    </div>
                                    <div className="bg-[#161b22] p-1.5 rounded-lg border border-purple-500/20 flex items-center justify-between gap-1">
                                      <span className="text-purple-300 font-bold">Trsh</span>
                                      <input
                                        type="number"
                                        value={cur.trshCA}
                                        onChange={(e) => updateTechField(t.id, "trshCA", e.target.value)}
                                        placeholder="CA"
                                        className="w-16 bg-[#0d1117] border border-[#30363d] rounded px-1 py-0.5 text-right font-mono text-white text-[10px]"
                                      />
                                      <input
                                        type="number"
                                        value={cur.trshMarge}
                                        onChange={(e) => updateTechField(t.id, "trshMarge", e.target.value)}
                                        placeholder="Mg"
                                        className="w-16 bg-[#0d1117] border border-[#30363d] rounded px-1 py-0.5 text-right font-mono text-purple-300 text-[10px]"
                                      />
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Jours Ouvrés Projections based on liveTotalCA and liveTotalMarge */}
                      <div className="bg-[#0d1117] border border-[#30363d] rounded-2xl p-3 space-y-2">
                        <div className="text-[10px] font-bold text-[#8b949e] uppercase tracking-wider flex items-center justify-between">
                          <span>Projections ({tempPeriodMode === "month" ? "Base Mensuelle" : "Jours Ouvrés"}) :</span>
                          <span className="text-amber-400 font-normal">{businessDaysInPeriod} j dans la sélection</span>
                        </div>
                        <div className="grid grid-cols-3 gap-1.5 text-center font-mono text-[10px]">
                          <div className="p-2 rounded-xl bg-[#161b22] border border-[#30363d]/50">
                            <div className="text-[9px] text-[#8b949e] font-sans">Semaine (5j)</div>
                            <div className="text-white font-bold">
                              {Math.round(tempPeriodMode === "month" ? (liveTotalCA / currentSelectedMonthBusinessDays) * 5 : liveTotalCA * 5).toLocaleString("fr-FR")} €
                            </div>
                            <div className="text-emerald-400 text-[9px]">
                              {Math.round(tempPeriodMode === "month" ? (liveTotalMarge / currentSelectedMonthBusinessDays) * 5 : liveTotalMarge * 5).toLocaleString("fr-FR")} € mg
                            </div>
                          </div>
                          <div className="p-2 rounded-xl bg-[#161b22] border border-amber-500/40 shadow-inner">
                            <div className="text-[9px] text-amber-300 font-sans font-bold">Mois ({currentSelectedMonthBusinessDays}j)</div>
                            <div className="text-white font-black text-[11px]">
                              {Math.round(tempPeriodMode === "month" ? liveTotalCA : liveTotalCA * currentSelectedMonthBusinessDays).toLocaleString("fr-FR")} €
                            </div>
                            <div className="text-emerald-400 text-[9px]">
                              {Math.round(tempPeriodMode === "month" ? liveTotalMarge : liveTotalMarge * currentSelectedMonthBusinessDays).toLocaleString("fr-FR")} € mg
                            </div>
                          </div>
                          <div className="p-2 rounded-xl bg-[#161b22] border border-[#30363d]/50">
                            <div className="text-[9px] text-[#8b949e] font-sans">Année ({tempPeriodMode === "month" ? "12 mois" : "260j"})</div>
                            <div className="text-white font-bold">
                              {Math.round(tempPeriodMode === "month" ? liveTotalCA * 12 : liveTotalCA * 260).toLocaleString("fr-FR")} €
                            </div>
                            <div className="text-emerald-400 text-[9px]">
                              {Math.round(tempPeriodMode === "month" ? liveTotalMarge * 12 : liveTotalMarge * 260).toLocaleString("fr-FR")} € mg
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Action Button */}
                      <button
                        type="button"
                        disabled={savingTarget}
                        onClick={handleSaveTargets}
                        className="w-full py-2.5 bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 text-black font-bold rounded-2xl text-xs transition-all shadow-lg shadow-amber-600/25 cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2 active:scale-[0.98]"
                      >
                        <Save className="w-4 h-4" />
                        <span>{savingTarget ? "Enregistrement..." : "Enregistrer les Objectifs"}</span>
                      </button>
                    </div>
                  );
                })()}
              </div>

              <div className="flex bg-[#0d1117] border border-[#30363d] p-1 rounded-xl">
                <button
                  onClick={() => setSelectedTab("global")}
                  className={`px-4 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                    selectedTab === "global" ? "bg-blue-600 text-white shadow-md" : "text-[#8b949e] hover:text-white"
                  }`}
                >
                  Global
                </button>
                <button
                  onClick={() => setSelectedTab("group")}
                  className={`px-4 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                    selectedTab === "group" ? "bg-blue-600 text-white shadow-md" : "text-[#8b949e] hover:text-white"
                  }`}
                >
                  Par Groupe
                </button>
              </div>

              {selectedTab === "group" && (
                <CustomSelect
                  value={selectedGroupId}
                  onChange={(val) => setSelectedGroupId(val)}
                  options={groupDistribution
                    .filter(item => item.count > 0)
                    .map(item => ({
                      value: item.id,
                      label: `${item.name} (${item.count} client${item.count > 1 ? "s" : ""})`,
                      color: item.color
                    }))}
                  className="w-56"
                  buttonClassName="bg-[#0d1117] border-[#30363d] rounded-xl px-3 py-2 text-xs text-white"
                />
              )}
            </div>
          </div>

          {/* BOTTOM CHARTS CONTAINER (4 Reorderable Charts) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 min-w-0">
            {bottomChartWidgets.map((chartKey, idx) => (
              <ScrollRevealChart key={`bottom-${chartKey}`} delay={(idx % 2) * 120}>
                {(inView) => renderChartByKey(chartKey, 'bottom', inView)}
              </ScrollRevealChart>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
