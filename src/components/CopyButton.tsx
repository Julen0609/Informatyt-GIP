"use client";

import React, { useState } from "react";
import { Copy, Check } from "lucide-react";

interface CopyButtonProps {
  value?: string | null;
  label?: string;
  title?: string;
  className?: string;
  iconSize?: number;
}

export default function CopyButton({
  value,
  label,
  title = "Copier",
  className = "",
  iconSize = 13
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false);

  if (!value || !value.toString().trim()) return null;

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    navigator.clipboard.writeText(value.toString().trim());
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      title={copied ? "Copié !" : title}
      className={`inline-flex items-center gap-1 p-1 rounded-lg text-[#8b949e] hover:text-white hover:bg-[#21262d] transition-all cursor-pointer shrink-0 ${
        copied ? "text-emerald-400 hover:text-emerald-300" : ""
      } ${className}`}
    >
      {copied ? (
        <Check style={{ width: iconSize, height: iconSize }} className="text-emerald-400 shrink-0" />
      ) : (
        <Copy style={{ width: iconSize, height: iconSize }} className="shrink-0" />
      )}
      {label && (
        <span className={`text-[10px] font-medium ${copied ? "text-emerald-400" : ""}`}>
          {copied ? "Copié !" : label}
        </span>
      )}
    </button>
  );
}
