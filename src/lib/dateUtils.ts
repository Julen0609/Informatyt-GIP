/**
 * Date and Timezone Utilities for Europe/Paris (French Timezone)
 * Ensures all dates, filters, month ranges, and displays are strictly aligned with French local time.
 */

export const PARIS_TIMEZONE = "Europe/Paris";

/**
 * Returns "YYYY-MM-DD" in Europe/Paris timezone for any date input.
 */
export function getParisDateString(dateInput?: string | Date | number | null): string {
  if (dateInput === null || dateInput === "") return "";
  const d = dateInput ? (typeof dateInput === "string" || typeof dateInput === "number" ? new Date(dateInput) : dateInput) : new Date();
  if (!d || isNaN(d.getTime())) return "";

  try {
    return new Intl.DateTimeFormat("fr-CA", {
      timeZone: PARIS_TIMEZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).format(d);
  } catch {
    // Fallback if Intl fails
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }
}

/**
 * Returns "HH:mm" in Europe/Paris timezone.
 */
export function getParisTimeString(dateInput?: string | Date | number | null): string {
  if (!dateInput) return "";
  const d = typeof dateInput === "string" || typeof dateInput === "number" ? new Date(dateInput) : dateInput;
  if (!d || isNaN(d.getTime())) return "";

  try {
    return new Intl.DateTimeFormat("fr-FR", {
      timeZone: PARIS_TIMEZONE,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }).format(d);
  } catch {
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    return `${hh}:${mm}`;
  }
}

/**
 * Formats date as "DD/MM/YYYY" in Europe/Paris timezone.
 */
export function formatParisDate(dateInput?: string | Date | number | null): string {
  if (!dateInput) return "";
  const d = typeof dateInput === "string" || typeof dateInput === "number" ? new Date(dateInput) : dateInput;
  if (!d || isNaN(d.getTime())) return "";

  try {
    return new Intl.DateTimeFormat("fr-FR", {
      timeZone: PARIS_TIMEZONE,
      day: "2-digit",
      month: "2-digit",
      year: "numeric"
    }).format(d);
  } catch {
    const dd = String(d.getDate()).padStart(2, "0");
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const yyyy = d.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  }
}

/**
 * Formats date as "DD/MM/YYYY à HH:mm" in Europe/Paris timezone.
 */
export function formatParisDateTime(dateInput?: string | Date | number | null): string {
  if (!dateInput) return "";
  const d = typeof dateInput === "string" || typeof dateInput === "number" ? new Date(dateInput) : dateInput;
  if (!d || isNaN(d.getTime())) return "";

  try {
    const datePart = new Intl.DateTimeFormat("fr-FR", {
      timeZone: PARIS_TIMEZONE,
      day: "2-digit",
      month: "2-digit",
      year: "numeric"
    }).format(d);

    const timePart = new Intl.DateTimeFormat("fr-FR", {
      timeZone: PARIS_TIMEZONE,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }).format(d);

    return `${datePart} à ${timePart}`;
  } catch {
    return formatParisDate(d);
  }
}

/**
 * Returns current date breakdown in Europe/Paris timezone.
 */
export function getParisNow() {
  const now = new Date();
  const parisDateStr = getParisDateString(now); // "YYYY-MM-DD"
  const [yearStr, monthStr, dayStr] = parisDateStr.split("-");
  const year = parseInt(yearStr, 10);
  const month = parseInt(monthStr, 10) - 1; // 0-indexed
  const day = parseInt(dayStr, 10);

  // Compute day of week in Paris
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: PARIS_TIMEZONE,
    weekday: "short"
  });
  const weekdayStr = formatter.format(now);
  const weekdayMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const dayOfWeek = weekdayMap[weekdayStr] ?? now.getDay();

  return {
    year,
    month,
    day,
    dayOfWeek,
    dateString: parisDateStr
  };
}

/**
 * Returns preset ranges (week, month, year) strictly aligned with Europe/Paris calendar.
 */
