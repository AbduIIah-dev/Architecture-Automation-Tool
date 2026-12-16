import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {office} from './study-sample.mjs'
const dir='checks/assist-review/'
mkdirSync(dir,{recursive:true})
const b=await chromium.launch({channel:'chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--num-raster-threads=2']})
const p=await b.newPage({viewport:{width:1180,height:720},deviceScaleFactor:.75,reducedMotion:'reduce'})
const errors=[]
p.on('console',m=>{if(m.type()==='error')console.log('browser console',m.text().slice(0,85))})
p.on('pageerror',e=>{errors.push(e.message);console.log('Browser error',e.message)})
p.setDefaultTimeout(110000)
const click=s=>p.locator(s).first().click(),study=k=>click('[data-study="'+k+'"]'),tab=k=>p.selectOption('#study-type',String(k)),shot=k=>p.screenshot({path:dir+k+'.png'})
const msg=()=>p.textContent('#studies [role=status]')
const get=()=>p.evaluate(()=>{const a=JSON.parse(localStorage.getItem('cedar-sites-v3'));return a.list[a.active]})
const wait=async word=>p.waitForFunction(w=>document.querySelector('#studies [role=status]')?.textContent.includes(w),word)
try{
 const sample=office()
 await p.addInitScript(m=>{if(!localStorage.getItem('cedar-sites-v3'))localStorage.setItem('cedar-sites-v3',JSON.stringify({list:{sample:m},active:'sample'}))},sample)
 await p.addInitScript(()=>{new MutationObserver(changes=>{
    if(changes.some(o=>o.target.matches?.('#studies [role=status]')))console.log('study-status',document.querySelector('#studies [role=status]')?.textContent)
 }).observe(document,{subtree:true,childList:true})})
 p.on('console',m=>{if(m.text().startsWith('study-status'))console.log(m.text().slice(0,180))})
 await p.goto('http://127.0.0.1:8001/')
 await click('#open-studies');await shot('review')
 await tab(7);await study('baseline')
 if(!process.argv.includes('--quick')){
 await tab(6)
 for(const [k,v] of Object.entries({source:'Synthetic QA rates only',date:'2026-12-01',budget:100000,Economyfloor:12,Economywall:3,Economywindow:8,Economyfurniture:45}))await p.fill('#studies [name="'+k+'"]',String(v))
 await study('rates');await shot('budget')
 const pricing=await p.textContent('.study-output')
 await tab(1)
 const region=async(size)=>{
  const pts=await p.evaluate(size=>{const svg=document.querySelector('.scope-map svg')
    return [[1,1],[size,Math.min(size,20)]].map(([x,y])=>{const a=new DOMPoint(x,y).matrixTransform(svg.getScreenCTM());return [a.x,a.y]})},size)
  await p.mouse.move(...pts[0]);await p.mouse.down();await p.mouse.move(...pts[1],{steps:6});await p.mouse.up()
 }
 await p.fill('#studies textarea','Yahan meeting room add karo, meri 24 seats kam na hon.')
 await region(3);await study('preview');assert.match(await msg(),/No fit/)
 await region(35);await study('preview')
 if(!await p.locator('[data-study=apply]').count())throw Error(await msg())
 await shot('edit');await study('apply')
 const edited=await get()
 assert.ok(edited.floors[0].openings.length>sample.floors[0].openings.length)
 await tab(6);assert.notEqual(await p.textContent('.study-output'),pricing)
 await click('#undo');assert.equal(await p.textContent('.study-output'),pricing)
 assert.deepEqual((await get()).floors[0].items,sample.floors[0].items)
 console.log('PASS UI no fit, preview, Apply + Undo, quantity/rate remeasurement')
 await tab(3);await study('screen');await shot('privacy')
 await tab(5);await study('expand');await wait('Studies saved')
 const saved=await get()
 console.log('Expansion',saved.studies.scenarios.map(s=>[s.count,s.after?.desks,s.issues.length]))
 assert.equal(saved.studies.scenarios.length,2)
 assert.ok(saved.studies.scenarios[0].layout)
 await p.reload();await click('#open-studies');await tab(5);await study('study-0')
 await p.waitForSelector('#saved-comparison svg');await shot('future')
 await tab(2);await study('day')
 await p.waitForSelector('#agents circle');await shot('day')
 console.log('PASS saved scenarios reopen, simulation animates')
 }
 if(!process.argv.includes('--media'))process.exitCode=0
 else{
   await p.setViewportSize({width:970,height:620})
   await tab(4);await study('sample');await study('sun')
   await p.waitForSelector('#world canvas');await p.waitForSelector('.study-output h3')
   await shot('sun')
   await tab(7)
   if(!process.argv.includes('--quick'))await p.selectOption('[name=baseline]','0')
   const dl=p.waitForEvent('download',{timeout:600000})
   await study('video')
   await p.waitForFunction(()=>/WebM exported|failed|unavailable|error/i.test(document.querySelector('#studies [role=status]').textContent),null,{timeout:600000})
   const file=await dl;await file.saveAs(dir+'walk.webm')
   console.log('WebM saved')
   await study('print')
   await p.waitForSelector('[data-study=pdf]',{timeout:160000})
   assert.equal(await p.locator('#print-root .folio').count(),2)
   assert.equal(await p.locator('#print-root img').count(),2)
   await p.pdf({path:dir+'portfolio.pdf',printBackground:true,preferCSSPageSize:true})
   console.log('PASS 3D and portfolio PDF')
 }
 assert.deepEqual(errors,[])
} catch(e){console.log((await msg().catch(()=>''))?.slice(0,180));throw e}finally{await b.close()}
