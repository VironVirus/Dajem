export interface NuakhCourtMeta {
  id: string;
  name: string;
  prefix: string;
  layout: string;
}

export const NUAKH_COURT_CONFIG: NuakhCourtMeta[] = [
  { id: "adullam", name: "Adullam Court (A)", prefix: "A", layout: "Adullam Court (A)" },
  { id: "penuel", name: "Penuel Court (PE)", prefix: "PE", layout: "Penuel Court (PE)" },
  { id: "rinnah", name: "Rinnah Court (R)", prefix: "R", layout: "Rinnah Court (R)" },
  { id: "mount-horeb", name: "Mount Horeb Court (MH)", prefix: "MH", layout: "Mount Horeb Court (MH)" },
  { id: "cannan", name: "Cannan Court (C)", prefix: "C", layout: "Cannan Court (C)" },
  { id: "tel-mar-elias", name: "Tel Mar Elias Court (TME)", prefix: "TME", layout: "Tel Mar Elias Court (TME)" },
  { id: "amen", name: "Amen Court (AM)", prefix: "AM", layout: "Amen Court (AM)" },
  { id: "oag-i", name: "Obinagu Amangwu Garden Phase I (OAG I)", prefix: "OAG I", layout: "Obinagu Amangwu Garden Phase I (OAG I)" },
  { id: "beautiful-city-garden", name: "Beautiful City Garden (BCG)", prefix: "BCG", layout: "Beautiful City Garden (BCG)" },
  { id: "richest", name: "Richest Court (RIC)", prefix: "RIC", layout: "Richest Court (RIC)" },
  { id: "dajem", name: "Dajem Court (DAJ)", prefix: "DAJ", layout: "Dajem Court (DAJ)" },
  { id: "reigns", name: "Reign's Court (RE)", prefix: "RE", layout: "Reign's Court (RE)" },
  { id: "salem-city", name: "Salem City Court (SC)", prefix: "SC", layout: "Salem City Court (SC)" },
];

/**
 * Normalizes user-entered plot references across approved estates and courts.
 */
export function canonicalizeLiftingPlotInput(estateId: string, rawValue: string, courtId?: string): string {
  const value = rawValue.trim().toUpperCase();
  if (!value) return "";

  if (estateId === "clic-estate") {
    const compact = value
      .replace(/^(?:PLOT(?:\s+NUMBER|\s+NO\.?)?|NO\.)\s*[:#]?\s*/i, "")
      .replace(/[\s\-/]+/g, "");
    // These two secondary schedules were individually approved for CLIC.
    if (compact === "UT1") return "UT/1";
    if (compact === "CS1") return "C/S 1";
    const match = /^(0*)(\d{1,2})([AB])$/.exec(compact);
    if (!match) return "";
    return `${Number(match[2])}${match[3]}`;
  }

  const cleaned = value.replace(/^(?:PLOT(?:\s+NUMBER|\s+NO\.?)?|NO\.)\s*[:#]?\s*/i, "").replace(/\s+/g, " ");

  if (estateId === "nuakh-estate") {
    const court = NUAKH_COURT_CONFIG.find((item) => item.id === courtId || item.name.toLowerCase() === courtId?.toLowerCase());
    if (court) {
      // If user typed secondary plots like UT/1, C/1, P/1, O/S 1
      if (/^(?:UT|C|P|OS|O\/S|CR|EO|SP|S\/P|E\/O)[\s\-/]?\d+/i.test(cleaned)) {
        return cleaned.replace(/\s+/g, " ");
      }

      // Check if user already typed the prefix (e.g. A-1, A1, A 1, PE-181, PE181, DAJ-1592, etc.)
      const prefixRegex = new RegExp(`^${court.prefix}[\\s\\-]?([0-9]+[A-Z]?)$`, "i");
      const match = prefixRegex.exec(cleaned);
      if (match) {
        return `${court.prefix}-${match[1]}`;
      }

      // If user typed bare number or number with letter (e.g. "1" or "113A" or "1592")
      if (/^[0-9]+[A-Z]?$/i.test(cleaned)) {
        return `${court.prefix}-${cleaned}`;
      }
    }
  }

  return cleaned;
}
