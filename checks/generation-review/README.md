# Cedar Studio · generation ki jaanch

Yeh files disposable Chrome profile se bani hain. Harbour Café ki bunyaad repo ki [purani synthetic copy](../engineering-review/Harbour-Cafe.json) hai. Kisi owner ki private Chrome library ko edit nahin kiya gaya. Saat screenshots mein dikhne wala 655.9 m² forecast is example se alag hai.

## Harbour Café · Level 1

Local planner ne wohi 703 m² irregular boundary, stair, service stack, 8 support lines aur 12 customer seats rakhein. **Fit building** aur 1363 × 691 viewport dono screenshots mein aik hain. [Pehle ka 2D](before-cafe.png) aur [naya 2D](after-cafe.png) dekhein. [Pehle ka orbit](before-orbit.png), [naya orbit](after-orbit.png), [structure layer](after-structure-orbit.png) aur [walkthrough](after-walk.png) bhi isi level ke hain.

| Pemaish | Pehle | Ab |
|---|---:|---:|
| Customer seats | 12 | 12 |
| Enclosed rooms aur furnished zones | 229.57 m² | 291.24 m² |
| Core, services aur stair void | 42.24 m² | 42.24 m² |
| Walls | 21.23 m² | 27.15 m² |
| Kamron se bahar modelled circulation | 3.81 m² | 89.45 m² |
| Unassigned | 406.16 m² | 252.93 m² |
| Unassigned hissa | 57.78% | 35.98% |
| Sab se bara connected gap | 328.11 m² | 179.21 m² |
| Kamron aur zones tak raaste | 7 / 7 | 14 / 14 |
| Door swing / obstacle findings | 0 / 0 | 0 / 0 |
| Activity routes | 2 | 8 |

[Area data aur routes](areas.json) mein metre polygons ko millimetre grid par clip karke overlap sirf aik dafa gina hai. Poore hisaab mein pehle 42.22% aur ab 64.02% area ka istemal ya physical reservation maloom hai. Is mein walls, void, core aur raaste bhi shamil hain. Furniture, us ke 0.8 m activity bands aur 0.9 m route bands se bahar named zones ka hissa alag estimate hai. Pehle 82.37 m² aur ab 106.12 m² hai. Isay floor ke residual mein dobara shamil nahin kiya. Pedestrian grid par unassigned area ke andar alag reh jaane wale walkable cells ka estimate 304.32 se 0 m² hua. Yeh wheelchair, egress ya fire approval nahin hai.

Order counter aur communal table beech mein hain. Khirkiyon ki taraf chaar do-seat groups hain. Delivery, stock, preparation, order, seats, wash-up aur waste ke raaste test hue. Guest aur service paths ka poori tarah alag hona verify nahin hua. 12 seats ke liye yeh ab bhi bara floor hai. Review mein mazeed activity batayein, sab se bara hissa future expansion ke liye explicitly chunein ya compact boundary compare karein. Roof, foundation, long spans aur HVAC ki professional verification baqi hai.

[Doosri buildings ki comparison](coverage.json) mein bhi pehle aur baad ka brief aur floor size aik hai.

| Example | Boundary | Pehle khaali | Ab khaali | Sab se bara hissa pehle / ab |
|---|---:|---:|---:|---:|
| Software House | 570 m² | 290.45 | 231.13 | 170.08 / 109.50 m² |
| House | 285 m² | 118.56 | 88.86 | 68.26 / 30.30 m² |
| Training Centre | 493 m² | 130.87 | 101.10 | 54.49 / 39.32 m² |

## Apne browser mein dobara check karein

1. Repository ka manual server terminal se chalayein.

       npm --prefix /home/abdullah/Desktop/commercial-studio start

