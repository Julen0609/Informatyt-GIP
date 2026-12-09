export interface CountryOption {
  code: string;
  name: string;
}

export const EUROPEAN_COUNTRIES: CountryOption[] = [
  { code: "FR", name: "France" },
  { code: "ES", name: "Espagne" },
  { code: "PT", name: "Portugal" },
  { code: "IT", name: "Italie" },
  { code: "BE", name: "Belgique" },
  { code: "CH", name: "Suisse" },
  { code: "DE", name: "Allemagne" },
  { code: "LU", name: "Luxembourg" },
  { code: "MC", name: "Monaco" },
  { code: "AD", name: "Andorre" },
  { code: "GB", name: "Royaume-Uni" },
  { code: "IE", name: "Irlande" },
  { code: "NL", name: "Pays-Bas" },
  { code: "AT", name: "Autriche" },
  { code: "DK", name: "Danemark" },
  { code: "SE", name: "Suède" },
  { code: "NO", name: "Norvège" },
  { code: "FI", name: "Finlande" },
  { code: "PL", name: "Pologne" },
  { code: "CZ", name: "République Tchèque" },
  { code: "SK", name: "Slovaquie" },
  { code: "HU", name: "Hongrie" },
  { code: "RO", name: "Roumanie" },
  { code: "BG", name: "Bulgarie" },
  { code: "GR", name: "Grèce" },
  { code: "HR", name: "Croatie" },
  { code: "SI", name: "Slovénie" },
  { code: "EE", name: "Estonie" },
  { code: "LV", name: "Lettonie" },
  { code: "LT", name: "Lituanie" },
  { code: "CY", name: "Chypre" },
  { code: "MT", name: "Malte" },
  { code: "IS", name: "Islande" },
  { code: "LI", name: "Liechtenstein" },
  { code: "SM", name: "Saint-Marin" },
  { code: "VA", name: "Vatican" },
  { code: "AL", name: "Albanie" },
  { code: "BA", name: "Bosnie-Herzégovine" },
  { code: "ME", name: "Monténégro" },
  { code: "MK", name: "Macédoine du Nord" },
  { code: "RS", name: "Serbie" },
  { code: "MD", name: "Moldavie" },
  { code: "UA", name: "Ukraine" }
];

export function getCountryCode(countryNameOrCode?: string | null): string {
  if (!countryNameOrCode) return "FR";
  const trimmed = countryNameOrCode.trim();
  if (trimmed.length === 2) return trimmed.toUpperCase();
  const match = EUROPEAN_COUNTRIES.find(
    c => c.name.toLowerCase() === trimmed.toLowerCase() || c.code.toLowerCase() === trimmed.toLowerCase()
  );
  return match ? match.code : "FR";
}

export async function fetchCitiesByPostalCode(codePostal: string, countryNameOrCode: string = "France"): Promise<string[]> {
  const cp = codePostal.trim();
  if (!cp || cp.length < 2) return [];

  const countryCode = getCountryCode(countryNameOrCode);
  const cities: Set<string> = new Set();

  // 1. France: specialized high-performance government API
  if (countryCode === "FR" && cp.length === 5) {
    try {
      const res = await fetch(`https://geo.api.gouv.fr/communes?codePostal=${cp}&fields=nom&format=json`);
      if (res.ok) {
        const data = await res.json();
        (data || []).forEach((item: any) => {
          if (item.nom) cities.add(item.nom);
        });
        if (cities.size > 0) return Array.from(cities);
      }
    } catch {
      // Fall through to other APIs
    }
  }

  // 2. Zippopotam API for European countries
  try {
    const zippoRes = await fetch(`https://api.zippopotam.us/${countryCode.toLowerCase()}/${encodeURIComponent(cp)}`);
    if (zippoRes.ok) {
      const zippoData = await zippoRes.json();
      (zippoData.places || []).forEach((place: any) => {
        const placeName = place["place name"];
        if (placeName) cities.add(placeName);
      });
      if (cities.size > 0) return Array.from(cities);
    }
  } catch {
    // Continue to Nominatim fallback
  }

  // 3. OpenStreetMap Nominatim API for full European coverage
  try {
    const nominatimUrl = `https://nominatim.openstreetmap.org/search?postalcode=${encodeURIComponent(cp)}&countrycodes=${countryCode.toLowerCase()}&format=json&addressdetails=1&limit=5`;
    const nomRes = await fetch(nominatimUrl, {
      headers: { "User-Agent": "GIP-App-EuropeanPostalLookup/1.0" }
    });
    if (nomRes.ok) {
      const nomData = await nomRes.json();
      (nomData || []).forEach((item: any) => {
        const addr = item.address;
        const cityName = addr?.city || addr?.town || addr?.village || addr?.municipality || addr?.county || item.name;
        if (cityName && typeof cityName === "string") {
          cities.add(cityName);
        }
      });
    }
  } catch (err) {
    console.error("Erreur lors de la récupération des villes pour le code postal:", err);
  }

  return Array.from(cities);
}
