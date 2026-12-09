---
cssclasses:
  - hide-doc-metadata
MetaDataBase:
  domain: Analytics
  related_domains:
    - UI
  features:
    - Analytics
    - Granularite
  doc_type: spec_tech
  doc_format: note
---

# Spécification Technique : Architecture Générique d'un Moteur de Granularité Temporelle (RPC & Graphiques)

## Overview

Ce document spécifie le modèle architectural agnostique permettant de construire un **moteur de statistiques par granularité temporelle dynamique**. 

L'objectif est d'offrir une méthode réutilisable sur n'importe quel logiciel ou base de données (PostgreSQL, MySQL, SQLite, MongoDB, etc.) pour découper automatiquement une période de temps sélectionnée par l'utilisateur (`p_from` à `p_to`), pré-agréger les données côté base de données, et renvoyer un tableau JSON directement consommable par une librairie graphique (Recharts, Chart.js, ApexCharts).

---

## 1. Le Problème à Résoudre

Lorsque l'on trace un graphique sur une plage de temps variable :
* **Si la plage est vaste (ex: 5 ans) et découpée au jour :** La base de données renvoie +1800 points. Le réseau est surchargé, le composant React ralentit et le graphique devient un "paté" illisible.
* **Si la plage est courte (ex: 7 jours) et découpée au mois :** La BDD renvoie 1 seul point. Le graphique n'a aucun sens.

**La Solution :** Un système d'agrégation adaptatif à 4 couches où le Frontend calcule l'**échelle optimale** ($\Delta_{\text{jours}}$) et où une **procédure stockée SQL (RPC)** effectue le regroupement et la réduction en base de données.

---

## 2. Les 4 Échelles de Granularité et Règles de Calcul

Le moteur s'appuie sur la formule du nombre de jours couverts par la fenêtre :

$$\Delta_{\text{jours}} = \frac{\text{DateFin} - \text{DateDébut}}{1000 \times 60 \times 60 \times 24}$$

### Grille de Décision de l'Échelle :
| Plage Temporelle ($\Delta$) | Échelle Choisie | Clé SQL (`date_trunc`) | Densité de Points |
| :--- | :--- | :--- | :--- |
| $\le 35$ jours | `'day'` | `date_trunc('day', date)` | 1 à 35 points |
| $\le 140$ jours ($\approx 4.5$ mois) | `'week'` | `date_trunc('week', date)` | 5 à 20 points |
| $\le 750$ jours ($\approx 2$ ans) | `'month'` | `date_trunc('month', date)` | 5 à 25 points |
| $\le 1200$ jours ($\approx 3.2$ ans) | `'trimester'` | `date_trunc('quarter', date)` | 8 à 16 points |
| $> 1200$ jours | `'year'` | `date_trunc('year', date)` | $\ge 4$ points |

---

## 3. Le Modèle d'Agrégation SQL (Patron Agnostique)

Quelle que soit la structure de la base de données source, la fonction SQL d'agrégation suit un schéma standard en 3 étapes :

```
┌────────────────────────────────────────────────────────┐
│ Step A : Filtrage & Normalisation                      │
│ Filtrer les données où date IN [p_from, p_to]          │
└──────────────────────────┬─────────────────────────────┘
                           │
┌──────────────────────────▼─────────────────────────────┐
│ Step B : Tronquage Temporel (date_trunc)               │
│ Assigner chaque ligne au début de son intervalle       │
└──────────────────────────┬─────────────────────────────┘
                           │
┌──────────────────────────▼─────────────────────────────┐
│ Step C : Distinctions Flux vs Stocks (GROUP BY)        │
│ • Flux (Ventes, Consommation)  ➔ SUM()                 │
│ • Stocks (Dette, Solde, Reste) ➔ LAST_VALUE / MAX Date │
└──────────────────────────┬─────────────────────────────┘
                           │
┌──────────────────────────▼─────────────────────────────┐
│ Step D : Sérialisation JSON                            │
│ ORDER BY date_bucket ASC ➔ Tableau d'objets plats      │
└────────────────────────────────────────────────────────┘
```

