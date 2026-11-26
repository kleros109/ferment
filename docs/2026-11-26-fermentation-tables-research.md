---
title: Fermentation time tables (temperature × starter %)
created: 2026-11-26
status: research
---

# Fermentation time tables: dough temperature × starter %

## 1. The Sourdough Journey, Appendix 6 Bulk Fermentation Timetables (measured)

Source: https://thesourdoughjourney.com/wp-content/uploads/2023/01/Bulk-Fermentation-Timetables-V1.0.pdf (V1.0, Dec 2022)
Basis: 60+ controlled test batches, no averaging across batches, outliers dropped, light smoothing, rounded to 0.5 h.
Recipe: 100 g flour batches, 90% KA bread / 10% KA whole wheat, 2% salt. Starter fed 1:2:2 about 4-6 h before, used at or near peak. Starter % = starter weight / flour weight.
Hours of bulk, from adding the starter, to reach a 75% / 100% rise:

| Dough temp | 5% | 10% | 15% | 20% |
|---|---|---|---|---|
| 74F / 23C | 14.0 / 15.5 | 12.5 / 14.0 | 10.5 / 11.5 | 8.5 / 9.5 |
| 72F / 22C | 16.5 / 17.5 | 14.0 / 15.0 | 12.5 / 13.5 | 10.5 / 11.5 |
| 70F / 21C | 17.5 / 19.0 | 15.0 / 17.0 | 13.0 / 15.0 | 11.5 / 13.0 |
| 68F / 20C | 18.0 / 19.5 | 15.5 / 17.5 | 13.5 / 15.5 | 12.0 / 14.0 |
| 66F / 19C | 18.5 / 20.0 | 17.0 / 18.5 | 14.5 / 16.5 | 13.0 / 14.5 |

Tom's note: if your starter runs faster, all results should be faster by a consistent proportion.

## 2. TSJ Dough Temping Guide 2024 (20% starter, temperature only)

Source: https://thesourdoughjourney.com/wp-content/uploads/2024/08/TSJ-Dough-Temping-Guide.pdf
Recipe: 90/10 bread/WW, 75% hydration, 2% salt, 20% starter, cold retard 39F/4C for 12-16 h.

| Dough temp | Approx. time | Target % rise |
|---|---|---|
| 80F/27C | 5.5 h | 30% |
| 79F/26C | 5.5 h | 30% |
| 78F/25.5C | 6 h | 40% |
| 77F/25C | 6 h | 40% |
| 76F/24.5C | 7 h | 50% |
| 75F/24C | 7 h | 50% |
| 74F/23C | 8 h | 55% |
| 73F/22.5C | 9 h | 60% |
| 72F/22C | 10 h | 65% |
| 71F/21.5C | 11 h | 70% |
| 70F/21C | 12 h | 75% |
| 69F/20.5C | 13 h | 80% |
| 68F/20C | 14 h | 85% |
| 67F/19.5C | 15 h | 90% |
| 66F/19C | 16 h | 95% |
| 65F/18C | 16+ h | 100%+ |

Note: the app's DOUGH_TEMP_GUIDE uses only the 4-row 2024 "SECRET" table (80/75/70/65F). This 16-row table is finer-grained.

## 3. Ferment Calculator (planning model, not measured)

Source: https://ferment-calculator.pages.dev/sourdough/bulk-fermentation-calculator
Endpoint 50% rise, white flour, 75% hydration. Assumes time halves per +8C and halving starter adds about 40%.

| Dough temp | 5% | 10% | 20% | 30% |
|---|---|---|---|---|
| 18C/64F | 13-17.5 | 10-13.5 | 7-9.5 | 5.5-7.5 |
| 20C/68F | 11-14.5 | 8.5-11.5 | 6-8 | 4.5-6 |
| 22C/72F | 9-12.5 | 7-9.5 | 5-7 | 4-5 |
| 24C/75F | 7.5-10.5 | 6-8 | 4.5-6 | 3.5-4.5 |
| 26C/79F | 6.5-8.5 | 5-7 | 3.5-5 | 2.5-3.5 |
| 28C/82F | 5.5-7.5 | 4-5.5 | 3-4 | 2.5-3 |
| 30C/86F | 4.5-6 | 3.5-5 | 2.5-3.5 | 2-2.5 |

