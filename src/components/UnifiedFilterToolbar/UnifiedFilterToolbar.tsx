"use client";

import React, { useState, useEffect } from "react";
import { RotateCcw, Search, X } from "lucide-react";
import CustomDateRangePicker from "./CustomDateRangePicker";
import CustomSelect from "./CustomSelect";

/* =========================================================================
   TYPES & INTERFACES
   ========================================================================= */

export interface FastSelectorPreset {
  id: string;
  label: string;
  colorClass?: string; // Default: 'bg-blue-600 text-white shadow-sm font-bold'
}

export interface MonthlySelectorMonth {
  value: string; // "0", "1", ..., "11"
  label: string; // "01 - Janvier", ...
}

export interface DropdownFilterItem {
  id: string;
  label?: string;
  value: string;
  icon?: React.ReactNode;
  iconBgClass?: string;
  iconBorderClass?: string;
  iconColorClass?: string;
  options: { value: string; label: string }[];
  placeholder?: string;
  onChange: (value: string) => void;
  className?: string;
}

export interface StateMachineOption {
  value: string;
  label: string;
  colorClass?: string; // e.g. 'bg-amber-600', 'bg-emerald-600', 'bg-blue-600'
}

export interface StateMachineItem {
  id: string;
  value: string;
  options: StateMachineOption[]; // Minimum 2 options (On/Off or Multi-states)
  onChange: (value: string) => void;
}

export interface PaginationConfig {
  enabled?: boolean;
  pageSize: number;
  options: number[]; // e.g. [100, 200, 300]
  onChange: (pageSize: number) => void;
  label?: string; // Default: "AFFICHER :"
}

export interface UnifiedFilterToolbarProps {
  className?: string;

  // 1. Top Left: Default Reset Module
  defaultReset?: {
    enabled?: boolean;
    label?: string; // Default: "Reset défaut"
    sectionTitle?: string; // Optional uppercase title, e.g. "FILTRES DE RECHERCHE"
    onReset: () => void;
  };

  // 2. Top Right: Date Section Modules
  fastSelector?: {
    enabled?: boolean;
    activePreset?: string | null;
    presets: FastSelectorPreset[];
    onSelect: (presetId: string) => void;
  };

  monthlySelector?: {
    enabled?: boolean;
    month: string;
    year: number;
    monthsList?: MonthlySelectorMonth[];
    yearsList?: number[];
    placeholder?: string; // Default: "Par mois..."
    onChange: (month: string, year: number) => void;
  };

  preciseSelector?: {
    enabled?: boolean;
    startDate: string;
    endDate: string;
    onChange: (startDate: string, endDate: string) => void;
  };

  // 3. Bottom Row Modules
  dropdowns?: {
    enabled?: boolean;
    items: DropdownFilterItem[];
  };

  searchBar?: {
    enabled?: boolean;
    value: string;
    placeholder?: string;
    onChange: (value: string) => void;
    onSearch?: (value: string) => void;
  };

  stateMachines?: {
    enabled?: boolean;
    items: StateMachineItem[];
  };

  // 4. Pagination / Page Size Module
  pagination?: PaginationConfig;

  // 5. Extra Controls Slot (e.g. Refresh button, Export button)
  extraControls?: React.ReactNode;
}

/* =========================================================================
   DEFAULT FALLBACKS
   ========================================================================= */

