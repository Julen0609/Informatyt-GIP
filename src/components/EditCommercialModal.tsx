"use client";

import React, { useState, useEffect } from "react";
import { X, Check, Pencil, Gift, Building2, BadgePercent, DollarSign } from "lucide-react";
import { NumericInput } from "./NumericInput";

interface EditCommercialModalProps {
  isOpen: boolean;
  onClose: () => void;
  itemType: "prestation" | "produit" | "abonnement_vente" | "abonnement" | "ticket" | "partenaire";
  itemTitle: string;
  basePrixHT: number;
  isOffert: boolean;
  isAligned: boolean; // Individual alignment toggle
  remise: number; // Discount in €
  isBeneficiaryAutoAE: boolean;
  alignementGlobal: boolean;
  isTrsh?: boolean;
  isSansTva?: boolean;
  onSave: (updated: { isOffert: boolean; isAligned: boolean; remise: number; basePrixHT: number; effectivePrixHT?: number }) => void;
}

export default function EditCommercialModal({
  isOpen,
  onClose,
  itemType,
  itemTitle,
  basePrixHT: initialBasePrixHT,
  isOffert: initialIsOffert,
  isAligned: initialIsAligned,
  remise: initialRemise,
  isBeneficiaryAutoAE,
  alignementGlobal,
  isTrsh = false,
  isSansTva = false,
  onSave
}: EditCommercialModalProps) {
  const [basePrixStr, setBasePrixStr] = useState<string>("0");
  const [isOffert, setIsOffert] = useState(false);
  const [isAligned, setIsAligned] = useState(false);
  const [remiseType, setRemiseType] = useState<"euro" | "percent">("percent");
  const [remiseStr, setRemiseStr] = useState<string>("");

  useEffect(() => {
    if (isOpen) {
      const price = initialBasePrixHT !== undefined ? initialBasePrixHT : 0;
      const aligned = initialIsAligned !== undefined ? initialIsAligned : (isBeneficiaryAutoAE && alignementGlobal);
      setBasePrixStr(String(price));
      setIsOffert(!!initialIsOffert);
      setIsAligned(aligned);
      setRemiseType("percent");

      if (initialRemise && initialRemise > 0) {
        const pct = price > 0 ? (initialRemise / price) * 100 : 0;
        setRemiseStr(String(parseFloat(pct.toFixed(2))));
      } else {
        setRemiseStr("");
      }
    }
  }, [isOpen, initialBasePrixHT, initialIsOffert, initialIsAligned, initialRemise, isBeneficiaryAutoAE, alignementGlobal]);

  if (!isOpen) return null;

  const currentUnitPriceHT = parseFloat(basePrixStr) || 0;

  // Toggle alignment with direct price recalculation in hard
  const handleToggleAligned = (newAligned: boolean) => {
    setIsAligned(newAligned);
    const cur = parseFloat(basePrixStr) || 0;
    if (newAligned) {
      const newPrice = Math.round(cur * 1.20 * 100) / 100;
      setBasePrixStr(String(newPrice));
    } else {
      const newPrice = Math.round((cur / 1.20) * 100) / 100;
      setBasePrixStr(String(newPrice));
    }
  };

  // Parsed numerical value for discount
  const numVal = parseFloat(remiseStr) || 0;

  // Pricing calculations
  const isZeroTva = isBeneficiaryAutoAE || isTrsh || isSansTva;

  // Calculated discount in Euros
  const calculatedDiscountEuro =
    remiseType === "percent"
      ? (Math.abs(currentUnitPriceHT) * Math.min(100, Math.max(0, numVal))) / 100
      : Math.max(0, numVal);

  const priceAfterDiscountHT = currentUnitPriceHT < 0 ? currentUnitPriceHT : Math.max(0, currentUnitPriceHT - calculatedDiscountEuro);
  const finalPriceHT = isOffert ? 0 : priceAfterDiscountHT;
  const finalPriceTTC = isZeroTva ? finalPriceHT : finalPriceHT * 1.20;

  const handleSwitchType = (newType: "euro" | "percent") => {
    if (newType === remiseType) return;
    if (numVal > 0) {
      if (newType === "percent") {
        const pct = currentUnitPriceHT > 0 ? (calculatedDiscountEuro / currentUnitPriceHT) * 100 : 0;
        setRemiseStr(String(parseFloat(pct.toFixed(2))));
      } else {
        setRemiseStr(String(parseFloat(calculatedDiscountEuro.toFixed(2))));
      }
    }
    setRemiseType(newType);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      isOffert,
      isAligned,
      remise: Math.max(0, calculatedDiscountEuro),
      basePrixHT: currentUnitPriceHT,
      effectivePrixHT: currentUnitPriceHT
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50 p-4">
      <div className="bg-[#161b22] border border-[#30363d] w-full max-w-md rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="bg-[#0d1117] border-b border-[#30363d] px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-gradient-to-tr from-amber-600 to-amber-500 rounded-lg text-white shadow-lg">
              <Pencil className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-white text-base">Édition Commerciale</h3>
              <p className="text-xs text-[#8b949e] truncate max-w-[240px]">
                {itemTitle}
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

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">

          {/* Option 0: Prix de Vente HT */}
          <div className="space-y-1.5 bg-[#0d1117] border border-[#30363d] p-3.5 rounded-xl">
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-2">
                <label className="text-xs font-semibold text-[#8b949e] flex items-center gap-1.5">
                  <DollarSign className="w-3.5 h-3.5 text-amber-400" />
                  <span>Prix de Vente Unitaire HT (€)</span>
                </label>
                {(parseFloat(basePrixStr) || 0) < 0 && (
                  <span className="text-[10px] font-bold text-sky-300 bg-sky-950/60 border border-sky-800/60 px-1.5 py-0.5 rounded">
                    Remboursement
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const cur = parseFloat(basePrixStr) || 0;
                    if (cur !== 0) {
                      setBasePrixStr(String(-cur));
                    }
                  }}
                  className="text-[10px] font-medium px-2 py-0.5 rounded transition-all cursor-pointer bg-[#21262d] text-[#c9d1d9] border border-[#30363d] hover:bg-[#30363d] hover:text-white"
                  title="Basculer entre vente normale et remboursement"
                >
                  ± Remboursement
                </button>
                {isAligned && (
                  <span className="text-[10px] bg-amber-950 text-amber-300 border border-amber-800 px-1.5 py-0.5 rounded font-mono font-bold">
                    Tarif Aligné
                  </span>
                )}
              </div>
            </div>
            <div className="relative">
              <NumericInput
                allowNegative={true}
                value={basePrixStr}
                onChange={(_, raw) => setBasePrixStr(raw)}
                placeholder="0.00"
                className="w-full bg-[#161b22] border border-[#30363d] rounded-lg pl-3 pr-14 py-2 text-sm text-white font-bold font-mono focus:outline-none focus:border-amber-500"
              />
              <span className="absolute right-3 top-2 text-xs font-mono font-bold text-[#8b949e] select-none pointer-events-none">
                € HT
              </span>
            </div>
          </div>

          {/* Option 1: Offert / Gratuit */}
          <div className={`p-3.5 rounded-xl border transition-all ${
            isOffert 
              ? "bg-emerald-950/40 border-emerald-600/80 text-emerald-300" 
              : "bg-[#0d1117] border-[#30363d] text-gray-300 hover:border-[#484f58]"
          }`}>
            <label className="flex items-center justify-between cursor-pointer select-none">
              <div className="flex items-center gap-2.5">
                <Gift className={`w-4 h-4 ${isOffert ? "text-emerald-400" : "text-[#8b949e]"}`} />
                <div>
                  <div className="text-xs font-bold text-white">Élément Offert (Geste Commercial)</div>
                  <div className="text-[10px] text-[#8b949e]">Fixe le tarif final de cet élément à 0.00 €</div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={isOffert}
                onChange={e => setIsOffert(e.target.checked)}
                className="rounded bg-[#0d1117] border-[#30363d] text-emerald-500 focus:ring-0 w-4 h-4 cursor-pointer"
              />
            </label>
          </div>

          {/* Option 2: Alignement Prix Entreprise (Accessible pour Auto-Entrepreneurs) */}
          {isBeneficiaryAutoAE && (
            <div className={`p-3.5 rounded-xl border transition-all ${
              isAligned 
                ? "bg-amber-950/40 border-amber-600/80 text-amber-300" 
                : "bg-[#0d1117] border-[#30363d] text-gray-300 hover:border-[#484f58]"
            }`}>
              <label className="flex items-center justify-between cursor-pointer select-none">
                <div className="flex items-center gap-2.5">
                  <Building2 className={`w-4 h-4 ${isAligned ? "text-amber-400" : "text-[#8b949e]"}`} />
                  <div>
                    <div className="text-xs font-bold text-white flex items-center gap-1.5">
                      <span>Aligner sur le prix entreprise (+20%)</span>
                    </div>
                    <div className="text-[10px] text-[#8b949e]">
                      {isAligned 
                        ? "Tarif actuellement majoré de +20%. Décochez pour retirer la majoration." 
                        : "Appliquer la majoration de +20% sur le tarif unitaire HT."}
                    </div>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={isAligned}
                  onChange={e => handleToggleAligned(e.target.checked)}
                  className="rounded bg-[#0d1117] border-[#30363d] text-amber-500 focus:ring-0 w-4 h-4 cursor-pointer"
                />
              </label>
            </div>
          )}

          {/* Option 3: Remise / Réduction (€ HT ou %) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-[#8b949e] flex items-center gap-1.5">
                <BadgePercent className="w-3.5 h-3.5 text-blue-400" />
                <span>Remise / Réduction</span>
              </label>
              
              {/* Unit Toggle Buttons (€ vs %) */}
              <div className="flex items-center bg-[#0d1117] border border-[#30363d] rounded-lg p-0.5 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => handleSwitchType("euro")}
                  className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                    remiseType === "euro"
                      ? "bg-amber-500 text-black shadow font-extrabold"
                      : "text-[#8b949e] hover:text-white"
                  }`}
                >
                  € HT
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchType("percent")}
                  className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                    remiseType === "percent"
                      ? "bg-amber-500 text-black shadow font-extrabold"
                      : "text-[#8b949e] hover:text-white"
                  }`}
                >
                  %
                </button>
              </div>
            </div>

            <div className="relative">
              <NumericInput
                disabled={isOffert}
                value={remiseStr}
                onChange={(_, raw) => setRemiseStr(raw)}
                placeholder="0"
                className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl pl-3 pr-14 py-2.5 text-sm text-amber-400 font-bold font-mono focus:outline-none focus:border-amber-500 disabled:opacity-40"
              />
              <span className="absolute right-3 top-2.5 text-xs font-mono font-bold text-[#8b949e] select-none pointer-events-none">
                {remiseType === "euro" ? "€ HT" : "%"}
              </span>
            </div>
          </div>

          {/* Detailed Financial Summary Box */}
          <div className="bg-[#0d1117] border border-[#30363d] rounded-xl p-4 space-y-2 font-mono">
            <div className="flex items-center justify-between text-xs text-[#8b949e]">
              <span>Tarif unitaire HT :</span>
              <span className="font-semibold text-gray-300">{currentUnitPriceHT.toFixed(2)} €</span>
            </div>

            {calculatedDiscountEuro > 0 && !isOffert && (
              <div className="flex items-center justify-between text-xs text-emerald-400">
                <span>
                  Remise déduite {remiseType === "percent" ? `(${numVal}%)` : ""}:
                </span>
                <span className="font-bold">-{calculatedDiscountEuro.toFixed(2)} €</span>
              </div>
            )}

            <div className="pt-2 border-t border-[#30363d] flex items-center justify-between text-xs">
              <span className="text-white font-bold font-sans">Prix final unitaire HT :</span>
              <span className="font-extrabold text-emerald-400 text-sm">
                {isOffert ? "0.00 € (OFFERT)" : `${finalPriceHT.toFixed(2)} € HT`}
              </span>
            </div>

            <div className="flex items-center justify-between text-xs text-[#8b949e]">
              <span>Total facturé client :</span>
              <span className="font-bold text-white text-sm">
                {isOffert 
                  ? "0.00 €" 
                  : isZeroTva 
                    ? `${finalPriceHT.toFixed(2)} € (Exonéré de TVA)` 
                    : `${finalPriceTTC.toFixed(2)} € TTC`}
              </span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-[#21262d] hover:bg-[#30363d] text-white rounded-xl text-xs font-semibold transition-all cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 text-white rounded-xl text-xs font-bold shadow-lg shadow-amber-900/30 transition-all cursor-pointer flex items-center gap-1.5"
            >
              <Check className="w-4 h-4" />
              Enregistrer l'édition
            </button>
          </div>

        </form>
      </div>
    </div>
  );
}
