import assert from 'node:assert/strict'
import {chromium} from 'playwright'
const browser=await chromium.launch({channel:'chrome'})
try {
  const p=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:390,height:844},reducedMotion:'reduce'})
  await p.goto('http://127.0.0.1:8001/')
  const touch=await p.context().newCDPSession(p)
  const input=async(k,v)=>{await p.fill('#'+k,v);await p.press('#'+k,'Tab')}
  await p.tap('#exact')
  await p.selectOption('#site-unit','ft')
  await p.fill('#rect-w','60');await p.fill('#rect-d','42');await p.tap('#rectangle')
  await p.tap('#wizard-next');await p.selectOption('#edge-context','Road')
  await input('road-width','24');await input('road-length','35');await p.tap('#fit-plot')
  const check=async(a,b,d)=>{
    const edge=await p.evaluate(()=>JSON.parse(sessionStorage.getItem('cedar-setup-new')).plot.edges[0])
    assert.deepEqual([edge.s0,edge.s1,edge.width].map(n=>Math.round(n/.3048)),[a,b,d])
  }
  const drag=async(part,dx,dy)=>{
    const [x,y,scale]=await p.locator('#site-canvas [data-road="'+part+'"]').first().evaluate(el=>{
      const c=el.getBoundingClientRect()
      return [c.x+c.width*(el.dataset.road==='body'?.4:.5),c.y+c.height/2,el.getScreenCTM().a]
    })
    for(const [type,f] of [['touchStart',0],['touchMove',.5],['touchMove',1],['touchEnd',1]]){
      const touchPoints=type==='touchEnd'?[]:[{x:x+dx*f*.3048*scale,y:y+dy*f*.3048*scale}]
      await touch.send('Input.dispatchTouchEvent',{type,touchPoints})
    }
    await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(resolve)))
  }
  await drag('start',5,0);await check(5,35,24)
  await drag('end',6,0);await check(5,41,24)
  await drag('width',0,-4);await check(5,41,28)
  await drag('body',5,0);await check(10,46,28)
  await p.tap('#plot-undo');await check(5,41,28)
  await p.tap('#plot-redo');await check(10,46,28)
  await p.selectOption('#site-unit','m');await check(10,46,28)
  await p.reload();await p.waitForSelector('#road-length');await check(10,46,28)
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  console.log('PASS mobile touch · both ends, width, body, undo, redo, units, reload')
} finally {await browser.close()}
