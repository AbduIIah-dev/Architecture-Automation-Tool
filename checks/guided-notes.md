# Cedar guided planner implementation notes

## Reproducing the checks

Run in the existing commercial-studio directory with Node, the installed dependencies, Python 3 and Chrome. Test profiles and designs are disposable. Browser tests expect the foreground server on 127.0.0.1 port 8001.

```sh
npm run build
npm test
python3 -m unittest discover -s checks -p 'test_*.py'
npm start
```

Use a second terminal for browser checks. Stop the first terminal with Ctrl+C.

```sh
CEDAR_BROWSER_OFFLINE=1 npm run test:browser
node checks/guided-browser.mjs
node checks/touch-road.mjs
node checks/templates.mjs
node checks/model-browser.mjs
```

The reference HTML and acceptance data are separate from application defaults. The fixtures in cedar-acceptance.json are synthetic. No prototype test counts are included. The old menu-specific research scripts in checks are historical and may depend on the former form.

## Model and recovery

The canonical project remains v3. The polygon and all road anchors, room geometry and furnishings use metres. Opening distances are measured from the start of the host wall. A draft stores the guided step, current floor, selected department and editable brief. The accepted project and sheet snapshots remain separate. A type change sets aside the preceding draft for undo. Fields retain source, revision, project, floor and department. Existing v2 input and legacy template storage are read without rewriting the source. The road migration adds roadVersion 2 to the in-memory copy. Original centred records convert once. The rollback test reopens the original stored string.

The foreground Python backend serves dist and model requests. The five adapters support manual model IDs, attempted discovery and synthetic JSON checks. Compatible model capabilities vary. Claude uses Messages, Gemini uses generateContent, Ollama uses local chat and the OpenAI family uses Chat Completions. Custom destinations must be in the private endpoint allowlist. The server rejects redirects. Session credentials live in server memory until expiry, removal or shutdown. Expiry is enforced on access after eight idle hours. Persistent profiles are private server files with 0600 permissions in a 0700 directory. They rely on operating system account isolation and are not encrypted by Cedar. Disconnect switches to local planning. Remove revokes the profile. Removing a profile leaves provider.env untouched.

Only an explicit remote action sends data. Design input includes local polygon coordinates. Owners should inspect the Site disclosure before choosing a remote model. Browser cancellation aborts the request and invalidates its revision. A provider may already have processed a submitted request. On input budget overflow Cedar tries per-floor detail with common hard constraints and a final coordination request. If the fixed constraints or final pass exceed the configured budget, generation reports a blocker and retains the accepted design. Invalid proposals get at most one repair attempt per pass. Model geometry is a placement preference subject to the local fit and route solver. The trace distinguishes requested and selected strategies and records actual positions.

## Calculation scope

