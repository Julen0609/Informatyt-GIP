"use client";

import React, { useState, useEffect } from "react";
import { Sparkles, X, Clock, User, Calendar, FileText, Check, Gift } from "lucide-react";
import { MagicInterventionLine } from "./InterventionEditor";
import CustomDatePicker from "@/components/CustomDatePicker";

interface CreateMagicInterventionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (magic: MagicInterventionLine) => void;
  initialData?: MagicInterventionLine | null;
  clientName?: string;
  defaultTechId?: string | null;
  techniciens?: Array<{ id: string; nom?: string; prenom?: string; }>;
}

export default function CreateMagicInterventionModal({
  isOpen,
  onClose,
  onSave,
  initialData,
  clientName,
  defaultTechId,
  techniciens = []
}: CreateMagicInterventionModalProps) {
  const [titre, setTitre] = useState("Dépannage Ticket");
  const [dureeMinutes, setDureeMinutes] = useState(30);
  const [techId, setTechId] = useState(defaultTechId || "");
  const [dateInter, setDateInter] = useState(new Date().toISOString().substring(0, 10));
  const [description, setDescription] = useState("");
  const [estOfferte, setEstOfferte] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      if (initialData) {
        setTitre(initialData.titre || "Dépannage Ticket");
        setDureeMinutes(initialData.duree_minutes || 30);
        setTechId(initialData.tech_id || defaultTechId || (techniciens.length > 0 ? techniciens[0].id : ""));
        setDateInter(initialData.date_inter ? new Date(initialData.date_inter).toISOString().substring(0, 10) : new Date().toISOString().substring(0, 10));
        setDescription(initialData.description || "");
        setEstOfferte(!!initialData.est_offerte);
      } else {
        setTitre("Dépannage Ticket");
        setDureeMinutes(30);
        setTechId(defaultTechId || (techniciens.length > 0 ? techniciens[0].id : ""));
        setDateInter(new Date().toISOString().substring(0, 10));
        setDescription("");
        setEstOfferte(false);
      }
      setError(null);
    }
  }, [isOpen, initialData, defaultTechId, techniciens]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!titre.trim()) {
      setError("Veuillez saisir un titre pour l'intervention ticket.");
      return;
    }
    if (dureeMinutes <= 0) {
      setError("La durée doit être supérieure à 0 minute.");
      return;
    }

    onSave({
      ...(initialData || {}),
      titre: titre.trim(),
      duree_minutes: dureeMinutes,
      tech_id: techId || undefined,
      date_inter: dateInter ? new Date(dateInter).toISOString() : new Date().toISOString(),
      description: description.trim() || undefined,
      est_offerte: estOfferte
    });

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-[#161b22] border border-[#30363d] rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl flex flex-col">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-[#30363d] flex items-center justify-between bg-gradient-to-r from-purple-950/40 via-[#161b22] to-indigo-950/40">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-purple-950/60 border border-purple-800/80 text-purple-400">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-white">
                {initialData ? "Modifier l'Intervention Ticket" : "Nouvelle Intervention Ticket"}
              </h3>
              <p className="text-xs text-[#8b949e]">
                {clientName ? `Pour ${clientName}` : "Décompte sur les tickets du client"}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-white rounded-xl hover:bg-[#21262d] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="p-3 bg-rose-950/50 border border-rose-800/80 rounded-xl text-xs text-rose-300">
              {error}
            </div>
          )}

          {/* Titre */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-gray-300">Titre de l'intervention</label>
            <input
              type="text"
              value={titre}
              onChange={e => setTitre(e.target.value)}
              placeholder="Ex: Dépannage Ticket"
              className="w-full px-3.5 py-2 bg-[#0d1117] border border-[#30363d] rounded-xl text-sm text-white focus:outline-none focus:border-purple-500 transition-colors"
              required
            />
          </div>

          {/* Durée en minutes */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-gray-300 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-gray-400" />
              <span>Durée décomptée (en minutes)</span>
            </label>
            <input
              type="number"
              min={1}
              step={1}
              value={dureeMinutes || ""}
              onChange={e => setDureeMinutes(e.target.value === "" ? 0 : parseInt(e.target.value) || 0)}
              className="w-full px-3.5 py-2 bg-[#0d1117] border border-[#30363d] rounded-xl text-sm font-mono text-white focus:outline-none focus:border-purple-500 transition-colors"
              placeholder="Ex: 30"
              required
            />
          </div>

          {/* Technicien & Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-gray-300 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-gray-400" />
                <span>Technicien</span>
              </label>
              <select
                value={techId}
                onChange={e => setTechId(e.target.value)}
                className="w-full px-3 py-2 bg-[#0d1117] border border-[#30363d] rounded-xl text-xs text-white focus:outline-none focus:border-purple-500"
              >
                <option value="">Sélectionner un technicien...</option>
                {techniciens.map(t => (
                  <option key={t.id} value={t.id}>
                    {t.prenom ? `${t.prenom} ${t.nom || ""}`.trim() : t.nom}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-gray-300 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-gray-400" />
                <span>Date de l'intervention</span>
              </label>
              <CustomDatePicker
                value={dateInter}
                onChange={val => setDateInter(val)}
                showTime={false}
                className="w-full"
              />
            </div>
          </div>

          {/* Description */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-gray-300 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-gray-400" />
              <span>Notes / Détails de l'intervention</span>
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder="Détails des actions effectuées..."
              className="w-full px-3.5 py-2 bg-[#0d1117] border border-[#30363d] rounded-xl text-xs text-white placeholder-gray-500 focus:outline-none focus:border-purple-500"
            />
          </div>

          {/* Offert toggle */}
          <div className="p-3 bg-[#0d1117] border border-[#30363d] rounded-xl flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Gift className="w-4 h-4 text-emerald-400" />
              <div>
                <span className="text-xs font-bold text-white">Intervention offerte</span>
                <p className="text-[10px] text-[#8b949e]">Le temps ne sera pas décompté du solde du client</p>
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={estOfferte}
                onChange={e => setEstOfferte(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-9 h-5 bg-[#21262d] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600"></div>
            </label>
          </div>

          {/* Footer Actions */}
          <div className="pt-2 border-t border-[#30363d] flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-[#21262d] hover:bg-[#30363d] text-gray-300 hover:text-white rounded-xl text-xs font-semibold transition-colors border border-[#30363d]"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white rounded-xl text-xs font-bold shadow-lg shadow-purple-950/40 transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>{initialData ? "Enregistrer les modifications" : "Ajouter l'intervention ticket"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
