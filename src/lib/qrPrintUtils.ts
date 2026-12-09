import QRCode from "qrcode";
import { formatParisDate } from "@/lib/dateUtils";

export interface MaterialQrPrintData {
  id: string;
  reference: string;
  marque?: string | null;
  annee?: string | null;
  taille_ecran?: string | null;
  modele?: string | null;
  emc?: string | null;
  clientName?: string | null;
  dateLabel?: string | null;
}

export interface EquipementQrPrintData {
  id: string;
  nom: string;
  type: string;
  etat: "Fonctionnel" | "A tester" | "HS" | string;
  clientName?: string | null;
  dateEquipement?: string | null;
}

/**
 * Découpe un texte en plusieurs lignes selon une largeur maximale dans un canvas
 */
function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number = 2
): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let currentLine = "";

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const testLine = currentLine ? `${currentLine} ${word}` : word;
    const testWidth = ctx.measureText(testLine).width;
    if (testWidth > maxWidth && currentLine) {
      lines.push(currentLine);
      currentLine = word;
      if (lines.length === maxLines - 1) {
        const rest = words.slice(i).join(" ");
        lines.push(rest);
        break;
      }
    } else {
      currentLine = testLine;
    }
  }
  if (currentLine && lines.length < maxLines) {
    lines.push(currentLine);
  }
  return lines;
}

/**
 * Formate le nom du client pour l'étiquette :
 * Priorité absolue à la société si existante, sinon Nom Prénom.
 * Supprime également les formats combinés comme "SOCIETE (NOM PRENOM)" pour ne garder que la société.
 */
export function formatEquipementClientDisplay(raw?: string | null): string {
  if (!raw || !raw.trim()) return "Stock / Libre";
  const str = raw.trim();
  const match = str.match(/^(.*?)\s*\(.*?\)$/);
  if (match && match[1].trim()) {
    return match[1].trim();
  }
  return str;
}

/**
 * Génère une image haute résolution (300 DPI) de l'étiquette Équipement :
 * - En haut : Nom du produit en gros (en gras, 1 ou 2 lignes) + Type en dessous
 * - Au milieu : QR Code aéré (205x205 px) vers la page /equipements/[id]
 * - Sous le QR Code : Société (ou Nom Prénom) sans préfixe
 * - En dessous : État de l'équipement bien gros et très lisible
 * - En bas : Date avec espacement aéré
 * - Pivotée à 90° sur canevas Paysage 60x40mm pour imprimante thermique
 */
export async function generateRotatedEquipementLabelDataUrl(equipement: EquipementQrPrintData): Promise<string> {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const targetUrl = `${origin}/equipements/${equipement.id}`;

  // 1. QR Code haute résolution
  const qrDataUrl = await QRCode.toDataURL(targetUrl, {
    width: 360,
    margin: 0,
    color: { dark: "#000000", light: "#ffffff" },
    errorCorrectionLevel: "H"
  });

  const qrImg = new Image();
  await new Promise<void>((resolve, reject) => {
    qrImg.onload = () => resolve();
    qrImg.onerror = reject;
    qrImg.src = qrDataUrl;
  });

  // 2. Canevas Portrait de base (400px x 600px)
  const portraitCanvas = document.createElement("canvas");
  portraitCanvas.width = 400;
  portraitCanvas.height = 600;
  const pCtx = portraitCanvas.getContext("2d");
  if (!pCtx) throw new Error("Impossible d'initialiser le moteur graphique");

  // Fond blanc
  pCtx.fillStyle = "#ffffff";
  pCtx.fillRect(0, 0, 400, 600);

  // Nom du produit en haut (très grand et en gras, 1 ou 2 lignes)
  const prodName = equipement.nom?.trim() || "Équipement";
  pCtx.fillStyle = "#000000";
  pCtx.font = "bold 31px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
  pCtx.textAlign = "center";
  pCtx.textBaseline = "middle";

  const nameLines = wrapCanvasText(pCtx, prodName, 360, 2);
  let topOffset = 36;
  if (nameLines.length === 1) {
    pCtx.fillText(nameLines[0], 200, 36, 360);
    topOffset = 74;
  } else {
    pCtx.fillText(nameLines[0], 200, 26, 360);
    pCtx.fillText(nameLines[1], 200, 60, 360);
    topOffset = 96;
  }

  // Type juste en dessous (plus grand et contrasté)
  const typeText = equipement.type?.trim() || "Composant";
  pCtx.fillStyle = "#374151";
  pCtx.font = "bold 19px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
  pCtx.fillText(typeText, 200, topOffset, 360);

  // Grand QR Code (255x255 px ou 240x240 px)
  const qrSize = nameLines.length === 1 ? 255 : 240;
  const qrTop = Math.max(topOffset + 20, 102);
  const qrLeft = Math.round((400 - qrSize) / 2);
  pCtx.drawImage(qrImg, qrLeft, qrTop, qrSize, qrSize);

  // Nom du client (Société uniquement si existante, sinon Nom Prénom, sans "Client :")
  const clientText = formatEquipementClientDisplay(equipement.clientName);
  const clientY = qrTop + qrSize + 28;
  pCtx.fillStyle = "#111827";
  pCtx.font = "bold 22px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
  pCtx.fillText(clientText, 200, clientY, 360);

  // État de l'équipement en très grand format (34px extra-bold)
  const etatRaw = (equipement.etat || "Fonctionnel").trim();
  const etatLabel = etatRaw === "A tester" ? "À TESTER" : etatRaw.toUpperCase();
  const etatY = clientY + 44;
  
  pCtx.fillStyle = "#000000";
  pCtx.font = "900 34px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
  pCtx.fillText(`[ ${etatLabel} ]`, 200, etatY, 360);

  // Date en grand format monospace bien visible
  const dateFormatted = equipement.dateEquipement
    ? formatParisDate(equipement.dateEquipement)
    : formatParisDate(new Date());
  const dateY = etatY + 42;
  pCtx.fillStyle = "#4b5563";
  pCtx.font = "bold 20px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";
  pCtx.fillText(dateFormatted, 200, dateY, 360);

  // 3. Canevas Paysage final (600px largeur x 400px hauteur, pivoté à 90°)
  const landscapeCanvas = document.createElement("canvas");
  landscapeCanvas.width = 600;
  landscapeCanvas.height = 400;
  const lCtx = landscapeCanvas.getContext("2d");
  if (!lCtx) throw new Error("Impossible d'initialiser le canevas paysage");

  lCtx.fillStyle = "#ffffff";
  lCtx.fillRect(0, 0, 600, 400);

  // Rotation -90° (sens anti-horaire)
  lCtx.translate(0, 400);
  lCtx.rotate(-Math.PI / 2);
  lCtx.drawImage(portraitCanvas, 0, 0);

  return landscapeCanvas.toDataURL("image/png");
}