const DEFAULT_MONTHS: MonthlySelectorMonth[] = [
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

const currentYear = new Date().getFullYear();
const DEFAULT_YEARS: number[] = [
  currentYear - 2,
  currentYear - 1,
  currentYear,
  currentYear + 1,
  currentYear + 2
];

/* =========================================================================
   COMPONENT
   ========================================================================= */

export default function UnifiedFilterToolbar({
  className = "",
  defaultReset,
  fastSelector,
  monthlySelector,
  preciseSelector,
  dropdowns,
  searchBar,
  stateMachines,
  pagination,
  extraControls
}: UnifiedFilterToolbarProps) {
  // Local search input buffer for smooth typing and Enter validation
  const [localSearch, setLocalSearch] = useState(searchBar?.value || "");

  useEffect(() => {
    if (searchBar) {
      setLocalSearch(searchBar.value);
    }
  }, [searchBar?.value]);

  const handleSearchCommit = (val: string) => {
    if (!searchBar) return;
    searchBar.onChange(val);
    if (searchBar.onSearch) {
      searchBar.onSearch(val);
    }
  };

  // Determine active modules on Top Row
  const isResetEnabled = Boolean(defaultReset && defaultReset.enabled !== false);
  const isFastEnabled = Boolean(fastSelector && fastSelector.enabled !== false && fastSelector.presets?.length > 0);
  const isMonthlyEnabled = Boolean(monthlySelector && monthlySelector.enabled !== false);
  const isPreciseEnabled = Boolean(preciseSelector && preciseSelector.enabled !== false);
  const hasDateControls = isFastEnabled || isMonthlyEnabled || isPreciseEnabled;

  // Determine active modules on Bottom Row
  const hasDropdowns = Boolean(dropdowns && dropdowns.enabled !== false && dropdowns.items?.length > 0);
  const hasSearch = Boolean(searchBar && searchBar.enabled !== false);
  const hasStateMachines = Boolean(stateMachines && stateMachines.enabled !== false && stateMachines.items?.length > 0);
  const hasPagination = Boolean(pagination && pagination.enabled !== false && pagination.options?.length > 0);
  const hasBottomRow = hasDropdowns || hasSearch || hasStateMachines || hasPagination;

  // If no reset default is present, the dates section should be centered
  const topRowCenteringClass = !isResetEnabled ? "justify-center" : "justify-between";

  // Dynamic width for Search Bar:
  // If isolated (no dropdowns AND no state machines), it expands to 70-80% max width
  const isSearchIsolated = !hasDropdowns && !hasStateMachines;
  const searchContainerClass = isSearchIsolated
    ? "w-full max-w-2xl sm:max-w-3xl md:max-w-[75%] mx-auto px-2"
    : "flex-1 max-w-md w-full px-2";

  return (
    <div className={`space-y-4 ${className}`}>
      {/* =========================================================================
          ROW 1: DEFAULT RESET (LEFT) & TIME WINDOW MODULES (RIGHT / CENTER)
          ========================================================================= */}
      {(isResetEnabled || hasDateControls) && (
        <div className={`flex flex-wrap items-center gap-3 ${topRowCenteringClass}`}>
          {/* Top Left: Reset Module */}
          {isResetEnabled && defaultReset && (
            <div className="flex items-center gap-3 shrink-0">
              {defaultReset.sectionTitle && (
                <span className="text-xs font-bold text-[#8b949e] uppercase tracking-wider">
                  {defaultReset.sectionTitle}
                </span>
              )}
              <button
                type="button"
                onClick={defaultReset.onReset}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#30363d] bg-[#0d1117] hover:bg-[#161b22] text-[#8b949e] hover:text-white text-xs font-semibold transition-all cursor-pointer shadow-xs hover:border-gray-500"
                title={defaultReset.label || "Reset défaut"}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{defaultReset.label || "Reset défaut"}</span>
              </button>
            </div>
          )}

          {/* Top Right: Date Section Modules */}
          {hasDateControls && (
            <div className={`flex items-center gap-2 flex-wrap ${!isResetEnabled ? "justify-center" : "justify-end ml-auto"}`}>
              {/* Box for Fast Presets & Monthly Dropdowns */}
              {(isFastEnabled || isMonthlyEnabled) && (
                <div className="flex items-center gap-1 bg-[#0d1117] p-1 rounded-xl border border-[#30363d] flex-wrap">
                  {/* Module 1: Fast Selector (1-click buttons) */}
                  {isFastEnabled && fastSelector && fastSelector.presets.map((preset) => {
                    const isActive = fastSelector.activePreset === preset.id;
                    const activeStyle = preset.colorClass || "bg-blue-600 text-white shadow-sm font-bold";
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => fastSelector.onSelect(preset.id)}
                        className={`px-2 py-0.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                          isActive
                            ? activeStyle
                            : "text-[#8b949e] hover:text-white hover:bg-[#21262d]"
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}

                  {/* Module 2: Monthly Selector (Month & Year selects via CustomSelect) */}
                  {isMonthlyEnabled && monthlySelector && (
                    <div className={`flex items-center gap-1 ${isFastEnabled ? "pl-1 border-l border-[#30363d]/60" : ""}`}>
                      <CustomSelect
                        value={monthlySelector.month}
                        onChange={(val) => monthlySelector.onChange(val, monthlySelector.year)}
                        placeholder={monthlySelector.placeholder || "Par mois..."}
                        options={(monthlySelector.monthsList || DEFAULT_MONTHS).map((m) => ({
                          value: m.value,
                          label: m.label
                        }))}
                        className="w-36"
                        buttonClassName="bg-[#161b22] border-[#30363d] hover:border-blue-500 rounded-lg px-2 py-0.5 text-xs text-white"
                      />

                      <CustomSelect
                        value={String(monthlySelector.year)}
                        onChange={(val) => monthlySelector.onChange(monthlySelector.month, parseInt(val, 10))}
                        options={(monthlySelector.yearsList || DEFAULT_YEARS).map((y) => ({
                          value: String(y),
                          label: String(y)
                        }))}
                        className="w-24 font-mono"
                        buttonClassName="bg-[#161b22] border-[#30363d] hover:border-blue-500 rounded-lg px-2 py-0.5 text-xs text-white font-mono"
                        align="right"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Module 3: Precise Selector (2-click Date Range Picker) */}
              {isPreciseEnabled && preciseSelector && (
                <CustomDateRangePicker
                  startDate={preciseSelector.startDate}
                  endDate={preciseSelector.endDate}
                  onChange={preciseSelector.onChange}
                />
              )}

              {/* Extra Controls Slot (e.g. Refresh button) */}
              {extraControls && (
                <div className="shrink-0 flex items-center">
                  {extraControls}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* =========================================================================
          ROW 2: DROPDOWNS (LEFT) | SEARCH BAR (CENTER) | STATE MACHINES (RIGHT)
          (Completely hidden if no module in Row 2 is enabled)
          ========================================================================= */}
      {hasBottomRow && (
        <div className="flex flex-col md:flex-row items-center justify-between gap-4 pt-0.5">
          {/* Bottom Left: Custom Dropdowns */}
          {hasDropdowns && dropdowns && (
            <div className="w-full md:w-72 space-y-1.5 shrink-0">
              {dropdowns.items.map((dd) => (
                <div key={dd.id} className="flex items-center gap-2">
                  {dd.icon && (
                    <div
                      className={`flex items-center justify-center w-8 h-8 rounded-xl border shrink-0 shadow-xs ${
                        dd.iconBgClass || "bg-[#161b22]"
                      } ${dd.iconBorderClass || "border-[#30363d]"} ${
                        dd.iconColorClass || "text-[#8b949e]"
                      }`}
                      title={dd.label || dd.placeholder}
                    >
                      {dd.icon}
                    </div>
                  )}
                  <CustomSelect
                    value={dd.value}
                    onChange={dd.onChange}
                    placeholder={dd.placeholder || "Sélectionner..."}
                    options={dd.options}
                    className={`flex-1 ${dd.className || ""}`}
                    buttonClassName="bg-[#0d1117] border-[#30363d] hover:border-blue-500/60 rounded-xl px-3 py-1.5 text-xs text-white"
                  />
                </div>
              ))}
            </div>
          )}

          {/* Bottom Center: Search Bar (Dynamic responsive width) */}
          {hasSearch && searchBar && (
            <div className={searchContainerClass}>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => handleSearchCommit(localSearch.trim())}
                  className="absolute left-2.5 top-2 p-1 text-[#8b949e] hover:text-white rounded-lg hover:bg-[#21262d] cursor-pointer transition-colors"
                  title="Lancer la recherche (ou appuyer sur Entrée)"
                >
                  <Search className="w-4 h-4" />
                </button>
                <input
                  type="text"
                  placeholder={searchBar.placeholder || "Rechercher... (Entrée pour valider)"}
                  value={localSearch}
                  onChange={(e) => setLocalSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      handleSearchCommit(localSearch.trim());
                    }
                  }}
                  className="w-full bg-[#0d1117] border border-[#30363d] focus:border-blue-500 hover:border-gray-600 rounded-xl pl-10 pr-9 py-2 text-xs text-white placeholder:text-[#8b949e] focus:outline-none shadow-inner transition-colors font-medium h-9"
                />
                {localSearch && (
                  <button
                    type="button"
                    onClick={() => {
                      setLocalSearch("");
                      handleSearchCommit("");
                    }}
                    className="absolute right-2.5 top-2 p-1 text-[#8b949e] hover:text-white rounded-lg hover:bg-[#21262d] cursor-pointer transition-colors"
                    title="Effacer la recherche"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Bottom Right: State Machines (Pill toggles) */}
          {hasStateMachines && stateMachines && (
            <div className="flex flex-col sm:flex-row items-center gap-2 flex-wrap shrink-0">
              {stateMachines.items.map((sm) => (
                <div
                  key={sm.id}
                  className="flex items-center gap-1 bg-[#0d1117] border border-[#30363d] p-1 rounded-xl"
                >
                  {sm.options.map((opt) => {
                    const isSelected = sm.value === opt.value;
                    const selectedColor = opt.colorClass || "bg-blue-600";
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => sm.onChange(opt.value)}
                        className={`px-2 py-1 text-xs font-semibold rounded-lg transition-all cursor-pointer flex-1 text-center ${
                          isSelected
                            ? `${selectedColor} text-white shadow-md font-bold`
                            : "text-[#8b949e] hover:text-white hover:bg-[#161b22]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* =========================================================================
          ROW 3: PAGINATION / PAGE SIZE MODULE (BOTTOM RIGHT)
          ========================================================================= */}
      {hasPagination && pagination && (
        <div className="flex justify-end items-center gap-2 pt-2 border-t border-[#30363d]/40">
          <span className="text-[10px] font-bold text-[#8b949e] uppercase">
            {pagination.label || "Afficher :"}
          </span>
          <div className="flex items-center gap-1 bg-[#0d1117] border border-[#30363d] p-1 rounded-xl">
            {pagination.options.map((size) => {
              const isSelected = pagination.pageSize === size;
              return (
                <button
                  key={size}
                  type="button"
                  onClick={() => pagination.onChange(size)}
                  className={`px-3 py-1 text-xs font-mono font-bold rounded-lg transition-all cursor-pointer ${
                    isSelected
                      ? "bg-blue-600 text-white shadow-md"
                      : "text-[#8b949e] hover:text-white hover:bg-[#161b22]"
                  }`}
                >
                  {size}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
