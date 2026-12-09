"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import { createPortal } from "react-dom";
import { Calendar, ChevronLeft, ChevronRight, Clock, X } from "lucide-react";
import { formatParisDate, formatParisDateTime, getParisDateString, getParisTimeString, getParisNow } from "@/lib/dateUtils";

interface CustomDatePickerProps {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  showTime?: boolean;
  readOnly?: boolean;
  className?: string;
  align?: "left" | "right" | "auto";
}

export default function CustomDatePicker({
  value,
  onChange,
  placeholder = "Sélectionner une date",
  showTime = false,
  readOnly = false,
  className = "",
  align = "auto"
}: CustomDatePickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const calendarPopupRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);

  const parsedDate = useMemo(() => {
    if (!value) return new Date();
    const d = new Date(value);
    return isNaN(d.getTime()) ? new Date() : d;
  }, [value]);

  const [viewDate, setViewDate] = useState(() => parsedDate);
  const [hours, setHours] = useState(() => {
    if (!value) return String(new Date().getHours()).padStart(2, "0");
    const t = getParisTimeString(value);
    return t ? t.split(":")[0] : "00";
  });
  const [minutes, setMinutes] = useState(() => {
    if (!value) return String(new Date().getMinutes()).padStart(2, "0");
    const t = getParisTimeString(value);
    return t ? t.split(":")[1] : "00";
  });

  useEffect(() => {
    if (value) {
      const d = new Date(value);
      if (!isNaN(d.getTime())) {
        setViewDate(d);
        const t = getParisTimeString(value);
        if (t) {
          const [h, m] = t.split(":");
          setHours(h);
          setMinutes(m);
        }
      }
    }
  }, [value]);

  const updatePosition = () => {
    if (!dropdownRef.current) return;
    const rect = dropdownRef.current.getBoundingClientRect();
    const dropdownWidth = 300;
    const dropdownHeight = showTime ? 380 : 330;

    // Vertical positioning (default below, flip above if overflowing bottom and space above exists)
    let top = rect.bottom + 6;
    if (top + dropdownHeight > window.innerHeight - 12 && rect.top - dropdownHeight - 6 > 12) {
      top = rect.top - dropdownHeight - 6;
    }
    // Hard clamp vertically within viewport
    if (top + dropdownHeight > window.innerHeight - 12) {
      top = Math.max(12, window.innerHeight - dropdownHeight - 12);
    }
    if (top < 12) {
      top = 12;
    }

    // Horizontal positioning
    let left: number;
    if (align === "right") {
      left = rect.right - dropdownWidth;
    } else if (align === "left") {
      left = rect.left;
    } else {
      // align === "auto"
      const wouldOverflowRight = rect.left + dropdownWidth > window.innerWidth - 16;
      const isInRightHalf = rect.left + rect.width / 2 > window.innerWidth / 2;
      const canAlignRight = rect.right - dropdownWidth >= 12;

      if (canAlignRight && (wouldOverflowRight || isInRightHalf)) {
        left = rect.right - dropdownWidth;
      } else {
        left = rect.left;
      }
    }

    // Hard clamp horizontally within viewport
    if (left + dropdownWidth > window.innerWidth - 12) {
      left = Math.max(12, window.innerWidth - dropdownWidth - 12);
    }
    if (left < 12) {
      left = 12;
    }

    setCoords({ top, left });
  };

  useEffect(() => {
    if (isOpen) {
      updatePosition();
      const handleScrollOrResize = () => {
        updatePosition();
      };
      window.addEventListener("scroll", handleScrollOrResize, true);
      window.addEventListener("resize", handleScrollOrResize);
      return () => {
        window.removeEventListener("scroll", handleScrollOrResize, true);
        window.removeEventListener("resize", handleScrollOrResize);
      };
    }
  }, [isOpen, showTime, align]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Node;
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(target) &&
        calendarPopupRef.current &&
        !calendarPopupRef.current.contains(target)
      ) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen]);

  const currentYear = new Date().getFullYear();
  const years = useMemo(() => {
    const arr = [];
    for (let y = currentYear - 15; y <= currentYear + 10; y++) {
      arr.push(y);
    }
    return arr;
  }, [currentYear]);

  const months = [
    "Janvier", "Février", "Mars", "Avril", "Mai", "Juin",
    "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"
  ];

  const getDaysInMonth = (year: number, month: number) => {
    return new Date(year, month + 1, 0).getDate();
  };

  const getFirstDayOfMonth = (year: number, month: number) => {
    let day = new Date(year, month, 1).getDay();
    return day === 0 ? 6 : day - 1; // Mon = 0, Sun = 6
  };

  const handlePrevMonth = () => {
    setViewDate(prev => {
      const newMonth = prev.getMonth() === 0 ? 11 : prev.getMonth() - 1;
      const newYear = prev.getMonth() === 0 ? prev.getFullYear() - 1 : prev.getFullYear();
      return new Date(newYear, newMonth, 1);
    });
  };

  const handleNextMonth = () => {
    setViewDate(prev => {
      const newMonth = prev.getMonth() === 11 ? 0 : prev.getMonth() + 1;
      const newYear = prev.getMonth() === 11 ? prev.getFullYear() + 1 : prev.getFullYear();
      return new Date(newYear, newMonth, 1);
    });
  };

  const handleYearChange = (year: number) => {
    setViewDate(new Date(year, viewDate.getMonth(), 1));
  };

  const handleMonthChange = (monthIdx: number) => {
    setViewDate(new Date(viewDate.getFullYear(), monthIdx, 1));
  };

  const buildDateString = (yearNum: number, monthNum: number, dayNum: number, hStr: string, mStr: string) => {
    const yyyy = String(yearNum);
    const mm = String(monthNum + 1).padStart(2, "0");
    const dd = String(dayNum).padStart(2, "0");
    if (!showTime) {
      return `${yyyy}-${mm}-${dd}`;
    }
    const h = parseInt(hStr) || 0;
    const m = parseInt(mStr) || 0;
    const d = new Date(yearNum, monthNum, dayNum, h, m);
    return d.toISOString();
  };

  const handleDaySelect = (day: number) => {
    const dateStr = buildDateString(viewDate.getFullYear(), viewDate.getMonth(), day, hours, minutes);
    onChange(dateStr);
    if (!showTime) {
      setIsOpen(false);
    }
  };

  const handleSetToday = () => {
    const { year: curY, month: curM, day: curD } = getParisNow();
    const today = new Date();
    const curHours = String(today.getHours()).padStart(2, "0");
    const curMinutes = String(today.getMinutes()).padStart(2, "0");
    setHours(curHours);
    setMinutes(curMinutes);
    const dateStr = buildDateString(curY, curM, curD, curHours, curMinutes);
    setViewDate(new Date(curY, curM, curD));
    onChange(dateStr);
    if (!showTime) {
      setIsOpen(false);
    }
  };

  const handleClear = () => {
    onChange("");
    setIsOpen(false);
  };

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const daysInMonth = getDaysInMonth(year, month);
  const firstDay = getFirstDayOfMonth(year, month);

  const daysGrid = [];
  for (let i = 0; i < firstDay; i++) {
    daysGrid.push(null);
  }
  for (let i = 1; i <= daysInMonth; i++) {
    daysGrid.push(i);
  }

  const formattedDate = () => {
    if (!value) return <span className="text-[#8b949e]">{placeholder}</span>;
    const formatted = showTime ? formatParisDateTime(value) : formatParisDate(value);
    if (!formatted) return <span className="text-[#8b949e]">{placeholder}</span>;
    return formatted;
  };

  if (readOnly) {
    return (
      <div className={`bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-xs text-white font-mono flex items-center justify-between ${className}`}>
        <span>{value ? formattedDate() : <span className="text-[#8b949e] italic">Non définie</span>}</span>
        <Calendar className="w-4 h-4 text-[#8b949e]" />
      </div>
    );
  }

  return (
    <div className={`relative ${className || "w-full"}`} ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between px-2.5 py-1.5 bg-[#0d1117] border border-[#30363d] hover:border-blue-500 rounded-xl text-white text-left focus:outline-none focus:border-blue-500 transition-all cursor-pointer text-xs font-mono group"
      >
        <span className="truncate">{formattedDate()}</span>
        <div className="flex items-center gap-1.5 shrink-0">
          {value && (
            <span
              onClick={(e) => {
                e.stopPropagation();
                handleClear();
              }}
              className="p-0.5 text-[#8b949e] hover:text-red-400 rounded transition-colors"
              title="Effacer"
            >
              <X className="w-3.5 h-3.5" />
            </span>
          )}
          <Calendar className="w-4 h-4 text-[#8b949e] group-hover:text-blue-400 transition-colors" />
        </div>
      </button>

      {isOpen && coords && typeof document !== "undefined" && createPortal(
        <div 
          ref={calendarPopupRef}
          style={{
            position: "fixed",
            top: `${coords.top}px`,
            left: `${coords.left}px`,
            zIndex: 99999
          }}
          className="bg-[#161b22] border border-[#30363d] rounded-2xl shadow-[0_25px_60px_rgba(0,0,0,0.95)] p-4 w-[300px] animate-in fade-in zoom-in-95 duration-150 backdrop-blur-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header Month / Year controls */}
          <div className="flex justify-between items-center mb-3">
            <button
              type="button"
              onClick={handlePrevMonth}
              className="p-1 hover:bg-[#21262d] rounded-lg text-[#8b949e] hover:text-white transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            
            <div className="flex gap-1.5 text-xs font-semibold text-white">
              <select
                value={month}
                onChange={(e) => handleMonthChange(parseInt(e.target.value))}
                className="bg-[#0d1117] border border-[#30363d] rounded-lg px-2 py-1 text-xs text-white focus:outline-none focus:border-blue-500 cursor-pointer"
              >
                {months.map((m, idx) => (
                  <option key={idx} value={idx}>{m}</option>
                ))}
              </select>
              <select
                value={year}
                onChange={(e) => handleYearChange(parseInt(e.target.value))}
                className="bg-[#0d1117] border border-[#30363d] rounded-lg px-2 py-1 text-xs text-white focus:outline-none focus:border-blue-500 font-mono cursor-pointer"
              >
                {years.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleNextMonth}
              className="p-1 hover:bg-[#21262d] rounded-lg text-[#8b949e] hover:text-white transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Days of Week */}
          <div className="grid grid-cols-7 text-center text-[10px] font-bold text-[#8b949e] mb-2 uppercase">
            <span>Lu</span>
            <span>Ma</span>
            <span>Me</span>
            <span>Je</span>
            <span>Ve</span>
            <span>Sa</span>
            <span>Di</span>
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-1 text-center text-xs mb-3">
            {daysGrid.map((day, idx) => {
              if (day === null) return <div key={`empty-${idx}`} />;
              
              const isSelected = !!value && (() => {
                const valD = new Date(value);
                return !isNaN(valD.getTime()) && valD.getDate() === day && valD.getMonth() === month && valD.getFullYear() === year;
              })();

              const isToday = (() => {
                const today = new Date();
                return today.getDate() === day && today.getMonth() === month && today.getFullYear() === year;
              })();

              return (
                <button
                  key={`day-${day}`}
                  type="button"
                  onClick={() => handleDaySelect(day)}
                  className={`py-1.5 rounded-lg text-center transition-all cursor-pointer font-mono text-xs ${
                    isSelected 
                      ? "bg-blue-600 text-white font-bold shadow-md shadow-blue-900/30" 
                      : isToday
                      ? "text-blue-400 bg-blue-950/40 border border-blue-800/50 font-bold hover:bg-blue-900/50"
                      : "text-gray-300 hover:bg-[#21262d] hover:text-white"
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>

          {/* Time Picker (Optional) */}
          {showTime && (
            <div className="pt-2.5 border-t border-[#30363d] flex items-center justify-between text-xs mb-3">
              <span className="text-[#8b949e] flex items-center gap-1.5 text-[11px] font-semibold">
                <Clock className="w-3.5 h-3.5 text-blue-400" />
                Heure :
              </span>
              <div className="flex items-center gap-1.5 font-mono">
                <select
                  value={hours}
                  onChange={(e) => {
                    const h = e.target.value;
                    setHours(h);
                    const d = value && !isNaN(new Date(value).getTime()) ? new Date(value) : viewDate;
                    onChange(buildDateString(d.getFullYear(), d.getMonth(), d.getDate(), h, minutes));
                  }}
                  className="bg-[#0d1117] border border-[#30363d] hover:border-blue-500 rounded-lg px-2 py-1 text-xs text-white focus:outline-none focus:border-blue-500 font-mono cursor-pointer transition-colors"
                >
                  {Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0")).map((h) => (
                    <option key={h} value={h}>
                      {h} h
                    </option>
                  ))}
                </select>
                <span className="text-[#8b949e] font-bold">:</span>
                <select
                  value={minutes}
                  onChange={(e) => {
                    const m = e.target.value;
                    setMinutes(m);
                    const d = value && !isNaN(new Date(value).getTime()) ? new Date(value) : viewDate;
                    onChange(buildDateString(d.getFullYear(), d.getMonth(), d.getDate(), hours, m));
                  }}
                  className="bg-[#0d1117] border border-[#30363d] hover:border-blue-500 rounded-lg px-2 py-1 text-xs text-white focus:outline-none focus:border-blue-500 font-mono cursor-pointer transition-colors"
                >
                  {Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0")).map((m) => (
                    <option key={m} value={m}>
                      {m} min
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* Quick Actions Footer */}
          <div className="pt-2.5 border-t border-[#30363d] flex items-center justify-between">
            <button
              type="button"
              onClick={handleSetToday}
              className="px-2.5 py-1 bg-[#21262d] hover:bg-[#30363d] text-blue-400 hover:text-blue-300 text-[11px] font-semibold rounded-lg transition-colors cursor-pointer"
            >
              Aujourd'hui
            </button>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="px-2.5 py-1 bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-semibold rounded-lg transition-colors cursor-pointer"
            >
              Valider
            </button>
          </div>

        </div>,
        document.body
      )}
    </div>
  );
}
