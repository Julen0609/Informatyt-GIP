"use client";

import React, { useState, useEffect } from "react";
import { X, Check, Clock, User, Euro, Gift, Ticket } from "lucide-react";
import { TicketLine } from "./InterventionEditor";

interface EditTicketModalProps {
  isOpen: boolean;
  onClose: () => void;
  ticket: TicketLine | null;
  onSave: (updated: TicketLine) => void;
}

export default function EditTicketModal({
  isOpen,
  onClose,
  ticket,
  onSave
}: EditTicketModalProps) {
  const [nom, setNom] = useState("Ticket 60 min");
  const [minutes, setMinutes] = useState(60);
  const [prixHT, setPrixHT] = useState(60);
  const [isOffert, setIsOffert] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && ticket) {
      setNom(ticket.nom || `Ticket ${ticket.minutes || 60} min`);
      setMinutes(ticket.minutes || 60);
      setPrixHT(ticket.prix_ht !== undefined ? Number(ticket.prix_ht) : (ticket.minutes || 60));
      setIsOffert(!!ticket.is_offert);
      setError(null);
    }
  }, [isOpen, ticket]);

  if (!isOpen || !ticket) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nom.trim()) {
      setError("Veuillez saisir un nom ou libellé pour ce ticket.");
      return;
    }
    if (minutes <= 0) {
      setError("Le nombre de minutes achetées doit être supérieur à 0.");
      return;
    }
    if (prixHT < 0) {
      setError("Le prix HT ne peut pas être négatif.");
      return;
    }

    onSave({
      ...ticket,
      nom: nom.trim(),
      minutes: Number(minutes) || 60,
      prix_ht: Number(prixHT) || 0,
      base_prix_ht: Number(prixHT) || 0,
      is_offert: isOffert
    });

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-[#161b22] border border-[#30363d] rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl flex flex-col">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-[#30363d] flex items-center justify-between bg-gradient-to-r from-indigo-950/40 via-[#161b22] to-purple-950/40">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-indigo-950/60 border border-indigo-800/80 text-indigo-400">
              <Ticket className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-white">
                Modifier le Ticket
              </h3>
              <p className="text-xs text-[#8b949e]">
                Crédit temps et tarification du ticket{ticket?.date_ticket ? ` • Créé/Acheté le ${new Date(ticket.date_ticket).toLocaleDateString("fr-FR")}` : ""}
              </p>
            </div>
          </div>
          <button
            type="button"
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

          {/* Nom du ticket */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-gray-300">Nom du ticket</label>
            <input
              type="text"
              value={nom}
              onChange={e => setNom(e.target.value)}
              placeholder="Ex: Ticket 60 min"
              className="w-full px-3.5 py-2 bg-[#0d1117] border border-[#30363d] rounded-xl text-sm text-white focus:outline-none focus:border-indigo-500 transition-colors"
              required
            />
          </div>

          {/* Minutes achetées & Prix HT */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Minutes */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-gray-300 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-gray-400" />
                <span>Minutes achetées</span>
              </label>
              <input
                type="number"
                min={1}
                step={1}
                value={minutes || ""}
                onChange={e => {
                  const val = e.target.value === "" ? 0 : parseInt(e.target.value) || 0;
                  setMinutes(val);
                }}
                className="w-full px-3.5 py-2 bg-[#0d1117] border border-[#30363d] rounded-xl text-sm font-mono text-white focus:outline-none focus:border-indigo-500 transition-colors"
                placeholder="Ex: 60"
                required
              />
            </div>

            {/* Prix HT */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-gray-300 flex items-center gap-1.5">
                <Euro className="w-3.5 h-3.5 text-gray-400" />
                <span>Prix HT (€)</span>
              </label>
              <input
                type="number"
                min={0}
                step={0.01}
                value={prixHT !== undefined ? prixHT : ""}
                onChange={e => {
                  const val = e.target.value === "" ? 0 : parseFloat(e.target.value) || 0;
                  setPrixHT(val);
                }}
                className="w-full px-3.5 py-2 bg-[#0d1117] border border-[#30363d] rounded-xl text-sm font-mono text-white focus:outline-none focus:border-indigo-500 transition-colors"
                placeholder="Ex: 60.00"
                required
              />
            </div>
          </div>

          {/* Offert toggle */}
          <div className="p-3 bg-[#0d1117] border border-[#30363d] rounded-xl flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Gift className="w-4 h-4 text-emerald-400" />
              <div>
                <span className="text-xs font-bold text-white">Ticket offert</span>
                <p className="text-[10px] text-[#8b949e]">Le montant de ce ticket passera à 0,00 € HT sur le bon</p>
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={isOffert}
                onChange={e => setIsOffert(e.target.checked)}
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
              className="px-5 py-2 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white rounded-xl text-xs font-bold shadow-lg shadow-indigo-950/40 transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>Enregistrer les modifications</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
