import fs from 'node:fs'
import assert from 'node:assert/strict'
import os from 'node:os'
import {chromium} from 'playwright'
import {floorAreas} from '../src/geometry.js'
const out='checks/floor-review',run=process.argv[2]||'before'
const text='24 people in total, including 2 managers. Design the entire confirmed floor. Clients visit the office. Let Cedar decide the furniture arrangement.'
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--use-gl=angle','--use-angle=gl','--ozone-platform=x11']})
const p=await browser.newPage({viewport:{width:1366,height:768}}),l=s=>p.locator(s),next=()=>l('#wizard-next').click()
const errors=[];p.on('pageerror',e=>errors.push(e.message))
try{
await p.goto('http://127.0.0.1:8001/');await l('#site-fields summary').click();await l('#rect-w').fill('55.5');await l('#rect-d').fill('25');await l('#rectangle').click();await next()
for(const [i,c] of ['Road','Neighbouring building','Open Ground','Neighbouring building'].entries()){await l('#edge-list').selectOption(String(i));await l('#edge-context').selectOption(c)}
await next();await l('[name=name]').fill('Workplace reproduction · '+run);await l('[data-text="0"]').fill(text)
if(run!=='before'){await l('[name=buildingKind]').selectOption('Software House');await l('.field-controls summary').first().click();await l('[data-policy="managers"]').selectOption('locked');await l('[name=concept]').selectOption(run);await l('#confirm-boundary').check()}
await next();await l('#wizard').waitFor({state:'hidden',timeout:300000})
const read=()=>p.evaluate(()=>{const a=JSON.parse(localStorage.getItem('cedar-sites-v3'));return a.list[a.active]})
const m=await read();fs.writeFileSync(out+'/'+run+'.json',JSON.stringify(m));await l('#plan-fit').click();await l('#board').screenshot({path:out+'/'+run+'-site.png'});await l('#fit-building').click();await l('#board').screenshot({path:out+'/'+run+'-floor.png'})
const t=Date.now();await l('[data-mode=walk]').click();await l('#world canvas').waitFor();await l('#street-arrival').click()
const loadMs=Date.now()-t;await p.waitForTimeout(1200);await l('#world').screenshot({path:out+'/'+run+'-street.png'})
await l('#jump-room').selectOption(m.floors[0].items.find(r=>r.role==='reception').id);await l('#jump').click();await l('#world').screenshot({path:out+'/'+run+'-reception.png'})
const timings=await p.evaluate(async()=>{const frames=[];let start=performance.now();for(let i=0;i<40;i++){await new Promise(requestAnimationFrame);frames.push(performance.now()-start);start=performance.now()}return 1000*frames.length/frames.reduce((a,b)=>a+b)})
const renderer=await l('#world canvas').evaluate(canvas=>{const gl=canvas.getContext('webgl2'),info=gl?.getExtension('WEBGL_debug_renderer_info');return info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):'Unreported'})
const device={platform:os.platform(),cpu:os.cpus()[0]?.model,renderer,browser:browser.version()}
const results={run,device,concept:m.concept,areas:floorAreas(m,0),floor:m.footprint,fps:timings,loadMs,method:m.brief.descriptions[0].method,errors};fs.writeFileSync(out+'/'+run+'-result.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results));assert.deepEqual(errors,[])
}finally{await browser.close()}
