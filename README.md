# Cedar Studio · Phase 1

Teen manzilon ka commercial building editor. Software house se shuru hota hai. Project template mein training centre bhi chuna ja sakta hai. Dono ke liye ek hi geometry, 2D editor aur 3D engine istemal hota hai.

## Local preview

ZIP extract karein. commercial-studio folder mein terminal kholein. Python 3 se tayyar build chalane ke liye:

    python -m http.server 8000 --bind 127.0.0.1 --directory dist

Browser mein http://127.0.0.1:8000 kholein. 3D ke liye WebGL2 wala browser chahiye.

## Source se kaam

Node.js 24 aur npm ke saath:

    npm ci
    npm run dev

Terminal mein diya gaya local address kholein. Model tests ke liye npm test aur release build ke liye npm run build chalayein. Source ki pehli commit main branch par hai.

## Pehli dafa istemal

1. Ground, first ya second floor select karein. Plan mein room ya sidebar mein us ka naam chunein.
2. Room width se beech ki deewar hilegi. Doosre kamre ki chaurai bhi badlegi. Door position aur opening width alag edit ki ja sakti hain.
3. 3D explore mein drag se ghumayein aur scroll se zoom karein. Show all floors se poori building dekhein.
4. Walkthrough mein W/S se aage peechhe, A/D se side par aur arrow keys se aage peechhe ya murein. Drag se bhi maur sakte hain. Touchscreen par neeche buttons hain. Eye-level view se character ki aankhon ki unchai par dekhein. Corridor ke doosre sire par stair hall hai.
5. Save model dabayein. Usi browser aur local address par dobara kholne se edits wapas milengi. Template badalne par maujooda edits khud save hoti hain.

## Engineering scope

Har template ka footprint 19 x 13 metre hai. Teen levels, har level par chaar editable rooms aur stair hall hain. Phase 1 mein andar ki paired walls aur darwaze edit hote hain. Freehand wall drawing, custom footprints, VR headset, architectural approvals, HVAC aur fire calculations agle marahil ke liye hain. Furnishing aur character procedural hain. Is version ka maqsad space aur movement ko parakhna hai.
