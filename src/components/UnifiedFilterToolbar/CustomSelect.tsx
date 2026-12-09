"use client";

import React, { useState, useRef, useEffect } from "react";
import { ChevronDown, Check } from "lucide-react";

export interface CustomSelectOption {
  value: string;
  label: string;
  color?: string;
  icon?: React.ReactNode;
  subtitle?: string;
}

export interface CustomSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: CustomSelectOption[];
  placeholder?: string;
  className?: string;
  buttonClassName?: string;
  menuClassName?: string;
  disabled?: boolean;
  align?: "left" | "right";
}

export default function CustomSelect({
  value,
  onChange,
  options,
  placeholder = "Sélectionner...",
  className = "",
  buttonClassName = "",
  menuClassName = "",
  disabled = false,
  align = "left"
}: CustomSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedOption = options.find((opt) => opt.value === value);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    }

    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {/* Trigger Button */}
      <button
        type="button"
        disabled={disabled}
        onClick={() => setIsOpen(!isOpen)}
        className={`w-full px-3 py-1.5 bg-[#0d1117] border border-[#30363d] hover:border-blue-500/60 focus:border-blue-500 rounded-xl text-white text-xs font-medium flex items-center justify-between gap-2 transition-all cursor-pointer select-none outline-none shadow-sm ${
          isOpen ? "border-blue-500/80 ring-1 ring-blue-500/30" : ""
        } ${disabled ? "opacity-50 cursor-not-allowed" : ""} ${buttonClassName}`}
      >
        <div className="flex items-center gap-2 truncate">
          {selectedOption?.icon ? (
            <span className="flex-shrink-0 flex items-center justify-center">{selectedOption.icon}</span>
          ) : selectedOption?.color ? (
            <span
              className="w-2.5 h-2.5 rounded-full flex-shrink-0"
              style={{
                backgroundColor: selectedOption.color,
                boxShadow: `0 0 6px ${selectedOption.color}80`
              }}
            />
          ) : null}
          <span className={`truncate ${!selectedOption ? "text-[#8b949e]" : "text-white"}`}>
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </div>

        <ChevronDown
          className={`w-3.5 h-3.5 text-[#8b949e] flex-shrink-0 transition-transform duration-200 ${
            isOpen ? "rotate-180 text-blue-400" : ""
          }`}
        />
      </button>

      {/* Popover Dropdown Menu (Custom Internal UI) */}
      {isOpen && (
        <div
          className={`absolute top-full ${
            align === "right" ? "right-0" : "left-0"
          } mt-1.5 z-50 min-w-full w-max max-w-xs bg-[#161b22] border border-[#30363d] rounded-xl shadow-2xl p-1.5 space-y-0.5 backdrop-blur-xl max-h-60 overflow-y-auto animate-in fade-in zoom-in-95 duration-150 ${menuClassName}`}
        >
          {options.length === 0 ? (
            <div className="px-3 py-2 text-xs text-[#8b949e] text-center">Aucune option</div>
          ) : (
            options.map((opt, optIdx) => {
              const isSelected = opt.value === value;

              return (
                <div
                  key={`${opt.value}-${optIdx}`}
                  onClick={() => {
                    onChange(opt.value);
                    setIsOpen(false);
                  }}
                  className={`flex items-center justify-between px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all ${
                    isSelected
                      ? "bg-blue-600 text-white shadow-md font-bold"
                      : "text-[#c9d1d9] hover:bg-[#21262d] hover:text-white"
                  }`}
                  style={
                    isSelected && opt.color
                      ? {
                          backgroundColor: `${opt.color}`,
                          color: "#ffffff"
                        }
                      : {}
                  }
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {opt.icon ? (
                      <span className="flex-shrink-0 flex items-center justify-center">{opt.icon}</span>
                    ) : opt.color ? (
                      <span
                        className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                        style={{
                          backgroundColor: opt.color,
                          boxShadow: `0 0 6px ${opt.color}90`
                        }}
                      />
                    ) : null}

                    <div className="truncate">
                      <div className="truncate">{opt.label}</div>
                      {opt.subtitle && (
                        <div className="text-[10px] text-[#8b949e] font-normal">{opt.subtitle}</div>
                      )}
                    </div>
                  </div>

                  {isSelected && (
                    <Check className="w-3.5 h-3.5 flex-shrink-0 text-white ml-2" />
                  )}
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
