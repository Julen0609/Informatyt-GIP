import { DateBucket } from "./granularity";

export interface AggregatedEnterpriseStat {
  label: string;
  caSurSite: number;
  interventionsCount: number;
  nouveauxMateriels: number;
  caSurSiteCumul: number;
}

export interface AggregatedClientStat {
  label: string;
  caSurSite: number;
  interventionsCount: number;
  caSurSiteCumul: number;
}

export interface AggregatedTechStat {
  label: string;
  caBeneficiaire: number;
  caVendeur: number;
  interventionsCount: number;
  caBeneficiaireCumul: number;
}

// 1. Enterprise Stats Aggregation
export function aggregateEnterpriseStats(
  rawData: any[],
  buckets: DateBucket[]
): AggregatedEnterpriseStat[] {
  let caCumul = 0;

  return buckets.map(bucket => {
    const inBucket = rawData.filter(r => r.date_stat >= bucket.startIso && r.date_stat <= bucket.endIso);

    const ca = inBucket.reduce((sum, r) => sum + (Number(r.ca_sur_site) || 0), 0);
    const inters = inBucket.reduce((sum, r) => sum + (Number(r.interventions_sur_site_count) || 0), 0);
    const mats = inBucket.reduce((sum, r) => sum + (Number(r.nouveaux_materiels_count) || 0), 0);

    caCumul += ca;

    return {
      label: bucket.label,
      caSurSite: ca,
      interventionsCount: inters,
      nouveauxMateriels: mats,
      caSurSiteCumul: caCumul
    };
  });
}

// 2. Client Stats Aggregation
export function aggregateClientStats(
  rawData: any[],
  buckets: DateBucket[]
): AggregatedClientStat[] {
  let caCumul = 0;

  return buckets.map(bucket => {
    const inBucket = rawData.filter(r => r.date_stat >= bucket.startIso && r.date_stat <= bucket.endIso);

    const ca = inBucket.reduce((sum, r) => sum + (Number(r.ca_sur_site) || 0), 0);
    const inters = inBucket.reduce((sum, r) => sum + (Number(r.interventions_sur_site_count) || 0), 0);

    caCumul += ca;

    return {
      label: bucket.label,
      caSurSite: ca,
      interventionsCount: inters,
      caSurSiteCumul: caCumul
    };
  });
}

// 3. Technician Stats Aggregation
export function aggregateTechStats(
  rawData: any[],
  buckets: DateBucket[]
): AggregatedTechStat[] {
  let caBenCumul = 0;

  return buckets.map(bucket => {
    const inBucket = rawData.filter(r => r.date_stat >= bucket.startIso && r.date_stat <= bucket.endIso);

    const caBen = inBucket.reduce((sum, r) => sum + (Number(r.ca_sur_site_beneficiaire) || 0), 0);
    const caVen = inBucket.reduce((sum, r) => sum + (Number(r.ca_sur_site_vendeur) || 0), 0);
    const inters = inBucket.reduce((sum, r) => sum + (Number(r.interventions_sur_site_count) || 0), 0);

    caBenCumul += caBen;

    return {
      label: bucket.label,
      caBeneficiaire: caBen,
      caVendeur: caVen,
      interventionsCount: inters,
      caBeneficiaireCumul: caBenCumul
    };
  });
}
