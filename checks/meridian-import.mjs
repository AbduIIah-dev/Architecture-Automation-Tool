import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {checkBuilt,layoutFindings} from '../src/plan-contract.js'

const file='checks/whole-building-review/Meridian.json'
const original=JSON.parse(readFileSync(file,'utf8'))
assert.equal(original.brief.designTrace.provider,'Gemini')
const ledger=checkBuilt(original,original.brief)
assert.deepEqual(layoutFindings(original),[])
assert.equal(ledger.length,2)
for(const l of ledger)assert.equal(l.area.confirmed,378.8)
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  const p=await browser.newPage({viewport:{width:1100,height:720},reducedMotion:'reduce'})
  const errors=[]
  p.setDefaultTimeout(90000)
  p.on('pageerror',e=>errors.push(e.message))
  await p.goto(process.env.CEDAR_URL||'http://127.0.0.1:8001/')
  await p.waitForSelector('#wizard[open]')
  await p.click('#open-library')
  const chooser=p.waitForEvent('filechooser')
  await p.click('#import-project')
  await (await chooser).setFiles(file)
  await p.waitForSelector('#levels option:nth-child(2)',{state:'attached'})
  const read=()=>p.evaluate(()=>{const lib=JSON.parse(localStorage.getItem('cedar-sites-v3'));return lib.list[lib.active]})
  const saved=await read()
  for(const [i,f] of saved.floors.entries()){
    await p.selectOption('#levels',String(i))
    assert.equal(f.items.filter(o=>o.kind==='desk').length,25)
    const ids=f.items.filter(o=>o.type==='room').map(o=>o.id)
    assert.ok(await p.evaluate(ids=>ids.every(id=>document.querySelector('#drawing [data-id="'+id+'"]')),ids))
  }
  assert.deepEqual(layoutFindings(saved),[])
  await p.reload();await p.waitForSelector('#levels')
  assert.deepEqual((await read()).floors,saved.floors)
  console.log('PASS import, 2D rendered room IDs, 50 workstations, reload and geometry')
  await p.selectOption('#levels','0')
  for(const mode of ['orbit','walk']){
    await p.click('[data-mode='+mode+']')
    await p.waitForSelector('#world canvas')
    await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))))
    if(mode==='walk'){
      await p.waitForFunction(()=>!!document.querySelector('#world')?.dataset.walkX)
      await p.keyboard.down('w');await p.waitForTimeout(450);await p.keyboard.up('w')
    }
    if(process.argv.includes('--capture'))await p.screenshot({path:'checks/whole-building-review/Meridian-'+mode+'.png'})
    console.log('PASS',mode)
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
