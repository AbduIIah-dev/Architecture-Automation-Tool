import {chromium} from 'playwright'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const phase=process.argv[2],before=phase==='before'
const m=JSON.parse(readFileSync(process.argv[3]))
const b=await chromium.launch({channel:'chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const errors=[]
try{
 const p=await b.newPage({viewport:{width:1366,height:686},reducedMotion:'reduce'})
 p.setDefaultTimeout(8000)
 p.on('pageerror',e=>errors.push(e.message))
 await p.addInitScript(m=>{
  if(!localStorage.getItem('cedar-sites-v3')){
    localStorage.setItem('cedar-sites-v3',JSON.stringify({active:'case',list:{case:m}}))
    sessionStorage.setItem('cedar-view-case',JSON.stringify({stage:6,level:1}))
  }
 },m)
 await p.goto('http://127.0.0.1:8001/')
 const snap=async (name,width,height)=>{
   await p.setViewportSize({width,height})
   await p.evaluate(()=>document.fonts.ready)
   await p.waitForTimeout(150)
   console.log(name,await p.evaluate(()=>[innerWidth,document.documentElement.scrollWidth,document.querySelector('#drawing').clientWidth,document.querySelector('#drawing').clientHeight]))
   if(!before)assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   await p.screenshot({path:'checks/engineering-review/'+phase+'-'+name+'.png'})
 }
 await snap('plan',1366,686)
 if(phase==='compact'){assert.deepEqual(errors,[]);await b.close();process.exit(0)}
 await p.click('#guide-next')
 await snap('structure',1366,676)
 if(!before){
   await p.click('#guide-next')
   await snap('pillars',1366,697)
   await p.click('#guide-next')
   await snap('hvac',1366,686)
   await p.click('#guide-next')
   await snap('review',1366,686)
   await p.click('#guide-next')
   await snap('print',1366,686)
   await p.click('#close-sheets')
   await p.click('#editor-steps [data-step="7"]')
 }
 await snap('phone',390,844)
 await snap('narrow',320,700)
 await p.setViewportSize({width:611,height:663})
 await p.click('header [data-settings]')
 await snap('models',611,663)
 await snap('models-phone',320,680)
 assert.deepEqual(errors,[])
}finally{await b.close()}
