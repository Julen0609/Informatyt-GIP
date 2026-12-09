export interface ClientContactData {
  id?: string;
  nom?: string | null;
  prenom?: string | null;
  societe?: string | null;
  email?: string | null;
  phone?: string | null;
  adresse?: string | null;
  code_postal?: string | null;
  ville?: string | null;
  pays?: string | null;
  note?: string | null;
  telephones_client?: Array<{
    id?: string;
    numero: string;
    titre?: string | null;
    nom?: string | null;
    prenom?: string | null;
  }> | null;
}

/**
 * Nettoie et formate un numéro de téléphone en lien WhatsApp (wa.me)
 * Convertit automatiquement les numéros français 06/07/0... en 33...
 */
export function formatWhatsAppLink(phoneNumber?: string | null): string | null {
  if (!phoneNumber) return null;
  
  // Supprime tout sauf les chiffres et le '+'
  const cleaned = phoneNumber.replace(/[^\d+]/g, "");
  if (!cleaned) return null;

  let internationalNumber = cleaned;

  if (cleaned.startsWith("+")) {
    internationalNumber = cleaned.slice(1);
  } else if (cleaned.startsWith("00")) {
    internationalNumber = cleaned.slice(2);
  } else if (cleaned.startsWith("0") && cleaned.length >= 9) {
    // Par défaut numéro français (06, 07, etc.) -> indicatif 33
    internationalNumber = "33" + cleaned.slice(1);
  }

  // Vérifie que le numéro a une longueur minimale valide
  if (internationalNumber.length < 8) return null;

  return `whatsapp://send?phone=${internationalNumber}`;
}

/**
 * Formate un numéro de téléphone en lien web WhatsApp (wa.me)
 */
export function formatWhatsAppWebLink(phoneNumber?: string | null): string | null {
  if (!phoneNumber) return null;
  const cleaned = phoneNumber.replace(/[^\d+]/g, "");
  if (!cleaned) return null;
  let internationalNumber = cleaned;
  if (cleaned.startsWith("+")) internationalNumber = cleaned.slice(1);
  else if (cleaned.startsWith("00")) internationalNumber = cleaned.slice(2);
  else if (cleaned.startsWith("0") && cleaned.length >= 9) internationalNumber = "33" + cleaned.slice(1);
  if (internationalNumber.length < 8) return null;
  return `https://wa.me/${internationalNumber}`;
}

/**
 * Normalise un numéro pour le format international vCard (ex: +33612345678)
 */
export function formatPhoneForVCard(phoneNumber?: string | null): string {
  if (!phoneNumber) return "";
  const cleaned = phoneNumber.replace(/[^\d+]/g, "");
  if (!cleaned) return phoneNumber;

  if (cleaned.startsWith("+")) return cleaned;
  if (cleaned.startsWith("00")) return "+" + cleaned.slice(2);
  if (cleaned.startsWith("0") && cleaned.length >= 9) {
    return "+33" + cleaned.slice(1);
  }
  return "+" + cleaned;
}

/**
 * Génère une chaîne vCard 3.0 standardisée compatible iOS et Android
 */
export function generateVCard(client: ClientContactData): string {
  const nom = (client.nom || "").trim();
  const prenom = (client.prenom || "").trim();
  const societe = (client.societe || "").trim();

  // Nom complet affiché
  let fullName = "";
  if (societe) {
    fullName = nom || prenom ? `${societe} (${[nom, prenom].filter(Boolean).join(" ")})` : societe;
  } else {
    fullName = [prenom, nom].filter(Boolean).join(" ") || "Contact";
  }

  const lines: string[] = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    `N:${nom};${prenom};;;`,
    `FN:${fullName}`
  ];

  if (societe) {
    lines.push(`ORG:${societe}`);
  }

  // Numéros de téléphones
  const allPhones: Array<{ numero: string; type: string }> = [];

  if (client.telephones_client && client.telephones_client.length > 0) {
    client.telephones_client.forEach((t, idx) => {
      if (t.numero && t.numero.trim()) {
        const titleLower = (t.titre || "").toLowerCase();
        let telType = "CELL";
        if (titleLower.includes("fixe") || titleLower.includes("domicile")) telType = "HOME";
        else if (titleLower.includes("pro") || titleLower.includes("bureau") || titleLower.includes("travail")) telType = "WORK";
        else if (idx === 0) telType = "CELL,PREF";
        allPhones.push({ numero: t.numero.trim(), type: telType });
      }
    });
  } else if (client.phone && client.phone.trim()) {
    allPhones.push({ numero: client.phone.trim(), type: "CELL,PREF" });
  }

  allPhones.forEach(p => {
    const formattedTel = formatPhoneForVCard(p.numero);
    lines.push(`TEL;TYPE=${p.type}:${formattedTel}`);
  });

  // Email
  if (client.email && client.email.trim()) {
    lines.push(`EMAIL;TYPE=INTERNET,PREF:${client.email.trim()}`);
  }

  // Adresse
  const street = (client.adresse || "").trim();
  const postalCode = (client.code_postal || "").trim();
  const city = (client.ville || "").trim();
  const country = (client.pays || "France").trim();

  if (street || postalCode || city) {
    lines.push(`ADR;TYPE=HOME:;;${street};${city};;${postalCode};${country}`);
  }

  // Notes
  if (client.note && client.note.trim()) {
    const cleanNote = client.note.replace(/\r?\n/g, "\\n");
    lines.push(`NOTE:${cleanNote}`);
  }

  lines.push("END:VCARD");

  return lines.join("\r\n");
}

/**
 * Formate les informations du client sous forme textuelle propre pour le presse-papier
 */
export function formatClientInfoForClipboard(client: ClientContactData): string {
  const parts: string[] = [];

  const nom = (client.nom || "").trim();
  const prenom = (client.prenom || "").trim();
  const societe = (client.societe || "").trim();

  if (societe) {
    parts.push(`Société : ${societe}`);
    if (nom || prenom) {
      parts.push(`Contact : ${[prenom, nom.toUpperCase()].filter(Boolean).join(" ")}`);
    }
  } else {
    const fullName = [prenom, nom.toUpperCase()].filter(Boolean).join(" ");
    if (fullName) {
      parts.push(`Client : ${fullName}`);
    }
  }

  // Téléphones
  if (client.telephones_client && client.telephones_client.length > 0) {
    const phoneLines = client.telephones_client
      .filter(t => t.numero && t.numero.trim())
      .map(t => {
        const label = t.titre ? ` (${t.titre})` : "";
        const contactPerson = [t.prenom, t.nom].filter(Boolean).join(" ");
        const personLabel = contactPerson ? ` - ${contactPerson}` : "";
        return `• ${t.numero}${label}${personLabel}`;
      });
    if (phoneLines.length > 0) {
      parts.push(`Téléphone(s) :\n${phoneLines.join("\n")}`);
    }
  } else if (client.phone && client.phone.trim()) {
    parts.push(`Téléphone : ${client.phone.trim()}`);
  }

  // Email
  if (client.email && client.email.trim()) {
    parts.push(`Email : ${client.email.trim()}`);
  }

  // Adresse
  const fullAddress = [
    client.adresse,
    [client.code_postal, client.ville].filter(Boolean).join(" "),
    client.pays && client.pays !== "France" ? client.pays : null
  ].filter(Boolean).join(", ");

  if (fullAddress) {
    parts.push(`Adresse : ${fullAddress}`);
  }

  // Note
  if (client.note && client.note.trim()) {
    parts.push(`Note : ${client.note.trim()}`);
  }

  return parts.join("\n\n");
}
