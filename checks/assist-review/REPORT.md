# Cedar Studio verification · 15 December 2026

Yeh report `/home/abdullah/Desktop/commercial-studio` ke branch `main` par `7c94f30` ke baad ke working tree ki hai. Tests ke liye alag Chrome contexts aur synthetic projects liye gaye. Koi client project, raw provider reply ya credential is folder mein shamil nahi hai.

## Asal maslay aur tabdeeliyan

- **Model picker** · `providers.py` mein `discover` aur `text_candidate` catalogue ki pagination, duplicate IDs, methods aur modalities dekhte hain. Purane naam ke filters aur chhote example se poora planner test nahi hota tha. Gemini yahan Python REST adapter se chalta hai. `src/model-check.js` ka `checkModel` ab writing, structured fields aur furnished two-floor Retail example ko production layout worker se check karta hai. Normal picker mein sirf verified results aate hain. `Find models` aur `Check more` har batch mein do candidates tak, har candidate par teen paid calls tak kar sakte hain. Check ka cache chaar minute ka hai. Manual ID bhi test ke baghair save nahi hoti.
- **Profile** · `src/models.js` mein `selectedModel`, `activate` aur `initModels` session aur remembered selection ko alag rakhte hain. Pehle saved credential ki selection session ke saath kho sakti thi aur status fail hone par Local dikh sakta tha. Ab unavailable reference par Reconnect milta hai. Screenshot se us waqt ki actual selection maloom nahi hoti.
- **Missing geometry** · Purana trace `545a81b85875` recover nahi hua. `src/models.js` mein `designRequest` floor number aur programme slot se ID banata hai. `0-12` mein pehla character digit zero hai. `providers.py` ka `validate_layout` option mein expected IDs reh jaane par error deta hai. In IDs ka talluq requested spatial zones se hai. Door, window aur furniture apne alag IDs aur parent links rakhte hain. Doosra reproducible risk `src/generator.js` ke `variant` aur `placeFloor` mein tha. Fallback ordering se room index badal sakta tha. Ab sorting se pehle original slot lagta hai.
- **Repair aur validation** · `providers.py` ka `recover_zones` aur `src/plan-contract.js` ka `recoverMissing` isi option ki computed placements use karte hain. Duplicate, unknown aur wrong-floor IDs reject hote hain. `src/models.js` ka `designProposal` correction ka mushtarka budget rakhta hai. `checkBuilt` placement, attachments, furniture, stairs, accessible routes aur area reconciliation check karta hai. `src/setup.js` ka `generate` fit fail hone par pichla plan aur draft bachata hai. `failed` mein affected floor, Retry, Edit brief aur explicit local choice milti hai. Local, AI aur repaired mixed source ki alag labels hain.
- **Response** · `generation_contracts.py` mein `gemini_text`, `decode` aur `fields_reply` ek candidate ke parts aur finish status dekhte hain. Partial output, wrong root aur block ko diagnosis milti hai. Optional access ki ghalat value se baqi valid answers zaya nahi hote.
- **Floor brief** · `src/guided-brief.js` mein `readMessage` pehle singular “35 member” miss karta tha aur “2 manager room” ko manager headcount samajh sakta tha. Ab 35 log, 1 meeting room aur 2 cabins alag hain. Managers manually 2 confirm karein to 33 baqi hain. `compileLevels` shared upper floor par naya staff assume nahi karta. `src/writing.js` mein `snapshotContext` aur `writingHelp` relevant words, current floor, lower floors, locks aur floor size istemal karte hain. Raw notes ki jagah limited vocabulary bhejne se uncommon custom wording miss ho sakti hai.
- **Fullscreen** · Pehle viewer ke liye toggle maujood nahi tha. `src/viewer.js` ka `initViewer` aur `src/world.js` existing canvas ko native fullscreen ya in-page maximized mode mein chalate hain. Orbit aur Walkthrough switch karne ke liye exit zaroori nahi hai.

## Live, synthetic aur local evidence

**Live Gemini** · Saved provider ki session copy par `gemini-3.1-flash-lite` ko exact ID se test kiya. Synthetic Software House, do confirmed 40 × 25 m floors aur Solar roof the. Reload ke baad completion, fields aur design ne isi model ka HTTP 200 diya. Design mein ek accepted response, finish STOP aur koi missing-ID repair nahi thi. Dono options mein 19 IDs aayin. Preview apply karke save, rendered room IDs aur reload compare kiya. Yeh run user ke saved default model ko change nahi karta. Puri paid catalogue test nahi ki gayi.

[Live evidence](live.json) · [Ground](live-0.png) · [Level 1](live-1.png)

