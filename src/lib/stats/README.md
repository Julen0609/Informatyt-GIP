# Système de Granularité Temporelle & Grand Livre (Stats Ledger)

Ce document décrit l'architecture, la logique mathématique et l'implémentation technique du **système de statistiques à granularité variable** mis en place dans cette application.

Ce système permet d'afficher des graphiques analytiques complexes (Chiffre d'Affaires, Temps consommé/acheté, Encours client/Pending, etc.) sur n'importe quelle échelle de temps (Jour, Semaine, Mois, Trimestre, Année) de manière instantanée, stable et performante.

---

## 1. Principes Fondamentaux de l'Architecture

### 📋 A. Le Pattern L2 (Snapshots de Niveau 2)
Calculer en temps réel le solde de milliers de clients en parcourant toutes leurs interventions et tous leurs tickets à chaque chargement de page est extrêmement coûteux pour la base de données.
* **Le problème :** Lenteur d'exécution ($O(N)$ sur l'intégralité des lignes historiques) et verrous SQL.
* **La solution L2 :** Nous avons créé deux tables dédiées de statistiques journalières :
  1. `magic_dashboard_client_stats` (au niveau client)
  2. `magic_dashboard_entreprise_stats` (au niveau global entreprise)
* **Mécanique :** Ces tables font office de cache agrégé. Elles sont alimentées de manière asynchrone par des triggers de base de données lors de chaque création/modification/suppression de ticket ou d'intervention.

### ⛓️ B. Le Grand Livre des Deltas Journaliers (Stateless Ledger)
Pour éviter les désynchronisations, les tables de statistiques ne stockent **pas** les totaux cumulés absolus au jour le jour, mais uniquement des **deltas (variations)**.
* **Exemple :** Si le client achète un ticket de 100€ le 12 mars, la ligne du 12 mars enregistrera `ca_genere = 100`. Les autres jours enregistreront `0`.
* **Pourquoi ?** Si une intervention du passé est modifiée, il suffit de mettre à jour le delta de ce jour précis sans avoir à réécrire en cascade toutes les lignes des jours suivants.
* **Reconstruction à la volée :** Les totaux cumulés absolus (ex: l'évolution de la dette ou de l'encours) sont recalculés à la volée dans les requêtes SQL à l'aide de fonctions de fenêtrage (*window functions*) :
  ```sql
  SUM(delta_valeur) OVER (ORDER BY date_stat ASC) AS valeur_cumulee
  ```

---

## 2. Logique Serveur : Agrégation et Tronquage de Dates (SQL RPC)

Le serveur gère le regroupement temporel via la fonction native PostgreSQL `date_trunc`.

### 🛠️ Fonction d'agrégation globale (`get_aggregated_enterprise_stats`)
Cette fonction stockée prend une période (`p_from` à `p_to`) et une granularité souhaitée (`p_granularity`), puis renvoie les données tronquées et sommées :

```sql
CREATE OR REPLACE FUNCTION get_aggregated_enterprise_stats(
    p_from DATE, 
    p_to DATE, 
    p_granularity TEXT
)
RETURNS SETOF JSONB AS $$
BEGIN
    RETURN QUERY
    WITH daily_cumulative AS (
        -- 1. Calcul des cumuls chronologiques à partir des deltas journaliers
        SELECT 
            date_stat,
            ca_total,
            minutes_consommees,
            interventions_count,
            pending_total,
            minutes_restantes,
            SUM(total_dette_minutes) OVER (ORDER BY date_stat ASC) AS cum_dette_minutes,
            SUM(nb_clients_endettes) OVER (ORDER BY date_stat ASC) AS cum_clients_endettes
        FROM magic_dashboard_entreprise_stats
    ),
    date_grouped AS (
        -- 2. Tronquage de la date en fonction de la granularité demandée
        SELECT 
            CASE 
                WHEN p_granularity = 'day'       THEN date_stat
                WHEN p_granularity = 'week'      THEN date_trunc('week', date_stat)::DATE
                WHEN p_granularity = 'month'     THEN date_trunc('month', date_stat)::DATE
                WHEN p_granularity = 'trimester' THEN date_trunc('quarter', date_stat)::DATE
                WHEN p_granularity = 'year'      THEN date_trunc('year', date_stat)::DATE
                ELSE date_stat
            END AS date_stat,
            MAX(date_stat) AS period_end,
            SUM(ca_total) AS ca_total,
            SUM(minutes_consommees) AS minutes_consommees,
            SUM(interventions_count) AS interventions_count,
            SUM(pending_total) AS pending_total,
            SUM(minutes_restantes) AS minutes_restantes
        FROM daily_cumulative
        WHERE date_stat >= p_from AND date_stat <= p_to
        GROUP BY 1
    ),
    ordered_groups AS (
        -- 3. Récupération des états cumulés finaux de chaque période groupée
        SELECT 
            dg.*,
            COALESCE((SELECT cum_dette_minutes FROM daily_cumulative WHERE date_stat = dg.period_end), 0) AS total_dette_minutes,
            COALESCE((SELECT cum_clients_endettes FROM daily_cumulative WHERE date_stat = dg.period_end), 0) AS nb_clients_endettes
        FROM date_grouped dg
        ORDER BY dg.date_stat ASC
    )
    SELECT to_jsonb(o) FROM ordered_groups o;
END;
$$ LANGUAGE plpgsql;
```

