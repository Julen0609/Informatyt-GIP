export type Granularity = 'day' | 'week' | 'month' | 'quarter' | 'year';

export interface DateBucket {
  label: string;
  startIso: string;
  endIso: string;
}

const MN = ["Jan", "Fév", "Mar", "Avr", "Mai", "Jui", "Juil", "Août", "Sep", "Oct", "Nov", "Déc"];

import { getParisDateString } from "@/lib/dateUtils";

export const toLocalISO = (d: Date): string => {
  return getParisDateString(d);
};

export function getGranularityForRange(dateFrom: Date, dateTo: Date, isClientDashboard = false): Granularity {
  const diffDaysCount = Math.max(1, Math.ceil((dateTo.getTime() - dateFrom.getTime()) / (1000 * 60 * 60 * 24)));
  
  if (isClientDashboard) {
    if (diffDaysCount <= 35) return 'day';
    if (diffDaysCount <= 140) return 'week';
    if (diffDaysCount <= 730) return 'month';
    if (diffDaysCount <= 1825) return 'quarter';
    return 'year';
  } else {
    const diffMonths = diffDaysCount / 30.44;
    if (diffDaysCount <= 35) return 'day';
    if (diffDaysCount <= 140) return 'week';
    if (diffMonths <= 25) return 'month';
    if (diffMonths <= 39) return 'quarter';
    return 'year';
  }
}

export function getGranularityForModalRange(dateFrom: Date, dateTo: Date): Granularity {
  const diffDaysCount = Math.max(1, Math.ceil((dateTo.getTime() - dateFrom.getTime()) / (1000 * 60 * 60 * 24)));
  if (diffDaysCount <= 14) return 'day';
  if (diffDaysCount <= 90) return 'week';
  if (diffDaysCount <= 730) return 'month';
  if (diffDaysCount <= 1825) return 'quarter';
  return 'year';
}

export function generateDateBuckets(dateFrom: Date, dateTo: Date, granularity: Granularity): DateBucket[] {
  const buckets: DateBucket[] = [];
  const iter = new Date(dateFrom);
  iter.setHours(0, 0, 0, 0);

  while (iter <= dateTo) {
    let label = "";
    let startIso = toLocalISO(iter);
    let endIso = "";

    if (granularity === 'day') {
      label = `${iter.getDate()} ${MN[iter.getMonth()]}`;
      endIso = startIso;
      iter.setDate(iter.getDate() + 1);
    } else if (granularity === 'week') {
      const day = iter.getDay();
      const diff = iter.getDate() - day + (day === 0 ? -6 : 1);
      const weekStart = new Date(iter);
      weekStart.setDate(diff);
      startIso = toLocalISO(weekStart);
      label = `Sém ${weekStart.getDate()}/${weekStart.getMonth() + 1}`;

      const weekEnd = new Date(weekStart);
      weekEnd.setDate(weekEnd.getDate() + 6);
      endIso = toLocalISO(weekEnd);

      iter.setDate(weekStart.getDate() + 7);
    } else if (granularity === 'month') {
      const monthStart = new Date(iter.getFullYear(), iter.getMonth(), 1);
      startIso = toLocalISO(monthStart);
      label = `${MN[iter.getMonth()]} ${iter.getFullYear()}`;
      const nextMonth = new Date(iter.getFullYear(), iter.getMonth() + 1, 0);
      endIso = toLocalISO(nextMonth);
      iter.setMonth(iter.getMonth() + 1);
      iter.setDate(1);
    } else if (granularity === 'quarter') {
      const q = Math.floor(iter.getMonth() / 3);
      const quarterStart = new Date(iter.getFullYear(), q * 3, 1);
      startIso = toLocalISO(quarterStart);
      label = `Q${q + 1} ${iter.getFullYear()}`;
      const quarterEnd = new Date(iter.getFullYear(), (q + 1) * 3, 0);
      endIso = toLocalISO(quarterEnd);
      iter.setMonth((q + 1) * 3);
      iter.setDate(1);
    } else {
      const yearStart = new Date(iter.getFullYear(), 0, 1);
      startIso = toLocalISO(yearStart);
      label = `${iter.getFullYear()}`;
      const yearEnd = new Date(iter.getFullYear(), 11, 31);
      endIso = toLocalISO(yearEnd);
      iter.setFullYear(iter.getFullYear() + 1);
      iter.setMonth(0);
      iter.setDate(1);
    }
    buckets.push({ label, startIso, endIso });
  }

  return buckets;
}
