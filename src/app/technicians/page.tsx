"use client";

import React, { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { getGranularityForModalRange, generateDateBuckets, Granularity } from "@/lib/stats/granularity";
import { aggregateTechStats, AggregatedTechStat } from "@/lib/stats/presential-aggregator";
import { UserCheck, CheckCircle, Calendar, BarChart3, X, DollarSign, Briefcase } from "lucide-react";
import TechniciansStatsSkeleton from "@/components/TechniciansStatsSkeleton";
import CustomDateRangePicker from "@/components/CustomDateRangePicker";
import CustomSelect from "@/components/CustomSelect";
import { useBackdropDismiss } from "@/hooks/useBackdropDismiss";

interface Technicien {
  id: string;
  nom: string;
  prenom: string;
  email: string;
  role: string | null;
  is_auto_entrepreneur?: boolean | null;
}

interface TechAggregatedTotal {
  techId: string;
  salesHT: number;
  salesNormalHT: number;
  salesTrshHT: number;
  intersCount: number;
}

export default function TechniciansPage() {
  const [technicians, setTechnicians] = useState<Technicien[]>([]);
  const [totals, setTotals] = useState<Record<string, TechAggregatedTotal>>({});
  const [notification, setNotification] = useState<{ message: string; type: "success" | "error" } | null>(null);

  // Technician Details Modal & Stats
  const [selectedTech, setSelectedTech] = useState<Technicien | null>(null);
  const [techDateFrom, setTechDateFrom] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().substring(0, 10);
  });
  const [techDateTo, setTechDateTo] = useState(() => {
    return new Date().toISOString().substring(0, 10);
  });
  const [techGranularity, setTechGranularity] = useState<Granularity>("month");
  const [isManualGranularity, setIsManualGranularity] = useState(false);
  const [techChartData, setTechChartData] = useState<AggregatedTechStat[]>([]);
  const [loadingStats, setLoadingStats] = useState(false);
  const techModalBackdropHandlers = useBackdropDismiss(() => setSelectedTech(null));

  const showToast = (message: string, type: "success" | "error" = "success") => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 4000);
  };

  const loadData = async () => {
    try {
      // 1. Fetch technicians
      const { data: techs, error: techsErr } = await supabase
        .from("techniciens" as any)
        .select("*")
        .order("created_at", { ascending: true });
      if (techsErr) throw techsErr;
      setTechnicians((techs as any) || []);

      // 2. Fetch all presential interventions to compute card totals dynamically
      const { data: inters, error: intersErr } = await supabase
        .from("interventions_sur_site" as any)
        .select("total_ca_ht, beneficiaire_id, vendeur_id, is_trsh");
      if (intersErr) throw intersErr;

      // Compute totals in memory
      const aggregatedTotals: Record<string, TechAggregatedTotal> = {};
      for (const t of (techs as any[]) || []) {
        aggregatedTotals[t.id] = { techId: t.id, salesHT: 0, salesNormalHT: 0, salesTrshHT: 0, intersCount: 0 };
      }

      for (const inter of (inters as any) || []) {
        const benId = inter.beneficiaire_id;
        const venId = inter.vendeur_id;
        const p = Number(inter.total_ca_ht) || Number(inter.prix) || 0;
        const isTrsh = !!inter.is_trsh;

        if (benId && aggregatedTotals[benId]) {
          aggregatedTotals[benId].intersCount += 1;
        }
        if (venId && aggregatedTotals[venId]) {
          aggregatedTotals[venId].salesHT += p;
          if (isTrsh) {
            aggregatedTotals[venId].salesTrshHT += p;
          } else {
            aggregatedTotals[venId].salesNormalHT += p;
          }
        }
      }

      setTotals(aggregatedTotals);
    } catch (err: any) {
      console.error(err);
      showToast("Erreur lors du chargement des données", "error");
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Update stats granularity automatically when date range changes
  useEffect(() => {
    const from = new Date(techDateFrom);
    const to = new Date(techDateTo);
    if (!isNaN(from.getTime()) && !isNaN(to.getTime())) {
      const autoGran = getGranularityForModalRange(from, to);
      setTechGranularity(autoGran);
    }
  }, [techDateFrom, techDateTo]);

  // Load technician detailed charts (100% focused on Ventes / vendeur_id)
  useEffect(() => {
    async function loadTechCharts() {
      if (!selectedTech) return;
      setLoadingStats(true);
      try {
        const from = new Date(techDateFrom);
        const to = new Date(techDateTo);
        if (isNaN(from.getTime()) || isNaN(to.getTime())) return;

        const { data: inters, error: intersErr } = await supabase
          .from("interventions_sur_site" as any)
          .select("id, total_ca_ht, vendeur_id, is_trsh, date_du_bon, created_at")
          .eq("vendeur_id", selectedTech.id);

        if (intersErr) {
          console.error("Direct technician sales interventions error:", intersErr);
          showToast("Erreur lors de la récupération des ventes du technicien", "error");
          setTechChartData([]);
          return;
        }

        const buckets = generateDateBuckets(from, to, techGranularity);
        const mapped = ((inters as any[]) || []).map(inter => {
          const rawDate = inter.date_du_bon || inter.created_at;
          const dateStr = typeof rawDate === "string" ? rawDate.substring(0, 10) : "";
          const amount = Number(inter.total_ca_ht) || 0;
          return {
            date_stat: dateStr,
            ca_sur_site_beneficiaire: 0,
            ca_sur_site_vendeur: amount,
            interventions_sur_site_count: 1
          };
        });

        const aggregated = aggregateTechStats(mapped, buckets);
        setTechChartData(aggregated);
      } catch (err: any) {
        console.error("Error loading tech stats charts:", err);
        showToast(err?.message || "Erreur lors du calcul des statistiques", "error");
      } finally {
        setLoadingStats(false);
      }
    }
    loadTechCharts();
  }, [selectedTech, techDateFrom, techDateTo, techGranularity]);

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {notification && (
        <div className={`fixed top-4 right-4 z-50 flex items-center gap-2 px-4 py-3 rounded-lg shadow-lg border backdrop-blur-md transition-all duration-300 ${
          notification.type === "success" 
            ? "bg-[#1f2937]/90 border-[#10b981] text-[#10b981]" 
            : "bg-[#1f2937]/90 border-[#ef4444] text-[#ef4444]"
        }`}>
          <CheckCircle className="w-5 h-5" />
          <span className="font-semibold text-sm">{notification.message}</span>
        </div>
      )}

      <div>
        <h2 className="text-2xl font-bold text-white flex items-center gap-2">
          <UserCheck className="w-6 h-6 text-blue-500" />
          Techniciens & Résultats
        </h2>
        <p className="text-sm text-[#8b949e]">Performances commerciales et répartition des interventions en présentiel</p>
      </div>

      <div className="grid grid-cols-2 gap-6">
        {technicians.map(t => {
          const initials = `${t.prenom?.[0] || ""}${t.nom?.[0] || ""}`.toUpperCase();
          const techTotal = totals[t.id] || { salesHT: 0, intersCount: 0 };
          return (
            <div 
              key={t.id} 
              onClick={() => setSelectedTech(t)}
              className="bg-[#161b22] border border-[#30363d] rounded-xl p-6 space-y-4 shadow-lg hover:border-blue-500/50 transition-all duration-200 cursor-pointer group"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 bg-blue-600/10 border border-blue-500/20 text-blue-400 font-bold rounded-lg flex items-center justify-center text-lg">
                    {initials || <UserCheck className="w-5 h-5" />}
                  </div>
                  <div>
                    <h3 className="font-bold text-white text-base group-hover:text-blue-400 transition-colors">{t.prenom} {t.nom}</h3>
                    <span className="text-xs text-[#8b949e]">ID: {t.id} - Role: {t.role || "Technicien"}</span>
                  </div>
                </div>
                <div className="text-[10px] text-blue-500 font-semibold uppercase group-hover:underline">Stats détaillées →</div>
              </div>
              <div className="pt-2 border-t border-[#30363d]/50 text-sm space-y-2">
                <div className="text-xs text-[#8b949e]">Email : <span className="text-[#c9d1d9] font-mono">{t.email}</span></div>
                
                <div className="grid grid-cols-2 gap-4 pt-2 border-t border-[#30363d]/30">
                  <div>
                    <div className="text-[10px] text-[#8b949e] uppercase font-semibold">Ventes HT (Vendeur)</div>
                    <div className="text-sm font-bold text-white font-mono">
                      {techTotal.salesHT.toFixed(2)} €
                    </div>
                    {techTotal.salesTrshHT > 0 && (
                      <div className="text-[9px] font-mono text-amber-400 font-semibold mt-0.5">
                        (dont Trsh: {techTotal.salesTrshHT.toFixed(2)} €)
                      </div>
                    )}
                  </div>
                  <div>
                    <div className="text-[10px] text-[#8b949e] uppercase font-semibold">Interventions (Bénéficiaire)</div>
                    <div className="text-sm font-bold text-white font-mono">
                      {techTotal.intersCount}
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-[#30363d]/30 flex items-center justify-between" onClick={(e) => e.stopPropagation()}>
                  <label className="flex items-center gap-2 cursor-pointer text-xs select-none">
                    <input
                      type="checkbox"
                      checked={!!t.is_auto_entrepreneur}
                      onChange={async (e) => {
                        const val = e.target.checked;
                        setTechnicians(prev => prev.map(item => item.id === t.id ? { ...item, is_auto_entrepreneur: val } : item));
                        const { error } = await supabase.from("techniciens").update({ is_auto_entrepreneur: val }).eq("id", t.id);
                        if (error) {
                          showToast("Erreur lors de la mise à jour du statut Auto-Entrepreneur", "error");
                        } else {
                          showToast(`Statut Auto-Entrepreneur ${val ? "activé" : "désactivé"} pour ${t.prenom}`);
                        }
                      }}
                      className="rounded border-[#30363d] text-amber-500 bg-[#0d1117] focus:ring-amber-500"
                    />
                    <span className={`font-semibold ${t.is_auto_entrepreneur ? "text-amber-400" : "text-[#8b949e]"}`}>
                      Statut Auto-entrepreneur {t.is_auto_entrepreneur ? "(Exonéré TVA)" : ""}
                    </span>
                  </label>
                </div>
              </div>
            </div>
          );
        })}
        {technicians.length === 0 && (
          <div className="col-span-2 text-center py-6 text-[#8b949e]">Aucun technicien enregistré en base.</div>
        )}
      </div>

      {/* TECHNICIAN STATS DETAILS MODAL */}
      {selectedTech && (
        <div 
          className="fixed inset-0 bg-black/70 backdrop-blur-sm z-30 flex items-center justify-center p-4 overflow-y-auto"
          {...techModalBackdropHandlers}
        >
          <div className="bg-[#161b22] border border-[#30363d] rounded-xl w-full max-w-4xl shadow-2xl p-6 space-y-6 my-8">
            <div className="flex justify-between items-center border-b border-[#30363d]/50 pb-4">
              <div>
                <h3 className="font-bold text-white text-xl flex items-center gap-2">
                  <BarChart3 className="w-6 h-6 text-blue-500" />
                  Performances de {selectedTech.prenom} {selectedTech.nom}
                </h3>
                <p className="text-xs text-[#8b949e]">Visualisez le chiffre d'affaires et l'activité présentielle détaillée par période</p>
              </div>
              <button 
                onClick={() => setSelectedTech(null)}
                className="text-[#8b949e] hover:text-white text-xl p-1 transition-colors cursor-pointer"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            {/* Date Filters, Technician Selector & Interactive Granularity Selector */}
            <div className="flex flex-wrap justify-between items-center bg-[#0d1117] border border-[#30363d] p-3 rounded-xl text-xs gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <CustomDateRangePicker
                  startDate={techDateFrom}
                  endDate={techDateTo}
                  onChange={(start, end) => {
                    setTechDateFrom(start);
                    setTechDateTo(end);
                  }}
                />
                <div className="min-w-[190px]">
                  <CustomSelect
                    value={selectedTech.id}
                    onChange={val => {
                      const nextTech = technicians.find(t => t.id === val);
                      if (nextTech) setSelectedTech(nextTech);
                    }}
                    options={technicians.map(t => ({
                      value: t.id,
                      label: `${t.prenom || ""} ${t.nom || ""}`.trim() || t.email
                    }))}
                  />
                </div>
              </div>

              <div className="flex items-center gap-1 bg-[#161b22] border border-[#30363d] p-1 rounded-xl">
                {(["day", "week", "month", "year"] as Granularity[]).map(g => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setTechGranularity(g)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                      techGranularity === g
                        ? "bg-emerald-600 text-white shadow-sm"
                        : "text-[#8b949e] hover:text-white"
                    }`}
                  >
                    {g === "day" ? "Jour" : g === "week" ? "Semaine" : g === "month" ? "Mois" : "Année"}
                  </button>
                ))}
              </div>
            </div>

            {loadingStats ? (
              <TechniciansStatsSkeleton />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Graph 1: CA Vendeur uniquement */}
                <div className="bg-[#0d1117] border border-[#30363d] rounded-xl p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-bold text-white uppercase flex items-center gap-1.5">
                        <DollarSign className="w-4 h-4 text-emerald-500" />
                        Chiffre d&apos;Affaires Ventes (€ HT)
                      </h4>
                      <p className="text-[10px] text-[#8b949e]">Ventes réalisées par ce technicien sur la période</p>
                    </div>
                    <span className="text-xs font-mono font-black text-emerald-400 bg-emerald-950/60 border border-emerald-800/60 px-2.5 py-1 rounded-lg">
                      {techChartData.reduce((acc, d) => acc + (d.caVendeur || 0), 0).toFixed(2)} €
                    </span>
                  </div>
                  
                  <div className="h-44 flex items-end gap-2 pt-4 border-b border-l border-[#30363d] px-2 pb-6">
                    {(() => {
                      const maxCA = Math.max(1, ...techChartData.map(c => c.caVendeur));
                      const labelStep = Math.max(1, Math.ceil(techChartData.length / 8));
                      return techChartData.map((d, idx) => {
                        const venHeight = `${(d.caVendeur / maxCA) * 85}%`;
                        const showLabel = idx % labelStep === 0 || idx === techChartData.length - 1;

                        return (
                          <div key={idx} className="w-full flex flex-col justify-end items-center h-full group relative cursor-pointer">
                            <div className="absolute -top-9 bg-[#21262d] border border-[#30363d] px-2 py-1 rounded text-[9px] text-white font-mono opacity-0 group-hover:opacity-100 transition-opacity z-10 whitespace-nowrap shadow-md pointer-events-none">
                              {d.label} : <span className="text-emerald-400 font-bold">{d.caVendeur.toFixed(2)} €</span>
                            </div>
                            
                            <div
                              style={{ height: venHeight }}
                              className="w-full bg-gradient-to-t from-emerald-600/40 to-emerald-500 rounded-t min-h-[2px] transition-all duration-300 hover:to-emerald-400"
                            />
                            
                            {showLabel && (
                              <span className="absolute -bottom-5 text-[8px] text-[#8b949e] font-mono text-center whitespace-nowrap">
                                {d.label}
                              </span>
                            )}
                          </div>
                        );
                      });
                    })()}
                    {techChartData.length === 0 && (
                      <div className="w-full text-center text-xs text-[#8b949e] pb-6">Aucune donnée disponible</div>
                    )}
                  </div>
                  <div className="h-2" />
                  <div className="flex gap-4 justify-center text-[9px] text-[#8b949e] font-semibold">
                    <span className="flex items-center gap-1"><span className="w-2 h-2 bg-emerald-500 rounded" /> Ventes HT (Vendeur)</span>
                  </div>
                </div>

                {/* Graph 2: Interventions Vendues */}
                <div className="bg-[#0d1117] border border-[#30363d] rounded-xl p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-bold text-white uppercase flex items-center gap-1.5">
                        <Briefcase className="w-4 h-4 text-orange-500" />
                        Interventions Vendues
                      </h4>
                      <p className="text-[10px] text-[#8b949e]">Nombre de bons vendus par ce technicien</p>
                    </div>
                    <span className="text-xs font-mono font-black text-orange-400 bg-orange-950/60 border border-orange-800/60 px-2.5 py-1 rounded-lg">
                      {techChartData.reduce((acc, d) => acc + (d.interventionsCount || 0), 0)} bon(s)
                    </span>
                  </div>
                  
                  <div className="h-44 flex items-end gap-2 pt-4 border-b border-l border-[#30363d] px-2 pb-6">
                    {(() => {
                      const maxInt = Math.max(1, ...techChartData.map(c => c.interventionsCount));
                      const labelStep = Math.max(1, Math.ceil(techChartData.length / 8));
                      return techChartData.map((d, idx) => {
                        const heightPct = `${(d.interventionsCount / maxInt) * 85}%`;
                        const showLabel = idx % labelStep === 0 || idx === techChartData.length - 1;

                        return (
                          <div key={idx} className="w-full flex flex-col justify-end items-center h-full group relative cursor-pointer">
                            <div className="absolute -top-8 bg-[#21262d] border border-[#30363d] px-1.5 py-0.5 rounded text-[9px] text-white font-mono opacity-0 group-hover:opacity-100 transition-opacity z-10 whitespace-nowrap shadow-md pointer-events-none">
                              {d.interventionsCount} bon(s)
                            </div>
                            <div
                              style={{ height: heightPct }}
                              className="w-full bg-gradient-to-t from-orange-600/30 to-orange-500 rounded-t min-h-[2px] transition-all duration-300 group-hover:to-orange-400"
                            />
                            {showLabel && (
                              <span className="absolute -bottom-5 text-[8px] text-[#8b949e] font-mono text-center whitespace-nowrap">
                                {d.label}
                              </span>
                            )}
                          </div>
                        );
                      });
                    })()}
                    {techChartData.length === 0 && (
                      <div className="w-full text-center text-xs text-[#8b949e] pb-6">Aucune donnée disponible</div>
                    )}
                  </div>
                  <div className="h-2" />
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