* Gravity inputs are entered in kN/m² on the measured slab or roof, kN/m on solid wall runs, or full mass in kg multiplied by quantity and 0.00980665 kN/kg. A blank rate is unknown. Family and furniture mass are not added to imposed loads. A future floor is a reanalysis trigger. Wall loads are included in the known subtotal and excluded from the area and point allocation balance. Each local contribution is counted once. Vertical sums stop at offsets.
* Columns are geometric reservations with preliminary sections. Existing and imported positions are retained as separate records. Candidate wall points use common geometry, clearances and a spacing preference. Where operating masses are known, reductions in weighted support distance influence the search. Slab Voronoi areas and the nearest support to a point load are preliminary screening methods. A load path through beams, slab, frame, footings and soil remains unresolved.
* Cedar simple beam 1.0 solves one pin and roller span at a time. Downward UDL and point loads are positive. Right reaction is the moment about the left end divided by span. The largest positive moment is sought at discontinuities and zero-shear stations. Midspan displacement uses constant EI in kN m² when supplied. Benchmarks use 1e-7 absolute tolerance. For a 6 m beam at 10 kN/m with EI 30000, the independent reference values are 30 kN each, 45 kN m and 0.005625 m. A central 12 kN load on a 4 m beam with EI 20000 gives 12 kN m and 0.0008 m. The checks do not size any member or validate a building frame.
* Cedar plane frame 1.0 uses the [TU Delft Euler–Bernoulli constant EI element](https://teachbooks.tudelft.nl/computational-modelling/structural_linear/euler_bernouilli.html) with additional axial stiffness EA, rigid joints, a local-to-global rotation and a reduced Cholesky solve. Enter section stiffness from an engineering source, fixed or pinned bases, a downward uniformly distributed beam load and the signed lateral force at the chosen column at each storey top. A selected row must have continuous supports and connected beams. An unstable stiffness matrix, missing members or residual above 1e-5 blocks results. Reactions, end actions and interstorey drift apply only to this first-order elastic plane and named case, with the 3.8 m model height. Never add them to gravity ledger subtotals. A 4 m cantilever with a 12 kN lateral tip force at EI 20000 has 0.0128 m lateral displacement and 48 kN m base moment. The two-storey test with 6 m bays, 10 kN/m per beam and lateral actions 3 and 5 kN has 120 kN vertical and −8 kN horizontal base reactions. No out-of-plane, code combination, foundation or strength conclusions are supported.
* Zone balance uses entered UA and shaded gains with air mass at 1.2 kg/m³, sensible heat capacity 1006 J/(kg K) and latent enthalpy 2501000 J/kg. Outside air and infiltration are in L/s. Heating excludes recovery and internal credits. Cooling separates sensible and latent gains. Window bearings and schedules are coordination inputs. This single steady-state point cannot predict annual usage, choose equipment or prove ventilation. Natural mode displays a mechanical backup. Refrigerant runs end at exterior reservations. Condensate branches end at riser reservations. Verify slope, drainage disposal, actual equipment loads, intake separation, joints, control zones, hospital pressure and food-service exhaust.
* Imported schedules and attached reviews never grant approval. Changes create revision history. The affected contributions and outstanding checks remain visible. The current implementation conservatively invalidates full reviews. Identity, signature, measured evidence and approvals require professional verification.

## Rule evidence register

Version PK-2026-12-14.1 records candidate sources and unresolved applicability. A selected authority, project date, land agency, scheme and confirmation narrow the scope. Local rule evidence is retained on the device. No structural design coefficient is automatically adopted from a document name, OCR output or an AI reply.

* [PEC Building Code of Pakistan 2021](https://www.pec.org.pk/wp-content/uploads/2025/01/BCP-2021.pdf#page=285) · SHA-256 `369a2510c52493324b9733b521dedf2a50ecf87be897375cca594018c79fce35`. Check §§1604–1607, table 1607.1 row 26 and footnotes on PDF pages 285–287. One/two-family sleeping and other areas have distinct entries. Multifamily private and public classifications differ. Footnote a limits reduction. Concentrated cases, reductions and combinations require project review. Other outstanding checks include wind §1609, seismic §1613, inspection §1704, geotechnical investigation §1803, foundations §1808 and material provisions §§1901 and 2201.
* [SBCA 2025/100](https://www.sbca.gos.pk/pdf/R-AM-07-Aug-2025-02.pdf) · SHA-256 `53242dfe0cfc67046484288511b7f058344efcfade1c2675417c0519a81dcf72`. Karachi regulation 11.1, page 1, 7 August 2025. Confirm BCP and fire provisions, [subsequent amendments](https://sbca.gos.pk/By_Laws_Ordinance), authority and individual scheme. No assumed nationwide applicability. The previous Lahore room pilot remains separately gated.
* [NEECA ECBC 2023](https://www.neeca.gov.pk/SiteImage/Downloads/ecbc23%20%282%29.pdf) · source download unavailable during review. Scope §1.2.3 and HVAC §§8.6–8.7 are pending authoritative verification and local adoption. No numerical check is enabled from this reference.

Private evidence inspected locally was deduplicated by content. Only fingerprints and disposition are recorded. The old consolidation and renamed copy had the same hash. The comparison material, permit change, extract and petition are excluded from executable limits. Effective interval, supersession, local scheme and technical applicability are unconfirmed.

| SHA-256 | Disposition |
| --- | --- |
| 47575eb937ba2f23296017ee58067275d4b27ca0fed8125696fc8cdc55cebdd0 | Duplicate consolidation |
| fc50d5ebe404564de7cc5b8478c6f1fe33d41f2e8abdbddaa889e6771966d10b | Historical comparison |
| 38dd8d358f25ec061ea2e967d40f3e73e088f586d9721689f01eb3b3fb0ef1b8 | Permit material |
| 7ed7ed5f239a3b572f366c4dd3ab70b75351900b327e741189aa1b50b89867c4 | Incomplete extract |
| 224e66dd0e86b0532e7aa626ecad98ffb944fce03354565043a08c91f1f217cb | Petition |


## Reproduced design evidence

* In the reference centred resize, shortening a 60 ft road to 35 ft changed both ends to 12.5 and 47.5 ft. With the start pin, the planner retains [0, 35]. Moving the start produces [5, 35] and setting a 20 ft length with End pinned produces [15, 35]. Width remains independent.
* In the synthetic 60 by 42 ft home, three manually locked bedrooms, two bathrooms, a pantry and the separate rental use survived regeneration. The roof tank had no entered mass. A separate run moved the tank, recorded a changed support path and checked review invalidation.
* The 1,105 m² OPD fixture preserves both storeys. The arrival alternative left 593.30 m² unassigned on Ground with a 504.11 m² largest contiguous pocket. The spine alternative left 538.02 m² with a 349.00 m² pocket. On the upper floor the alternatives still left 884.84 and 866.74 m² unassigned. Neither alternative resolves the large mismatch. Keep the boundary or deliberately compare a smaller footprint in Site.
* In the redacted synthetic proposal test, zone 0-0 moved from (11, 0) to (20, 14) m after the placement preference was applied. The browser test intercepts fields and design replies. Local model discovery returned an empty list. No live model response or authentication has been demonstrated.
