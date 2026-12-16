// node --import tsx scripts/check-specimen.mjs http://127.0.0.1:4197/
// Compare two real canvas selections with independent triangle intersections.
// Rotate the specimen after selection and check the projected endpoints.
import {chromium} from 'playwright'
import {Ray} from 'three'
import {M,V} from '../src/gpu/geometry.ts'
import {SightMesh} from '../tests/sight-line.ts'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'

const out=process.env.CHECK_DIR||'artifacts/checks'
mkdirSync(out,{recursive:true})
const base=process.argv[2]||'http://127.0.0.1:4197/'
const solid=SightMesh.read('sample10072')
const browser=await chromium.launch({channel:'chrome',headless:true})
async function run(mobile){
  const viewport=mobile?{width:390,height:844}:{width:1416,height:845}
  const ctx=await browser.newContext({viewport,hasTouch:mobile,isMobile:mobile,deviceScaleFactor:mobile?1.5:1,reducedMotion:'reduce'})
  const pg=await ctx.newPage()
  pg.setDefaultTimeout(12000)
  const errors=[]
  pg.on('console',m=>{if(['error','warning'].includes(m.type()))errors.push(m.text().slice(0,320))})
  pg.on('pageerror',e=>errors.push(e.message))
  const url=new URL('?diagnostics&learn=sample-10072',base)
  const ready=()=>pg.waitForFunction(()=>window.study?.equipment?.model==='rock'&&window.r?.ready&&
    r.frame.names[0]==='sample10072'&&document.documentElement.dataset.offline==='ready',null,{timeout:60000})
  const press=cmd=>{
    const el=pg.locator('[data-guide="'+cmd+'"]').first()
    return mobile?el.tap():el.click()
  }
  const image=async title=>{
    await pg.waitForTimeout(210)
    const overflow=await pg.evaluate(()=>Array.from(document.querySelectorAll('.study,.study-scroll,.hardware-bar,.rock-lab'))
      .map(e=>e.scrollWidth-e.clientWidth).sort((a,b)=>b-a)[0])
    assert(overflow<2,'article overflowed by '+overflow)
    const name='specimen-'+(mobile?'phone':'desktop')+'-'+title
    await pg.screenshot({path:out+'/'+name+'.jpg',quality:94})
    assert.deepEqual(errors,[])
  }
  try{
    await pg.goto(url.href)
    await ready()
    await ctx.setOffline(true)
    await pg.reload()
    await ready()
    await press('plain')
    await image('face')
    await press('angle-3')
    await pg.locator('#lamp-angle').fill('69')
    await pg.waitForFunction(()=>study.equipment.lampAngle===69&&study.equipment.index===3)
    await pg.waitForTimeout(145)
    const view=await pg.evaluate(()=>{
      const {width,height,x,y}=document.querySelector('#viewport').getBoundingClientRect()
      return {x,y,width,height,eye:r.frame.cam.eye.toArray(),vp:r.frame.cam.vp.toArray()}
    })
    const eye=V(...view.eye),inverse=M().fromArray(view.vp).invert()
    await press('measure')
    const select=async(u,v,second=false)=>{
      const x=Math.round(view.width*u+view.x),y=Math.round(view.height*v+view.y)
      const goal=V(2*(x-view.x)/view.width-1,1-2*(y-view.y)/view.height,.5).applyMatrix4(inverse)
      const expected=solid.firstHit(new Ray(eye,goal.sub(eye).normalize()))
      assert(expected)
      if(mobile)await pg.touchscreen.tap(x,y)
      else await pg.mouse.click(x,y)
      const key=second?'b':'a'
      await pg.waitForFunction(k=>!!window.study?.ruler?.[k],key)
      const selected=V(...await pg.evaluate(k=>study.ruler[k].toArray(),key))
      const difference=selected.distanceTo(expected)*1000
      assert(difference<.15,'GPU pick differs from front surface by '+difference+' mm')
      return selected
    }
    const a=await select(.429,.524),b=await select(.571,.493,true)
    const distance=1000*a.distanceTo(b)
    assert(distance>1.8&&distance<12,'implausible separation')
    const mm=()=>pg.locator('#measured-length').innerText()
    assert.equal(await mm(),distance.toFixed(1)+' mm')
    await image('caliper')
    const ends=async()=>pg.locator('.caliper circle').evaluateAll(dots=>dots.map(el=>{
      const r=el.getBoundingClientRect()
      return [r.x+r.width/2,r.y+r.height/2]
    }))
    const first=await ends()
    await press('in')
    await press('angle-0')
    await pg.waitForTimeout(180)
    const final=await ends()
    assert.equal(await mm(),distance.toFixed(1)+' mm')
    assert(Math.abs(first[0][0]-final[0][0])+Math.abs(first[0][1]-final[0][1])>12)
    const vp=M().fromArray(await pg.evaluate(()=>r.frame.cam.vp.toArray()))
    for(const [i,p] of [a,b].entries()){
      const q=p.clone().applyMatrix4(vp)
      const err=Math.hypot((q.x+1)*view.width/2+view.x-final[i][0],(1-q.y)*view.height/2+view.y-final[i][1])
      assert(err<.85,'ruler projection missed by '+err+' px')
    }
    await press('technical')
    assert.equal(await mm(),distance.toFixed(1)+' mm')
    assert.equal(await pg.locator('.katex-error').count(),0)
    await press('measure')
    await pg.waitForFunction(()=>!study.ruler)
    assert(!await pg.locator('.caliper').isVisible())
    await press('return-scene')
    await pg.waitForFunction(()=>!world.studyOrbit&&!study.equipment&&r.frame.mode!==8)
    await press('equipment')
    await ready()
    await press('angle-1')
    await image('edge')
    await press('angle-2')
    await image('back')
    const plate=async(id,key,full=false)=>{
      const parent=full?'.study-photo':'.study'
      const el=pg.locator(parent+' [data-guide="plate-'+id+'"]')
      if(mobile)await el.tap()
      else await el.click()
      await pg.waitForFunction(({parent,key})=>{
        const pic=document.querySelector(parent+' img')
        return pic?.naturalWidth>100&&pic.currentSrc.includes(key)
      },{parent,key})
      await pg.waitForFunction(id=>[...document.querySelectorAll('.plates')].every(row=>
        row.querySelector('[aria-pressed=true]')?.dataset.guide==='plate-'+id),id)
    }
    await plate(1,'s79-27091')
    await press('photo')
    await plate(2,'s79-27092',true)
    assert((await pg.locator('.study-photo header a').innerText()).includes('S79-27092'))
    await press('magnify')
    await plate(1,'s79-27091',true)
    assert(await pg.locator('.study-photo.magnified').isVisible())
    await press('magnify')
    await image('plane')
    await plate(2,'s79-27092',true)
    await image('crossed')
    await press('dismiss')
    assert((await pg.locator('figcaption').innerText()).includes('S79-27092'))
    await pg.locator('.compare-why').click()
    await pg.waitForFunction(()=>study.slug==='thin-section')
    assert.equal(await pg.locator('.katex-error').count(),0)
    await press('back')
    assert((await pg.locator('figcaption').innerText()).includes('S79-27092'))
    await press('return-scene')
    await press('library')
    await pg.fill('#study-query','S79-27091')
    assert((await pg.locator('.study-results [data-topic="thin-section"]').count())===1)
    console.log(mobile?'touch':'desktop',await pg.evaluate(()=>document.documentElement.dataset.bundle),
      distance.toFixed(3)+' mm', 'offline selection, projection and light controls passed')
  }finally{await ctx.close()}
}
try{await run(false);await run(true)}finally{await browser.close()}
