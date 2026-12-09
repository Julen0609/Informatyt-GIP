import { DateBucket } from "./granularity";

export interface RawClientStat {
  date_stat: string;
  minutes_consommees?: number;
  minutes_achetees?: number;
  ca_genere?: number | string;
  interventions_count?: number;
  pending_total?: number | string;
  minutes_restantes?: number | string;
}

export interface AggregatedClientStat {
  label: string;
  minutes: number;
  minutesAchetees: number;
  revenue: number;
  caProduit: number;
  pending: number;
  nbInter: number;
  minutesRestantes: number;
}

export function aggregateClientStats(
  statsData: RawClientStat[],
  buckets: DateBucket[],
  initialPending: number,
  initialRestantes: number,
  clientTotalMinutes: number,
  clientTotalCA: number
): AggregatedClientStat[] {
  let lastPending = initialPending;
  let lastRestantes = initialRestantes;
  const minuteRate = clientTotalMinutes > 0 ? clientTotalCA / clientTotalMinutes : 0;

  return buckets.map(b => {
    // Filter rows that fall into this bucket (YYYY-MM-DD string comparison is safest)
    const inBucket = statsData.filter(r => r.date_stat >= b.startIso && r.date_stat <= b.endIso);

    const m = inBucket.reduce((sum, r) => sum + (r.minutes_consommees || 0), 0);
    const a = inBucket.reduce((sum, r) => sum + (r.minutes_achetees || 0), 0);
    const r_enc = inBucket.reduce((sum, r) => sum + (Number(r.ca_genere) || 0), 0);
    const nb = inBucket.reduce((sum, r) => sum + (r.interventions_count || 0), 0);

    // Sum up all deltas inside this bucket to update running totals
    const deltaPending = inBucket.reduce((sum, r) => sum + (Number(r.pending_total) || 0), 0);
    const deltaRestantes = inBucket.reduce((sum, r) => sum + (Number(r.minutes_restantes) || 0), 0);

    lastPending += deltaPending;
    lastRestantes += deltaRestantes;

    return {
      label: b.label,
      minutes: m,
      minutesAchetees: a,
      revenue: r_enc,
      caProduit: m * minuteRate,
      pending: lastPending,
      nbInter: nb,
      minutesRestantes: lastRestantes
    };
  });
}
