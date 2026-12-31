# ANGAN AI · Residential design studio

A local, conceptual single-storey home planner. Seek licensed architectural, structural and regulatory review before making construction decisions.

## Windows 11 PowerShell or WSL

Install Git and Node 24 in your chosen environment. Run these commands in a fresh directory. Keep separate checkouts for Windows and WSL so native dependencies match the operating system.

```sh
git clone --branch integration/capstone https://github.com/SubhashKumar14/Angan-AI-House-Designer.git
cd Angan-AI-House-Designer
npm ci
npm test
node qa/evaluate.js
node qa/evaluate.js --expanded
npm run build
npx --no-install vite preview --host 127.0.0.1
```

Open the printed localhost address in a WebGL 2 browser. First installation requires npm access or a populated cache. The app includes a local GloVe vocabulary. No credentials or model download are needed. Keep the server running. Local saves belong to the browser and origin, including port. Export JSON before switching environments.

## Demonstration

1. Review the sample or choose an example. Bare dimensions are feet. Check the extracted metres, budget, optional rooms and any conflicts. Zero home dimensions enable automatic sizing.
2. Compare up to six valid options. If none fit, review the stated constraints and change only requirements you can relax.
3. Open a studio. Edit opening or furniture dimensions. Try Exterior, Toggle roof, Visit room or Walk. Drag to look, use WASD to move, R to reset and Escape to exit. Select an exterior wall face, choose bands and apply. Paint either partition face independently. For brick, timber or stone, enter the incremental quote per m² in Costs. Leave missing quotes blank. Enter zero only when included. Check the impact before applying another finish. Gable premiums remain excluded. On touch screens drag the left third to walk and the right side to look. History lasts for the current studio visit.
4. Check Costs. Enter a comparable rate and supply optional low/high scenarios, contingency, quote details and device costs. A blank device price stays excluded and flagged. Specification labels alone do not change rates.
5. Save locally. Open a 3D view before Summary to include a snapshot. Print or save as PDF via your browser. Download JSON and import it from the home screen. Save edits before opening a different option.

## Evidence and boundaries

[Pricing and government references](cost/README.md) · [Regression dataset and study protocol](qa/README.md) · [Version 1 contract](docs/contract.md)

The parser uses rules. Ranking uses [local GloVe embeddings](docs/retrieval.md) after hard constraints, with automatic fallback to rules. Independent relevance judgments are pending. Check negation, accessibility and ventilation manually. Templates cover 1–4 BHK houses, villas and apartment units. No duplex, projecting balcony, free-form room resizing, sun simulation or independent floor visibility. Facing labels the front. Furniture and collision checks do not establish accessible clearance.

The default ₹22,000/m² and ₹180/m² net striped finish differential are examples. Room centre-line area approximates footprint. Get a local quote before relying on any estimate. Land, approvals, professional fees, exceptional foundations and unpriced additions are excluded.

The build checks a conservative 69-file cap and writes dependency notices to dist/THIRD-PARTY-NOTICES.txt. Distribute it with the build. Three.js including OrbitControls and Vite are MIT licensed. The scene uses procedural assets. No external editor code or architectural dataset is bundled.

## Restoring older homes

Version 1 now checks a 65 cm furniture approach on either side of each doorway. When this is the only issue, the library or JSON importer can offer a new copy with the listed furniture repositioned within its original room. Review the copy before saving. Cancelling leaves the original intact. Recovery tries a limited set of positions and declines if the complete layout cannot pass validation. These checks do not certify accessibility or door swing clearance.

See [independent review instructions](docs/study.md) for preparing blinded review files. Keep reviewer data outside the repository.

## Adjusting a recommendation

Add a preference such as “rear living room” or “gabled roof” to the brief. Compare shows where a feasible plan differs from that preference. The original recommendation order stays fixed during edits.

In Studio choose **Resize rooms**. Pick a partition on the drawing or from the list and enter a signed shift in whole centimetres. Review the room areas and priced total before applying. Connected wall sections can move together. The external footprint and furniture positions stay fixed. An edit may change the quantity of a quoted finish. Use **Inspect face in 3D** to check a wall, then Escape to return. Save a preferred option before replacing the set.

On save, the app rereads the local library. If another tab has already changed the same saved home, the app keeps both versions and labels the new one as a copy. Browsers with Web Locks serialize simultaneous writes. Other browsers can still race when writes occur at the exact same time. Export JSON for a separate backup.

## Assembly and furniture

Select **Build in 3D** to review the site, floor slab, walls, openings, furniture, grounds and roof. Use the arrows to step through the model or replay the sequence. Reduced-motion mode starts paused. The sequence illustrates the design and does not estimate construction time.

Open **Add furniture** in Studio to place a bed, sofa or kitchen counter in a room. Select an existing piece to remove it. Placement checks space and doorway approaches. In Costs, enable **Include placed furniture** to price each type by count. Use only the extra installed amount above your base quote. Enter zero for included items and leave unknown rates blank. Switching this option off excludes purchases. See [pricing notes](cost/README.md).

[Release audit and original vision gaps](docs/release-audit.md)

## Product improvements after the independent audit

Use the **Open a layout** selector or page through six results at a time. The first six represent different layout families when available. Request a utility room or try “40x60 ft 3BHK apartment with two attached bathrooms, utility near kitchen and a balcony within 40 lakh”. Covered balconies count at the full base rate. This version supports covered balconies only in single apartment units.

Try **Modern** on Front lounge or **Traditional** on Private foyer. In Studio, expand **Edit in words**. Try “Paint living room walls sage”, “Visit bedroom 1”, “Undo”, “Add a sofa in living” or “Show roof”. These are constrained single-step commands. The walkthrough adds arrow-key steering and Shift for slow movement. Assembly supports half, normal and double speed.

### Reference review

[House of Quad in Kottayam](https://www.archdaily.com/1029642/house-of-quad-thomas-parambil-architects) separates volumes around a central court. The traditional preset adds deep eaves, tile courses and a sheltered timber entrance. Its single roof envelope still lacks the courtyard and separated volumes. [Screen House](https://www.archdaily.com/1014812/screen-house-kiron-cheerla-architecture-design) integrates planting, solar protection and open sightlines. The modern preview uses projecting window screens, entrance planting and a paved setback. Its screens are fixed, with no simulated shading or airflow. The procedural planting, roof details and freestanding apartment preview remain schematic. No reference assets were imported.

The release audit describes the preceding candidate. See [retrieval evaluation](docs/retrieval.md) for the new MiniLM comparison and [contract notes](docs/contract.md) for compatibility.