| Live measure in m² | Ground | Level 1 |
|---|---:|---:|
| Confirmed area | 1000 | 1000 |
| Occupied zone union | 370.82 | 93.32 |
| Open zones within occupied | 300.38 | 80.46 |
| Circulation | 96.49 | 64.26 |
| Walls | 18.22 | 11.11 |
| Core including void | 44.12 | 42.38 |
| Void within core | 0 | 32 |
| Overlap | 0 | 0 |
| Unassigned | 470.35 | 788.93 |
| Largest connected unused part | 457.51 | 775.76 |

1 mm polygon coordinates aur 0.02 m² reconciliation tolerance hain. Furniture, open zones aur void ko dobara add na karein. Dono floors par confirmed boundary barqarar hai. Level 1 ka brief vague tha aur wohi team neeche kaam karti hai. Baaqi jagah ke liye nayi activities ya owner ka faisla darkaar hai. Khali area ko occupied count nahi kiya.

**Synthetic replay** · [ID sets aur areas](recovery.json) mein pehli divergence response ke zones mein aayi. Ground ko 0-0 se 0-13 tak 14 IDs chahiye theen. Test mein 0-0 se 0-11 tak 12 mile. Is fixture mein 0-12 standing project review aur 0-13 shared washroom tha. Dono solver se wapis mile. Mapped, validated, saved aur rendered room IDs `f0-r0` se `f0-r13` tak hain. Level 1 ke 1-0 se 1-4 tamam 5 aaye aur `f1-r0` se `f1-r4` tak save aur render hue. Seed hata kar purana error reproduce hua. Ye room names historical trace ke liye confirm nahi hain.

Same scale par purani field interpretation ki reconstruction aur corrected fixture ka muqabla neeche hai. Yeh screenshots purane client project ke nahi hain.

| Floor | Reconstructed fields | Corrected fields |
|---|---|---|
| Ground | [7 zones, 2 desks, 718.79 m² unused](before-0.png) | [14 zones, 35 desks, 449.36 m² unused](after-0.png) |
| Level 1 | [8 zones, 12 desks, 690.86 m² unused](before-1.png) | [5 zones, 0 extra desks, 801.87 m² unused](after-1.png) |

**Local aur mocked** · [Writing](writing.png) mein Escape, Tab, Ctrl+Z, touch aur direct fill check hue. [Upper floor](upstairs.png) par local continuation accept karne se [local plan](plan.png) mein 14 aur 7 zones bane. Live run mein upstairs ka extra text accept nahi kiya tha. Delayed mocked replies reverse order mein, Ground aur department badal kar, manual edit aur doosra saved project khol kar check kiye. OpenAI aur Ollama UI, adapter errors aur discovery ke negative cases synthetic the. Gemini ke ilawa kisi provider ka live result claim nahi hai.

**Viewer** · [Orbit](orbit.png) aur [native fullscreen](native.png) Chrome mein teen cycles mein chale. Walkthrough mein movement input, mode change, button aur browser API exit, single canvas aur focus check hue. [Forced denial](fallback.png) mein Escape se exit hua. 390 × 830 aur 830 × 390 simulated viewports the. Physical phone, native browser Escape aur har GPU par verification baqi hai.

## Plan → Studies

| Tool | Kya check hua | Had |
|---|---|---|
| [AI Design Review](review.png) | Door swing mein chair par finding aayi aur chair move ke baad recheck clear hua. | AI explanation ka live test baqi hai. Daylight evidence kam ho to unassessed aata hai. |
| [Selective edit](edit.png) | Clear region mein meeting room, naya door, 24 desks barqarar, Apply aur Undo chale. | Chhota region reject hua. Is version mein meeting room addition hai. Shared walls ko move karne ke liye wider scope chahiye. Model ki intent parsing ka live test baqi hai. |
| [Simulate a Day](day.png) | Closed office ke upar Harbour Café ki test copy mein 21:00 access blocked hua. Separate street door aur connected route se khula. | Ek group ki conceptual queue hai. Evacuation ya crowd capacity ka saboot nahi hai. |
| [Privacy / Guest View](privacy.png) | Unit test mein door aur window se ray aur usi viewpoint par screen compare ki. | 1.6 m sample rays hain. Neighbour ke liye surveyed eye point chahiye. Screen hypothetical hai. |
| [Sunlight & temperature](sun.png) | Karachi morning, afternoon, night aur rotated north check hue. README ke synthetic thermal inputs se 27 °C aya. | Unknown neighbour heights exclude hoti hain. Weather aur heat inputs ke baghair temperature unknown hai. Active cooling aur heat storage model nahi hue. |
| [Future expansion](future.png) | 20 aur 50 desks ki copies save aur reopen hoeen. 22 × 16 m test mein unmet needs report hoeen. | Guided software office mein har shakhs ka ek desk assume hota hai. |
| [PKR budget](budget.png) | Dated synthetic rates par quantity edit aur undo ke saath subtotal badla aur restore hua. | Market quote nahi hai. Missing rates par partial result milta hai. |
| [Architecture portfolio](portfolio.pdf) | Do A3 pages, do real scene captures aur same-scale plans dekhe. [WebM](walk.webm) Chrome mein end tak chala. 960 × 540, 6 seconds, 72 unique frames. | Sample PDF mein saved baseline aur current layout aik jaise hain. Different scenario comparison alag test hua. WebCodecs ki zaroorat hai. |

