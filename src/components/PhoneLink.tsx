"use client";

import React from "react";
import { formatWhatsAppLink } from "@/lib/clientContactUtils";

interface PhoneLinkProps {
  phone?: string | null;
  className?: string;
  children?: React.ReactNode;
  title?: string;
}

/**
 * Lien téléphonique intelligent :
 * - Sur Desktop (>= 768px) : ouvre directement la conversation WhatsApp via le protocole local
 * - Sur Mobile (< 768px) : utilise le protocole tel: pour lancer un appel téléphonique standard
 */
export default function PhoneLink({
  phone,
  className = "",
  children,
  title
}: PhoneLinkProps) {
  if (!phone) return null;

  const cleanTel = phone.replace(/\s+/g, "");
  const waLink = formatWhatsAppLink(phone);

  const isFlex = className.includes("flex");
  const mobileDisplay = isFlex ? "flex md:hidden" : "inline md:hidden";
  const desktopDisplay = isFlex ? "hidden md:flex" : "hidden md:inline";

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
  };

  return (
    <>
      {/* Format appel classique uniquement en responsive mode téléphone (< 768px) */}
      <a
        href={`tel:${cleanTel}`}
        onClick={handleClick}
        className={`${mobileDisplay} ${className}`}
        title={title || `Appeler ${phone}`}
      >
        {children || phone}
      </a>

      {/* Format WhatsApp local en mode bureau / desktop (>= 768px) */}
      <a
        href={waLink || `tel:${cleanTel}`}
        onClick={handleClick}
        className={`${desktopDisplay} ${className}`}
        title={title || (waLink ? `Ouvrir ${phone} dans WhatsApp` : `Appeler ${phone}`)}
      >
        {children || phone}
      </a>
    </>
  );
}
