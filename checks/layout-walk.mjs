import {chromium} from 'playwright'
import fs from 'node:fs'
import os from 'node:os'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
const clinical=process.argv.includes('--opd')
const confirmed=process.argv.includes('--confirmed'),out=clinical?'checks/opd-review':confirmed?'checks/floor-review':'checks/layout-concepts',file=out+(clinical?'/clinicalSpine.json':confirmed?'/arrival.json':'/office-courtyard.json'),m=JSON.parse(fs.readFileSync(file))
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--use-gl=angle','--use-angle=gl','--ozone-platform=x11']})
const ctx=await browser.newContext({viewport:{width:1150,height:760}})
const p=await ctx.newPage(),l=s=>p.locator(s),logs=[]
try{
 await p.goto('http://127.0.0.1:8001/');await l('#open-library').click();await l('#project-file').setInputFiles(file);await p.waitForFunction(n=>document.querySelector('#name').textContent===n,m.name)
 await l('[data-mode=walk]').click();await l('#world canvas').waitFor();await l('#street-arrival').click()
 const dir=fs.mkdtempSync(os.tmpdir()+'/cedar-walk-'),frames=[]
 let recording=true
 const capture=(async()=>{while(recording){const file='frame-'+String(frames.length).padStart(5,'0')+'.jpg';await l('#world').screenshot({path:dir+'/'+file,type:'jpeg',quality:80});frames.push({file,t:performance.now()});await p.waitForTimeout(100)}})()
 for(const name of clinical?['Reception','Public waiting','Consultation 1','Upper consultation']:['Visitor reception','Project lounge',confirmed?'Team 1':'Break courtyard']){
  if(name==='Break courtyard')await l('#visit-court').click()
  else if(name==='Upper consultation'){await l('#levels button').nth(1).click();await l('#jump-room').selectOption(m.floors[1].items.find(o=>o.role==='consult').id);await l('#visitor-walk').click()}
  else {await l('#jump-room').selectOption(m.floors[0].items.find(o=>o.name===name).id);await l('#visitor-walk').click()}
  await p.waitForFunction(()=>['arrived','blocked'].includes(document.querySelector('#world').dataset.tour),null,{timeout:120000})
  const status=await l('#world').getAttribute('data-tour');logs.push({name,status});assert.equal(status,'arrived')
  await l('#world').screenshot({path:out+'/'+name.split(' ').at(-1)+'-eye.png'})
 }
 fs.writeFileSync(out+'/walk.json',JSON.stringify(logs))
 recording=false;await capture
 fs.writeFileSync(dir+'/frames.txt',frames.map(({file,t},i)=>"file '"+file+"'\nduration "+((frames[i+1]?.t||t+500)-t)/1000).join('\n'))
 execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','concat','-safe','0','-i',dir+'/frames.txt','-vf','pad=ceil(iw/2)*2:ceil(ih/2)*2','-pix_fmt','yuv420p','-c:v','libvpx-vp9','-threads','2','-deadline','realtime',out+'/visitor-walk.webm'])
 fs.rmSync(dir,{recursive:true});await ctx.close()
}finally{await browser.close()}
