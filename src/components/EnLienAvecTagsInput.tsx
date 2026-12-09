"use client";

import React, { useState } from "react";
import { Plus, X, Tag } from "lucide-react";

interface EnLienAvecTagsInputProps {
  tags: string[];
  onChange: (tags: string[]) => void;
  placeholder?: string;
  disabled?: boolean;
}

export function EnLienAvecTagsInput({
  tags,
  onChange,
  placeholder = "Ex: Mme Dupont, Conjoint, Assistante...",
  disabled = false
}: EnLienAvecTagsInputProps) {
  const [inputValue, setInputValue] = useState("");

  const handleAddTag = () => {
    const trimmed = inputValue.trim();
    if (!trimmed) return;

    // Avoid duplicate tags (case-insensitive)
    const exists = tags.some(t => t.toLowerCase() === trimmed.toLowerCase());
    if (!exists) {
      onChange([...tags, trimmed]);
    }
    setInputValue("");
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleAddTag();
    }
  };

  const handleRemoveTag = (indexToRemove: number) => {
    if (disabled) return;
    onChange(tags.filter((_, idx) => idx !== indexToRemove));
  };

  return (
    <div className="space-y-2">
      <label className="text-[11px] font-bold text-[#8b949e] uppercase tracking-wider flex items-center gap-1.5">
        <Tag className="w-3.5 h-3.5 text-blue-400" />
        <span>En lien avec (Contacts associés / Tags)</span>
      </label>

      {/* Input row */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <input
            type="text"
            value={inputValue}
            onChange={e => setInputValue(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={disabled}
            placeholder={placeholder}
            className="w-full px-3 py-2 bg-[#0d1117] border border-[#30363d] rounded-xl text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-blue-500 transition-all disabled:opacity-50"
          />
        </div>
        <button
          type="button"
          onClick={handleAddTag}
          disabled={disabled || !inputValue.trim()}
          className="px-3 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:hover:bg-blue-600 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer disabled:cursor-not-allowed shadow-md shadow-blue-900/20 shrink-0"
          title="Ajouter un contact lié ou tag"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Ajouter</span>
        </button>
      </div>

      {/* Tags list */}
      {tags.length > 0 ? (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {tags.map((tag, idx) => (
            <span
              key={`${tag}-${idx}`}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-blue-950/40 border border-blue-800/40 text-blue-300 animate-in fade-in zoom-in-95 duration-150"
            >
              <span>{tag}</span>
              {!disabled && (
                <button
                  type="button"
                  onClick={() => handleRemoveTag(idx)}
                  className="p-0.5 hover:bg-blue-900/50 hover:text-white rounded text-blue-400/80 transition-colors cursor-pointer"
                  title="Supprimer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </span>
          ))}
        </div>
      ) : (
        <p className="text-[11px] text-[#8b949e] italic">
          Aucun contact lié ou tag associé pour l'instant.
        </p>
      )}
    </div>
  );
}
export default EnLienAvecTagsInput;
