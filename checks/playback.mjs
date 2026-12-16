import {readFileSync} from 'node:fs'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome'})
try{
 const page=await browser.newPage()
 const data=readFileSync('checks/assist-review/walk.webm').toString('base64')
 const playback=await page.evaluate(async bytes=>{
   const video=document.createElement('video')
   video.muted=true
   document.body.append(video)
   video.src='data:video/webm;base64,'+bytes
   const end=new Promise((ok,fail)=>{
     video.onended=ok
     video.onerror=()=>fail(Error('decode failed'))
     setTimeout(()=>fail(Error('playback timeout')),25000)
   })
   await video.play()
   await end
   return [video.videoWidth,video.videoHeight,video.duration,video.getVideoPlaybackQuality().totalVideoFrames]
 },data)
 assert.deepEqual(playback,[960,540,6,72])
 console.log('PASS Chrome played WebM to end',playback)
}finally{await browser.close()}
