"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import { Calendar, ChevronLeft, ChevronRight, ArrowRight, X, Check } from "lucide-react";

export interface CustomDateRangePickerProps {
  startDate: string; // "YYYY-MM-DD"
  endDate: string;   // "YYYY-MM-DD"
  onChange: (start: string, end: string) => void;
  disabled?: boolean;
  disabledTooltip?: string;
}

const getLocalDateString = (d: Date): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

export default function CustomDateRangePicker({
  startDate,
  endDate,
  onChange,
  disabled = false,
  disabledTooltip
}: CustomDateRangePickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Parse current view month from startDate or today
  const initialViewDate = useMemo(() => {
    if (startDate) {
      const d = new Date(startDate);
      if (!isNaN(d.getTime())) return d;
    }
    return new Date();
  }, [startDate]);

  const [viewDate, setViewDate] = useState<Date>(() => initialViewDate);

  // Picking state:
  // - pickingStep: null (idle) | "second_click" (picked one, waiting for second) | "adjusting_start" | "adjusting_end"
  const [pivotDate, setPivotDate] = useState<string | null>(null);
  const [hoveredDate, setHoveredDate] = useState<string | null>(null);

  // Close on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setPivotDate(null);
        setHoveredDate(null);
      }
    }
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen]);

  // Sync viewDate when opening if startDate changed
  useEffect(() => {
    if (isOpen && startDate) {
      const d = new Date(startDate);
      if (!isNaN(d.getTime())) {
        setViewDate(d);
      }
    }
  }, [isOpen, startDate]);

  const viewYear = viewDate.getFullYear();
  const viewMonth = viewDate.getMonth();

  const handlePrevMonth = (e: React.MouseEvent) => {
    e.stopPropagation();
    setViewDate(prev => {
      const newMonth = prev.getMonth() === 0 ? 11 : prev.getMonth() - 1;
      const newYear = prev.getMonth() === 0 ? prev.getFullYear() - 1 : prev.getFullYear();
      return new Date(newYear, newMonth, 1);
    });
  };

  const handleNextMonth = (e: React.MouseEvent) => {
    e.stopPropagation();
    setViewDate(prev => {
      const newMonth = prev.getMonth() === 11 ? 0 : prev.getMonth() + 1;
      const newYear = prev.getMonth() === 11 ? prev.getFullYear() + 1 : prev.getFullYear();
      return new Date(newYear, newMonth, 1);
    });
  };

  const monthNames = [
    "Janvier", "Février", "Mars", "Avril", "Mai", "Juin",
    "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"
  ];

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstDayIndex = (() => {
    const d = new Date(viewYear, viewMonth, 1).getDay();
    return d === 0 ? 6 : d - 1; // Monday as 0
  })();

  // Handle Day Click
  const handleDayClick = (dayStr: string) => {
    if (disabled) return;

    // Case 1: Currently in pivot/picking mode (waiting for 2nd click)
    if (pivotDate) {
      let finalStart = pivotDate;
      let finalEnd = dayStr;
      if (dayStr < pivotDate) {
        finalStart = dayStr;
        finalEnd = pivotDate;
      }
      onChange(finalStart, finalEnd);
      setPivotDate(null);
      setHoveredDate(null);
      setIsOpen(false);
      return;
    }

    // Case 2: User clicked on existing startDate -> Adjust start date specifically
    if (startDate && dayStr === startDate && endDate && startDate !== endDate) {
      setPivotDate(endDate); // The anchor becomes endDate, moving mouse picks new startDate
      setHoveredDate(dayStr);
      return;
    }

    // Case 3: User clicked on existing endDate -> Adjust end date specifically
    if (endDate && dayStr === endDate && startDate && startDate !== endDate) {
      setPivotDate(startDate); // The anchor becomes startDate, moving mouse picks new endDate
      setHoveredDate(dayStr);
      return;
    }

    // Case 4: Normal 1st click -> Start new range selection
    setPivotDate(dayStr);
    setHoveredDate(dayStr);
  };

  // Determine visual active range (either confirmed range or active preview range)
  const activeRange = useMemo(() => {
    if (pivotDate && hoveredDate) {
      const s = pivotDate < hoveredDate ? pivotDate : hoveredDate;
      const e = pivotDate < hoveredDate ? hoveredDate : pivotDate;
      return { start: s, end: e, isPreview: true };
    }
    if (startDate && endDate) {
      return { start: startDate, end: endDate, isPreview: false };
    }
    if (startDate) {
      return { start: startDate, end: startDate, isPreview: false };
    }
    return null;
  }, [pivotDate, hoveredDate, startDate, endDate]);

  const formatDateDisplay = (dStr: string) => {
    if (!dStr) return "--/--/----";
    const parts = dStr.split("-");
    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    return dStr;
  };

  const todayStr = getLocalDateString(new Date());

  return (
    <div ref={containerRef} className="relative inline-block text-left">
      {/* TRIGGER BUTTON (COMPACT WINDOW DISPLAY WITH ARROW) */}
      <div
        title={disabled ? (disabledTooltip || "Filtre date désactivé") : "Sélectionner la période (cliquer pour ouvrir le calendrier)"}
        onClick={() => {
          if (!disabled) setIsOpen(prev => !prev);
        }}
        className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border transition-all select-none ${
          disabled
            ? "bg-[#161b22]/40 border-[#30363d]/50 text-gray-500 cursor-not-allowed opacity-60"
            : isOpen
            ? "bg-[#161b22] border-blue-500 ring-2 ring-blue-500/30 text-white cursor-pointer shadow-lg"
            : "bg-[#0d1117] border-[#30363d] hover:border-blue-500/60 text-gray-200 cursor-pointer hover:bg-[#161b22]"
        }`}
      >
        <Calendar className={`w-4 h-4 ${disabled ? "text-gray-600" : "text-blue-400"} shrink-0`} />

        {/* Start Date */}
        <span className="font-mono text-xs font-bold text-white">
          {formatDateDisplay(startDate)}
        </span>

        {/* Arrow separator */}
        <ArrowRight className="w-3.5 h-3.5 text-blue-400 shrink-0" />

        {/* End Date */}
        <span className="font-mono text-xs font-bold text-white">
          {formatDateDisplay(endDate)}
        </span>

        {/* Clear Button */}
        {(startDate || endDate) && !disabled && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onChange("", "");
              setPivotDate(null);
              setHoveredDate(null);
            }}
            className="p-1 hover:bg-[#21262d] text-[#8b949e] hover:text-red-400 rounded-lg transition-colors ml-1 cursor-pointer"
            title="Effacer la période"
          >
            <X className="w-3 h-3" />
          </button>
        )}
      </div>

      {/* DROPDOWN CALENDAR OVERLAY */}
      {isOpen && !disabled && (
        <div className="absolute right-0 top-full mt-2 z-50 bg-[#161b22] border border-[#30363d] rounded-2xl shadow-2xl p-4 w-76 sm:w-84 animate-in fade-in zoom-in-95 duration-150">
          
          {/* Header Month / Year Navigation */}
          <div className="flex items-center justify-between pb-3 border-b border-[#30363d]/80">
            <button
              type="button"
              onClick={handlePrevMonth}
              className="p-1.5 text-gray-400 hover:text-white rounded-lg hover:bg-[#21262d] transition-all cursor-pointer"
              title="Mois précédent"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="text-xs font-bold text-white font-mono flex items-center gap-1.5">
              <span>{monthNames[viewMonth]}</span>
              <span className="text-blue-400">{viewYear}</span>
            </div>

            <button
              type="button"
              onClick={handleNextMonth}
              className="p-1.5 text-gray-400 hover:text-white rounded-lg hover:bg-[#21262d] transition-all cursor-pointer"
              title="Mois suivant"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Helper Hint */}
          <div className="py-2 text-[10px] text-center font-medium text-[#8b949e] bg-[#0d1117]/60 rounded-lg my-2 border border-[#30363d]/40">
            {pivotDate ? (
              <span className="text-blue-300 font-semibold animate-pulse">
                Cliquez sur le 2e jour pour fermer la fenêtre
              </span>
            ) : (
              <span>
                1er clic pour débuter • 2e clic pour fermer la plage
              </span>
            )}
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-[#8b949e] uppercase mb-1">
            <span>Lun</span>
            <span>Mar</span>
            <span>Mer</span>
            <span>Jeu</span>
            <span>Ven</span>
            <span>Sam</span>
            <span>Dim</span>
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-y-1">
            {/* Empty slots for offset */}
            {Array.from({ length: firstDayIndex }).map((_, i) => (
              <div key={`empty-${i}`} className="h-8" />
            ))}

            {/* Month Days */}
            {Array.from({ length: daysInMonth }).map((_, i) => {
              const dayNum = i + 1;
              const dayStr = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;

              const isStart = activeRange?.start === dayStr;
              const isEnd = activeRange?.end === dayStr;
              const isWithin = activeRange && dayStr > activeRange.start && dayStr < activeRange.end;
              const isToday = dayStr === todayStr;

              // Boundary styling
              let cellBg = "";
              if (isStart && isEnd) {
                cellBg = "bg-blue-600 text-white font-bold rounded-xl shadow-md shadow-blue-900/50";
              } else if (isStart) {
                cellBg = "bg-blue-600 text-white font-bold rounded-l-xl shadow-md shadow-blue-900/50";
              } else if (isEnd) {
                cellBg = "bg-blue-600 text-white font-bold rounded-r-xl shadow-md shadow-blue-900/50";
              } else if (isWithin) {
                cellBg = activeRange.isPreview
                  ? "bg-blue-950/60 text-blue-200 border-y border-blue-700/40"
                  : "bg-blue-950/40 text-blue-200 border-y border-blue-800/30";
              } else {
                cellBg = "text-gray-300 hover:bg-[#21262d] hover:text-white rounded-lg";
              }

              return (
                <button
                  key={dayStr}
                  type="button"
                  onClick={() => handleDayClick(dayStr)}
                  onMouseEnter={() => {
                    if (pivotDate) {
                      setHoveredDate(dayStr);
                    }
                  }}
                  className={`h-8 text-xs font-mono transition-all flex items-center justify-center cursor-pointer relative ${cellBg} ${
                    isToday && !isStart && !isEnd ? "ring-1 ring-emerald-500/60 font-bold text-emerald-400" : ""
                  }`}
                  title={isStart ? "Début de plage (cliquer pour déplacer)" : isEnd ? "Fin de plage (cliquer pour déplacer)" : dayStr}
                >
                  {dayNum}
                </button>
              );
            })}
          </div>

          {/* Footer Action Bar */}
          <div className="flex items-center justify-between pt-3 border-t border-[#30363d]/80 mt-3 text-xs">
            <div className="font-mono text-[11px] text-[#8b949e]">
              {startDate && endDate ? (
                <span className="text-blue-400 font-semibold">
                  {formatDateDisplay(startDate)} → {formatDateDisplay(endDate)}
                </span>
              ) : (
                "Aucune période"
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onChange("", "");
                  setPivotDate(null);
                  setHoveredDate(null);
                  setIsOpen(false);
                }}
                className="px-2.5 py-1 text-[#8b949e] hover:text-white hover:bg-[#21262d] rounded-lg transition-colors cursor-pointer text-xs"
              >
                Vider
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  setPivotDate(null);
                  setHoveredDate(null);
                }}
                className="px-3 py-1 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-lg transition-all shadow-md shadow-blue-900/40 cursor-pointer text-xs flex items-center gap-1"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Valider</span>
              </button>
            </div>
          </div>

        </div>
      )}
    </div>
  );
}