Studies ka source `src/studies.js`, `src/study-checks.js`, `src/study-environment.js`, `src/study-options.js` aur `src/portfolio.js` mein hai. Yeh tools conceptual hain. Structural safety, legal compliance aur approval professional review ke baghair unverified hain.

## Dobara test ka tareeqa

Ubuntu ke kisi terminal se foreground startup ki yeh command chali.

    npm --prefix /home/abdullah/Desktop/commercial-studio start

[Planner](http://127.0.0.1:8001/) aur backend status ne HTTP 200 return kiya. Chrome mein saare 8 steps load hue. Doosra start exit 1 aur “port already in use” ke saath ruka. Pehle terminal mein Ctrl+C se npm aur Python dono band hue. HTTP request ke liye koi listener nahi raha. User service disabled aur inactive thi. Verification ke baad server band hai.

**API key** ke liye pehle AI models kholein. Saved profile ho to Manage profiles → New connection → API key par jayein. Naye setup mein API key field seedhi nazar aati hai. Destination verify karke Allow requests → Find models → model select → Test connection karein. Zaroorat par Check more ya Advanced mein exact ID use karein. Remember in private server storage se is browser origin ki selected profile naye tab mein bhi milti hai. Phir Save & use karein. API calls par provider charges lag sakte hain.

Repo ke andar yeh checks chale. Production build pass hua. Vite ka 707.76 kB ka 3D bundle warning baqi hai. JavaScript ke 84/84 aur Python ke 26/26 tests pass hue. Koi unit test skip nahi hua.

    cd /home/abdullah/Desktop/commercial-studio
    npm run build
    npm test
    python3 -m unittest discover -s checks
    git diff --check

Browser suites ko manual server ke saath doosre terminal mein chalayein. In checks mein disposable Chrome contexts istemal hote hain. Media export software rendering par kai minute le sakta hai.

    cd /home/abdullah/Desktop/commercial-studio
    CEDAR_BROWSER_OFFLINE=1 npm run test:browser
    node checks/model-browser.mjs
    node checks/generation-browser.mjs
    node checks/guided-browser.mjs
    node checks/writing-races.mjs
    node checks/assist-browser.mjs
    node checks/room-recovery.mjs
    node checks/study-browser.mjs
    node checks/study-browser.mjs --media --quick
    node checks/playback.mjs

Browser tests alag increments mein chale. In mein irregular L plot, clinic, house, rental, software office, doors, Site confirmation, saved library migration, heavy items, engineering reports, undo, browser reload aur printing shamil hain. Full viewer run ke baad local writing aur generation dobara test karne ke liye `node checks/assist-browser.mjs --plan-only` bhi chalaya. Pehle video recorder ka output sirf do frames tha. Final WebM ki independent checking mein ffprobe aur Chrome ko 72 frames mile. ffmpeg se sab 72 frames ke hashes alag nikle. PDF ke dono pages A3 the.

Local validation ke baad rental test ne ek asal conflict dikhaya. `src/public-route.js` ka `proposeTenantEntry` landing tak raasta check karta tha magar door ki poori swing stair se takra rahi thi. Ab dono hinge positions ke liye `checkDoors` chalta hai. `src/generator.js` mein nayi automatic windows se pehle independent entry ko jagah milti hai. Rental browser test mein alag entry aur clear swing verify hui. 8 × 7 m clinic par 80 waiting seats fit nahi hui. Draft mein 80 seats raheen aur library bilkul nahi badli.

**Live test dobara chalana optional hai.** Yeh sirf aik authorized, saved Gemini profile ke saath chalta hai. Synthetic data par real API calls karta hai aur provider ki fees lag sakti hai.

    node checks/assist-live.mjs --live --lite --journey
