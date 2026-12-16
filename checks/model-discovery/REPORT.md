# Gemini model discovery

15 December 2026 · Ubuntu · Chrome · Cedar Studio on 127.0.0.1 port 8001

## Sides screen par key aur progress

**Find models** ke baad input ka asal text hata diya jata hai. Backend ki temporary session mein key available rehti hai. **Replace** se purani session chhor kar nayi key di ja sakti hai. Dialog mein ab masked dots, current step aur guzra hua waqt dikhte hain. **Cancel** ke baad usi dialog se dobara check kar sakte hain.

- [Live form check](live-form-stage.png) mein Writing pass ho chuki thi aur Form chal raha tha.
- Pehli live koshish mein Writing aur Form ke baad [Gemini ne 503 diya](live-503.png). Updated backend ab aisi failure par pehle step ka proof usi expiry aur settings ke saath rakhta hai. Client ko short delay par ek retry ki ijazat hoti hai. Retry ka path synthetic 503 ke saath Chrome aur Python mein test hua.
- [Doosri live koshish](live-ready.png) mein Gemini 3.1 Flash Lite ke teenon checks HTTP 200 ke saath pass hue. Auto-retry ki zaroorat nahi padi. **Save & use** par seedha click karne ke baad Sides screen aur reload par selected model verify kiya. Isolated session remove ki gayi. Pehle se saved private profile mein koi tabdeeli nahi ki.

## Masla kaise reproduce hua

[Purana Find models](reproduced-429.png) asal catalogue ke saath chalaya. 70 records mein se 51 candidates purane filter se guzray. Pehle do speech generation ke liye thay. Google ke jawab mein un par bhi `generateContent` likha tha aur output modalities ki field nahi thi. Pehle writing check par 429 ko simulate kiya. **Check more** par isi ID par dobara request gayi. Screenshot mein dikhaye gaye quota ki wajah aur reset ka waqt independently verify nahi hua.

## Kya badla

- `providers.py` mein `text_candidate` output metadata aur provider ki specialty descriptions dekhta hai. `discovery_priority` sirf check ka order tay karta hai. `retry_seconds` provider ka wait time parhta hai.
- `src/models.js` mein `initModels` ab limited candidate ko baad ke retry ke liye rakh kar agla candidate check karta hai. Ek click par do se zyada candidates test nahi hote. Pehle verified model par search rukti hai.
- Test ke chaar minute andar **Test connection** usi profile aur model ke checks dikha sakta hai. **Save & use** ki ijazat ab bhi teenon checks ke baad milti hai.

## Live test

Isolated browser mein private Gemini profile ki key masked field se enter ki. Koi manual ID nahi di. **Find models** se 43 candidates mile. **gemini-3.1-flash-lite** ne writing, structured form aur two-floor planning pass ki. In teenon ka upstream HTTP status 200 tha. [Connection result](live-verified.png) mein API key ka box mask kiya gaya hai.

**Save & use** ke baad reload par isi model se writing, form aur design requests ka HTTP status 200 tha. Alag test project mein [ground floor ke 14](live-ground.png) aur [Level 1 ke 5](live-upper.png) spaces browser mein render hue. Reload ke baad dono floors ka project data match hua. Temporary connection test ke baad remove kiya. User ki private profile aur original Juniper project mehfooz hain.

## Repeatable checks

- `python3 -m unittest discover -s checks -p 'test_*.py'` mein 29 tests pass hue.
- `npm test` mein 86 tests pass hue.
- `npm run build` pass hua.
- Server chalte hue `node checks/model-browser.mjs` pass hua. Simulated checks mein teen lagataar limited candidates, Check more, retry delay, credential change, unsupported model, save, reload aur export shamil hain.

Live test dobara karne ke liye **AI models → API key → Allow requests to this destination → Find models → Planner ready → Save & use** kholein. Provider charges lag sakti hain.
