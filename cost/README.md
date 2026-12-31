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

[Telangana Common Schedule of Rates 2025–26](https://pred.telangana.gov.in/uploads/documents/doc-1772705820315-fe9c6a8d-15e6-492e-820e-1f26b6218216.pdf#page=6) was effective from 1 June 2025. Part III covers building works. Check for superseding schedules and match item units and scope before use. [Telangana Directorate of Economics and Statistics](https://ecostat.telangana.gov.in/prices_building_material.html) describes regional collection of material and wage data. No current contractor quotation was verified. The Costs screen offers the two 2025 CPWD benchmarks by explicit selection. Changing a selected rate marks it as an override. No source rate is silently imported.

## Decorative wall quotes

Enter incremental installed INR/m² in the Costs form. The project saves these as `metadata.pricing.brickRate`, `timberRate` and `stoneRate`. Pass this pricing object as estimate options. Zero explicitly includes a finish in the base. An absent quote for a selected finish marks the estimate incomplete and suppresses saving proposals. Net area is grouped by finish across both sides, then each material charge is rounded once to whole rupees. Each face has one finish. These selections do not imply structural changes.

The v1 price adapter also reuses saved pricing options. A restored snapshot is repriced from its dimensions, selected finishes, options and upgrades. Gable premiums remain excluded.

## Optional furniture quotes

Omit `options.furnitureRates` to exclude furniture. Supply an object to price placed beds, sofas and counters by quantity across floors. For each type (`bed`, `sofa`, `counter`), enter the incremental installed INR per piece above the base specification. Zero means included. Missing or null rates flag placed items as unpriced. Avoid duplicating these charges in upgrades. Each type subtotal rounds once before contingency. Moving a piece does not change its cost. The result reports `furniture` as the priced sum and `furnitureItems` as the quantity and quote schedule.

## Gable finish scope

The base quote must already cover the complete roof, including structure and waterproofing. Optional `metadata.pricing.roofRate` is a user-supplied additional installed decorative finish rate in INR per sloped m² for gabled designs only. Omit to exclude, use null for a pending quote, or enter zero for included. Reuse the same setting across compared layouts. Do not list the same premium in upgrades.

The ridge follows the depth axis. Covering area equals twice depth times the hypotenuse of half the span and the rise. Quantities stop at wall lines. Rendered overhangs, laps, cutting waste, supports and end walls are outside this takeoff. The roof premium enters each scenario once before contingency. Keep all required protection when evaluating a cheaper finish.

[CPWD Delhi Analysis of Rates 2014, volume I, roofing item 12.1](https://cpwd.gov.in/Publication/DAR14-Vol1.pdf#page=625) illustrates summing two sloped faces for corrugated sheet roofing and separately scopes supporting members. This historical example supports the measurement approach only. It supplies no current Hyderabad price or assumed material.

## Valuation sources excluded from pricing

The [GHMC notification of 1 February 2008](https://www.ghmc.gov.in/Property_Tax/first.pdf), Roc. 1479/CT1/CTS/GHMC/2007-08, concerns monthly rents for non-residential property taxation in Hyderabad. It predates Telangana statehood. The [GHMC Act compilation, p. 255](https://directorateofevdm.ghmc.telangana.gov.in/pdf/GHMC%20ACT-PDF.pdf#page=255) also treats rental valuation as an assessment basis. Neither measures the current cost of building a private house. Likewise, Telangana's 2025–26 public works schedule identifies work categories, not a matched turnkey residential quote. Do not convert rental values, stamp-duty valuations or land guidance values into project construction rates.
