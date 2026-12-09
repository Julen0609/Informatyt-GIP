"use client";

import React from "react";
import { MATERIEL_TYPES, MaterielTypeOption, isStandardNetbios, getStandardNetbiosType } from "@/lib/netbiosUtils";

import NetbiosLogo from "@/components/NetbiosLogo";

interface NetbiosTypeChipsProps {
  currentNetbios?: string;
  onSelectType: (type: MaterielTypeOption) => void;
  className?: string;
  isCreateMode?: boolean;
}

export default function NetbiosTypeChips({
  currentNetbios = "",
  onSelectType,
  className = "",
  isCreateMode = false
}: NetbiosTypeChipsProps) {
  const isStandard = isStandardNetbios(currentNetbios);

  // Le système ne concerne que les PC qui utilisent la nomenclature standard
  // En mode création, on l'affiche également car la référence est standard par défaut
  if (!isStandard && !isCreateMode) {
    return null;
  }

  // Détecter le type actif uniquement s'il respecte la nomenclature
  const activeCode = React.useMemo(() => {
    return getStandardNetbiosType(currentNetbios);
  }, [currentNetbios]);

  return (
    <div className={`flex flex-wrap items-center gap-1.5 pt-1.5 ${className}`}>
      <span className="text-[10px] uppercase font-bold text-[#8b949e] tracking-wider mr-1">
        Type :
      </span>
      {MATERIEL_TYPES.map((t) => {
        const isActive = activeCode === t.code;
        return (
          <button
            key={t.code}
            type="button"
            onClick={() => onSelectType(t)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-mono font-bold rounded-lg border transition-all cursor-pointer select-none ${
              isActive
                ? "bg-blue-600/30 text-blue-300 border-blue-500 shadow-[0_0_10px_rgba(59,130,246,0.25)]"
                : "bg-[#161b22] text-[#8b949e] border-[#30363d] hover:text-white hover:border-[#8b949e]/50 hover:bg-[#21262d]"
            }`}
            title={
              t.description
                ? `${t.label} (${t.description})`
                : t.marque && t.modele
                ? `${t.label} (${t.marque} ${t.modele})`
                : `${t.label}`
            }
          >
            <NetbiosLogo typeOrNetbios={t.code} size={13} />
            <span>{t.label}</span>
          </button>
        );
      })}
    </div>
  );
}
