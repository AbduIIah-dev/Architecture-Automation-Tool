# Cedar Family Clinic dobara kaise kholein

Local address http://127.0.0.1:8000/ hai. Clinic ka save demo ke liye istemal ki gayi local Chrome profile mein hai. Isi profile ko dobara kholne ke liye:

    google-chrome --user-data-dir="$HOME/.local/share/cedar-family-preview" http://127.0.0.1:8000/

Agar server band ho to project folder se:

    python3 -m http.server 8000 --bind 127.0.0.1 --directory dist

## Doosri browser profile mein wohi form bharein

1. New project mein Metres aur Rectangle quick-start chunein. Width 42 aur Depth 24 bhar kar Draw rectangle dabayein. Yeh misaali naap hain.
2. Continue to surroundings mein Side 1 par Road aur Side 3 par Lane chunein. Pehli road ko app preferred entrance banati hai. North 0° raha. Road widths khaali rakhi gayin.
3. Continue to brief par Project name **Cedar Family Clinic**, Building type **Clinic** aur Floors **3** rakhein. Ground aur Level 1 ke Floor uses dono **Clinic** chunein. Is option se ek floor par waiting aur consultation dono ki quantities milti hain. Level 2 ke liye **Administration / training** chunein.
4. People at once **54** aur teen People at peak fields mein **24**, **18**, **12** bharein. Building totals mein Waiting seats **18**, Consultation rooms **5** aur Include reception counter on rakhein.
5. Quantities for Ground floor mein **12 waiting seats, 2 consultation rooms** aur Quantities for Level 1 mein **6 waiting seats, 3 consultation rooms** bharein. Quantities for Level 2 mein **Training seats 10** bharein. Occupancy 12 aur kursiyon ki tadaad 10 alag inputs hain.
6. Setback ka default **0 m** tha. Staff, visitors, machines aur optional engineering details enter nahi kiye gaye. Generate design dabayein. Project library mein naam se kholein.

Ground par 12 waiting seats chaar teen-seater sofas se aur Level 1 par 6 seats do sofas se milti hain. Sample collection, treatment room, alag staff storage, break room aur records room ke liye is clinic programme mein fields ya room types maujood nahi hain. Consultation rooms ki medical cabinets alag staff storage room ke barabar nahi hain. Khuli floor area circulation aur abhi tak kisi use ko allocate na hui jagah hai.

Proposed structure mein column positions aur HVAC / services mein room zones, supply branches, service riser aur air-handler ki jagah dikhai jati hai. Structural sizing aur HVAC capacity ki engineering verification pending hai.
