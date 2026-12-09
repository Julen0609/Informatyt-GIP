"use client";

import React from "react";
import { getNetbiosLogo } from "@/lib/netbiosUtils";

interface NetbiosLogoProps {
  typeOrNetbios?: string | null;
  marque?: string | null;
  className?: string;
  size?: number;
  fallback?: React.ReactNode;
}

export default function NetbiosLogo({
  typeOrNetbios,
  marque,
  className = "",
  size = 16,
  fallback = null
}: NetbiosLogoProps) {
  const info = getNetbiosLogo(typeOrNetbios, marque);
  if (!info) return <>{fallback}</>;

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 ${className}`}
      title={info.alt}
    >
      <img
        src={info.src}
        alt={info.alt}
        className={`object-contain transition-all ${
          info.isApple ? "invert brightness-200" : ""
        }`}
        style={{ width: `${size}px`, height: `${size}px` }}
      />
    </span>
  );
}
