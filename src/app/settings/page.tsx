"use client";

import React, { useState } from "react";
import { supabase } from "@/lib/supabase";
import { getParisDateString } from "@/lib/dateUtils";
import { RefreshCw, CheckCircle, AlertTriangle, Settings, Database } from "lucide-react";

export default function SettingsPage() {
  const [loading, setLoading] = useState(false);
  const [log, setLog] = useState<string[]>([]);
  const [notification, setNotification] = useState<{ message: string; type: "success" | "error" } | null>(null);

  const showToast = (message: string, type: "success" | "error" = "success") => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 4000);
  };

  const addLog = (msg: string) => {
    setLog(prev => [...prev, `[${new Date().toLocaleTimeString()}] ${msg}`]);
  };

  // Custom internal confirmation modal state
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void | Promise<void>;
  }>({
    isOpen: false,
    title: "",
    message: "",
    onConfirm: () => {}
  });

  const handleRebuildStats = () => {
    setConfirmModal({
      isOpen: true,
      title: "Reconstruire les statistiques",
      message: "Voulez-vous vraiment reconstruire l'ensemble des statistiques de l'activité présentiel (sur site) ?",
      onConfirm: executeRebuildStats
    });
  };

  const executeRebuildStats = async () => {
    setLoading(true);
    setLog([]);
    addLog("Début de la reconstruction des statistiques présentiel...");

    try {
      // 1. Fetch all raw data from DB
      addLog("Récupération de toutes les interventions sur site...");
      const { data: inters, error: interErr } = await supabase
        .from("interventions_sur_site" as any)
        .select("*");

      if (interErr) throw interErr;
      addLog(`${(inters as any)?.length || 0} interventions récupérées.`);

      addLog("Récupération de tous les appareils...");
      const { data: devices, error: devErr } = await supabase
        .from("materiels" as any)
        .select("id, created_at, client_id");

      if (devErr) throw devErr;
      addLog(`${devices?.length || 0} appareils récupérés.`);

      // 2. Reset presential columns on stats tables
      addLog("Mise à zéro des colonnes présentiel existantes...");
      
      // Reset magic_dashboard_entreprise_stats
      const { error: resetEntErr } = await supabase
        .from("magic_dashboard_entreprise_stats" as any)
        .update({
          ca_sur_site: 0,
          interventions_sur_site_count: 0,
          nouveaux_materiels_count: 0
        })
        .neq("id", "00000000-0000-0000-0000-000000000000"); // Update all rows
      if (resetEntErr) console.warn("Reset Enterprise stats warning:", resetEntErr);

      // Reset magic_dashboard_client_stats
      const { error: resetCliErr } = await supabase
        .from("magic_dashboard_client_stats" as any)
        .update({
          ca_sur_site: 0,
          interventions_sur_site_count: 0
        })
        .neq("id", "00000000-0000-0000-0000-000000000000");
      if (resetCliErr) console.warn("Reset Client stats warning:", resetCliErr);

      // Reset dashboard_technicien_stats
      const { error: resetTechErr } = await supabase
        .from("dashboard_technicien_stats" as any)
        .update({
          ca_sur_site_beneficiaire: 0,
          ca_sur_site_vendeur: 0,
          interventions_sur_site_count: 0
        })
        .neq("id", "00000000-0000-0000-0000-000000000000");
      if (resetTechErr) console.warn("Reset Tech stats warning:", resetTechErr);

      // 3. Aggregate Enterprise Stats in Memory
      addLog("Calcul de l'agrégation Entreprise...");
      const entDeltas: Record<string, { ca: number; inters: number; mats: number }> = {};

      // Aggregate interventions
      for (const inter of (inters as any[]) || []) {
        const dateStr = getParisDateString(inter.date_du_bon || inter.created_at);
        if (!dateStr) continue;
        if (!entDeltas[dateStr]) entDeltas[dateStr] = { ca: 0, inters: 0, mats: 0 };
        entDeltas[dateStr].ca += Number(inter.prix) || 0;
        entDeltas[dateStr].inters += 1;
      }

      // Aggregate devices
      for (const dev of (devices as any[]) || []) {
        const dateStr = getParisDateString(dev.created_at);
        if (!dateStr) continue;
        if (!entDeltas[dateStr]) entDeltas[dateStr] = { ca: 0, inters: 0, mats: 0 };
        entDeltas[dateStr].mats += 1;
      }

      // Upsert Enterprise deltas
      addLog("Mise à jour de la table magic_dashboard_entreprise_stats...");
      for (const [date, val] of Object.entries(entDeltas)) {
        // Check if row exists
        const { data: existingData } = await supabase
          .from("magic_dashboard_entreprise_stats" as any)
          .select("id")
          .eq("date_stat", date)
          .maybeSingle();
        const existing = existingData as any;

        if (existing) {
          await supabase
            .from("magic_dashboard_entreprise_stats" as any)
            .update({
              ca_sur_site: val.ca,
              interventions_sur_site_count: val.inters,
              nouveaux_materiels_count: val.mats
            })
            .eq("id", existing.id);
        } else {
          await supabase
            .from("magic_dashboard_entreprise_stats" as any)
            .insert([{
              date_stat: date,
              ca_sur_site: val.ca,
              interventions_sur_site_count: val.inters,
              nouveaux_materiels_count: val.mats
            }]);
        }
      }

      // 4. Aggregate Client Stats in Memory
      addLog("Calcul de l'agrégation Clients...");
      const clientDeltas: Record<string, Record<string, { ca: number; inters: number }>> = {}; // Date -> ClientId -> values

      for (const inter of (inters as any[]) || []) {
        const dateStr = getParisDateString(inter.date_du_bon || inter.created_at);
        const clientId = inter.client_id;
        if (!dateStr || !clientId) continue;

        if (!clientDeltas[dateStr]) clientDeltas[dateStr] = {};
        if (!clientDeltas[dateStr][clientId]) clientDeltas[dateStr][clientId] = { ca: 0, inters: 0 };

        clientDeltas[dateStr][clientId].ca += Number(inter.prix) || 0;
        clientDeltas[dateStr][clientId].inters += 1;
      }

      // Upsert Client deltas
      addLog("Mise à jour de la table magic_dashboard_client_stats...");
      for (const [date, clientsMap] of Object.entries(clientDeltas)) {
        for (const [clientId, val] of Object.entries(clientsMap)) {
          const { data: existingData } = await supabase
            .from("magic_dashboard_client_stats" as any)
            .select("id")
            .eq("date_stat", date)
            .eq("client_id", clientId)
            .maybeSingle();
          const existing = existingData as any;

          if (existing) {
            await supabase
              .from("magic_dashboard_client_stats" as any)
              .update({
                ca_sur_site: val.ca,
                interventions_sur_site_count: val.inters
              })
              .eq("id", existing.id);
          } else {
            await supabase
              .from("magic_dashboard_client_stats" as any)
              .insert([{
                date_stat: date,
                client_id: clientId,
                ca_sur_site: val.ca,
                interventions_sur_site_count: val.inters
              }]);
          }
        }
      }

      // 5. Aggregate Technician Stats in Memory
      addLog("Calcul de l'agrégation Techniciens...");
      const techDeltas: Record<string, Record<string, { ca_ben: number; ca_ven: number; count: number }>> = {}; // Date -> TechId -> values

      for (const inter of (inters as any[]) || []) {
        const dateStr = getParisDateString(inter.date_du_bon || inter.created_at);
        if (!dateStr) continue;

        const benId = (inter as any).beneficiaire_id;
        const venId = (inter as any).vendeur_id;

        if (benId) {
          if (!techDeltas[dateStr]) techDeltas[dateStr] = {};
          if (!techDeltas[dateStr][benId]) techDeltas[dateStr][benId] = { ca_ben: 0, ca_ven: 0, count: 0 };
          techDeltas[dateStr][benId].ca_ben += Number(inter.prix) || 0;
          techDeltas[dateStr][benId].count += 1;
        }

        if (venId) {
          if (!techDeltas[dateStr]) techDeltas[dateStr] = {};
          if (!techDeltas[dateStr][venId]) techDeltas[dateStr][venId] = { ca_ben: 0, ca_ven: 0, count: 0 };
          techDeltas[dateStr][venId].ca_ven += Number(inter.prix) || 0;
        }
      }

      // Upsert Tech deltas
      addLog("Mise à jour de la table dashboard_technicien_stats...");
      for (const [date, techsMap] of Object.entries(techDeltas)) {
        for (const [techId, val] of Object.entries(techsMap)) {
          const { data: existingData } = await supabase
            .from("dashboard_technicien_stats" as any)
            .select("id")
            .eq("date_stat", date)
            .eq("tech_id", techId)
            .maybeSingle();
          const existing = existingData as any;

          if (existing) {
            await supabase
              .from("dashboard_technicien_stats" as any)
              .update({
                ca_sur_site_beneficiaire: val.ca_ben,
                ca_sur_site_vendeur: val.ca_ven,
                interventions_sur_site_count: val.count
              })
              .eq("id", existing.id);
          } else {
            await supabase
              .from("dashboard_technicien_stats" as any)
              .insert([{
                date_stat: date,
                tech_id: techId,
                ca_sur_site_beneficiaire: val.ca_ben,
                ca_sur_site_vendeur: val.ca_ven,
                interventions_sur_site_count: val.count
              }]);
          }
        }
      }

      addLog("Reconstruction terminée avec succès !");
      showToast("Reconstruction des statistiques terminée avec succès !");
    } catch (err: any) {
      console.error(err);
      addLog(`ERREUR : ${err.message || err}`);
      showToast(`Erreur lors de la reconstruction : ${err.message || err}`, "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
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
          <Settings className="w-6 h-6 text-blue-500" />
          Paramètres Système
        </h2>
        <p className="text-sm text-[#8b949e]">Configurez et gérez les données système en arrière-plan</p>
      </div>

      <div className="bg-[#161b22] border border-[#30363d] rounded-xl p-6 space-y-6 shadow-xl">
        <div className="flex items-start gap-4">
          <div className="p-3 bg-blue-600/10 rounded-lg text-blue-500">
            <Database className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold text-white">Reconstruction du Grand Livre des Statistiques</h3>
            <p className="text-xs text-[#8b949e] leading-relaxed">
              Cette opération parcourt l'ensemble de l'historique des appareils créés et des interventions réalisées sur site. Elle recalcule ensuite les deltas quotidiens de chiffre d'affaires et de volumes pour les consolider dans les tables de cache d'entreprise, de clients et de techniciens.
            </p>
          </div>
        </div>

        <div className="p-4 bg-amber-500/10 border border-amber-500/20 rounded-lg flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
          <div className="text-xs text-[#8b949e] leading-relaxed">
            <span className="font-bold text-amber-500">Attention :</span> Les anciennes colonnes de deltas à distance (comme <code className="bg-[#0d1117] px-1 rounded">magic_ca_jour</code>) ne seront pas affectées par cette reconstruction. Elle n'altère que l'activité sur site/présentiel.
          </div>
        </div>

        <div className="flex gap-4 items-center">
          <button
            disabled={loading}
            onClick={handleRebuildStats}
            className={`flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white px-5 py-2.5 rounded-lg font-semibold transition-all cursor-pointer ${
              loading ? "opacity-50 cursor-not-allowed" : ""
            }`}
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            Reconstruire les statistiques (Présentiel)
          </button>
        </div>

        {log.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-xs font-semibold text-[#8b949e] uppercase">Journal d'exécution</h4>
            <div className="bg-[#0d1117] border border-[#30363d] rounded-lg p-4 font-mono text-[11px] text-gray-300 space-y-1 max-h-60 overflow-y-auto">
              {log.map((line, idx) => (
                <div key={idx} className={line.includes("ERREUR") ? "text-red-400" : line.includes("terminée") ? "text-emerald-400" : ""}>
                  {line}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* CUSTOM INTERNAL CONFIRMATION MODAL (NO BROWSER POPUPS) */}
      {confirmModal.isOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-60 p-4">
          <div className="bg-[#161b22] border border-amber-500/50 w-full max-w-md rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="bg-amber-950/30 border-b border-[#30363d] px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2 text-amber-400 font-bold text-sm">
                <AlertTriangle className="w-4 h-4" />
                <span>{confirmModal.title}</span>
              </div>
              <button 
                type="button" 
                onClick={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
                className="text-[#8b949e] hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="p-6 space-y-4 text-xs text-[#8b949e]">
              <p className="text-white text-sm font-semibold">
                {confirmModal.message}
              </p>
              <div className="flex justify-end gap-3 pt-4 border-t border-[#30363d]/50">
                <button
                  type="button"
                  onClick={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
                  className="px-4 py-2 bg-[#21262d] border border-[#30363d] rounded-xl hover:bg-[#30363d] text-xs font-semibold text-white transition-all cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    setConfirmModal(prev => ({ ...prev, isOpen: false }));
                    await confirmModal.onConfirm();
                  }}
                  className="px-4 py-2 bg-amber-600 hover:bg-amber-500 rounded-xl text-xs font-semibold text-white transition-all shadow-md cursor-pointer"
                >
                  Confirmer la reconstruction
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