## 4. Temperature-only references

- Weekend Bakery (about 20% starter, 50-75% rise): 18-20C 7-9 h; 20-22C 6-8 h; 22-24C 5-6.5 h; 24-26C 4-5 h; 26-27C 3.5-4.5 h; 27-28C 3-3.5 h; 28-30C 2-3 h. https://www.weekendbakery.com/posts/the-temperature-equation-timing-your-fermentation/
- The Perfect Loaf (illustrative, his recipes): 75F 4-4.5 h; 78F 3.5-4 h; 80F 3-3.5 h. https://www.theperfectloaf.com/the-importance-of-dough-temperature-in-baking/
- Fresh Loaf, bwraith (2007): rise time roughly logarithmic in inoculation, inverse to growth rate with temperature; spreadsheet model, no published table. https://www.thefreshloaf.com/node/4129

## 5. A formula fitted to the TSJ measured table (Kleros, 2026-11-26)

Least-squares fit of log(hours) on dough temp (C) and log(starter %), 20 data points:

- 75% rise: t = 119.9 × e^(-0.0690·C) × S^(-0.298)   (mean error 0.55 h, max 1.65 h)
- 100% rise: t = 134.4 × e^(-0.0727·C) × S^(-0.270)   (mean error 0.63 h, max 2.05 h)

Meaning: time halves about every +10C (Q10 ≈ 2.0), and halving the starter adds only about 22%. Valid range 66-74F and 5-20% starter; extrapolation is a guess. The 74F row is steeper than the rest, so the fit is least accurate there.

## Readings

- Sources disagree by about 2x on absolute time. TSJ's measured times are much slower than the blog tables (20%, 72F: TSJ 10.5 h to 75% rise vs Ferment Calculator 5-7 h to 50%). Likely causes: 100 g test batches, different starter strength, different endpoint. Tom says to scale by a constant factor for your starter, which suggests a calibration step in the app.
- Starter % matters less than temperature. In TSJ, going from 5% to 20% saves about 5-6 h; dropping 8F adds a similar amount.
- Time to a given rise is not the whole story: TSJ's target rise itself depends on temperature (30% at 80F up to 100% at 65F).

## 6. The Bread Code / The Sourdough Framework (Hendrik Kleinwächter)

Source: book source at https://github.com/hendricius/the-sourdough-framework (read 2026-11-26, last commit 2026-11-11), chapter wheat-sourdough.tex.

- Inverts the question: fix the bulk time at 8-12 h (so enzymes have time to develop flavor and extensibility), then pick starter % for the temperature.
- Starter % to use (table-starter-usage-activity): 30C/86F → 5% recently fed, 2.5% starving; 25C/77F → 10% / 5%; 20C/68F → 15% / 10%.
- Prose examples: 5% in summer (~25C kitchen), 10-20% in winter (~20C); 10% for ~8 h, 5% for ~12 h; 20% at 25C can finish in ~5 h; 10% on a very warm day ~5 h; as low as 1% when very hot. He says to take the values with a grain of salt.
- No measured time table. The endpoint is an aliquot jar (cylindrical sample of the dough) size increase set by flour protein: 8-10% protein → 25%, 10-12% → 50%, 12-15% → 100%, >15% → >100%. Start at 25% and work upward over bakes.
- Aliquot caveats: use room-temperature water, keep the jar beside the dough, unreliable when ambient temperature swings or batches exceed 10 kg flour.
- Differs from TSJ: TSJ's target rise depends on dough temperature (because fermentation continues in the cold retard); Bread Code's depends on flour protein.
