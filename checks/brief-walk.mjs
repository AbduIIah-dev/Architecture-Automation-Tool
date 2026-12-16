import {chromium} from 'playwright'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const out=process.env.CEDAR_EVIDENCE||'checks/floor-briefs', model=JSON.parse(fs.readFileSync(out+'/project.json'))
const args=process.env.CEDAR_NATIVE_GL?['--enable-gpu','--use-gl=angle','--use-angle=gl','--ozone-platform=x11']:['--use-angle=swiftshader','--enable-unsafe-swiftshader']
const browser=await chromium.launch({channel:'chrome',args})
const ctx=await browser.newContext({viewport:{width:1080,height:760},deviceScaleFactor:.8,recordVideo:{dir:'/tmp/cedar-brief-film',size:{width:864,height:608}}})
const p=await ctx.newPage(),l=s=>p.locator(s),click=s=>l(s).click(),errors=[],visits=[];p.on('pageerror',e=>errors.push(e.message))
const start=Date.now()
try{
await p.goto('http://127.0.0.1:8001/');await click('#open-library');await l('#project-file').setInputFiles(out+'/project.json');await p.waitForFunction(()=>document.querySelector('#name').textContent.includes('evening'))
await click('[data-mode=orbit]');await l('#world canvas').waitFor();await click('#street-view');await p.waitForTimeout(900);await l('#world').screenshot({path:out+'/exterior.png'})
await click('[data-mode=walk]');await click('#street-arrival')
await p.waitForTimeout(500);await l('#world').screenshot({path:out+'/entrance.png'})
const view=(i,n)=>model.floors[i].items.find(o=>o.name===n).id
async function walk(i,name,back=false){
 if(!back){await l('#jump-room').selectOption(view(i,name));await click('#visitor-walk')}else await click('#return-street')
 await p.waitForFunction(()=>['blocked','arrived'].includes(document.querySelector('#world').dataset.tour),null,{timeout:180000,polling:300})
 const at=await l('#world').evaluate(e=>({...e.dataset}));console.log(name,at);assert.equal(at.tour,'arrived');visits.push({name,...at,seconds:(Date.now()-start)/1000})
 await p.waitForTimeout(1000)
}
await walk(0,'Reception');await walk(0,'Public waiting');await walk(0,'IT classroom 1');await walk(0,'Back to north road',true)
await l('#levels button').nth(1).click()
await p.evaluate(()=>{window.walkTimes=[];let previous=0;function sample(t){if(previous&&document.querySelector('#world').dataset.tour==='walking')window.walkTimes.push(t-previous);previous=t;requestAnimationFrame(sample)}requestAnimationFrame(sample)})
await walk(1,'Public café')
await l('#world').screenshot({path:out+'/cafe-interior.png'})
const profile=await p.evaluate(async()=>{const gl=document.querySelector('#world canvas').getContext('webgl2'),ext=gl.getExtension('WEBGL_debug_renderer_info'),frames=[];let last=performance.now();for(let i=0;i<24;i++){const t=await new Promise(requestAnimationFrame);frames.push(t-last);last=t}return {movingFrames:window.walkTimes.length,movingFps:1000*window.walkTimes.length/window.walkTimes.reduce((a,b)=>a+b,0),frames:frames.length,fps:1000*frames.length/frames.reduce((a,b)=>a+b),renderer:ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),browser:navigator.userAgent}})
const t=Date.now();await l('#levels button').first().click();await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));profile.floorSwitchMs=Date.now()-t
await click('[data-mode=orbit]');await click('#street-view')
await l('#site-view').selectOption({label:'East · Open Ground'});await p.waitForTimeout(900);await l('#world').screenshot({path:out+'/site-orbit.png'})
assert.deepEqual(errors,[]);fs.writeFileSync(out+'/walk.json',JSON.stringify({visits,profile,errors},null,2))
}finally{const video=p.video();await ctx.close();await browser.close();fs.copyFileSync(await video.path(),out+'/visitor-walk.webm')}
