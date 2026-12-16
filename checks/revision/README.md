# Hospital 1 ki planning review

Local editor ka pata http://127.0.0.1:8001/ hai. Pehli baar wizard khule to **Project Library** chunein, phir **Import project copy** se isi folder ki **Hospital 1.json** file kholein. Har import ek alag local project banata hai. **original.json** pehle wale Hospital 1 ka snapshot hai. **Edit site and brief → Regenerate design** ke baad Undo se pichhla layout wapas aata hai.

## Plan aur walkthrough

Level 1 chunein. Khali canvas par drag karein ya Space daba kar kisi object ke upar se pan karein. Wheel se zoom aur **Fit Floor** se poora plot dikhta hai. Object par click se uski properties khulti hain. Treatment 1 select karne par architecture layer mein lift landing se kamre tak ka hara raasta aur inspector mein uski lambai dikhti hai. Raasta pedestrian grid par measure hota hai.

Walkthrough mein **Approach door** corridor ki taraf se kamra dikhata hai. W se aage chalein. Orbit mein **Dimensions** ke selector se kamra, opening, duct segment ya AHU chunein. **Edit Layout** mein selected room par Move, Width aur Depth controls hain. Apply par ek edit save hoti hai. Cancel ya Escape preview band karta hai. Blueprint ki current copy **Preview draft sheets** se khulti hai.

## Structure aur HVAC

Ward 2 select karke **Trace airflow** dabayein. Teer supply ki simt dikhate hain. Inspector mein terminal se branch, main duct, har level ke riser aur ground-floor AHU tak IDs hain. Washrooms ka extract alag grille, riser aur roof discharge EX-01 tak jata hai. Ground floor par AHU ke paas maintenance ke liye reserved strip hai. Dimensions mein nazar aane wala duct section proposed 3D section hai. Plant capacity aur duct sizing ke liye calculation baqi hai.

**Jurisdiction aur local requirements** hospital ke saved brief mein specify nahi hui thin. **Site rules, budget and services → City / society rules** mein project ki jurisdiction aur applicable local rules record kiye ja sakte hain. Neeche wali references England ki concept guidance hain.

- HTM 03-01 Part A, §9.2–9.4, PDF p. 90. AHU ko ground floor par ek identifiable equipment footprint diya, riser se feed jori aur maintenance ke liye jagah reserve ki. Safe replacement access, security, contamination sources aur intake/discharge separation ka site review baqi hai. [NHS England, plant location and access](https://www.england.nhs.uk/wp-content/uploads/2021/05/HTM0301-PartA-accessible-F6.pdf#page=90)
- HTM 03-01 Part A, §9.51–9.54, printed p. 82. Filter access aur distribution ki safai ki wajah se AHU service side ko room placement se reserve kiya. Filter selection, pressure monitoring aur maintenance clearance ki final dimensions engineer tay karega. [NHS England, filter inspection and access](https://www.england.nhs.uk/wp-content/uploads/2021/05/HTM0301-PartA-accessible-F6.pdf#page=98)
- HBN 00-03, §3.56–3.63 aur Figure 15, printed p. 20. Hospital consultation room mein clinician aur patient ki seating, examination couch aur handwash basin alag fixtures banaye. Couch access, curtain privacy aur infection control ki clinical validation baqi hai. [NHS England, consulting and examination room](https://www.england.nhs.uk/wp-content/uploads/2021/05/HBN_00-03_Final.pdf#page=31)

## Evidence

**verification.json** mein dono plans ke areas aur chaaron treatment rooms ke lift routes hain. Area calculation plot aur setbacks ki boundary ko use karti hai. Core/services, rooms aur proposed circulation surfaces ko baari baari subtract karke baqi area unassigned report hota hai. Purane plan mein staircase-based circulation saved thi. Naye plan ki circulation mein lift se nikle raaste bhi shamil hain.

**review.mp4** browser recording hai. **before.png**, **after.png** aur **lift-route.png** Level 1 ki comparison hain. **revised-sheets.pdf** browser edit ke baad nikli draft sheets hain. **Hospital 1.json** comparison wala design kholta hai, resize test se pehle.

Browser mein 40 requested beds par 36 beds aur 9 ward rooms place hue. Brief mein 40 ka target mehfooz hai. Capacity test mein 48 beds dene par estimated demand 1,037.0 m² thi, actual placement 36 beds thi. Isi brief ke 2 ward units × 3 rooms × 2 beds wale test mein 6 rooms generate hue.

Level 1 par lift se Treatment 1 ka raasta 20.0 se 2.8 m hua. Treatment 2 ka 26.0 se 42.0 m, Treatment 3 ka 26.4 se 20.0 m aur Treatment 4 ka 6.8 se 9.6 m hua. Clinical zoning aur kamron ki jagah select karte waqt in chaaron routes ka farq dekhna zaroori hai. Is layout mein 619.3 m² ab bhi unassigned hai.

Orbit test mein Treatment 1 ki clear width 5.35 se 5.75 m hui. Shared wall ke saath independent move block hua. Aakhri browser check mein Clinical store ki position (−10.0, 6.0) se (−9.4, 5.9) m hui, phir undo, redo aur draft preview check hue. Screenshot aur PDF alag test copies se hain. Engineering review mein 8 unresolved structural grid positions, clinical ventilation, AHU selection, beam coordination aur accessibility shamil hain.