/**
 * Génère une image haute résolution (300 DPI) de l'étiquette Appareil :
 * - Fiche Portrait (Nom Client en haut -> Grand QR Code au centre -> Réf Matériel, Modèle & Date du jour en bas)
 * - Pivotée à 90° sur un canevas Paysage 60x40mm pour une compatibilité parfaite avec les imprimantes thermiques
 */
export async function generateRotatedLabelDataUrl(material: MaterialQrPrintData): Promise<string> {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const targetUrl = `${origin}/materiel/${material.id}`;

  // 1. Générer le QR Code en haute résolution
  const qrDataUrl = await QRCode.toDataURL(targetUrl, {
    width: 360,
    margin: 0,
    color: { dark: "#000000", light: "#ffffff" },
    errorCorrectionLevel: "H"
  });

  const qrImg = new Image();
  await new Promise<void>((resolve, reject) => {
    qrImg.onload = () => resolve();
    qrImg.onerror = reject;
    qrImg.src = qrDataUrl;
  });

  // 2. Canevas Portrait de base (400px largeur x 600px hauteur)
  const portraitCanvas = document.createElement("canvas");
  portraitCanvas.width = 400;
  portraitCanvas.height = 600;
  const pCtx = portraitCanvas.getContext("2d");
  if (!pCtx) throw new Error("Impossible d'initialiser le moteur graphique");

  // Fond blanc
  pCtx.fillStyle = "#ffffff";
  pCtx.fillRect(0, 0, 400, 600);

  // Nom du client (ou Société) en haut
  const displayName = (material.clientName && material.clientName.trim())
    ? material.clientName.trim()
    : "Client";

  pCtx.fillStyle = "#000000";
  pCtx.font = "bold 28px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
  pCtx.textAlign = "center";
  pCtx.textBaseline = "middle";
  pCtx.fillText(displayName, 200, 40, 360);

  // QR Code grand format au milieu (280x280 px)
  pCtx.drawImage(qrImg, 60, 80, 280, 280);

  // Référence de l'appareil en bas
  const refText = material.reference || "Appareil";
  pCtx.fillStyle = "#000000";
  pCtx.font = "900 28px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";
  pCtx.fillText(refText, 200, 415, 360);

  // Marque - Année - Taille ecran - Modèle - EMC
  const brandModel = [
    material.marque,
    material.annee ? `(${material.annee})` : null,
    material.taille_ecran ? `${material.taille_ecran}` : null,
    material.modele,
    material.emc ? `EMC ${material.emc}` : null
  ].filter(Boolean).join(" - ");
  if (brandModel) {
    pCtx.fillStyle = "#374151";
    pCtx.font = "600 20px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
    pCtx.fillText(brandModel, 200, 470, 360);
  }

  // Date du jour (ex: "30/08/2026")
  const dateText = material.dateLabel || formatParisDate(new Date());
  pCtx.fillStyle = "#4b5563";
  pCtx.font = "bold 18px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";
  pCtx.fillText(dateText, 200, brandModel ? 530 : 490, 360);

  // 3. Canevas Paysage final (600px largeur x 400px hauteur)
  const landscapeCanvas = document.createElement("canvas");
  landscapeCanvas.width = 600;
  landscapeCanvas.height = 400;
  const lCtx = landscapeCanvas.getContext("2d");
  if (!lCtx) throw new Error("Impossible d'initialiser le canevas paysage");

  lCtx.fillStyle = "#ffffff";
  lCtx.fillRect(0, 0, 600, 400);

  // Rotation -90° (sens anti-horaire) pour placer le haut (client) à gauche et le bas à droite
  lCtx.translate(0, 400);
  lCtx.rotate(-Math.PI / 2);
  lCtx.drawImage(portraitCanvas, 0, 0);

  return landscapeCanvas.toDataURL("image/png");
}

