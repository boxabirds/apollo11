// PORT=4197 node scripts/check-moon-shadows.mjs
// Move the centre of the light maps across a fixed survey shot. Eagle,
// the terrain, the Sun and the camera all stay in their real frames.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {directStart} from './flight-start.mjs'

const base='http://127.0.0.1:'+(process.env.PORT||4197)+'/'
const out=process.env.CHECK_DIR||'artifacts/sun'
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
  for(const touch of [false,true]){
    const viewport=touch?{width:390,height:844}:{width:1440,height:900}
    const ctx=await browser.newContext({viewport,hasTouch:touch,isMobile:touch})
    const page=await ctx.newPage(),issues=[]
    page.on('console',m=>{if(['error','warning'].includes(m.type()))issues.push(m.text())})
    page.on('pageerror',e=>issues.push(e.message))
    await directStart(page,{quality:'high',captions:false})
    await page.goto(base+'?diagnostics&eva=inspection')
    await page.waitForFunction(()=>window.r?.ready&&document.documentElement.dataset.offline==='ready',null,{timeout:90000})
    await ctx.setOffline(true)
    await page.locator('[data-do=start]').click()
    await page.waitForFunction(()=>window.flight?.s.phase==='eva')
    await page.addStyleTag({content:'body>:not(canvas){visibility:hidden!important} canvas{visibility:visible!important}'})
    await page.evaluate(()=>{
      flight.advance=()=>{}
      world.shake=false
      const draw=window.drawScene=r.render.bind(r)
      const d=flight.s.descent
      r.render=()=>{
        const f=r.frame,c=f.cam
        c.eye.set(d.x+11,d.floor+37,d.z+.02)
        c.target.set(d.x+11,d.floor,d.z)
        c.fov=52;c.shift=0;c.build(c.aspect)
        f.shadowAt.set(d.x+2,d.floor+1,d.z+(window.distance||0))
        f.exposure=1.17;f.macroFocus=0
        draw()
      }
    })
    const means=[]
    for(const distance of [0,-4,-8,-12,-16,-18,-20,-25,-30]){
      await page.evaluate(async z=>{
        window.distance=z
        for(let i=0;i<3;i++)await new Promise(done=>requestAnimationFrame(done))
      },distance)
      const name=(touch?'phone':'desktop')+distance
      const png=await page.screenshot({path:out+'/'+name+'.png'})
      const [shade,sun]=await page.evaluate(async bytes=>{
        const img=await createImageBitmap(new Blob([Uint8Array.from(atob(bytes),x=>x.charCodeAt(0))]))
        const {width:w,height:h}=img
        const ctx=new OffscreenCanvas(w,h).getContext('2d',{willReadFrequently:true})
        ctx.drawImage(img,0,0)
        // Two equal clear patches 11 m downrange, one under the ascent stage
        // shadow and one to its side. Per-pixel scale follows the 52° lens.
        const m=h/(74*Math.tan(26*Math.PI/180))
        const sample=z=>{
          const size=Math.floor(1.6*m)
          const rgba=ctx.getImageData(Math.round(w/2-size/2),Math.round(h/2+z*m-size/2),size,size).data
          let total=0
          for(let i=1;i<rgba.length;i+=4)total+=rgba[i]
          return total/(size*size)
        }
        return [sample(2.14),sample(-4.17)]
      },png.toString('base64'))
      console.log(name,shade.toFixed(1),sun.toFixed(1))
      assert(shade<sun*.5&&sun>46,name+' lost the lander shadow')
      means.push(shade)
    }
    assert(Math.max(...means)-Math.min(...means)<12,'shadow brightness changed during handover')
    // Seek through both boundaries and back on one live renderer.
    const states=await page.evaluate(async()=>{
      r.render=window.drawScene
      const states=[]
      for(const stage of ['final','landed','eva','return','rise','ready','eva']){
        flight.s=flight.constructor.start(stage,'easy','us').s
        flight.onPhase(flight.s)
        world.reset()
        for(let i=0;i<5;i++)await new Promise(done=>requestAnimationFrame(done))
        await r.device.queue.onSubmittedWorkDone()
        const f=r.frame.outside??r.frame
        states.push([stage,!!f.sunTiles,!!r.siteShadow])
      }
      return states
    })
    console.log(states)
    for(const [stage,tiles,active] of states){
      assert.equal(tiles,['landed','eva','return'].includes(stage),stage)
      assert.equal(active,tiles,stage)
    }
    assert.deepEqual(issues,[])
    await ctx.close()
  }
}finally{await browser.close()}
