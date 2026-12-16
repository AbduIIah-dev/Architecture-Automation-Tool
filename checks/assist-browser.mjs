import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {mkdirSync} from 'node:fs'
const b=await chromium.launch({channel:'chrome',args:['--disable-dev-shm-usage','--num-raster-threads=2','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const p=await b.newPage({viewport:{width:1366,height:768},deviceScaleFactor:.75,reducedMotion:'reduce',hasTouch:true})
const folder=(process.env.CEDAR_OUTPUT||'/tmp/cedar-browser')+'/'
mkdirSync(folder,{recursive:true})
const errors=[]
p.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,120))})
p.setDefaultTimeout(90000)
const click=s=>p.locator(s).first().click(),next=()=>click('#wizard-next'),key=k=>p.keyboard.press(k)
const shot=async name=>{
 await p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok(true))))))
 await p.screenshot({path:folder+name+'.png'})
}
try{
 await p.addInitScript(()=>{
   window.__THREE_DEVTOOLS__=new EventTarget()
   window.__THREE_DEVTOOLS__.addEventListener('observe',e=>{if(e.detail.isScene)window.cedarTestScene=e.detail})
 })
 await p.goto('http://127.0.0.1:8001/')
 await click('#exact');await p.fill('#rect-w','40');await p.fill('#rect-d','25');await click('#rectangle')
 await next();await p.selectOption('#edge-context','Road');await next()
 await click('[data-kind="Software House"]');await p.fill('[name=count]','2');await next();await click('[data-goto="0"]')
 await p.fill('[data-input=people]','35')
 await p.fill('[data-input=managers]','2')
 await p.fill('[data-input=cabins]','2')
 await p.locator('[data-suggest=desks]').press('Enter')
 assert.equal(await p.inputValue('[data-input=desks]'),'35')
 await p.locator('[data-undo-suggestion=desks]').tap()
 assert.equal(await p.inputValue('[data-input=desks]'),'')
 assert.equal(await p.inputValue('[data-input=managers]'),'2')
 await click('[data-suggest=desks]')
 await shot('desks')
 await click('[data-goto="1"]')
 await p.selectOption('[data-floor-type]','Training Centre')
 await p.fill('[data-input=students]','20')
 await click('[data-suggest=classes]')
 assert.equal(await p.inputValue('[data-input=classes]'),'1')
 await p.fill('[data-input=labs]','1')
 await p.fill('[data-input=computers]','15')
 await p.fill('[data-input=projectors]','1')
 await shot('upstairs')
 console.log('PASS local suggestions, keyboard, Undo, touch and mixed floors')
 await next();await p.check('#confirm-boundary');await next()
 await p.waitForFunction(()=>!document.querySelector('#wizard').open||document.querySelector('#generation-note [data-retry]'),null,{timeout:180000})
 if(await p.isVisible('#wizard'))throw Error(await p.innerText('#generation-note'))
 await p.waitForSelector('#levels option:nth-child(2)',{state:'attached'})
 const saved=await p.evaluate(()=>{const a=JSON.parse(localStorage.getItem('cedar-sites-v3'));return a.list[a.active]})
 console.log('Local plan',saved.floors.map(f=>[f.items.filter(o=>o.type==='room').length,f.items.filter(o=>o.kind==='desk').length,f.doorIssues.length,f.accessIssues.length]),saved.issues.length)
 assert.equal(saved.floors[0].items.filter(o=>o.name==='Task chair').length,35)
 assert.equal(saved.floors[1].items.filter(o=>o.name==='Task chair').length,20)
 const studentDesks=saved.floors[1].items.filter(o=>o.kind==='desk'&&o.name.startsWith('Workstation'))
 assert.equal(studentDesks.filter(o=>o.laptop).length,15)
 assert.equal(studentDesks.filter(o=>o.noDevice).length,5)
 assert.equal(saved.issues.length,0)
 assert.equal(saved.generationSource,'Local planner')
 await shot('plan')
 if(!process.argv.includes('--plan-only')){
 await p.setViewportSize({width:900,height:540})
 await click('[data-mode=orbit]');await p.waitForSelector('#world canvas')
 await p.waitForTimeout(800)
 // The renderer merges desks into instanced meshes. Count the catalogue
 // laptop desks (including the instructor), then check the five free desks.
 const devices=await p.evaluate(({floor,empty})=>{
   const batch=window.cedarTestScene.children.find(o=>o.userData.floorId===floor)
   const laptops=batch.children.filter(o=>o.userData.asset==='laptopDesk')
   const tops=new Set(),monitors=new Set()
   for(const mesh of batch.children.filter(o=>o.isInstancedMesh&&!o.userData.asset&&o.userData.layer==='furniture')){
     const m=mesh.instanceMatrix.array
     for(let j=0;j<mesh.count;j++){
       const [x,y,z]=m.slice(j*16+12,j*16+15)
       for(const desk of empty){
         if(Math.abs(x-desk.x-desk.w/2)>.01||Math.abs(z-desk.z-desk.d/2)>.01)continue
         if(Math.abs(y-desk.h+.05)<.01)tops.add(desk.id)
         if(y>desk.h)monitors.add(desk.id)
       }
     }
   }
   return {laptops:laptops[0]?.count,tops:tops.size,monitors:monitors.size}
 },{floor:saved.floors[1].id,empty:studentDesks.filter(o=>o.noDevice)})
 assert.deepEqual(devices,{laptops:16,tops:5,monitors:0})
 console.log('PASS 3D seats and devices, 20 student desks with 15 computers')
 await shot('orbit')
 const canvas=await p.locator('#world canvas').first().elementHandle()
 for(let cycle=0;cycle<4;cycle++){
   console.log('cycle',cycle)
   if(cycle===3)await p.evaluate(()=>document.querySelector('#viewer').requestFullscreen=()=>Promise.reject(Error('denied')))
   await p.locator('#fullscreen').press('Enter')
   await p.waitForSelector('.immersive')
   assert.equal(await p.evaluate(()=>!!document.fullscreenElement),cycle<3)
   if(cycle===2||cycle===3)await p.setViewportSize({width:390,height:830})
   if(!cycle)await shot('native')
   await p.locator('[data-mode=walk]').press('Enter');await p.keyboard.down('w');await p.waitForTimeout(250);await p.keyboard.up('w')
   if(cycle===2||cycle===3)await p.setViewportSize({width:830,height:390})
   if(cycle===3)await shot('fallback')
   console.log('dimensions',await p.evaluate(()=>['#world','#world canvas'].map(s=>[document.querySelector(s).clientWidth,document.querySelector(s).clientHeight])))
   await p.waitForFunction(()=>{const w=document.querySelector('#world'),c=w.querySelector('canvas');return w.clientHeight>100&&Math.abs(w.clientWidth-c.clientWidth)<2&&Math.abs(w.clientHeight-c.clientHeight)<2})
   assert.equal(await canvas.evaluate(c=>c.isConnected),true)
   if(cycle===1)await p.evaluate(()=>document.exitFullscreen())
   else if(cycle===3)await key('Escape')
   else await p.locator('#fullscreen').press('Enter')
   await p.waitForSelector('.immersive',{state:'detached'})
   assert.equal(await p.evaluate(()=>document.activeElement.id),'fullscreen')
   if(cycle!==0)await p.locator('[data-mode=orbit]').press('Enter')
 }
 console.log('PASS native fullscreen x3, walk, fallback denial, rotation, single canvas, focus')
 }
 assert.deepEqual(errors,[])
}finally{await b.close()}