---

## 3. Logique Client : Sélection et Ventilation par paniers (JS / TS)

Sur le frontend, la logique a été extraite dans le module `/src/lib/stats/`.

### 🧭 A. Détermination automatique de la Granularité
Selon le nombre de jours d'écart de la période demandée par l'utilisateur, l'algorithme détermine l'échelle de temps idéale pour le graphique :

```typescript
// Extrait de src/lib/stats/granularity.ts
export function getGranularityForRange(dateFrom: Date, dateTo: Date, isClientDashboard = false): Granularity {
  const diffDaysCount = Math.max(1, Math.ceil((dateTo.getTime() - dateFrom.getTime()) / (1000 * 60 * 60 * 24)));
  
  if (isClientDashboard) {
    if (diffDaysCount <= 35) return 'day';         // Vue quotidienne si < 5 semaines
    if (diffDaysCount <= 140) return 'week';       // Vue hebdomadaire si < 20 semaines
    if (diffDaysCount <= 730) return 'month';      // Vue mensuelle si < 2 ans
    if (diffDaysCount <= 1825) return 'quarter';   // Vue trimestrielle si < 5 ans
    return 'year';                                 // Vue annuelle au-delà
  }
  // ...
}
```

### 📦 B. Génération des Paniers de Temps (Date Buckets)
On génère des objets délimitant précisément le début et la fin de chaque période (ex: chaque lundi et dimanche pour les semaines) :

```typescript
// Extrait de src/lib/stats/granularity.ts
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
      const diff = iter.getDate() - day + (day === 0 ? -6 : 1); // Début au Lundi
      const weekStart = new Date(iter);
      weekStart.setDate(diff);
      startIso = toLocalISO(weekStart);
      label = `Sém ${weekStart.getDate()}/${weekStart.getMonth() + 1}`;
      // ...
    }
    // ...
    buckets.push({ label, startIso, endIso });
  }
  return buckets;
}
```

### 🗃️ C. Répartition & Gap-Filling (`client-aggregator.ts`)
Les données reçues du serveur contiennent uniquement les jours d'activité. Pour éviter les trous dans les graphiques temporels, l'algorithme parcourt les paniers de date chronologiquement et effectue un **report de solde cumulé** (*gap-filling*) :

```typescript
// Extrait de src/lib/stats/client-aggregator.ts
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
    // 1. Filtrer les deltas SQL inclus dans les bornes du panier
    const inBucket = statsData.filter(r => r.date_stat >= b.startIso && r.date_stat <= b.endIso);

    // 2. Sommer les valeurs du panier
    const m = inBucket.reduce((sum, r) => sum + (r.minutes_consommees || 0), 0);
    const a = inBucket.reduce((sum, r) => sum + (r.minutes_achetees || 0), 0);
    const r_enc = inBucket.reduce((sum, r) => sum + (Number(r.ca_genere) || 0), 0);
    const nb = inBucket.reduce((sum, r) => sum + (r.interventions_count || 0), 0);

    const deltaPending = inBucket.reduce((sum, r) => sum + (Number(r.pending_total) || 0), 0);
    const deltaRestantes = inBucket.reduce((sum, r) => sum + (Number(r.minutes_restantes) || 0), 0);

    // 3. Cumuler les deltas de solde (Grand Livre)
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
```

---

## 4. Algorithme de Calcul FIFO (Pending Ledger)

Pour l'encours client (*pending*), nous utilisons un algorithme de file d'attente FIFO (First In First Out) :
1. Chaque **Ticket acheté** ajoute un crédit de minutes valorisé à un certain tarif horaire ($PRIX / MINUTES$).
2. Chaque **Intervention** consomme ces minutes dans l'ordre chronologique d'achat des tickets.
3. Le *Pending* (crédit restant non consommé par le client) est égal à la somme de la valeur résiduelle des tickets non expirés.
4. L'algorithme simule cette file d'attente en base de données à chaque modification via la fonction PostgreSQL `recalculate_fifo_for_client`.
