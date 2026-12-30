# Preliminary pricing and evidence

Run `node --test cost/estimate.test.js`. Pass an A3-validated project and a comprehensive rate in INR/m² to `estimate(project, rate, options)`. The function does not mutate the project. Rerun after material, layout, rate or upgrade changes.

- Rooms tile each footprint at wall centre lines. Sum each floor once. This approximation differs from a measured plinth area. Do not apply site area, setbacks or gardens to the building rate.
- Include standard finishes and normal services in the rate. Keep source metadata with the estimate using options.source fields kind (illustrative, quote, override or government), name, date, region, quality (Economy, Standard or Premium) and inclusions. Quality labels do not imply a price multiplier. Request independent, comparable rates.
- Count each wall face once, less openings. Stripes use the studio's illustrative ₹180/m² incremental allowance. Set options.bandRate to a quoted differential, or zero when included. No colour premium.
- Each project.upgrades entry has a unique id, name, price, includedPrice, quantity and optional flag. Enter comparable unit prices including installation. Charge only the difference times quantity. Use zero includedPrice for new devices. Do not repeat wall finish charges. Leave missing prices null and report the unpriced list alongside every total. Furniture in the preview has no inferred price.
- Round base, finish and individual additions to whole rupees, then apply contingencyPct to their sum and round again. LowRate and highRate (option keys `lowRate` and `highRate`) vary only the base. They represent scenarios, never confidence intervals. Without bounds they equal the central rate.
- For optional changes, subtract the repriced total from the original, including contingency. Compare individual alternatives separately. For smaller footprints or substitutions, pass only independently validated, compatible scenarios as options.alternatives with id, name, compatible, total and tradeoff. Never treat safety measures, essential accessibility or mandated services as deferrable.
- Recommendations identify conditions to investigate. Installation suitability requires review. No payback, energy savings or market prices are assumed.

## Government references

[CPWD Plinth Area Rates 2025](https://cpwd.gov.in/Publication/PLINTH_AREA_RATES_2025.pdf#page=13), introduction and table items 1.1.2 and 1.2.2, gives preliminary Annexure I building costs for residential quarters with 3 m floors up to six storeys. RCC framed costs ₹24,410/m² and composite ₹20,750/m². Separate extras apply. The introduction references Delhi's 1 April 2025 index for selected items. These benchmarks cannot establish a turnkey Hyderabad house quotation. Check specification, area basis, services, location, current indices and applicable corrections first.

[Telangana Common Schedule of Rates 2025–26](https://pred.telangana.gov.in/uploads/documents/doc-1772705820315-fe9c6a8d-15e6-492e-820e-1f26b6218216.pdf#page=6) was effective from 1 June 2025. Part III covers building works. Check for superseding schedules and match item units and scope before use. [Telangana Directorate of Economics and Statistics](https://ecostat.telangana.gov.in/prices_building_material.html) describes regional collection of material and wage data. No current contractor quotation was verified. No source rate is silently imported.

## Decorative wall quotes

Enter incremental installed INR/m² in the Costs form. The project saves these as `metadata.pricing.brickRate`, `timberRate` and `stoneRate`. Pass this pricing object as estimate options. Zero explicitly includes a finish in the base. An absent quote for a selected finish marks the estimate incomplete and suppresses saving proposals. Net area is grouped by finish across both sides, then each material charge is rounded once to whole rupees. Each face has one finish. These selections do not imply structural changes.

The v1 price adapter also reuses saved pricing options. A restored snapshot is repriced from its dimensions, selected finishes, options and upgrades. Gable premiums remain excluded.

## Optional furniture quotes

Omit `options.furnitureRates` to exclude furniture. Supply an object to price placed beds, sofas and counters by quantity across floors. For each type (`bed`, `sofa`, `counter`), enter the incremental installed INR per piece above the base specification. Zero means included. Missing or null rates flag placed items as unpriced. Avoid duplicating these charges in upgrades. Each type subtotal rounds once before contingency. Moving a piece does not change its cost. The result reports `furniture` as the priced sum and `furnitureItems` as the quantity and quote schedule.
