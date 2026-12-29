# ANGAN AI

Concept residential design studio. See docs/contract.md on foundation/architecture for development interfaces.

## Local demo
Use Node 24. Run `npm ci`, `npm test`, `npm run dev`. Open the printed URL in a WebGL 2 browser. Run `npm run build` for static output. First installation needs npm access. No API account, model, server database or GPU inference is required.

Edit the sample, press Read requirements, check every field, then Compare designs. Bare plot measurements use feet. Review dimensions use metres. Enter 0 for automatic footprint sizing. Select a proposal and try Exterior, roof visibility, click a wall, choose a finish and paint. Walk uses WASD and drag, R resets and Escape returns to orbit. Save replaces the single local browser slot. Export creates a JSON snapshot. Rebuilding designs discards unsaved edits.

## Evaluation boundaries
Three parameterized single-storey arrangements, not unrestricted synthesis. No duplex or balcony. Facing labels the front and does not simulate sun. Confirm all extracted values, especially conflicts and negation. Ranking uses offline rules unless an external evaluator supplies a similarity map. No weights included. Accessibility, ventilation, structural safety, code compliance and site feasibility remain unverified. Opening and furniture edits check basic geometry, not full maneuvering clearances.

The demonstration estimate uses summed centreline room area times an editable INR/m² rate plus ₹180/m² of selected gross striped faces. No opening deductions. Both rates are illustrative, not CPWD quotations. No taxes, site costs, permissions, land or independent calibration. B3 owns replacement estimates.
 
## Integration
Use the studio snapshot as a unit. It includes the three specialist modules, framing adjustments and conservative preference labels. B1 owns integration. No need to apply specialist branches a second time. Read docs/contract.md before changes.

13 functional files including .gitignore conservatively. Excludes README, contract and dependency lock. Keep the live Notion ledger current. Three.js and OrbitControls are MIT licensed by the three.js authors. Vite is MIT licensed. Preserve package notices in redistribution. Procedural geometry only. No copied editor, external assets or datasets.
