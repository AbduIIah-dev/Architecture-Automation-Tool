import assert from 'node:assert/strict'
import {chromium} from 'playwright'

const base=process.env.CEDAR_URL||'http://127.0.0.1:8001/'
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try {
  const page=await browser.newPage({viewport:{width:900,height:650}}), errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
  await page.goto(base)
  await page.locator('#wizard .setup-templates').click()
  for(const [key,name] of [['training','Cedar Learning Centre'],['software','Cedar Works']]){
    await page.locator('[data-template='+key+']').click()
    await page.waitForFunction(n=>document.querySelector('#project')?.textContent===n,name)
    await page.locator('#levels button').nth(1).click()
    await page.locator('#plan svg').waitFor()
    await page.locator('[data-mode=orbit]').click()
    await page.locator('#world canvas').waitFor()
    await page.locator('[data-mode=walk]').click()
    await page.locator('#minimap:not([hidden])').waitFor()
    await page.waitForFunction(()=>document.querySelector('#location-dot').hasAttribute('cx'))
    const x=Number(await page.locator('#location-dot').getAttribute('cx'))
    await page.keyboard.down('w')
    try{await page.waitForFunction(start=>Number(document.querySelector('#location-dot').getAttribute('cx'))>start+.05,x)}
    finally{await page.keyboard.up('w')}
    await page.locator('[data-mode=plan]').click()
    await page.locator('#plan svg').waitFor()
    assert.ok(await page.locator('#minimap').isHidden())
    console.log(name+' — 2D, orbit and walkthrough movement passed')
  }
  await page.reload()
  await page.waitForFunction(()=>document.querySelector('#project')?.textContent==='Cedar Works')
  await page.getByRole('link',{name:'Project editor'}).click()
  if(await page.locator('#wizard').evaluate(el=>el.open))await page.locator('#open-library').click()
  if(!await page.locator('#project-menu').evaluate(el=>el.open))await page.locator('#project-menu summary').click()
  await page.locator('header .template-link').click()
  await page.locator('#plan svg').waitFor()
  assert.deepEqual(errors,[])
}finally{await browser.close()}
