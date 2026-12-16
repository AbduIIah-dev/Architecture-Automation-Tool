# Cedar Studio | Engineering ki jaanch
15 December 2026 · Local production build · Chrome · Sirf synthetic projects

[Plan pehle](before-plan.png) · [Plan ab](after-plan.png) · [Compact option](compact-plan.png) · [Ek A3 sheet](level-1.pdf) · [Rules ka record](rule-audit.json) · [Gemini ke coordinates](model-trace.json)

## Khud azmaane ka tareeqa

Ubuntu terminal mein yeh command chalayein.

    npm --prefix /home/abdullah/Desktop/commercial-studio start

[Planner](http://127.0.0.1:8001/) kholein. Isi origin aur apne browser profile mein purane projects milte hain. Ctrl+C se server band hota hai. Khula tab memory mein plan dikha sakta hai. Backend ke baghair naya connection test nahi chalega.

1. Project menu mein New project kholein. Plot, Sides, Building, Floors aur Site par details dein. Site mein boundary dekhein aur confirm karein. Naye tajurbe ke liye asal project ki copy istemal karein.
2. AI ke liye **AI models → API key** mein key daalein. Provider aur exact destination dekh kar **Allow requests to this destination → Find models** karein. ID chunein, **Test connection** aur phir **Save & use** dabayein. Pehle se profile ho to **Change model** ya **Manage profiles → New connection**. Listed ka matlab sirf yeh hai ke account ne ID dikhayi. Tested pichhli kamyab structured request ko kehte hain.
3. Session default hai. **Remember in private server storage** ikhtiyari hai. **Manage profiles** se Rotate, Disconnect aur Remove karein. Key ko project, chat, URL ya shell command mein mat likhein. Purani private provider file ko badla nahi gaya.
4. Site par **What the AI receives** kholein. **Use local planner only** se remote design band rehta hai. Model ke saath generation mein fees lag sakti hain. Har floor ka preview aur findings dekhein, phir **Apply preview** karein. Shuru mein naya local project seedha Plan par khulta hai.
5. Plan par floor selector se 2D, 3D aur Walkthrough badlein. Furniture chunein aur Escape se inspector band karein. Layers mein drawing controls hain. Road ke dono endpoints aur width alag adjust hote hain. Ghair maloom width ko surveyed number nahi samjha jata.
6. **Engineering → Structure** par Whole building, phir ek floor aur alag Roof dekhein. Site mein tank ki mass, count aur floor darj karein. Structure mein usay chun kar plan par jagah dein. **Pillars** mein marker, **Trace to foundation** aur **Add pillar** azmayein. Undo ke baad pichhla model dekhein. **HVAC** mein Served zone se routes badalte hain.
7. **Review → Rules used** mein missing references aur failed dimensions dekhein. Finding se mutaliqa object par jayein. **Preview compact boundary** Site kholta hai. Confirmation aur Apply preview se pehle accepted floor waise hi rehta hai.
8. **View print sheets** mein floor, notes aur scale dekhein. **Print / save PDF** draft ke liye bhi hai. Save edition sirf snapshot hai. Har sheet par *Concept only · Engineering checks pending* hai.

## Kya badla

| Mobile aur desktop | Pehle | Ab |
|---|---|---|
| Plan, 1366 × 686 | [854 px drawing](before-plan.png) | [1366 px drawing](after-plan.png) |
| Engineering, 1366 × 676 | [Purana step](before-structure.png) | [997 px drawing aur aik panel](after-structure.png) |
| 390 px | [Pehle](before-phone.png) | [Ab](after-phone.png) |
| 320 px | [Pehle](before-narrow.png) | [Ab](after-narrow.png) |
| AI, 611 × 663 | [Pehle](before-models.png) | [Ab](after-models.png) |
| AI, 320 px | [Pehle](before-models-phone.png) | [Ab](after-models-phone.png) |

[Pillars, 1366 × 697](after-pillars.png) · [HVAC](after-hvac.png) · [Review](after-review.png) · [Print](after-print.png)

![Purana Plan](before-plan.png)
![Naya Plan](after-plan.png)
![Compact boundary ka Plan](compact-plan.png)

## Level 1 café ka hisaab

Asal saved project ZIP mein nahi tha. Screenshot ke teen nazar aane wale labels ka jama 434.08 m², ya 703 ka 61.7% hai. Un labels se tamam polygons ka area sabit nahi hota. Test copy mein 8 levels, har floor par 12 seats aur 41.73 m road rakhi. Width unknown hai. Metres mein irregular corners (4,2), (22.5,2), (46,1.5), (46.5,19), (4,18) hain. 42.5 × 17.5 sirf enclosing box hai. Screenshot mein 7 points thay. Hamari purani reproduction mein 9, nayi mein 8 aur compact mein 7 proposed lines hain. In se capacity maloom nahi hoti.

| Level 1, m² | Pehle | Ab | Compact, sirf confirmation par |
|---|---:|---:|---:|
| Plot | 703 | 703 | 703 |
| Floor outline | 703 | 703 | 432 |
| Enclosed rooms | 130.96 | 105.34 | 105.25 |
| Open activity zones | 0 | 124.23 | 123.49 |
| In zones ke bahar circulation | 66.95 | 3.81 | 14.44 |
| Walls | 18.83 | 21.23 | 17.79 |
| Core, void samet | 42.38 | 42.24 | 42.09 |
| Andar unassigned | 443.89 | 406.16 | 128.93 |
| Sab se bara unassigned hissa | 347.82 | 328.11 | 55.34 |
| Floor se bahar site | 0 | 0 | 271 |

Area ledger polygon intersections ko sirf ek dafa ginta hai. Har column mein unrounded pehli chhe andar ki categories mil kar floor outline banti hain. Sab se bara hissa unassigned mein shamil hai. Purane test ke chaar residual polygons 347.82, 22.17, 9.09 aur 63.94 m² thay. 32 m² stair void nikaal kar full slab 671 m² hai. Open zone ke andar chalne ka rasta usi zone ke area mein aata hai. Wash-up, preparation, stock, sorting, staff storage, washroom, counter aur mukhtalif seating ab alag pehchani ja sakti hain. 12 seats ke liye poora 703 m² floor phir bhi bara hai. Lift, accessible toilet clearance aur kitchen exhaust ka professional review baqi hai.

## Pakistan rules ka audit

Pehle generator mein 0 numerical code constraints thay. Sirf review mein LDA ki 4 definitions conditional thin. Scheme aur edition confirm hone par bedroom, living room, kitchen aur retail shop check hotay thay. Entered setback geometry par asar karta tha. SBCA, CDA, PEC aur energy references warning ya source links thay. Supplied inventory ki 6 entries mein se 0 approved rules thay.

Ab release **PK-2026-12-15.2** ka record har generated candidate aur edit ke baad banta hai. Applicable failure us option ki findings aur ranking mein jata hai. Source, clause, units, threshold, element, scope aur decision Review aur engineering export mein milte hain. PDF par count aur unresolved items milte hain. **Applied** ka matlab sirf woh comparison poora hua. Unconfirmed evidence mein **No verified rules applied** dikhta hai.

- [LDA 5.2.2, PDF p.34](https://lda.gop.pk/downloads/file/09-02-2026-amended-building-regulations-2019-with-amendment.pdf#page=34) ke liye bedroom, living aur retail shop 100 ft² aur 8 ft clear, kitchen 50 ft² aur 6 ft. Model 150 mm wall deduction lagata hai. Finished dimensions site par verify karne hain. Test mein 8 × 12.49 ft fail aur 8 × 12.51 ft pass hua.
- [SBCA register](https://www.sbca.gos.pk/By_Laws_Ordinance) aur [SBCA 2025/100, 11.1](https://www.sbca.gos.pk/pdf/R-AM-07-Aug-2025-02.pdf) se Karachi ke liye 7 August 2025 ka BCP 2021 aur Fire Safety 2016 reference mila. Ye har parcel ka faisla nahi hai. City, authority, land agency, scheme, date, applicable use, scope evidence aur exceptions chahiye. Current supersession aur original approval alag verify karein.
- [BCP 2021, Table 1607.1, PDF pp.284–287](https://www.pec.org.pk/wp-content/uploads/2025/01/BCP-2021.pdf#page=284) mein row 9 dining 100 psf, footnote (a) ke liye reduction nahi. Row 26 mein one/two-family sleeping 30 psf aur applicable other rooms 40 psf hain. Supported multifamily private bedroom ke liye 40 psf compare hota hai. Rental par family classification assume nahi hoti. Rate documented hona chahiye. Software imposed load ko khud se reduce nahi karta.
- [Same revision audit](rule-audit.json) mein test project ke paas scope evidence nahi tha. Pehle aur ab numerical comparisons 0 thay. Alag synthetic scope mein BCP-1607.1-9 ka 100 psf takreeban 4.788 kN/m² hai. 4.78 par dono candidates mein aath floors flagged thay. 4.79 ke edit par aath comparisons meet huay. In numbers ko apne project ki recommended load na samjhein.
- [BCP Chapter 16 aur aage](https://www.pec.org.pk/wp-content/uploads/2025/01/BCP-2021.pdf#page=287) ki 1605 combinations, 1609 wind, 1613 earthquake, 1704 inspection, 1803 soil, 1808 foundation, 1901 concrete aur 2201 steel ki full verification pending hai. [Fire 10.12.2](https://www.pec.org.pk/wp-content/uploads/2021/05/Building-Code-of-Pakistan-Fire-Safety-Provisions-2016.pdf#page=182) ke liye exit travel aur protection ki jaanch chahiye. [ECBC 2023, 8.6–8.7](https://neeca.gov.pk/SiteImage/Downloads/ecbc23%20%282%29.pdf#page=98) ka local scope, energy model, alternatives aur lifecycle evaluation abhi baqi hain.

Private store **~/.config/cedar-studio/rules/sources/** ka mode 0700 hai. Teen unique PDFs aur do inventory records read-only 0400 mein hain. Package verifier se file identity check hui. K15 2015 hai, 2025 label wala hash isi ka duplicate tha aur K90 partial tha. TABLES ka comparison akela FAR/coverage ka source nahi. SITE24 ka 3-2.6.1(d) permit ke baad site par display se mutaliq hai. PETITION court filing thi. Omitted files ki classification supplied inventory par mabni hai. Koi raw PDF app ke public assets ya hosted model mein nahi bheji gayi.


## Model ke inputs aur faislay

[Harbour Café test project](Harbour-Cafe.json) ko **Project menu → Import project copy** se kholein. Level 1 chunein. Yeh synthetic project hai. Iss file se kisi aur ka browser record ya profile restore nahi hota.

Generation ka silsila **setup.js → guided-brief.js → models.js aur providers.py (ikhtiyari) → layout-worker.js → generator.js → services.js → engineering.js, climate.js aur pakistan.js** hai. Editor ka commit naye results banata hai. Review, plan, 3D aur print accepted floor IDs par kaam karte hain. Saved sheet ki apni snapshot rehti hai.

| Input | Local istemal aur jaanch | Hosted design request |
|---|---|---|
| Unit, vertices, sides, north, road ends aur width, entrance | Metres mein geometry, frontage, access, 3D aur containment. Unknown width alag | Exact outline, axes, north, edge lengths/ends, known width, entrance |
| Setbacks, outline, ground aur upper levels | Entered envelope, user confirmation, containment, stairs aur floor coordination. Legal envelope pending | Entered setbacks, boundaries, 3.8 m model heights aur connections |
| Floor use, departments, household, tenancy, seats, staff, visitors, timing | Applicable fields se programme, ownership/access scenarios, rooms aur schedules. Occupancy se khud column count nahi nikalta | Supported numeric aur categorical facts. Free-text names aur messages local |
| Room counts, sizes, furnishings, privacy, openings, locks | Placement, furniture rotation, adjacency score, fit, door swing, passage, path aur preservation | IDs, furniture geometry, allowed corrections aur accepted positions. Arbitrary exclusions ko free text mein nahi bhejte |
| Authority, city, scheme, land agency, project date, exceptions, occupancy class, source | Local scope aur comparison. User confirmation ki independent tasdeeq baqi | Relevant rule IDs, supported clause metadata aur prior decisions. Address, agency text aur private documents local |
| Equipment, tank, roof, operating mass, count, footprint, HVAC plant | kg se kN, location, support proximity, footprint aur plant conflict. Tank litres akelay weight tay nahi karte | Numeric mass, count, level, dimensions, position, roof use |
| Slab, finishes, fixed services, imposed load, walls, roof, beams, factors, future floors | Actual areas, lengths, entered case aur unknown rows. Future storeys warning hain. Beam aur wall transfer ki guarantee nahi | Selected numerical rates, prior scope, support count, modelled floor loads aur future count |
| Soil, groundwater, report dates, boreholes, founding depth, structural system, wind, seismic, fire, land use, coverage, height, parking | Recorded evidence, missing data, layer validation aur technical notes. Mukammal survey, zoning, parking, hazard aur foundation design pending | Raw reports aur unstructured notes local |
| HVAC choice, weather, cooling/heating inputs, outside air, maintenance, equipment | Zone heat balance, routes, interference aur missing evidence. Weather aur glazing gains engineer se chahiye | System preference, previous zone IDs, issues aur sizing state. Weather documents local |
| Budget aur currency | Preference aur display. Material cost estimate baqi | Supported budget aur currency |
| Owner observations, surface soil, slope, obstructions, style, utilities, priorities, references | Saved notes, prompts ya site annotations. Certified terrain, basement, power, plumbing, drainage aur solar sizing calculate nahi hoti | Raw notes aur files local |
| Previous edits, validation errors, imported schedule, attachments | Stable IDs, revision check, undo, stale analysis, matched case aur schedule. Signature verify nahi hota | Keep-clear geometry, relevant locks aur selected issue IDs. Private attachment, credential aur full schedule local |

**Live aur simulated farq**. Gemini authenticated discovery mein 31 filtered IDs milin. **gemini-3.6-flash** ne synthetic test aur alag single-floor café request ka structured jawab diya. Public café ki local position (10, 4) thi. Do options mein model ne (5, 2.5) aur (12, 2.5) diye. Fit ke baad alag runs mein (5, 4) aur (12, 4) bane. [Redacted trace](model-trace.json) mein baqi IDs bhi hain. Us jawab ne furniture ko original rakha. Doosri option ki copy par mirrored seating offline test ki. OpenAI, Claude, Ollama aur Compatible ke protocols ke liye simulated responses use huay. Un accounts ki live connectivity verify nahi hui.

Model ki suggested windows, adjacency, door orientation, furniture, cores aur routes ko local geometry dobara check karti hai. Structural aur service reservations ab bhi preliminary hain. Custom use ki approved lookup mein sirf supported generic category jaati hai. Unavailable reference ko assumption samjhein. Bari request hard constraints ke saath fit na ho to purana design mehfooz rehta hai.

## Structure aur HVAC ke natayij

- **Structure → Compare shorter spans** lambi links ke liye aik aur proposal check karta hai. Is example mein [preview](after-spans.png) ne 8 se 12 proposed lines aur 25.44 se 10 m maximum span dikhaya. **Apply support option** se aik undoable revision banti hai. 380 mm square aur 10 m planning target editable assumptions hain. In se section ki capacity ya code limit tay nahi hoti.
- **Known load** mein sirf entered unfactored contributions hain. Missing floor, wall, density, roof, services aur equipment rows ko review karein. Member self-weight kg × 0.00980665 se kN hai. One-floor contributions aur cumulative load ko dobara jama nahi karte. Tributary area aur nearest support preliminary distribution hain. Wall transfer aur frame redistribution baqi hain.
- **Pillars** mein ○ proposed aur ✓ analysed ka scope alag hai. ! conflict, ? missing evidence aur ↺ outdated ko resolve karein. Trace mein missing segment ya roof link ki surat mein continuous demand establish nahi hoti. Footing design aur connection pending rehte hain. Engineer ke JSON import ke liye **Structure → Engineer schedule and review** kholein. Axial comparison ko full member verification na samjhein.
- Simple beam aur first-order plane frame ke benchmarks mein 6 m beam par 10 kN/m se dono reactions 30 kN aur peak 45 kN m hai. Synthetic case tests mein elastic buckling, supplied N–M branch interpolation aur eccentric full-contact bearing check kiye. Beam shear, deflection, drift, punching aur settlement ke external actions aur limits report par depend karte hain. Missing strengths, connections, lateral system, partial bearing aur nonlinear 3D response unresolved hain.
- **HVAC** sizing, ventilation, connectivity, maintenance aur clashes alag dikhata hai. Zone design point entered UA, outdoor air, infiltration, sensible aur latent gains se estimate hota hai. Solar aur glazing ka asar sourced inputs mein dena hota hai. Connected duct se required air rate ya capacity sabit nahi hoti. Manufacturer access, kitchen aur clinical separation, pressure control, fittings aur annual energy model baqi hain.

## Verification

Baseline par 58 JavaScript aur 13 Python tests pass huay. Naye build mein 67 JavaScript aur 16 Python tests pass huay. Production build ke Three.js chunk par size warning aayi. Browser runs mein Chrome desktop, narrow layouts, keyboard, touch, road grips, andar bahar chalna, furniture, doors, windows, history, v2 migration, reload, saved edition, café, home, rental, clinic, software aur training templates check huay. Engineering checks mein upper offset, missing roof link, tank relocation, missing loads, blocked swing, grille, outside air, duct disconnect, schedule mismatch aur stale review shamil hain.

Developer dobara chalane ke liye repo root mein npm test, python3 -m unittest discover -s checks -p 'test_*.py' aur npm run build istemal kar sakta hai. Local server chaltay huay browser suites checks/browser.mjs, checks/guided-browser.mjs, checks/model-browser.mjs, checks/templates.mjs aur checks/touch-road.mjs ko node se alag alag chalayein. Engineering ke liye node checks/engineering-browser.mjs checks/engineering-review/Harbour-Cafe.json /tmp/cedar-test.pdf aur rule audit ke liye node checks/engineering-audit.mjs chalayein.