/**
 * Lance l'impression directe de l'étiquette QR Code
 */
export async function printMaterialQrLabel(material: MaterialQrPrintData): Promise<void> {
  if (!material || !material.id) {
    throw new Error("Appareil non spécifié ou invalide.");
  }

  const finalImageDataUrl = await generateRotatedLabelDataUrl(material);

  const printWindow = window.open("", "_blank", "width=650,height=480");
  if (!printWindow) {
    throw new Error("Impossible d'ouvrir la fenêtre d'impression. Veuillez autoriser les pop-ups dans votre navigateur.");
  }

  const labelTitle = material.reference || material.clientName || "Étiquette Appareil";

  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8" />
        <title>Étiquette - ${labelTitle}</title>
        <style>
          @page {
            size: auto;
            margin: 0mm;
          }
          * {
            box-sizing: border-box;
            margin: 0;
            padding: 0;
          }
          html, body {
            width: 100%;
            height: 100%;
            margin: 0;
            padding: 0;
            background: #ffffff;
            color: #000000;
            display: flex;
            align-items: center;
            justify-content: center;
            overflow: hidden;
          }
          img.label-image {
            width: 100vw;
            height: 100vh;
            max-width: 100%;
            max-height: 100%;
            object-fit: contain;
            display: block;
            image-rendering: -webkit-optimize-contrast;
            image-rendering: crisp-edges;
          }
        </style>
      </head>
      <body>
        <img class="label-image" src="${finalImageDataUrl}" alt="Étiquette QR Code" />
        <script>
          window.onload = function() {
            setTimeout(function() {
              window.print();
              window.close();
            }, 300);
          };
        </script>
      </body>
    </html>
  `);
  printWindow.document.close();
}

/**
 * Lance l'impression directe de l'étiquette QR Code pour un équipement
 */
export async function printEquipementLabel(equipement: EquipementQrPrintData): Promise<void> {
  if (!equipement || !equipement.id) {
    throw new Error("Équipement non spécifié ou invalide.");
  }

  const finalImageDataUrl = await generateRotatedEquipementLabelDataUrl(equipement);

  const printWindow = window.open("", "_blank", "width=650,height=480");
  if (!printWindow) {
    throw new Error("Impossible d'ouvrir la fenêtre d'impression. Veuillez autoriser les pop-ups dans votre navigateur.");
  }

  const labelTitle = equipement.nom || equipement.clientName || "Étiquette Équipement";

  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8" />
        <title>Étiquette Équipement - ${labelTitle}</title>
        <style>
          @page {
            size: auto;
            margin: 0mm;
          }
          * {
            box-sizing: border-box;
            margin: 0;
            padding: 0;
          }
          html, body {
            width: 100%;
            height: 100%;
            margin: 0;
            padding: 0;
            background: #ffffff;
            color: #000000;
            display: flex;
            align-items: center;
            justify-content: center;
            overflow: hidden;
          }
          img.label-image {
            width: 100vw;
            height: 100vh;
            max-width: 100%;
            max-height: 100%;
            object-fit: contain;
            display: block;
            image-rendering: -webkit-optimize-contrast;
            image-rendering: crisp-edges;
          }
        </style>
      </head>
      <body>
        <img class="label-image" src="${finalImageDataUrl}" alt="Étiquette QR Code Équipement" />
        <script>
          window.onload = function() {
            setTimeout(function() {
              window.print();
              window.close();
            }, 300);
          };
        </script>
      </body>
    </html>
  `);
  printWindow.document.close();
}
