# Cedar Studio

Cedar Studio mein plot draw karein, har side ka context dein aur building brief se furnished floors banayein. Editor, walkthrough aur blueprint isi project ki geometry istemal karte hain.

## Local preview

Ubuntu terminal mein planner, templates aur Python API ek saath shuru karein.

    npm --prefix /home/abdullah/Desktop/commercial-studio start

[Planner](http://127.0.0.1:8001/), [Software House](http://127.0.0.1:8001/demo.html?template=software) aur [Training Centre](http://127.0.0.1:8001/demo.html?template=training) isi server par khulte hain. Terminal khula rakhein. Ctrl+C server band karta hai. Login par Cedar khud shuru nahin hota.

Nayi checkout par pehle `npm ci` chalayein. Build ghayab ho to startup usay banata hai. Source edit karne ke baad `npm run build` chalayein aur page refresh karein. Backend band karne par pehle se khula tab apna plan dikha sakta hai. **AI models → Test connection** par band server ke liye **Backend offline** aata hai. Terminal se server check karne ke liye `curl --noproxy '*' -I http://127.0.0.1:8001/` chalayein.

Har floor ka type, manual values, suggestions aur counts project ke saath save hote hain. Purane briefs bhi khul sakte hain. AI ke baghair local rules aur manual corrections chalti hain. Python backend startup par optional private provider file parhta hai.

Project ke naam par click karke **New project** chunein. Step 1 par khaali canvas khulega. Adhoora kaam wapas kholne ke liye isi menu mein **Resume draft** chunein. Setup khula ho to **Library** se yeh menu khulta hai. Page refresh karne par khula hua draft wapas aata hai.

Reception ka upholstered sofa aur furniture ki lakri ke PBR maps project mein bundle hain. Baqi furniture, displays aur fallback geometry Three.js mein metres ke hisaab se banti hai. [Asset credits aur licences](public/ASSET-LICENSES.md)

Saved projects browser profile, hostname aur port ke saath store hote hain. Hospital 1 ki review copy [project file](<checks/revision/Hospital 1.json>) se Project Library mein import ki ja sakti hai.

## Teen-floor clinic

1. New project mein metre chunein. Misali corners (0,0), (32,0), (32,16), (21,16), (21,26), (0,26) rakhein. Pehla corner dobara tap karein. Exact coordinates side panel se badal sakte hain.
2. Pehli side ko Road, doosri ko Lane mark karein. Pehli side ko entrance rakhein.
3. Building par Other aur 3 floors chunein. Floors par Ground ke liye Clinic mein Waiting seats 18, Level 1 ke liye OPD mein Consultation room target 3, phir Level 2 ke liye Training Centre mein Students 12 aur Offices 1 dein. Site par maloom setback dein, boundaries confirm karein aur Generate 2D plan dabayein.
4. Level 1 par door aur exterior window unki wall par drag karein. Ground par sofa select karke Rotate 90° karein. Undo, redo aur reload se tabdeeli check karein.
5. Walkthrough mein floor aur room chun kar Jump to room dabayein. W/S se chalein aur A/D se side par jayein. Mobile par arrow buttons istemal karein.
6. Layers chunein, **Review → View print sheets** kholein, floor chunein aur **Print / save PDF** dabayein. **Save edition** se copy rakh sakte hain. Edit karne par pichhli edition dobara kholi ja sakti hai.

## Verification aur hudood

Model aur persistence tests ke liye npm test chalayein. Local preview chal raha ho aur Google Chrome installed ho to npm run test:browser desktop aur emulated mobile checks chalata hai. CEDAR_URL se preview ka address aur CEDAR_OUTPUT se PDF aur screenshot folder badal sakte hain.

Planner 1–8 floors, 120 m tak ki plot extent, entered setbacks aur rectangular rooms istemal karta hai. Fit report is generator ki placement ka nateeja hai. Columns, riser, supply routes aur equipment space concept proposals hain. Machine mass floor-wise record hota hai. Structural sizing, foundation, HVAC capacity, return duct design, fire compliance aur construction approval ke liye engineering review darkar hai.

## Floor boundary, provider aur review

Naya project banate waqt har floor ka brief dein. **Design boundary** mein site, buildable envelope aur proposed floor ka area dekhein. Existing floor ke liye drawn polygon chunein. **I confirm these floor boundaries** ke baad hi generation hoti hai. Compact footprint alag choice hai. Inspector mein floor ka hisaab, surplus aur dono workplace concepts ka measured comparison milta hai. Saved projects apne browser origin par milte hain. Import project copy se version 3 JSON khulta hai.


## Guided planner

**Plot → Sides → Building → Floors → Site → Plan → Engineering → Review**. Plan mein 2D, 3D aur Walkthrough ke liye ek hi floor selector hai. Project menu se saved project ya template kholein. Layers se tools khulte hain aur Escape se inspector band hota hai. Other aur Mixed Use mein har floor ka use chunein. Manual correction sirf Reset ke baad badalti hai.

Road par Start aur End alag move hote hain. Length se sirf doosra sira badalta hai. Centre dono siron ko barabar adjust karta hai. Width ka grip alag hai. Plot par Reverse plot direction aur Split side at midpoint bhi maujood hain.

Heavy items ko Site mein add karein. **Engineering → Structure → Engineer view** mein Whole building, koi ek floor ya Roof chunein. Item select karke overlay par tap karein. **Pillars** mein marker aur **Trace to foundation** kholein. **HVAC** mein Served zone badlein. Entered load aur hawa ka route apni jagah hain. Capacity, soil aur exit strategy ki jaanch alag hai. **Review → Rules used** par har comparison aur pending evidence dekhein. **Preview compact boundary** ka asar tab hota hai jab aap Site mein nayi boundary confirm karke preview accept karein.

[Before/after screenshots, café measurements, Pakistan rules aur verification](checks/engineering-review/README.md)

### Generation aur report

**Building** mein type, floors ki tadaad, city aur authority chunein. **Rules ki tasdeeq** mein sirf woh details dein jo aap ne verify ki hain. Next se **Floors** mein Ground ka form khulta hai. First floor ke tab par **Floor type** badal kar Training Centre chun sakte hain. Ek hi floor mein do uses ke liye **+ Add use** hai. **Custom items → + Add item** se room, chairs ya equipment ki tadaad dein.

**Total people** ke saath dropdown mein kisi ek floor ya **Poori building** ko chunein. Poori building mein 250 likh kar Ground ke liye 180 dein to First floor par 70 bachenge. Software House mein employees aur Training Centre mein students ginay jate hain. Managers aur leads employees mein shamil hain. Visitors aur instructors ke alag fields hain. **Use Auto** manual count ko automatic taqseem ke liye kholta hai. **Redistribute** nayi shifts, use aur area ke mutabiq khulay counts dobara baantta hai. Kisi ek floor ka scope chunne par har floor ki tadaad alag se edit hogi. Automatic taqseem planning ka andaza hai. Is se occupancy approval ya plan fit hone ki guarantee nahi milti.

**Suggest** se ek field ki value aur wajah foran lagti hai. **Undo** se woh suggestion wapas lein. Apni value type karne par woh manual rahegi. **Reset** ke baad phir Suggest kar sakte hain. Har on-site employee ke liye ek desk aur task chair ka andaza hai. Shifts ya batches barabar maan kar peak nikalta hai. Asal peak mukhtalif ho to khud darj karein. Dono floors par ek hi Software House ke building total mein reception aur meeting rooms aam tor par Ground par share hote hain. Upar bhi chahiye hon to unke fields bharein.

Verified model ke saath **Suggest** ki request mein relevant floor data, plot, access aur Pakistan rules shamil hote hain. Provider ki fees lag sakti hain. Model na ho to Cedar local estimates deta hai. Provider request fail ho to **Use local suggestion** alag se chunein. **Site** par **What the AI receives** mein 2D request, floor boundaries aur area dekhein. **Use local planner only** se local mode chunein. Boundaries confirm kar ke **Generate 2D plan** dabayein. Purane project mein **Apply preview** tak saved plan barkarar rehta hai.

[Mixed-use example](checks/floor-form-review/mixed.png) · [Gemini estimate](checks/floor-form-review/live.png) · [2D test plan](checks/floor-form-review/plan.png) · [Purani Meridian example file](checks/whole-building-review/Meridian.json)

**Training Centre** ke floor par classroom bara ho aur classes ki tadaad na di ho to Cedar pehle students ko groups mein baant kar jagah aur raasta check karta hai. Agla floor khaali ho to yeh aarzi check hai. Naye draft mein verified model chuna hua ho to Cedar seating ki doosri tarteeb bhi khud pooch sakta hai. **Cancel** se rok dein, **Fix by AI** se dobara check karein aur **Undo** se pichli tarteeb wapas lein. AI sirf check ki hui tarteeb chun sakta hai. Is ke liye ek provider request aur temporary 503 par ek retry ho sakti hai. Provider ki fees lag sakti hain. [40 students ka test aur screenshots](checks/planning-review/REPORT.md#bootcamp)

**Review** mein measured khaali jagah, andar ki coverage ka andaza aur sab se bara khaali hissa dekhein. **Reserve largest pocket for later** sirf usi shape ke liye hai. **Site** par chhota layout alag se confirm kar sakte hain. **Simple report** aur **Engineer view** aik hi revision ke load register aur air routes dikhate hain.

[Harbour Café comparison aur Gemini test](checks/generation-review/README.md)

## AI models aur API key

1. Upar **AI models** kholein. Pehle se profile ho to **Change model** ya **Manage profiles → New connection** chunein.
2. Masked **API key** field mein key paste karein. Provider suggestion aur destination ko check karein. Ghalat ho to **Change** dabayein. Ollama ke liye installed local model chahiye.
3. **Allow requests to this destination → Find models** dabayein. Key backend par pahunchne ke baad masked dots aur **Key loaded for this session** dikhta hai. Dobara paste karne ki zaroorat nahi. Key badalne ke liye **Replace** chunein.

   **Writing**, **Form** aur **2D plan** ki progress aur guzra hua waqt dekhein. Window khuli rakhein. Teenon checks ke baad pehla verified model khud select ho jayega. **Planner ready** aane par **Save & use** seedha dabayein. Manual ID ya expired result ke liye **Test connection** use karein. Chaar minute tak usi profile, model aur settings par kaamyaab test reuse ho sakta hai.

   Ek search mein do candidates aur chhay tak verification calls ho sakti hain. Pehla model pass hote hi search rukti hai. Ek test mein teen calls hoti hain. Agar form ya plan check par temporary 503 aaye to Cedar usi check ko thori der baad ek baar dobara chala sakta hai. Provider ki fees lag sakti hain.

   Agar ek model par rate limit aaye to Cedar agla candidate check karta hai. **Check more** baqi candidates ko aazmata hai. **Retry checks** tab use karein jab provider ka diya hua wait time guzar gaya ho. Agar catalogue hi rate limited ho to waqt milne par **Find models** dobara chalayein. **Advanced → Manual model ID** se exact ID bhi test kar sakte hain.
4. Session default hai. Is mode mein browser session ya server band hone par reconnect karna par sakta hai. Remember ke saath isi origin ke naye tabs mein bhi selected model rahega. **Remember in private server storage** sirf is device par key rakhne ke liye chunein. **Manage profiles** mein **Rotate**, **Disconnect** aur **Remove** milte hain.
5. Site par **What the AI receives** mein geometry, programme aur engineering context dekhein. **Use local planner only** se design ki remote calls band rehti hain. Model ke saath bari request mein multiple calls aur provider fees ho sakti hain. **Apply preview** se pehle floor aur option dekhein.

Ubuntu par optional purani private configuration `/home/abdullah/.config/cedar-studio/provider.env` mein rehti hai. Backend matching OpenAI endpoint ke liye `OPENAI_API_KEY` parhta hai. File edit karne par foreground server dobara chalayein. Custom Compatible endpoint ko isi file mein `CEDAR_TRUSTED_ENDPOINTS` ki comma-separated HTTPS list mein pehle allow karein. Endpoint mein key ya query na likhein. Key ko repository, screenshot, prompt ya terminal command mein na rakhein.

[Implementation and verification notes](checks/guided-notes.md)


## Plan par Studies

**Plan → Studies** mein active floor ke tools khulte hain. Orbit aur Walkthrough mein **Fullscreen** chunein. Agar browser fullscreen ki ijazat na de to **Exit maximized view** se normal view mein wapas aayein.

- **AI Design Review** mein Recheck design, Show on Plan aur Suggest Fix dekhein. Chair ke liye clear position milne par hi move apply hoti hai. Explain with AI selected profile ko category aur measurements bhejta hai.
- **Selective edit** mein open room chunein ya chhote plan par rectangle draw karein. “Yahan meeting room add karo, meri 24 seats kam na hon” likhein. Preview dekhein, phir Apply ya Cancel chunein. Shared wall ya locked furnishing ko badalne ke bajaye clear region chunein.
- **Simulate a Day** mein waqt, log, destination aur door schedule chunein. Public route ke liye Site se upper floor ki separate entry pehle confirm karein. Is conceptual flow se evacuation capacity tay nahi hoti.
- **Privacy / Guest View** 1.6 m par open doors aur glazing ke saath sample rays check karta hai. Screen ki misaal geometry ko change nahi karti.
- **Sunlight & temperature** mein latitude, longitude, local date, hour, UTC offset aur north dein. Karachi example sirf location aur time bharta hai. [NOAA solar equations](https://gml.noaa.gov/grad/solcalc/solareqns.PDF) se direction ka andaza lagta hai. Roof par 12 × 12 samples aur visible exterior windows check hote hain. Hamsayon ki maloom heights ke saath 3D street ki estimated massing istemal hoti hai.
- Thermal example ke liye source “Synthetic test”, weather 25 °C, envelope 100 W/K, ventilation 50 W/K, 2 occupants, 75 W/person aur 150 W other gains likhein. Steady-state estimate 25 + (2 × 75 + 150) / (100 + 50) = 27 °C hai. Cooling, thermal mass aur time lag shamil nahi hain. Gains owner enter karta hai.
- **Future expansion** mein 20 aur 50 staff ke liye local comparison save karein. Locked counts ko unlock kiye baghair replace nahi kiya jata. Purani studies edits ke baad Outdated dikhati hain.
- **PKR budget** mein date aur source ke saath rates dein. Net solid wall metres, model ki 1.82 m glazing height, slab m² aur furniture count istemal hote hain. Missing rate ka subtotal partial rahega.
- **Architecture portfolio** ke liye pehle Save current baseline karein ya saved expansion chunein. WebCodecs wale Chrome mein Export walkthrough chalayein, phir Preview portfolio aur Print / Save PDF. Video alag WebM file hai.

Programme IDs aik revision ke floor aur original slot se banti hain. Misal mein 0-12 Ground ka 13wa spatial item hai. Aik se zyada options ya floors mein entry ki kami ko isi floor ki actual solver placement se dobara check kiya jata hai. Area ledger 1 mm polygon coordinates par core, walls, closed rooms, furnished open zones aur routes ko aik dafa subtract karta hai. Void core ke andar gina jata hai. Rounding tolerance 0.02 m² hai. Baqi area unassigned rehta hai.

## Verification

    npm run build
    npm test
    python3 -m unittest discover -s checks

Alag terminal mein foreground server chalte waqt yeh checks chalayein.

    CEDAR_BROWSER_OFFLINE=1 npm run test:browser
    node checks/new-project.mjs
    node checks/whole-building.mjs
    node checks/model-browser.mjs
    node checks/generation-browser.mjs
    node checks/guided-browser.mjs
    node checks/writing-races.mjs
    node checks/assist-browser.mjs
    node checks/room-recovery.mjs
    node checks/study-browser.mjs --media
    node checks/playback.mjs

Optional paid live check sirf tab chalayen jab private storage mein ek authorized Gemini profile ho. Is se synthetic data bheja jata hai. Profile ki copy temporary hoti hai.

    node checks/assist-live.mjs --live --lite --journey