2. [Planner](http://127.0.0.1:8001/) mein Project menu se **Import project copy** khol kar [nayi copy](Harbour-Cafe.json) import karein. Level 1 chunein. **Fit building**, **3D orbit** aur **Walkthrough** dekhein. Ek purana naqsha dobara generate karne ke liye **Site** mein saved boundary rakh kar confirmation aur **Generate 2D plan** dabayein. Preview pehle dekh lein. **Apply preview** se design badalta hai. Undo pichla version lautata hai.
3. **AI models → Change model** se profile chunein. Nayi key ke liye **Manage profiles → New connection → API key**, phir destination verify karke **Find models**, **Test connection**, **Save & use** chunein. Key chat, repository ya browser export mein na likhein.
4. Naye 36 × 22 m site par road chunein. Software House ke do floors banayein. Ground par “Ground par 25 staff hain, jin mein 2 managers hain. 20 desks aur 1 meeting room chahiye.” likhein. **AI se form bharein** ka result dekhein. Desks ko manually 22 karke dobara check karein. Upper floor par 10 staff aur shared entry dein.
5. Site par **Add heavy item → Battery bank** chunein. Quantity 2 aur operating mass 750 kg dein. Engineering mein Ground ka 1,500 kg aur 14.709975 kN unfactored weight check karein. Roof par move karne ke baad purani entry Ground se nikalni chahiye. Zero mass invalid hai. Unknown ke liye blank chhorein.
6. **Simple report** mein support, load aur missing evidence dekhein. **Engineer view** mein floor aur roof register, support path, HVAC aur **Rules used** dekhein. Level 1 ki 25.44 m diagonal proposed beam ka span hai. Is ke endpoints column-3 aur wall-column-7 hain. Capacity verify nahin hui.
7. Terminal mein Ctrl+C se server band karein.

[Site pehle](before-site.png) · [Site ab](after-site.png) · [320 px](after-site-320.png) · [390 px](after-site-390.png) · [Structure pehle](before-structure.png) · [Simple report](after-structure.png) · [Engineer view](after-expert.png)

## AI aur automatic tests

[Live Flash Lite trace](live.json) mein synthetic brief, provider-reported model, selected option, redacted diagnostics aur har room ki proposed aur actual position maujood hain. [AI preview](ai-preview.png), [Ground](gemini-0.png) aur [Level 1](gemini-1.png) alag Software House test ke hain. Provider coordinates aur interior arrangement deta hai. Cedar dono options ke fit seeds, openings, shared cores aur service paths calculate karta hai. Koi local fallback AI success mein count nahin hua.

Repository root mein npm test aur python3 -m unittest discover -s checks unit tests chalate hain. Local server ke saath node checks/generation-browser.mjs synthetic errors aur equipment ki browser regression chalata hai. node checks/generation-case.mjs aur node checks/generation-coverage.mjs geometry dobara maapte hain. Live tests sirf authorized provider ke saath chalayen kyunke un par charges lag sakte hain.


### Saved Gemini profile

[Doosra live trace](selected-model/live.json) mein request ka model gemini-3.5-flash tha aur Google ka returned modelVersion gemini-3.6-flash tha. [Preview](selected-model/ai-preview.png), [Ground](selected-model/gemini-0.png) aur [Level 1](selected-model/gemini-1.png) ke liye alag brief aur design calls HTTP 200 aur STOP ke saath mukammal huin. 21/21 proposed positions export hone wale project se match huin. Chrome mein 21 room rectangles ke x, y, width aur height bhi check kiye. Model ne 5 mirror-x, 5 mirror-z aur 11 original arrangements chune.

792 m² wale stress test mein 25 aur 10 logon ki zarooriyat ke baad 386.20 aur 454.76 m² unassigned rahe. Yeh khuli design choice hai. Isay poora occupied ya engineering-approved layout na samjhein. Naye kaam ya doosri capacity ke liye owner ka faisla chahiye.

### Errors aur code

- Floors mein khaali text bhi provider ko ja sakta tha. Ground par inter-floor access ki suggestion poore patch ko reject kar sakti thi. src/setup.js, src/guided-brief.js aur src/models.js mein text, applicable keys, locks, per-field validation aur purane responses ke checks hain.
- Purana native Gemini adapter sirf pehla text part leta tha aur JSON MIME ke saath object schema enforce nahin hota tha. Live reproduction mein decoded root array tha. providers.py aur generation_contracts.py ab completed visible parts, object schema, revision aur modelVersion check karte hain. server.py sirf safe diagnostics bhejta hai. Google ki [structured output guide](https://ai.google.dev/gemini-api/docs/structured-output) aur [generateContent reference](https://ai.google.dev/api/generate-content) mein contract ka hawala hai.
- src/programme.js, src/generator.js, src/geometry.js, src/concepts.js, src/navigation.js aur src/services.js mein allocation, door clearance aur raaston ki jaanch hai. src/plan.js aur src/world.js mein captions aur structural overlay update hue.
- src/owner-site.js, src/technical-form.js, src/pakistan.js, src/engineering.js, src/guide-output.js, src/editor.js aur src/generation.css mein Site, equipment, classification aur reports ki tabdeeliyan hain. Office work areas ka [PEC Table 1607.1 row 23](https://www.pec.org.pk/wp-content/uploads/2025/01/BCP-2021.pdf#page=285) comparison sirf supplied use, local scope, date, exceptions aur sourced rate ki sharaait par chalta hai. Server racks ya file storage ke liye alag evidence chahiye. Koi automatic safety ya compliance approval nahin di gayi.

[Test results](verification.json) mein build, regression counts aur browser flows ka record hai.
