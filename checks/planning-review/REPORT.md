# Cedar Studio · Reception aur form ki checking

Yeh alag Chrome sessions mein banaye gaye test projects hain. Screenshot se asal saved project ki tamam settings maloom nahi theen.

## Pehle kya hota tha

[Purani build ka error](reception-before.png) 27 × 16 m Training Centre, 30 students, 2 classes aur east side entrance ke saath reproduce hua. Is test mein model ka jawab simulate kiya gaya tha. Cedar ne pehle Reception 5 × 4 m karke fit ki aur phir usi jagah par 6.6 × 4.8 m check kiya. Technical detail mein kamra floor se bahar tha. User ko raasta band hone ka message mila.

## Naye results

- [Gemini aur Cedar ka 30 students ka plan](gemini-plan.png) usi floor ke liye live Gemini 3.1 Flash Lite se bana. Provider ne connection check ke dauran ek dafa 503 diya. Retry kamyab hui aur design request HTTP 200 ke saath complete hui. Cedar ne dono options mein positions ki 8 corrections record keen. Chune gaye plan mein 6 kamray validate hue. Reception 6.6 × 4.8 m rahi. Door, access aur activity checks mein koi masla report nahi hua.
- [Form mein automatic correction](form-correction.png) 35 × 17 m par 40 students ki example hai. Class count nahi diya gaya tha. Cedar ne 2 classrooms check karke assumption dikhayi. Undo se assumption hata sakte hain.
- [50 students ka local test](local-50.png) 30 × 16 m floor par 2 classrooms, Reception, waiting, washroom aur teaching storage ke saath render hua. Seats 50 hi raheen. Is test mein Gemini use nahi hua.
- Do floors ke alag test mein 35 m chaurai, 17 m east side aur 16.5 m west side thi. Har floor par 35 students aur 2 classes ke saath stair access aur room checks pass hue.

Cedar ka fit check geometry aur model ki hui circulation tak mehdood hai. Is se structural safety ya regulatory approval sabit nahi hoti. Agar automatic correction se masla hal na ho to floor aur wajah dekh kar requirements check karein. API failure par local planner alag se chuna ja sakta hai.

## Dobara test karna

Repository mein production build ke liye `npm run build` aur manual server ke liye `npm start` chalayein. Chalti hui app ke saath doosre terminal mein `node checks/planning-help.mjs` desktop aur mobile ka flow test karta hai. Is automated check mein model ka jawab simulate hota hai aur kisi asli API key ki zaroorat nahi hoti. `node --test planning-help.test.js` geometry, locks aur retry ke tests chalata hai.

## Bootcamp

Do floors, 35 × 17 m ki had aur Ground floor par 40 students ka test Chrome mein kiya. Test ke liye entrance east par rakha. Level 1 shuru mein khaali tha.

- [Purani warning](bootcamp-before.png) mein 5 seats ki 8 rows se classroom 9.15 × 18 m ban raha tha. Doosre floor ki details na hon to pehle Cedar warning ke baad ruk jata tha.
- [Local correction](bootcamp-local.png) mein Cedar ne stair aur kamron ki jagah check karke 20 + 20 seats ke do groups banaye. Yeh tab hota hai jab user ne classes ki tadaad khud tay na ki ho.
- [Live Gemini ka jawab](bootcamp-gemini.png) milne par ek classroom mein 40 seats rahin. Pehle saved Gemini 3.5 Flash par 503 aur timeout aaye. Alag temporary session mein gemini-3.1-flash-lite ki teen connection checks aur seating request par HTTP 200 mila. Cedar ne 8 aur 7 seats per row ke options check kiye. Model ne `grid-7` chuna. Reload ke baad bhi yahi tarteeb rahi.
- [2D plan](bootcamp-plan.png), [3D orbit](bootcamp-orbit.png) aur [walkthrough](bootcamp-walk.png) ke liye isi recorded choice ko local planner mein dobara chalaya. Level 1 par test ke liye 20 students rakhe. Ground floor ka classroom 11.85 × 14.8 m bana. Pehli paanch rows mein 7 seats aur aakhri row mein 5 seats theen. Dono floors par door, access aur activity checks mein koi masla report nahi hua. 2D mein bachi hui jagah Unassigned ke naam se nazar aati hai.

Yeh correction ek Training Centre use wale floor ki seating ke liye hai. Doosre floors ki details bharne ke baad poori building dobara check hoti hai. AI ki ghalat choice, provider ki nakaami ya cancel par existing layout mehfooz rehta hai. Manual class count, students aur floor ki had AI badal nahi sakta.

Server chalte hue `node checks/class-fit.mjs` mobile Chrome mein automatic correction, retry, undo, cancel, invalid reply, late reply, manual lock, draft reload aur rendered seat counts check karta hai. Is automated test mein API jawab simulate hota hai.
