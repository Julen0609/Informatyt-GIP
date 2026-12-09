# Spécification Technique & Guide d'Intégration : Fonction RPC `get_gip_dashboard_stats`

Ce document constitue la référence officielle expliquant en détail le fonctionnement, les **Inputs (Paramètres d'entrée)** et les **Outputs (Données de sortie)** de la fonction RPC PostgreSQL `get_gip_dashboard_stats`.

Cette fonction est conçue pour être appelée depuis n'importe quel composant de l'application ou depuis n'importe quel logiciel / langage externe (Python, C#, Node.js, PowerBI, Excel, cURL, etc.).

---

## 1. Vue d'ensemble

La fonction RPC `get_gip_dashboard_stats` est une fonction SQL stockée dans Supabase (schéma `public`).

### Rôle :
Elle extrait, regroupe et calcule en une seule requête SQL l'ensemble des métriques d'activité (Chiffre d'Affaires HT, Ventes Produits vs Prestations, Charges Matériels vs Services, Marge Nette HT, Interventions, Clients, Matériels) sur une période de dates donnée et selon une échelle temporelle dynamique (`day`, `week`, `month`, `quarter`, `year`).

---

## 2. 📥 Paramètres d'Entrée (INPUTS)

La fonction accepte 4 paramètres d'entrée :

```sql
public.get_gip_dashboard_stats(
    p_from DATE,
    p_to DATE,
    p_granularity TEXT DEFAULT 'day',
    p_group_id UUID DEFAULT NULL
)
```

### Tableau détaillé des Inputs :

| Nom du Paramètre | Type SQL | Requis / Optionnel | Valeur par défaut | Format / Valeurs acceptées | Description & Rôle dans la requête |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`p_from`** | `DATE` | **Requis** | *Aucune* | Format ISO : `YYYY-MM-DD`<br>Exemple : `'2026-06-30'` | **Date de début** de la fenêtre d'analyse. Filtre toutes les interventions et créations de clients/matériels à partir de `00:00:00.000` de cette date. |
| **`p_to`** | `DATE` | **Requis** | *Aucune* | Format ISO : `YYYY-MM-DD`<br>Exemple : `'2026-07-30'` | **Date de fin** de la fenêtre d'analyse. Filtre toutes les interventions et créations jusqu'à `23:59:59.999` de cette date. |
| **`p_granularity`** | `TEXT` | Optionnel | `'day'` | Enumération textuelle :<br>• `'day'` (Par jour)<br>• `'week'` (Par semaine)<br>• `'month'` (Par mois)<br>• `'quarter'` ou `'trimester'` (Par trimestre)<br>• `'year'` (Par année) | **Taille du découpage temporel** des histogrammes et courbes (détermine la valeur utilisée dans le `date_trunc` de PostgreSQL). |
| **`p_group_id`** | `UUID` | Optionnel | `NULL` | Identifiant UUID d'un groupe de clients (`public.client_groups.id`).<br>Exemple : `'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11'` | **Filtre de secteur / groupe client**.<br>• Si `NULL` : Analyse globale sur **tous** les clients.<br>• Si renseigné : Ne conserve que les données liées aux clients appartenant à ce groupe. |

---

## 3. 📤 Format et Données de Sortie (OUTPUTS)

La fonction retourne un objet **JSONB** unique structuré en deux sections claires :
1. **`kpis`** : Objet contenant les indicateurs consolidés globaux sur la période.
2. **`buckets`** : Tableau d'objets représentants chaque tranche de temps (pour construire les graphiques).

### Exemple de réponse JSON brute enrichie :

```json
{
  "kpis": {
    "caProduit": 1380.00,
    "caNormal": 850.00,
    "caTrsh": 530.00,
    "caProduitsVente": 450.00,
    "caPrestations": 930.00,
    "totalCharges": 293.32,
    "chargesNormal": 120.00,
    "chargesTrsh": 173.32,
    "chargesMateriel": 120.00,
    "chargesPrestations": 173.32,
    "totalMarge": 1086.68,
    "nbInterventions": 7,
    "nbInterventionsDelta": 7,
    "panierMoyen": 197.14,
    "nbClients": 757,
    "nbClientsDelta": 13,
    "totalMateriels": 120,
    "nouveauxMaterielsDelta": 18,
    "moy30j": 1380.00
  },
  "buckets": [
    {
      "label": "09 Jul",
      "startIso": "2026-07-09",
      "endIso": "2026-07-09",
      "produit": 30.00,
      "caNormal": 30.00,
      "caTrsh": 0.00,
      "caProduitsVente": 0.00,
      "caPrestations": 30.00,
      "totalCharges": 0.00,
      "chargesMateriel": 0.00,
      "chargesPrestations": 0.00,
      "totalMarge": 30.00,
      "caGrowthCumul": 30.00,
      "clientGrowthCumul": 749,
      "interventionsCount": 1,
      "newClientsCount": 1
    },
    {
      "label": "29 Jul",
      "startIso": "2026-07-29",
      "endIso": "2026-07-29",
      "produit": 380.00,
      "caNormal": 0.00,
      "caTrsh": 380.00,
      "caProduitsVente": 150.00,
      "caPrestations": 230.00,
      "totalCharges": 173.32,
      "chargesMateriel": 0.00,
      "chargesPrestations": 173.32,
      "totalMarge": 206.68,
      "caGrowthCumul": 1380.00,
      "clientGrowthCumul": 757,
      "interventionsCount": 1,
      "newClientsCount": 2
    }
  ]
}
```

---

### 3.1. Détail du Bloc `kpis` (Indicateurs Consolides)

| Champ JSON | Type | Formule de Calcul SQL / Source | Description Fonctionnelle |
| :--- | :--- | :--- | :--- |
| **`caProduit`** | `NUMBER` | `SUM(total_ca_ht)` | **Chiffre d'Affaires Présentiel Total HT** généré sur la période (`caProduitsVente + caPrestations`). |
| **`caProduitsVente`** | `NUMBER` | `SUM(ca_produits_ht)` | **CA Ventes de Produits / Matériels HT** (équipements vendus). |
| **`caPrestations`** | `NUMBER` | `SUM(ca_prestations_ht)` | **CA Ventes de Prestations de Services HT** (main d'œuvre, actes). |
| **`caNormal`** | `NUMBER` | `SUM(total_ca_ht) WHERE NOT is_trsh` | Part du CA HT issue des interventions standard/officielles. |
| **`caTrsh`** | `NUMBER` | `SUM(total_ca_ht) WHERE is_trsh` | Part du CA HT issue des interventions en mode TRSH. |
| **`totalCharges`** | `NUMBER` | `SUM(total_charges_ht)` | **Total des Charges HT** (`chargesMateriel + chargesPrestations`). |
| **`chargesMateriel`** | `NUMBER` | `SUM(charges_materiel_ht)` | **Dépenses Achats Matériels / Pièces HT**. |
| **`chargesPrestations`** | `NUMBER` | `SUM(charges_prestations_ht)` | **Dépenses Prestations de Services / Sous-traitance HT**. |
| **`chargesNormal`** | `NUMBER` | `SUM(total_charges_ht) WHERE NOT is_trsh` | Part des charges HT associées à l'activité standard. |
| **`chargesTrsh`** | `NUMBER` | `SUM(total_charges_ht) WHERE is_trsh` | Part des charges HT associées à l'activité TRSH. |
| **`totalMarge`** | `NUMBER` | `SUM(total_ca_ht - total_charges_ht)` | **Marge Nette HT** réalisée sur la période (`caProduit - totalCharges`). |
| **`nbInterventions`** | `INTEGER` | `COUNT(*)` historique global | Nombre d'interventions totales historique dans le périmètre client. |
| **`nbInterventionsDelta`** | `INTEGER` | `COUNT(*)` dans la période | **Nombre d'interventions clôturées** spécifiquement sur la période `[p_from, p_to]`. |
| **`panierMoyen`** | `NUMBER` | `caProduit / nbInterventionsDelta` | **Montant moyen HT par bon d'intervention** (retourne `0.00` si 0 intervention). |
| **`nbClients`** | `INTEGER` | `COUNT(clients)` | Nombre total de fiches clients existantes dans le groupe. |
| **`nbClientsDelta`** | `INTEGER` | `COUNT(clients)` créés sur période | Nouveaux clients créés spécifiquement dans l'intervalle `[p_from, p_to]`. |
| **`totalMateriels`** | `INTEGER` | `COUNT(materiels)` | Nombre total d'équipements/matériels enregistrés. |
| **`nouveauxMaterielsDelta`** | `INTEGER` | `COUNT(materiels)` créés sur période | Nouveaux équipements ajoutés au parc pendant la période. |
| **`moy30j`** | `NUMBER` | `SUM(total_ca_ht)` sur 30 derniers jours | CA total HT généré sur les 30 derniers jours glissants. |

---

### 3.2. Détail du Tableau `buckets` (Données Temporelles pour Graphiques)

Chaque élément du tableau `buckets` correspond à une tranche temporelle (un jour, une semaine, un mois, etc.).

| Champ JSON | Type | Exemple de Valeur | Description & Rôle pour l'Affichage |
| :--- | :--- | :--- | :--- |
| **`label`** | `STRING` | `'09 Jul'`, `'Sém 28/07'`, `'Jul 2026'` | **Libellé d'axe X** prêt à l'affichage pour le graphique, formaté selon la granularité. |
| **`startIso`** | `STRING` | `'2026-07-09'` | Date de début ISO (`YYYY-MM-DD`) de cette tranche. |
| **`endIso`** | `STRING` | `'2026-07-09'` | Date de fin ISO (`YYYY-MM-DD`) de cette tranche. |
| **`produit`** | `NUMBER` | `380.00` | CA Présentiel Total HT généré au cours de cette tranche. |
| **`caProduitsVente`** | `NUMBER` | `150.00` | CA Ventes de Produits / Matériels HT sur cette tranche. |
| **`caPrestations`** | `NUMBER` | `230.00` | CA Ventes de Prestations HT sur cette tranche. |
| **`caNormal`** | `NUMBER` | `0.00` | Part de CA HT standard sur la tranche. |
| **`caTrsh`** | `NUMBER` | `380.00` | Part de CA HT TRSH sur la tranche. |
| **`totalCharges`** | `NUMBER` | `173.32` | **Charges Totales HT** de la tranche. |
| **`chargesMateriel`** | `NUMBER` | `0.00` | Dépenses Achats Matériel HT sur cette tranche. |
| **`chargesPrestations`** | `NUMBER` | `173.32` | Dépenses Prestations / Sous-traitance HT sur cette tranche. |
| **`totalMarge`** | `NUMBER` | `206.68` | **Marge Nette HT** de la tranche (`produit - totalCharges`). |
| **`caGrowthCumul`** | `NUMBER` | `1380.00` | **Somme cumulée du CA HT** depuis la date `p_from` jusqu'à cette tranche. |
| **`clientGrowthCumul`** | `INTEGER` | `757` | **Base totale cumulée de clients** à la fin de cette tranche. |
| **`interventionsCount`** | `INTEGER` | `1` | Nombre d'interventions clôturées durant cette tranche. |
| **`newClientsCount`** | `INTEGER` | `2` | Nombre de nouvelles fiches clients créées durant cette tranche. |

---

## 4. Tables SQL et Colonnes Impactées

| Table Supabase | Colonne Utilisée | Type SQL | Rôle dans le Calcul |
| :--- | :--- | :--- | :--- |
| **`interventions_sur_site`** | `total_ca_ht` | `NUMERIC` | Chiffre d'affaires Total HT de l'intervention |
| | `ca_produits_ht` | `NUMERIC` | CA HT issu des Ventes de Matériels / Produits |
| | `ca_prestations_ht` | `NUMERIC` | CA HT issu des Prestations de Services |
| | `total_charges_ht` | `NUMERIC` | Total des charges HT de l'intervention |
| | `charges_materiel_ht` | `NUMERIC` | Dépenses HT d'achats matériel / pièces |
| | `charges_prestations_ht` | `NUMERIC` | Dépenses HT en prestations de service / sous-traitance |
| | `is_trsh` | `BOOLEAN` | Drapeau d'isolation mode TRSH (`true`/`false`) |
| | `date_du_bon` | `TEXT`/`TIMESTAMPTZ` | Date d'exécution du bon (fallback sur `created_at`) |
| | `created_at` | `TIMESTAMPTZ` | Horodatage de création de l'intervention |
| | `client_id` / `materiel_id` | `UUID` | Association au client ou au matériel |
| **`materiels`** | `id`, `client_id`, `created_at` | `UUID`, `TIMESTAMPTZ` | Suivi du parc matériel et association client |
| **`clients`** | `id`, `group_id`, `created_at` | `UUID`, `TIMESTAMPTZ` | Filtrage de groupe et suivi de croissance clientèle |

---

## 5. Guide d'Appel depuis d'Autres Logiciels / Langages

### A. HTTP REST API Direct (cURL / Postman / Insomnia)

```bash
curl -X POST 'https://YOUR_PROJECT_ID.supabase.co/rest/v1/rpc/get_gip_dashboard_stats' \
  -H "apikey: YOUR_ANON_KEY" \
  -H "Authorization: Bearer YOUR_ANON_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "p_from": "2026-06-30",
    "p_to": "2026-07-30",
    "p_granularity": "day",
    "p_group_id": null
  }'
```

### B. Python (Scripting & Data Analysis)

```python
import requests

url = "https://YOUR_PROJECT_ID.supabase.co/rest/v1/rpc/get_gip_dashboard_stats"
headers = {
    "apikey": "YOUR_ANON_KEY",
    "Authorization": "Bearer YOUR_ANON_KEY",
    "Content-Type": "application/json"
}
payload = {
    "p_from": "2026-06-30",
    "p_to": "2026-07-30",
    "p_granularity": "month",
    "p_group_id": None
}

response = requests.post(url, json=payload, headers=headers)
data = response.json()

kpis = data["kpis"]
print("CA Produits HT:", kpis["caProduitsVente"], "€")
print("CA Prestations HT:", kpis["caPrestations"], "€")
print("Charges Matériel HT:", kpis["chargesMateriel"], "€")
print("Charges Prestations HT:", kpis["chargesPrestations"], "€")
```