### Distinction Majeure : Métriques de FLUX vs Métriques de STOCK
1. **Les Métriques de FLUX (ex: CA, Volume d'heures, Ventes, Consultations) :**
   * Propriété : Accumulatives.
   * Traitement SQL : `SUM(valeur) AS flux_total`
2. **Les Métriques de STOCK / ÉTAT (ex: Solde de compte, Dette cumulée, Nb de clients actifs) :**
   * Propriété : Instantanées (non additionnables).
   * Traitement SQL : On prend la valeur à la date de fin de la sous-période (`period_end = MAX(date)`).

---

## 4. Modèle de Procédure Générique PostgreSQL (RPC)

Voici la structure SQL type à reproduire pour n'importe quel domaine d'activité :

```sql
CREATE OR REPLACE FUNCTION get_generic_granularity_stats(
    p_from DATE,
    p_to DATE,
    p_granularity TEXT
)
RETURNS SETOF JSONB
AS $$
BEGIN
    RETURN QUERY
    WITH date_grouped AS (
        SELECT 
            -- 1. Tronquage selon la granularité
            CASE 
                WHEN p_granularity = 'day' THEN date_col
                WHEN p_granularity = 'week' THEN date_trunc('week', date_col)::DATE
                WHEN p_granularity = 'month' THEN date_trunc('month', date_col)::DATE
                WHEN p_granularity = 'trimester' THEN date_trunc('quarter', date_col)::DATE
                WHEN p_granularity = 'year' THEN date_trunc('year', date_col)::DATE
                ELSE date_col
            END AS bucket_start,
            MAX(date_col) AS bucket_end,
            
            -- 2. Métriques de FLUX (Sommes)
            SUM(montant_flux_1) AS flux_1,
            SUM(montant_flux_2) AS flux_2,
            SUM(volume_unites) AS total_unites
            
        FROM ma_table_journaliere
        WHERE date_col >= p_from AND date_col <= p_to
        GROUP BY 1
    ),
    final_result AS (
        SELECT 
            g.bucket_start AS date,
            g.bucket_end AS period_end,
            g.flux_1,
            g.flux_2,
            g.total_unites,
            
            -- 3. Métriques de STOCK (Valeur au dernier jour du bucket)
            COALESCE((
                SELECT stock_valeur 
                FROM ma_table_journaliere 
                WHERE date_col = g.bucket_end 
                LIMIT 1
            ), 0) AS stock_end
            
        FROM date_grouped g
        ORDER BY g.bucket_start ASC
    )
    SELECT to_jsonb(f) FROM final_result f;
END;
$$ LANGUAGE plpgsql;
```

---

## 5. Exploitation Directe par le Composant Graphique

Le tableau JSON retourné par la BDD possède une structure "plate" immédiatement exploitable par Recharts ou Chart.js :

```json
[
  { "date": "2026-01-01", "flux_1": 1200, "flux_2": 300, "stock_end": 5000 },
  { "date": "2026-02-01", "flux_1": 1800, "flux_2": 450, "stock_end": 6400 }
]
```

### Avantages de l'Architecture :
1. **Zéro transformation lourde côté client :** Le tableau est fourni directement aux props `<BarChart data={data}>` ou `<LineChart data={data}>`.
2. **Performances constantes :** Quelle que soit l'étendue temporelle (1 semaine ou 10 ans), le nombre de points renvoyés reste stable (entre 10 et 40 points).
3. **Portabilité Totale :** Transposable sur PostgreSQL, MySQL (`DATE_FORMAT`), Oracle, SQL Server (`DATEADD/DATEDIFF`) ou même MongoDB (`$group` avec `$dateTrunc`).

---

## References

* Spécification CA & TRSH : [spec_tech - Recuperation_Stats_CA_Trsh_RPC.md](file:///d:/Desktop/Projet/Saas/IFT%20GIC/IFT%20GIC/Obsidian/Domains/Analytics/Documentation/spec_tech%20-%20Recuperation_Stats_CA_Trsh_RPC.md)
* Hook d'intégration : [useStats.ts](file:///d:/Desktop/Projet/Saas/IFT%20GIC/IFT%20GIC/src/hooks/useStats.ts)
