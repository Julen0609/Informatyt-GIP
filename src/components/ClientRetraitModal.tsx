"use client";

import React, { useState } from "react";
import {
  X,
  CheckCircle2,
  Calendar,
  User,
  Check,
  PackageCheck,
  FileCheck2,
  Clock
} from "lucide-react";
import CustomDatePicker from "./CustomDatePicker";
import { recordInterventionRetrait } from "@/lib/taskService";
import { formatParisDateTime } from "@/lib/dateUtils";

interface ClientRetraitModalProps {
  isOpen: boolean;
  onClose: () => void;
  interventionId: string;
  clientName?: string | null;
  totalTtc?: number;
  initialDateRetrait?: string | null;
  onRetraitConfirmed: (dateRetrait: string) => void;
}

export default function ClientRetraitModal({
  isOpen,
  onClose,
  interventionId,
  clientName,
  totalTtc,
  initialDateRetrait,
  onRetraitConfirmed
}: ClientRetraitModalProps) {
  const [dateRetrait, setDateRetrait] = useState<string>(
    initialDateRetrait || new Date().toISOString()
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleConfirm = async () => {
    setSaving(true);
    setError(null);
    try {
      await recordInterventionRetrait(interventionId, dateRetrait);
      onRetraitConfirmed(dateRetrait);
      onClose();
    } catch (err: any) {
      console.error("Error saving client withdrawal:", err);
      setError(err.message || "Impossible d'enregistrer le retrait client.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-md bg-[#161b22] border border-[#30363d] rounded-2xl shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="p-5 border-b border-[#30363d] flex items-center justify-between bg-[#0d1117]/80">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-emerald-950/80 border border-emerald-800/80 rounded-xl text-emerald-400">
              <PackageCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Fin d'intervention & Clôture</h2>
              <p className="text-xs text-[#8b949e] font-mono">
                Intervention #{interventionId.slice(0, 8)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#8b949e] hover:text-white hover:bg-[#21262d] rounded-lg transition-all cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-red-950/60 border border-red-800 text-red-200 text-xs">
              {error}
            </div>
          )}

          {/* Recap Card */}
          <div className="p-3.5 bg-[#0d1117] border border-[#30363d] rounded-xl space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#8b949e] font-semibold">Client :</span>
              <span className="font-bold text-white">{clientName || "Non spécifié"}</span>
            </div>
            {totalTtc !== undefined && (
              <div className="flex items-center justify-between">
                <span className="text-[#8b949e] font-semibold">Total :</span>
                <span className="font-mono font-bold text-emerald-400">{totalTtc.toFixed(2)} € TTC</span>
              </div>
            )}
          </div>

          {/* Date Picker */}
          <div>
            <label className="block text-xs font-semibold text-gray-300 mb-1.5 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-blue-400" />
              <span>Date et heure de fin</span>
            </label>
            <CustomDatePicker
              value={dateRetrait}
              onChange={(val: string) => setDateRetrait(val)}
              showTime={true}
              className="w-full"
            />
          </div>

          <p className="text-[11px] text-[#8b949e] leading-relaxed">
            L'enregistrement de fin indique que l'appareil a été restitué avec succès. Cette date apparaîtra dans la liste des interventions avec un badge dédié.
          </p>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-[#30363d] flex items-center justify-between bg-[#0d1117]/80">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-[#21262d] hover:bg-[#30363d] text-gray-300 hover:text-white rounded-xl text-xs font-semibold transition-all cursor-pointer"
          >
            Annuler
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={saving}
            className="px-5 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl text-xs font-bold flex items-center gap-2 transition-all shadow-md cursor-pointer disabled:opacity-50"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{saving ? "Enregistrement..." : "Confirmer la Fin"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
