# Cedar Studio · Phase 2

Custom commercial projects ke liye multi-floor 2D editor aur 3D walkthrough. Source, Git history aur tayyar local build ZIP mein hain.

## Local preview

ZIP extract karein. commercial-studio folder mein terminal kholein. Python 3 se tayyar build chalane ke liye:

    python -m http.server 8000 --bind 127.0.0.1 --directory dist

Browser mein http://127.0.0.1:8000 kholein. 3D ke liye WebGL2 wala browser chahiye.

## Source se kaam

Node.js 24 aur npm ke saath:

    npm ci
    npm run dev

Terminal mein diya gaya local address kholein. Model tests ke liye npm test aur release build ke liye npm run build chalayein. Source ki pehli commit main branch par hai.

## Apni building banayein

1. New project kholein. Project ka naam, commercial use, plot ka naap, shape, road side aur floors set karein. Doosre qadam par har floor ki zarooriyat likhein.
2. Floor chunein. + Room ya + Wall dabayein aur plan mein us ka pehla kona click karein. Inspector mein naam, naap aur position set karke Apply changes dabayein. Drag se bhi move kar sakte hain. Saath lage kamron ka mushtarka kinara ek hi deewar banata hai.
3. Room ke darwaze ki side, width aur wall ke shuru se centre ka faasla badlein. Standalone wall ke liye Add door istemal karein. Undo edit se pichla qadam wapas lein.
4. Kai floors wale project mein + Stairs se 4 × 10 m ki seedhi rakhein. Is ki jagah har floor par reserve hoti hai. Inspector ya drag se poori seedhi move hoti hai.
5. 3D orbit ya Walkthrough kholein. W/S aage peechhe, A/D side par, arrows ya drag se murein. Phone par screen ke buttons istemal karein.
6. Har edit isi browser aur local address par khud save hoti hai. Project menu se pehle wala project dobara kholein. Phase 1 templates link se purane furnished examples milte hain.

## Is version ki hudood

Plot ki sides 12–60 m, 1–8 floors, rectangular ya L-shaped footprint (south-east quarter cut). Plot ka size aur floor count project banate waqt tay hote hain. Custom rooms rectangular aur walls seedhi horizontal/vertical hain. Har room ya standalone wall ka ek editable opening hai. Ek stair core sab levels ko milata hai. Site dimensions yahan khud enter ki jati hain. Floor briefs planning notes hain. Automatic layout generation aur engineering validation baad ke marahil hain.

## Development

src/site.js custom geometry aur movement sambhalta hai. src/editor.js setup aur editing, aur src/world.js dono editors ka 3D walkthrough chalata hai. Phase 1 examples demo.html par hain.