export function getParisDatePresets() {
  const { year, month, day, dayOfWeek } = getParisNow();

  // 1. Current Week (Monday to Sunday)
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const mondayDate = new Date(year, month, day + diffToMonday);
  const sundayDate = new Date(mondayDate.getFullYear(), mondayDate.getMonth(), mondayDate.getDate() + 6);
  const weekFrom = getParisDateString(mondayDate);
  const weekTo = getParisDateString(sundayDate);

  // 2. Previous Month (1st to last day)
  const firstOfLastMonth = new Date(year, month - 1, 1);
  const lastOfLastMonth = new Date(year, month, 0);
  const lastMonthFrom = getParisDateString(firstOfLastMonth);
  const lastMonthTo = getParisDateString(lastOfLastMonth);

  // 3. Current Month (1st to last day)
  const firstOfMonth = new Date(year, month, 1);
  const lastOfMonth = new Date(year, month + 1, 0);
  const monthFrom = getParisDateString(firstOfMonth);
  const monthTo = getParisDateString(lastOfMonth);

  // 4. Next Month (1st to last day)
  const firstOfNextMonth = new Date(year, month + 1, 1);
  const lastOfNextMonth = new Date(year, month + 2, 0);
  const nextMonthFrom = getParisDateString(firstOfNextMonth);
  const nextMonthTo = getParisDateString(lastOfNextMonth);

  // 5. Current Year (Jan 1 to Dec 31)
  const yearFrom = `${year}-01-01`;
  const yearTo = `${year}-12-31`;

  // 6. Rolling Year (1 an glissant + mois en cours : 365 derniers jours jusqu'à la fin du mois en cours)
  const rollingDateFrom = new Date(year - 1, month, day);
  const rollingYearFrom = getParisDateString(rollingDateFrom);
  const rollingYearTo = getParisDateString(new Date(year, month + 1, 0));

  return {
    week: { from: weekFrom, to: weekTo },
    lastMonth: { from: lastMonthFrom, to: lastMonthTo },
    month: { from: monthFrom, to: monthTo },
    nextMonth: { from: nextMonthFrom, to: nextMonthTo },
    year: { from: yearFrom, to: yearTo },
    rollingYear: { from: rollingYearFrom, to: rollingYearTo }
  };
}

/**
 * Checks if a date falls within fromDateStr ("YYYY-MM-DD") and toDateStr ("YYYY-MM-DD") in French time.
 */
export function isDateInParisRange(
  dateInput?: string | Date | number | null,
  fromDateStr?: string | null,
  toDateStr?: string | null
): boolean {
  if (!dateInput) return false;
  const itemDate = getParisDateString(dateInput);
  if (!itemDate) return false;

  if (fromDateStr && itemDate < fromDateStr) {
    return false;
  }
  if (toDateStr && itemDate > toDateStr) {
    return false;
  }
  return true;
}

/**
 * Adds 1 year ('annuel') or 1 month ('mensuel') to a YYYY-MM-DD date string,
 * clamping to the last valid day of the target month (e.g., Jan 31 + 1 month -> Feb 28/29).
 */
export function addDurationToDateString(
  dateStr: string,
  frequence: "annuel" | "mensuel"
): string {
  const clean = (dateStr || "").slice(0, 10);
  const parts = clean.split("-").map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) {
    return getParisDateString(new Date());
  }
  const [year, month, day] = parts; // month is 1-based
  const targetYear = frequence === "annuel" ? year + 1 : month === 12 ? year + 1 : year;
  const targetMonth = frequence === "annuel" ? month : month === 12 ? 1 : month + 1;
  const maxDayInTargetMonth = new Date(targetYear, targetMonth, 0).getDate();
  const clampedDay = Math.min(day, maxDayInTargetMonth);
  return `${targetYear}-${String(targetMonth).padStart(2, "0")}-${String(clampedDay).padStart(2, "0")}`;
}
