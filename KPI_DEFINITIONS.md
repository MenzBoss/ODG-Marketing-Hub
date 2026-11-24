# ODG Marketing Hub — KPI Definitions & Formulas

This document defines the exact formulas, edge-case rules, and MongoDB aggregation logic used by the **ODG Marketing KPI & Lead Pipeline Tracking System** ([kpiFormulas.ts](./server/src/utils/kpiFormulas.ts) and [kpi.service.ts](./server/src/services/kpi.service.ts)).

---

## 1. Core Marketing & Sales Pipeline KPI Formulas

### 1.1 Conversion Rate (%)
$$\text{Conversion Rate} = \frac{\text{Won Leads in Period}}{\text{Total Leads in Period}} \times 100$$

- **Numerator (`Won Leads`):** Leads created in the period whose current pipeline stage is `Won (Converted)`.
- **Denominator (`Total Leads`):** All non-deleted leads (`isDeleted: false`) created in the selected period.
- **Zero-Division Handling:** Returns `0` when `Total Leads = 0`. Rounded to 2 decimal places.

---

### 1.2 Qualification Rate (%)
$$\text{Qualification Rate} = \frac{\text{Qualified Leads in Period}}{\text{Total Leads in Period}} \times 100$$

- **Numerator (`Qualified Leads`):** Leads that have reached `Qualified` or any downstream conversion stage (`Demo/Quotation Sent`, `Negotiation`, `Won (Converted)`), persisted via the `qualifiedAt` timestamp on the `Lead` document.
- **Why `qualifiedAt` is persisted:** Storing `qualifiedAt` the first time a lead enters a qualified stage ensures that when a lead progresses further down the funnel (e.g., to `Negotiation` or `Won (Converted)`), it continues to be counted accurately as a qualified lead.
- **Zero-Division Handling:** Returns `0` when `Total Leads = 0`. Rounded to 2 decimal places.

---

### 1.3 Lost Rate (%)
$$\text{Lost Rate} = \frac{\text{Lost Leads in Period}}{\text{Total Leads in Period}} \times 100$$

- **Numerator (`Lost Leads`):** Leads created in the period whose current stage is `Lost` (each requiring a mandatory `lossReason`: `Price`, `Competitor`, `No Response`, `Not Ready`, or `Other`).
- **Zero-Division Handling:** Returns `0` when `Total Leads = 0`.

---

### 1.4 Cost per Lead (CPL)
$$\text{CPL} = \frac{\text{Total Marketing Spend in Period}}{\text{Total Leads in Period}}$$

- **Numerator (`Total Spend`):** Sum of `CampaignSpend.amount` entries logged within the selected date window (attributed both to the parent `Campaign` and its `Channel`).
- **Denominator (`Total Leads`):** Total leads acquired in the period (overall, for a specific channel, or for a specific campaign).
- **Zero-Division Handling:** Returns `0` when `Total Leads = 0`.

---

### 1.5 Cost per Acquisition (CPA)
$$\text{CPA} = \frac{\text{Total Marketing Spend in Period}}{\text{Won Leads in Period}}$$

- **Numerator (`Total Spend`):** Sum of `CampaignSpend.amount` entries in the period.
- **Denominator (`Won Leads`):** Total converted customers (`stage === 'Won (Converted)'`) in the period.
- **Zero-Division Handling:** Returns `0` when `Won Leads = 0`.

---

### 1.6 Return on Investment — ROI (%)
$$\text{ROI} = \frac{\text{Revenue Won} - \text{Total Marketing Spend}}{\text{Total Marketing Spend}} \times 100$$

- **`Revenue Won`:** Sum of `Lead.actualValue` for all leads with `stage === 'Won (Converted)'` in the period.
- **`Total Marketing Spend`:** Sum of `CampaignSpend.amount` in the period.
- **Zero-Division Handling:** Returns `0` (displayed as `0%` or `Organic` in channel tables when `Spend = 0`).

---

### 1.7 Average Sales Cycle (Days)
$$\text{Average Sales Cycle} = \frac{1}{N_{\text{won}}} \sum_{i=1}^{N_{\text{won}}} \frac{\text{wonAt}_i - \text{createdAt}_i}{86,400,000\text{ ms}}$$

- Computed directly in MongoDB via `$avg` over `$divide: [{ $subtract: ['$wonAt', '$createdAt'] }, 86400000]` for all won leads in the period.
- **Zero-Division Handling:** Returns `0` days when no leads have converted in the period.

---

### 1.8 Period-over-Period Change (%)
$$\text{Period Change (\%)} = \frac{\text{Current Period Value} - \text{Previous Period Value}}{|\text{Previous Period Value}|} \times 100$$

- **Comparison Window Resolution:** For any selected date range $[T_{\text{start}}, T_{\text{end}}]$ of duration $\Delta = T_{\text{end}} - T_{\text{start}} + 1\text{ ms}$, the system automatically queries the immediately preceding window $[T_{\text{start}} - \Delta, T_{\text{start}} - 1\text{ ms}]$.
- **Zero-Division Handling:**
  - If `Previous = 0` and `Current > 0`, returns `+100%`.
  - If `Previous = 0` and `Current = 0`, returns `0%`.

---

## 2. Target Attainment Percentage
$$\text{Target Attainment (\%)} = \frac{\text{Actual Metric in Target Period}}{\text{Target Goal}} \times 100$$

- Computed live against Monthly or Quarterly boundaries for **Overall**, **Per Channel**, and **Per Marketing Officer** targets.
