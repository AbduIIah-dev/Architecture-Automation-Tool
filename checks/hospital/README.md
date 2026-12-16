# Cedar Community Hospital

Project Library mein local hospital kholne ke liye demo Chrome profile istemal karein.

    google-chrome --user-data-dir="$HOME/.local/share/cedar-hospital-studio" http://127.0.0.1:8000/

Server band ho to repository se chalayein.

    python3 -m http.server 8000 --bind 127.0.0.1 --directory dist

## Isi misaal ko form se banana

1. New project mein Metres aur Rectangle quick-start chunein. Width 42 aur Depth 24 enter karein.
2. Side 1 ko Main Road, width 12 m, aur Side 3 ko Lane, width 5 m dein. Preferred entrance Side 1 par rakhein. North clockwise from plan top 45° dein. Is orientation par Side 1 North-West aur Side 3 South-East face karti hai.
3. Building type Hospital, kul floors 3 aur naam Cedar Community Hospital dein. Ground par OPD, peak 30, doctors 4 rakhein. Consultation rooms ka target khaali tha, is liye generator ne har doctor ke liye ek room banaya.
4. Level 1 par Diagnostics and treatment, peak 16, diagnostic rooms 1 aur treatment rooms 2 dein. Isi floor ke equipment section mein Imaging unit, 2 units aur 750 kg each enter karein. Level 2 par Wards, peak 12 aur 8 patient beds dein. Uniform setback 0 m tha.
5. Generate design chunein. Har floor par Design review aur Drawing layers dekhein. HVAC / services on karke Ward 1 select karein. Inspector mein terminal, branch, main duct, riser aur equipment tak ka raasta milta hai.
6. Edit site and brief se ward target 12 karein aur regenerate karein. Browser test mein teesra ward bana aur kul 12 beds hue. Undo se asal 8 beds aur do wards wapas aaye.

## Model aur recording

plan-0/1/2.png aur orbit-0/1/2.png mein teenon floors hain. hospital-tour.mp4 mein form, generation, layer inspection, capacity edit, orbit aur teenon floors ki movement record ki gayi hai. Playback tez ki gayi hai. Hospital walkthrough test ne floor selector aur Jump to room istemal kiye. Lift shaft, landing aur opening concept geometry hain. Lift ride model nahi ki gayi.

Circulation bands pedestrian model ke clear routes se nikalti hain. Yeh stretcher turning, equipment delivery, accessible clearance ya egress compliance ki certification nahi hain. Proposed supply network ki connectivity aur geometric clashes check hote hain. Exhaust, return network, clinical pressure control aur sizing professional review ke liye hain. Blueprint par unresolved structural grid locations bhi likhi hui hain.

verification.json mein input brief, core aur column positions, har floor ke room names, access issues aur terminal chains hain.
