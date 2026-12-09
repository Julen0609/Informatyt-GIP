"use client";

import React from "react";
import { formatWhatsAppLink } from "@/lib/clientContactUtils";

interface WhatsAppButtonProps {
  phone?: string | null;
  className?: string;
  size?: "sm" | "md" | "icon-only";
  label?: string;
}

export default function WhatsAppButton({
  phone,
  className = "",
  size = "icon-only",
  label = "WhatsApp"
}: WhatsAppButtonProps) {
  const waLink = formatWhatsAppLink(phone);

  if (!waLink) return null;

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
  };

  const whatsappIcon = (
    <svg
      viewBox="0 0 24 24"
      width="15"
      height="15"
      stroke="currentColor"
      strokeWidth="2"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0 transition-transform group-hover:scale-110"
    >
      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
    </svg>
  );

  if (size === "icon-only") {
    return (
      <a
        href={waLink}
        onClick={handleClick}
        title={`Ouvrir ${phone} dans WhatsApp`}
        className={`inline-flex items-center justify-center p-1 rounded-lg text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/20 transition-all group ${className}`}
      >
        {whatsappIcon}
      </a>
    );
  }

  return (
    <a
      href={waLink}
      onClick={handleClick}
      title={`Ouvrir ${phone} dans WhatsApp`}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-semibold bg-emerald-950/60 hover:bg-emerald-900/80 border border-emerald-700/60 text-emerald-300 hover:text-white transition-all shadow-sm group ${className}`}
    >
      {whatsappIcon}
      <span>{label}</span>
    </a>
  );
}
