// Run against npm start. Use an isolated library, without a provider or live calls.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {libraryKey} from '../src/library.js'
const url='http://127.0.0.1:8001/?project=juniper'
const browser=await chromium.launch({channel:'chrome'})
try{
  const page=await browser.newPage({viewport:{width:1366,height:768}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const open=async()=>{
    await page.goto(url)
    await page.waitForFunction(()=>document.querySelector('#name')?.textContent.startsWith('Juniper'))
    assert.ok(!new URL(page.url()).searchParams.has('project'))
    assert.equal(await page.locator('#wizard[open]').count(),0)
    return page.evaluate(key=>JSON.parse(localStorage.getItem(key)),libraryKey)
  }
  const first=await open(),m=first.list[first.active]
  assert.equal(Object.keys(first.list).length,1)
  for(const [i,f] of m.floors.entries()){
    await page.selectOption('#levels',String(i))
    const ids=f.items.filter(o=>o.type==='room').map(o=>o.id)
    assert.deepEqual(await page.evaluate(ids=>ids.filter(id=>document.querySelector('#drawing [data-id="'+id+'"]')),ids),ids)
  }
  await page.click('#project-menu summary')
  await page.click('#new')
  await page.waitForSelector('#wizard[open][data-step="1"] #site-canvas')
  assert.equal(await page.innerText('#site-size'),'No corners placed')
  await page.evaluate(key=>{
    const a=JSON.parse(localStorage.getItem(key))
    a.list.previous=structuredClone(a.list[a.active])
    a.list.previous.name='Preserved design'
    a.list[a.active].name='Juniper edited'
    a.active='previous'
    localStorage.setItem(key,JSON.stringify(a))
  },libraryKey)
  const edited=await open()
  assert.equal(edited.list[edited.active].name,'Juniper edited')
  assert.equal(edited.list.previous.name,'Preserved design')
  assert.equal(Object.keys(edited.list).length,2)
  await page.reload()
  await page.waitForFunction(()=>document.querySelector('#name')?.textContent==='Juniper edited')
  assert.deepEqual(errors,[])
  console.log('PASS • Both plans, blank New project, edited copy, previous design and reload')
}finally{await browser.close()}
