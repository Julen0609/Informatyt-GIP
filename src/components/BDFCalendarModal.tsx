"use client";

import React, { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import {
  Calendar as CalendarIcon,
  X,
  Check,
  Package,
  ChevronLeft,
  ChevronRight,
  Layers,
  UserCheck,
  Sparkles,
  Info
} from "lucide-react";

interface PackWithSlots {
  id: string;
  nom: string;
  created_at?: string;
  date_creation?: string;
  date_start?: string;
  date_end?: string;
  offre?: {
    id: string;
    nom: string;
    nb_acc: number;
  } | null;
  abonnements?: {
    id: string;
    slot_index: number | null;
    nom_abonnement: string | null;
    client_id: string | null;
  }[];
}

export const calculateDaysRemaining = (dateEndStr: string | null | undefined): number | null => {
  if (!dateEndStr) return null;
  const endDate = new Date(dateEndStr);
  const now = new Date();
  if (isNaN(endDate.getTime())) return null;

  const diffTime = endDate.getTime() - now.getTime();
  if (diffTime <= 0) return 0;

  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  return Math.max(0, diffDays);
};

export const calculateMonthsRemaining = (dateEndStr: string | null | undefined): number | null => {
  if (!dateEndStr) return null;
  const endDate = new Date(dateEndStr);
  const now = new Date();
  if (isNaN(endDate.getTime())) return null;

  const diffTime = endDate.getTime() - now.getTime();
  if (diffTime <= 0) return 0;

  const diffDays = diffTime / (1000 * 60 * 60 * 24);
  const months = Math.ceil(diffDays / 30.4375);
  return Math.max(1, months);
};

export interface StagedSlot {
  packId: string;
  packNom: string;
  slotIndex: number;
  statusId: string;
  statusLibelle: string;
  dateEnd?: string;
}

interface BDFCalendarModalProps {
  isOpen: boolean;
  onClose: () => void;
  clientId: string | null;
  clientName: string;
  initialStatusId?: string;
  initialPackId?: string;
  initialSlotIndex?: number;
  draftAbonnements?: Array<{
    id?: string;
    pack_id?: string | null;
    slot_index?: number | null;
    nom_abonnement?: string | null;
  }>;
  onSelectSlot?: (
    packId: string,
    packNom: string,
    slotIndex: number,
    statusId: string,
    statusLibelle: string,
    dateEnd?: string
  ) => void;
  onSelectSlots?: (
    slots: StagedSlot[]
  ) => void;
}

export default function BDFCalendarModal({
  isOpen,
  onClose,
  clientId,
  clientName,
  initialStatusId,
  initialPackId,
  initialSlotIndex,
  draftAbonnements,
  onSelectSlot,
  onSelectSlots
}: BDFCalendarModalProps) {
  const [currentMonth, setCurrentMonth] = useState<Date>(new Date());
  const [loading, setLoading] = useState<boolean>(true);
  const [packs, setPacks] = useState<PackWithSlots[]>([]);
  const [statuses, setStatuses] = useState<{ id: string; libelle: string; couleur: string }[]>([]);
  const [selectedStatusId, setSelectedStatusId] = useState<string>("");
  const [selectedDay, setSelectedDay] = useState<number | null>(new Date().getDate());
  const [stagedSlots, setStagedSlots] = useState<StagedSlot[]>([]);

  useEffect(() => {
    if (isOpen) {
      setStagedSlots([]);
      if (initialStatusId) {
        setSelectedStatusId(initialStatusId);
      }
      fetchData();
    }
  }, [isOpen, initialStatusId, initialPackId, initialSlotIndex]);

  const fetchData = async () => {
    setLoading(true);
    try {
      // 1. Fetch statuses
      const { data: stData } = await supabase
        .from("abonnement_status" as any)
        .select("*");

      const stList = (stData || []) as any[];
      if (stList.length > 0) {
        stList.sort((a, b) => (a.ordre || 0) - (b.ordre || 0));
        setStatuses(stList);
        if (initialStatusId) {
          setSelectedStatusId(initialStatusId);
        } else if (!selectedStatusId) {
          setSelectedStatusId(stList[0].id);
        }
      }

      // 2. Fetch packs, offres, and abonnements safely
      const { data: rawPacksData } = await supabase.from("packs" as any).select("*");
      const { data: rawOffresData } = await supabase.from("offres" as any).select("*");
      const { data: rawAbonnementsData } = await supabase.from("abonnements" as any).select("*");

      const rawPacks: any[] = (rawPacksData as any[]) || [];
      const rawOffres: any[] = (rawOffresData as any[]) || [];
      const rawAbonnements: any[] = (rawAbonnementsData as any[]) || [];

      const packsList = rawPacks.map((p: any) => {
        const matchingOffre = rawOffres.find((o: any) => o.id === p.offre_id);
        const matchingAbos = rawAbonnements.filter((a: any) => a.pack_id === p.id);
        
        return {
          id: p.id,
          nom: p.nom || p.nom_pack || `Pack ${p.id.substring(0, 6)}`,
          date_creation: p.date_creation || p.created_at,
          date_start: p.date_creation || p.created_at,
          date_end: p.date_end,
          offre: matchingOffre
            ? { id: matchingOffre.id, nom: matchingOffre.nom, nb_acc: matchingOffre.nb_acc || 5 }
            : { id: "", nom: "Offre BDF", nb_acc: p.nb_acc || 5 },
          abonnements: matchingAbos.map((a: any) => ({
            id: a.id,
            slot_index: typeof a.slot_index === "number" ? a.slot_index : null,
            nom_abonnement: a.nom_abonnement,
            client_id: a.client_id
          }))
        };
      });

      setPacks(packsList);

      // If initialPackId is provided, auto-position calendar to that pack's date
      if (initialPackId) {
        const currentPack = packsList.find(p => p.id === initialPackId);
        if (currentPack) {
          const rawDateStr = currentPack.date_creation || currentPack.date_start;
          const isoDate = parseToISODate(rawDateStr);
          if (isoDate && isoDate.includes("-")) {
            const [pYear, pMonth, pDay] = isoDate.split("-").map(Number);
            if (pYear && pMonth && pDay) {
              setCurrentMonth(new Date(pYear, pMonth - 1, 1));
              setSelectedDay(pDay);
            }
          }
        }
      }
    } catch (err: any) {
      console.error("Error fetching BDF calendar data:", err);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  // Calendar Month Math
  const year = currentMonth.getFullYear();
  const month = currentMonth.getMonth();

  const prevMonth = () => {
    setCurrentMonth(new Date(year, month - 1, 1));
    setSelectedDay(null);
  };

  const nextMonth = () => {
    setCurrentMonth(new Date(year, month + 1, 1));
    setSelectedDay(null);
  };

  // Get total days in current month & first day of week
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDayOfWeek = (new Date(year, month, 1).getDay() + 6) % 7; // Monday = 0

  // Helper to format ISO YYYY-MM-DD
  const formatDateISO = (d: number) => {
    const mm = String(month + 1).padStart(2, "0");
    const dd = String(d).padStart(2, "0");
    return `${year}-${mm}-${dd}`;
  };

  // Helper to normalize any date string to YYYY-MM-DD
  const parseToISODate = (str: string | null | undefined): string => {
    if (!str) return "";
    const s = str.trim();
    if (s.includes("T")) return s.split("T")[0];
    if (s.includes(" ")) return s.split(" ")[0];
    if (s.includes("-")) return s.substring(0, 10);
    if (s.includes("/")) {
      const parts = s.split("/");
      if (parts.length === 3) {
        const dd = parts[0].padStart(2, "0");
        const mm = parts[1].padStart(2, "0");
        const yyyy = parts[2];
        return `${yyyy}-${mm}-${dd}`;
      }
    }
    return s.substring(0, 10);
  };

  // Find packs for a given day based strictly on date_creation
  const getPacksForDay = (d: number) => {
    const isoDate = formatDateISO(d);
    return packs.filter(p => {
      const creationStr = parseToISODate(p.date_creation || p.created_at);
      return creationStr === isoDate;
    });
  };

  // Helper to compute slot occupancy for a pack
  const getPackSlotInfo = (pack: PackWithSlots) => {
    const maxSlots = pack.offre?.nb_acc || 5;
    const abos = pack.abonnements || [];
    const takenSlotIndices = new Set<number>();
    const draftTakenSlots = new Map<number, string>();
    const stagedTakenSlots = new Set<number>();

    // 1. Slots taken by draft abonnements in the same intervention
    if (draftAbonnements && draftAbonnements.length > 0) {
      draftAbonnements.forEach(d => {
        if (d.pack_id === pack.id && typeof d.slot_index === "number" && d.slot_index >= 0 && d.slot_index < maxSlots) {
          takenSlotIndices.add(d.slot_index);
          draftTakenSlots.set(d.slot_index, d.nom_abonnement || "Autre ligne");
        }
      });
    }

    // 2. Slots staged in current modal session
    stagedSlots.forEach(s => {
      if (s.packId === pack.id && s.slotIndex >= 0 && s.slotIndex < maxSlots) {
        takenSlotIndices.add(s.slotIndex);
        stagedTakenSlots.add(s.slotIndex);
      }
    });

    // 3. Slots taken by database abonnements
    abos.forEach(a => {
      if (typeof a.slot_index === "number" && a.slot_index >= 0 && a.slot_index < maxSlots && !takenSlotIndices.has(a.slot_index)) {
        takenSlotIndices.add(a.slot_index);
      } else if (typeof a.slot_index !== "number" || a.slot_index < 0 || a.slot_index >= maxSlots) {
        for (let i = 0; i < maxSlots; i++) {
          if (!takenSlotIndices.has(i)) {
            takenSlotIndices.add(i);
            break;
          }
        }
      }
    });

    let nextFreeSlotIndex: number | null = null;
    for (let i = 0; i < maxSlots; i++) {
      if (!takenSlotIndices.has(i)) {
        nextFreeSlotIndex = i;
        break;
      }
    }

    const occupiedCount = takenSlotIndices.size;
    const freeCount = Math.max(0, maxSlots - occupiedCount);
    const isFull = freeCount <= 0;
    const interPlacedCount = draftTakenSlots.size + stagedTakenSlots.size;

    return {
      maxSlots,
      takenSlotIndices,
      draftTakenSlots,
      stagedTakenSlots,
      occupiedCount,
      freeCount,
      isFull,
      nextFreeSlotIndex,
      interPlacedCount
    };
  };

  const selectedStatus = statuses.find(s => s.id === selectedStatusId) || statuses[0];
  const activePacksForSelectedDay = selectedDay ? getPacksForDay(selectedDay) : packs;

  const handleToggleSlot = (pack: PackWithSlots, slotIdx: number) => {
    // If single edit mode:
    if (initialPackId !== undefined && onSelectSlot) {
      onSelectSlot(
        pack.id,
        pack.nom,
        slotIdx,
        selectedStatus.id,
        selectedStatus.libelle,
        pack.date_end
      );
      onClose();
      return;
    }

    // Multi-creation staging mode:
    setStagedSlots(prev => {
      const exists = prev.some(s => s.packId === pack.id && s.slotIndex === slotIdx);
      if (exists) {
        return prev.filter(s => !(s.packId === pack.id && s.slotIndex === slotIdx));
      } else {
        return [
          ...prev,
          {
            packId: pack.id,
            packNom: pack.nom,
            slotIndex: slotIdx,
            statusId: selectedStatus.id,
            statusLibelle: selectedStatus.libelle,
            dateEnd: pack.date_end
          }
        ];
      }
    });
  };

  const handleAddNextSlotToPack = (pack: PackWithSlots, nextSlot: number) => {
    if (initialPackId !== undefined && onSelectSlot) {
      onSelectSlot(
        pack.id,
        pack.nom,
        nextSlot,
        selectedStatus.id,
        selectedStatus.libelle,
        pack.date_end
      );
      onClose();
      return;
    }

    setStagedSlots(prev => [
      ...prev,
      {
        packId: pack.id,
        packNom: pack.nom,
        slotIndex: nextSlot,
        statusId: selectedStatus.id,
        statusLibelle: selectedStatus.libelle,
        dateEnd: pack.date_end
      }
    ]);
  };

  const handleValidateStaged = () => {
    if (stagedSlots.length === 0) return;

    if (onSelectSlots) {
      onSelectSlots(stagedSlots);
    } else if (onSelectSlot) {
      stagedSlots.forEach(s => {
        onSelectSlot(s.packId, s.packNom, s.slotIndex, s.statusId, s.statusLibelle, s.dateEnd);
      });
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50 p-4">
      <div className="bg-[#161b22] border border-[#30363d] w-full max-w-5xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] animate-in fade-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="bg-[#0d1117] border-b border-[#30363d] px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-gradient-to-tr from-amber-600 to-amber-500 rounded-lg text-white shadow-lg">
              <CalendarIcon className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-white text-base flex items-center gap-2 flex-wrap">
                <span>Calendrier Disponibilités BDF & Packs</span>
                <span className="text-[10px] bg-amber-950 text-amber-400 border border-amber-800 px-2 py-0.5 rounded-full font-mono">
                  Offres & Subscriptions
                </span>
                {stagedSlots.length > 0 && (
                  <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-gradient-to-r from-purple-950 to-indigo-950 text-purple-300 border border-purple-500/60 shadow-lg shadow-purple-950/50 flex items-center gap-1.5 animate-in fade-in zoom-in-95">
                    <Sparkles className="w-3.5 h-3.5 text-purple-400 animate-pulse" />
                    <span>{stagedSlots.length} Antivirus {stagedSlots.length > 1 ? "seront créés" : "sera créé"}</span>
                  </span>
                )}
              </h3>
              <p className="text-xs text-[#8b949e]">
                Placer un ou plusieurs abonnements AntiVirus pour <span className="text-blue-400 font-semibold">{clientName || "le client"}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#8b949e] hover:text-white rounded-lg hover:bg-[#21262d] transition-all cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          
          {/* Status Picker Pills */}
          <div>
            <label className="block text-xs font-semibold text-[#8b949e] mb-2 uppercase tracking-wider flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              Statut de l'Abonnement à attribuer :
            </label>
            <div className="flex flex-wrap gap-2">
              {statuses.map(st => {
                const isSelected = st.id === selectedStatusId;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setSelectedStatusId(st.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center gap-2 ${
                      isSelected
                        ? "bg-amber-600 border-amber-500 text-white shadow-md shadow-amber-900/40 scale-105"
                        : "bg-[#0d1117] border-[#30363d] text-[#8b949e] hover:text-white hover:bg-[#21262d]"
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: st.couleur || "#f59e0b" }}
                    />
                    {st.libelle}
                    {isSelected && <Check className="w-3.5 h-3.5" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Grid Layout: Left Calendar Grid / Right Day Packs Detail */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* CALENDAR MONTH GRID (7 cols) */}
            <div className="lg:col-span-7 bg-[#0d1117] border border-[#30363d] rounded-2xl p-4 space-y-4">
              {/* Month Header Navigation */}
              <div className="flex items-center justify-between pb-2 border-b border-[#30363d]">
                <h4 className="font-bold text-white text-base capitalize flex items-center gap-2">
                  {currentMonth.toLocaleDateString("fr-FR", { month: "long", year: "numeric" })}
                </h4>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={prevMonth}
                    className="p-1.5 text-[#8b949e] hover:text-white hover:bg-[#21262d] rounded-lg transition-all cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={nextMonth}
                    className="p-1.5 text-[#8b949e] hover:text-white hover:bg-[#21262d] rounded-lg transition-all cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Days of Week Header */}
              <div className="grid grid-cols-7 gap-1 text-center font-bold text-[11px] text-[#8b949e] uppercase py-1">
                <div>Lun</div>
                <div>Mar</div>
                <div>Mer</div>
                <div>Jeu</div>
                <div>Ven</div>
                <div>Sam</div>
                <div>Dim</div>
              </div>

              {/* Days Grid */}
              <div className="grid grid-cols-7 gap-1.5">
                {/* Empty offset cells before 1st day of month */}
                {Array.from({ length: firstDayOfWeek }).map((_, i) => (
                  <div key={`empty-${i}`} className="h-16 rounded-xl bg-[#161b22]/30 border border-transparent" />
                ))}

                {/* Days 1 to daysInMonth */}
                {Array.from({ length: daysInMonth }).map((_, i) => {
                  const dayNum = i + 1;
                  const dayPacks = getPacksForDay(dayNum);
                  const isSelected = selectedDay === dayNum;

                  let totalMaxSlots = 0;
                  let totalTakenSlots = 0;
                  let dayInterCount = 0;
                  dayPacks.forEach(p => {
                    const info = getPackSlotInfo(p);
                    totalMaxSlots += info.maxSlots;
                    totalTakenSlots += info.occupiedCount;
                    dayInterCount += info.interPlacedCount;
                  });

                  const freeSlots = totalMaxSlots - totalTakenSlots;
                  const hasPacks = dayPacks.length > 0;
                  const isComplet = hasPacks && freeSlots <= 0;

                  return (
                    <button
                      key={dayNum}
                      type="button"
                      onClick={() => setSelectedDay(dayNum)}
                      className={`h-16 rounded-xl p-1.5 border transition-all text-left flex flex-col justify-between cursor-pointer relative group ${
                        isSelected
                          ? "border-amber-500 bg-amber-950/40 ring-2 ring-amber-500/30"
                          : hasPacks
                          ? isComplet
                            ? "bg-red-950/20 border-red-800/40 hover:border-red-500"
                            : "bg-emerald-950/20 border-emerald-800/40 hover:border-emerald-500"
                          : "bg-[#161b22] border-[#30363d] hover:border-[#8b949e]/50"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className={`text-xs font-bold ${isSelected ? "text-amber-400" : "text-white"}`}>
                          {dayNum}
                        </span>
                        <div className="flex items-center gap-1">
                          {dayInterCount > 0 && (
                            <span
                              className="text-[8px] font-black bg-purple-500 text-black px-1 rounded shadow-sm"
                              title={`${dayInterCount} abonnement(s) réservé(s) par cette intervention`}
                            >
                              ⚡{dayInterCount}
                            </span>
                          )}
                          {hasPacks && (
                            <span
                              className={`w-2 h-2 rounded-full ${
                                isComplet ? "bg-red-500 animate-pulse" : "bg-emerald-500"
                              }`}
                            />
                          )}
                        </div>
                      </div>

                      {hasPacks ? (
                        <div className="text-[9px] leading-tight">
                          <div className="font-bold text-[#8b949e] truncate">{dayPacks.length} pack(s)</div>
                          <div
                            className={`font-semibold ${
                              isComplet ? "text-red-400" : "text-emerald-400 font-bold"
                            }`}
                          >
                            {isComplet ? "Complet" : `${freeSlots} libre(s)`}
                          </div>
                        </div>
                      ) : (
                        <div className="text-[9px] text-[#484f58]">Pas de pack</div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* RIGHT DETAIL PANEL: PACKS FOR SELECTED DAY (5 cols) */}
            <div className="lg:col-span-5 bg-[#0d1117] border border-[#30363d] rounded-2xl p-5 space-y-4 flex flex-col">
              <div className="border-b border-[#30363d] pb-3 flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-white text-sm flex items-center gap-2">
                    <Layers className="w-4 h-4 text-amber-400" />
                    Packs du {selectedDay ? `${selectedDay} ${currentMonth.toLocaleDateString("fr-FR", { month: "long" })}` : "mois"}
                  </h4>
                  <p className="text-[11px] text-[#8b949e]">
                    Cliquez sur un pack pour y affecter le client
                  </p>
                </div>
                {selectedDay && (
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-blue-950 text-blue-400 border border-blue-800">
                    {activePacksForSelectedDay.length} Pack(s)
                  </span>
                )}
              </div>

              {loading ? (
                <div className="py-12 text-center text-[#8b949e] space-y-2">
                  <div className="w-6 h-6 border-2 border-amber-500 border-t-transparent rounded-full animate-spin mx-auto" />
                  <p className="text-xs">Chargement des packs...</p>
                </div>
              ) : activePacksForSelectedDay.length === 0 ? (
                <div className="py-12 text-center text-[#8b949e] bg-[#161b22] rounded-xl border border-[#30363d] p-4 my-auto">
                  <Package className="w-8 h-8 mx-auto mb-2 text-[#30363d]" />
                  <p className="text-xs font-bold text-white">Aucun pack configuré sur ce jour</p>
                  <p className="text-[11px] text-[#8b949e] mt-1">
                    Sélectionnez un autre jour dans le calendrier ou parcourez les packs existants.
                  </p>
                </div>
              ) : (
                <div className="space-y-4 overflow-y-auto max-h-[420px] pr-1">
                  {activePacksForSelectedDay.map(pack => {
                    const slotInfo = getPackSlotInfo(pack);
                    const { maxSlots, takenSlotIndices, draftTakenSlots, stagedTakenSlots, freeCount, isFull, nextFreeSlotIndex, interPlacedCount } = slotInfo;
                    const isCurrentClientPack = pack.id === initialPackId;

                    return (
                      <div
                        key={pack.id}
                        className={`bg-[#161b22] border rounded-xl p-4 space-y-3 transition-all shadow-md ${
                          isCurrentClientPack
                            ? "border-amber-500/80 bg-amber-950/10 ring-1 ring-amber-500/30"
                            : interPlacedCount > 0
                            ? "border-purple-600/50 bg-purple-950/10"
                            : "border-[#30363d] hover:border-amber-500/50"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <h5 className="font-bold text-white text-sm flex items-center gap-2 flex-wrap">
                              <span>{pack.nom}</span>
                              {isCurrentClientPack && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-950 text-amber-300 border border-amber-500 flex items-center gap-1 shadow-sm">
                                  📍 Pack Actuel
                                </span>
                              )}
                              {interPlacedCount > 0 && (
                                <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-purple-950 text-purple-300 border border-purple-700 flex items-center gap-1 shadow-sm">
                                  ⚡ {interPlacedCount} dans cette inter.
                                </span>
                              )}
                            </h5>
                            <div className="text-[11px] text-[#8b949e]">
                              Offre: <span className="text-white font-semibold">{pack.offre?.nom || "Standard"}</span> ({maxSlots} places)
                            </div>
                          </div>
                          <span
                            className={`text-xs font-bold px-2.5 py-1 rounded-full border shrink-0 ${
                              isFull && !isCurrentClientPack
                                ? "bg-red-950 text-red-400 border-red-800"
                                : "bg-emerald-950 text-emerald-400 border-emerald-800"
                            }`}
                          >
                            {isFull && !isCurrentClientPack ? "Complet" : `${freeCount} place(s) libre(s)`}
                          </span>
                        </div>

                        {/* Slots Visual Grid */}
                        <div className="space-y-1.5">
                          <span className="text-[10px] font-bold text-[#8b949e] uppercase flex justify-between">
                            <span>Places & Emplacements :</span>
                            <span className="text-[9px] text-[#8b949e] lowercase font-normal">cliquez pour sélectionner / retirer</span>
                          </span>
                          <div className="grid grid-cols-5 gap-1.5">
                            {Array.from({ length: maxSlots }).map((_, idx) => {
                              const slotIdx = idx;
                              const isCurrentClientSlot = (isCurrentClientPack && typeof initialSlotIndex === "number" && slotIdx === initialSlotIndex);
                              const isStagedSlot = stagedTakenSlots.has(slotIdx);
                              const isDraftTaken = draftTakenSlots.has(slotIdx) && !isCurrentClientSlot;
                              const isTaken = takenSlotIndices.has(slotIdx) && !isCurrentClientSlot && !isStagedSlot;

                              if (isCurrentClientSlot) {
                                return (
                                  <button
                                    key={slotIdx}
                                    type="button"
                                    onClick={() => handleToggleSlot(pack, slotIdx)}
                                    className="bg-amber-950/90 border-2 border-amber-400 text-amber-200 rounded-lg p-1.5 text-center text-[10px] ring-2 ring-amber-500/50 shadow-lg cursor-pointer hover:bg-amber-900 transition-all select-none group"
                                    title="Emplacement actuel de ce client (Cliquer pour conserver)"
                                  >
                                    <div className="font-bold flex items-center justify-center gap-1">
                                      <span>#{slotIdx}</span>
                                      <span className="text-[8px] bg-amber-400 text-black font-black px-1 rounded">ICI</span>
                                    </div>
                                    <div className="text-[9px] text-amber-300 font-extrabold truncate">Actuel</div>
                                  </button>
                                );
                              }

                              if (isStagedSlot) {
                                return (
                                  <button
                                    key={slotIdx}
                                    type="button"
                                    onClick={() => handleToggleSlot(pack, slotIdx)}
                                    className="bg-purple-950/90 border-2 border-purple-400 text-purple-200 rounded-lg p-1.5 text-center text-[10px] ring-2 ring-purple-500/50 shadow-lg cursor-pointer hover:bg-purple-900 transition-all select-none group"
                                    title={`Place #${slotIdx} sélectionnée dans cette modale (Cliquer pour retirer)`}
                                  >
                                    <div className="font-bold flex items-center justify-center gap-1">
                                      <span>#{slotIdx}</span>
                                      <span className="text-[8px] bg-purple-400 text-black font-black px-1 rounded">CHOISI</span>
                                    </div>
                                    <div className="text-[9px] text-purple-300 font-extrabold truncate group-hover:text-red-300">
                                      Retirer ✕
                                    </div>
                                  </button>
                                );
                              }

                              if (isDraftTaken) {
                                return (
                                  <div
                                    key={slotIdx}
                                    className="bg-purple-950/60 border border-purple-700/70 text-purple-200 rounded-lg p-1.5 text-center text-[10px] select-none shadow-sm"
                                    title={`Place #${slotIdx} réservée par un autre antivirus de cette intervention (${draftTakenSlots.get(slotIdx)})`}
                                  >
                                    <div className="font-bold flex items-center justify-center gap-1">
                                      <span>#{slotIdx}</span>
                                      <span className="text-[7px] bg-purple-600 text-white font-semibold px-1 rounded">INTER</span>
                                    </div>
                                    <div className="text-[8px] text-purple-300 font-medium truncate">Cette inter.</div>
                                  </div>
                                );
                              }

                              if (isTaken) {
                                return (
                                  <div
                                    key={slotIdx}
                                    className="bg-red-950/40 border border-red-800/50 text-red-300 rounded-lg p-1.5 text-center text-[10px] select-none"
                                    title={`Slot #${slotIdx} occupé`}
                                  >
                                    <div className="font-bold">#{slotIdx}</div>
                                    <div className="text-[9px] text-red-400 truncate">Occupé</div>
                                  </div>
                                );
                              }

                              return (
                                <button
                                  key={slotIdx}
                                  type="button"
                                  onClick={() => handleToggleSlot(pack, slotIdx)}
                                  className="bg-emerald-950/40 hover:bg-emerald-800/50 border border-emerald-800/60 hover:border-emerald-500 text-emerald-300 rounded-lg p-1.5 text-center text-[10px] cursor-pointer transition-all hover:scale-105 select-none"
                                  title={`Cliquer pour sélectionner le Slot #${slotIdx}`}
                                >
                                  <div className="font-bold">#{slotIdx}</div>
                                  <div className="text-[9px] text-emerald-400 font-semibold">Libre</div>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Action Button */}
                        {(!isFull || isCurrentClientPack) && (nextFreeSlotIndex !== null || isCurrentClientPack) ? (
                          <button
                            type="button"
                            onClick={() => {
                              const chosenSlot = nextFreeSlotIndex !== null ? nextFreeSlotIndex : (typeof initialSlotIndex === "number" ? initialSlotIndex : 0);
                              handleAddNextSlotToPack(pack, chosenSlot);
                            }}
                            className={`w-full mt-2 py-2 text-white font-bold text-xs rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer ${
                              isCurrentClientPack
                                ? "bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 hover:shadow-amber-900/40"
                                : "bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 hover:shadow-emerald-900/40"
                            }`}
                          >
                            <UserCheck className="w-4 h-4" />
                            <span>
                              {isCurrentClientPack
                                ? `Conserver ou réassigner sur ce pack (Place #${typeof initialSlotIndex === "number" ? initialSlotIndex : nextFreeSlotIndex})`
                                : initialPackId
                                ? `Déplacer ${clientName || "le client"} vers ce pack (Place #${nextFreeSlotIndex})`
                                : `+ Placer un abonnement sur ce pack (Place #${nextFreeSlotIndex})`}
                            </span>
                          </button>
                        ) : (
                          <div className="w-full mt-2 py-1.5 bg-[#0d1117] text-[#8b949e] font-semibold text-xs text-center rounded-xl border border-[#30363d] select-none">
                            Ce pack n'a plus de place disponible
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

          </div>

        </div>

        {/* Footer */}
        <div className="bg-[#0d1117] border-t border-[#30363d] px-6 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs text-[#8b949e]">
            <Info className="w-4 h-4 text-blue-400 shrink-0" />
            <span>
              {stagedSlots.length > 0 ? (
                <strong className="text-amber-300 font-semibold">
                  {stagedSlots.length} antivirus sélectionné{stagedSlots.length > 1 ? "s" : ""} prêt{stagedSlots.length > 1 ? "s" : ""} à être créé{stagedSlots.length > 1 ? "s" : ""}.
                </strong>
              ) : (
                "Sélectionnez un ou plusieurs emplacements pour réserver les AntiVirus BDF."
              )}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-[#21262d] border border-[#30363d] rounded-xl text-xs font-semibold text-white hover:bg-[#30363d] transition-all cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="button"
              disabled={stagedSlots.length === 0}
              onClick={handleValidateStaged}
              className={`px-5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all shadow-lg ${
                stagedSlots.length > 0
                  ? "bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-black shadow-amber-950/50 cursor-pointer"
                  : "bg-[#21262d] text-[#8b949e] border border-[#30363d] cursor-not-allowed opacity-50"
              }`}
            >
              <Check className="w-4 h-4 stroke-[3]" />
              <span>Valider la création ({stagedSlots.length} antivirus)</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
