# Meridian Software House

[Meridian.json](Meridian.json) Cedar Studio v3 ki editable project copy hai. Planner mein project menu se **Import project copy** chunein. Import ke baad editor mein **Ground floor**, **Level 1**, **3D orbit** aur **Walkthrough** khol sakte hain. Yeh file alag Chrome library mein test ki gayi hai.

## Naye textbox ka test

1. Plot 25 × 15.152 m draw karein. Side 2 par Road chunein.
2. **Building** mein Software House, 2 floors, Karachi aur SBCA chunein. Is example mein jurisdiction ki tasdeeq aur engineering evidence baqi hain.
3. **Floors → Poori building** mein yeh likhein.

   > Poori building mein 50 employees ka software house chahiye. In mein 1 manager aur 1 team lead hain. Ground floor par 1 meeting room aur reception rakhein. Upar quiet workspace ho.

4. **Accept suggestion** ya **Tab** se details lagayein. Ground aur Level 1 par forms dekhein. **Site** par floor boundaries confirm karke **Generate 2D plan** dabayein. AI ke saath preview check karke **Apply preview** dabayein.

## Asal test ke natayij

Saved profile par request mein `gemini-3.5-flash` tha. Gemini ne brief aur layout dono ke jawab mein `gemini-3.6-flash` report kiya. Dono requests HTTP 200 par complete huin. Layout ke dono options ki validation hui. Geometry mein missing zones recover karne ki zaroorat nahi pari. AI ne placements aur furniture arrangements suggest kiye. Cedar ne jagah, openings aur raaston ka hisaab lagaya. Dobara generation par result badal sakta hai.

| Floor | Area | Desks | Kul chairs | Rooms aur activity zones | Raaste | Unassigned |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Ground | 378.80 m² | 25 | 35 | 219.32 m² | 29.28 m² | 77.23 m² |
| Level 1 | 378.80 m² | 25 | 25 | 181.52 m² | 36.22 m² | 111.86 m² |

Baqi area walls aur stair core mein hai. Manager aur team lead 50 employees mein shamil hain. Meeting room ki 8 aur reception ki 2 chairs alag hain. Measured overlap aur blocked door findings dono floors par zero thay. In checks se structural safety, fire exits ya regulatory approval sabit nahi hoti.

Is project mein Karachi ka source aur PEC references AI ko mile. Scheme, applicable edition aur load evidence ki tasdeeq ke baghair numerical requirements apply nahi huin. Alag synthetic tests mein confirmed scope ke saath LDA room checks aur SBCA ke liye supported BCP load rows ka context aur failure case verify kiya gaya.

[Live brief](Meridian-brief.png) · [Ground](Meridian-floor0.png) · [Level 1](Meridian-floor1.png) · [3D orbit](Meridian-orbit.png) · [Walkthrough](Meridian-walk.png)

Imported project ke 3D aur walkthrough screenshots mein local mode hai. Export mein provider connection ya credentials shamil nahi hain.

## Doosra live run

`gemini-3.1-flash-lite` ki pehli design request mein transport error aaya. Agle run mein brief aur layout dono HTTP 200 par complete hue. Is alag test mein har floor 378.75 m² tha aur 50 desks, 62 chairs banin.

[Brief](Gemini-brief.png) · [Ground](Gemini-ground.png) · [Level 1](Gemini-upper.png)

## Regression tests

Repository mein `npm test` aur `python3 -m unittest discover -s checks -p 'test_*.py'` chalayein. Running server ke saath `node checks/whole-building.mjs` aur `node checks/meridian-import.mjs` Chrome mein alag library use karte hain. In do tests ke liye live key darkar nahi hai. Pehla test local solver aur controlled provider replies use karta hai. Doosra asli exported file kholta hai.
