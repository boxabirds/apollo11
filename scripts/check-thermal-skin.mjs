// PORT=4197 node scripts/check-thermal-skin.mjs
// Compare fixed viewpoints in Columbia's frame across Earth and lunar orbit.
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'

const env=process.env,dir=env.CHECK_DIR||'artifacts/thermal-skin'
mkdirSync(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
  const page=await browser.newPage({viewport:{width:1440,height:900}})
  const issues=[]
  page.on('pageerror',e=>issues.push(e.message))
  page.on('console',m=>{if(['warning','error'].includes(m.type()))issues.push(m.text())})
  await directStart(page,{quality:'high',captions:false})
  await page.goto('http://127.0.0.1:'+(env.PORT||4197)+'/?diagnostics&chapter=park')
  await page.waitForFunction(()=>window.r?.ready&&document.documentElement.dataset.offline==='ready',null,{timeout:90000})
  await page.context().setOffline(true)
  await page.locator('[data-do=start]').click()
  await page.waitForFunction(()=>window.flight?.s.phase==='park')
  await page.addStyleTag({content:'body>:not(canvas){visibility:hidden!important} canvas{visibility:visible!important}'})
  await page.evaluate(()=>{
    flight.advance=()=>{}
    world.shake=false
    const draw=r.render.bind(r)
    r.render=()=>{
      const f=r.frame,c=f.cam
      if(window.shot){
        const {eye,at,fov,body}=window.shot
        const i=f.names.slice(0,f.count).indexOf(body)
        if(i>=0){
          const frame=c.vp.clone().fromArray(f.instances,24*i)
          c.eye.set(...eye).applyMatrix4(frame)
          c.target.set(...at).applyMatrix4(frame)
          c.vertical.set(0,1,0).transformDirection(frame)
          c.near=.018;c.fov=fov;c.shift=window.shot.pan||0;c.build(c.aspect)
          f.macroFocus=0
          window.drawn=true
        }
      }
      draw()
    }
  })
  // The crop contains the cone but excludes sky beyond its shoulders.
  const levels={}
  const measure=async (png,pan=0)=>page.evaluate(async ([data,pan])=>{
    const img=await createImageBitmap(new Blob([Uint8Array.from(atob(data),c=>c.charCodeAt(0))]))
    const [w,h]=[644,510]
    const ctx=new OffscreenCanvas(w,h).getContext('2d')
    ctx.drawImage(img,(w-img.width)/2,(h-img.height)/2)
    img.close()
    const px=ctx.getImageData(0,0,w,h).data
    const previous=window.lastCrop
    let sum=0,squares=0,blue=0,delta=0,flashes=0
    for(let i=0;i<px.length;i+=4){
      const y=.2126*px[i]+.7152*px[i+1]+.0722*px[i+2]
      sum+=y;squares+=y*y
      blue+=px[i+2]-px[i]
      if(pan){
        const diff=Math.abs(y-(.2126*previous[i]+.7152*previous[i+1]+.0722*previous[i+2]))
        delta+=diff
        if(diff>40)flashes++
      }
    }
    window.lastCrop=px
    const count=w*h,mean=sum/count
    return {mean,contrast:Math.sqrt(squares/count-mean*mean),blue:blue/count,delta:delta/count,flashes:flashes/count}
  },[png.toString('base64'),pan])
  const front=[[0,2.28,6.3],[0,1.31,0],38]
  const side=[[-5.4,2.5,2.3],[0,1.31,0],38]
  const hatch=[[0,1.84,2.7],[0,1.11,1.56],48]
  const close=[[-1.55,1.45,-1.43],[-1.10,1.16,-1.05],38]
  const aft=[[.5,2.36,-6.27],[0,1.31,0],38]
  for(const [phase,shots] of [
    ['park',{earth:front,left:side,hatch,detail:close,back:aft}],
    ['separate',{separate:front}],
    ['undock',{moon:front,slant:side,far:aft,latch:hatch,skin:close,eagle:[[0,11.84,2.35],[0,1.02,0],24],pass:[[0,8.1,4.4],[0,1.16,0],32]}],
    ['service',{service:front}],
    ['splash',{recovered:front}]
  ]){
    for(const [name,[eye,at,fov]] of Object.entries(shots)){
      if(env.ONLY&&!env.ONLY.split(',').includes(name))continue
      const data=await page.evaluate(async shot=>{
        const m=flight
        window.drawn=false
        window.shot=shot
        if(m.s.phase!==shot.phase){
          m.s=m.constructor.start(shot.phase,'easy','us').s
          m.onPhase(m.s)
          world.reset()
          m.s.running=false
          world.mode=0
        }
        if(shot.phase==='undock'&&shot.released&&m.s.age<120){
          m.act()
          for(let i=0;i<120;i++)m.step(1)
          m.s.running=false
          if(!m.s.gear||m.s.age<120)throw Error('Eagle did not separate')
        }
        for(let i=0;i<8;i++)await new Promise(requestAnimationFrame)
        const f=r.frame
        return {ok:window.drawn,light:f.light,sun:f.sun.toArray(),mode:f.mode,objects:[...new Set(f.names.slice(0,f.count))].slice(0,14)}
      },{phase,eye,at,fov,released:name==='eagle'||name==='pass',body:name==='recovered'?'recovered':'command'})
      assert(data.ok,name+' cannot locate '+JSON.stringify(data.objects))
      const png=await page.screenshot({path:dir+'/'+name+'.png'})
      const a=levels[name]=await measure(png)
      console.log(name,...[a.mean,a.contrast,a.blue].map(x=>x.toFixed(2)))
      if(env.PAN){
        // Quarter-pixel camera steps expose undersampled creases.
        const steps=[]
        for(let i=1;i<=8;i++){
          await page.evaluate(async x=>{
            window.shot.pan=x
            for(let j=0;j<3;j++)await new Promise(requestAnimationFrame)
          },i*.5/1440)
          const v=await measure(await page.screenshot({clip:{x:398,y:195,width:644,height:510}}),i)
          steps.push(v)
        }
        const mean=(key)=>steps.reduce((sum,a)=>sum+a[key],0)/steps.length
        console.log(name,'pan',mean('delta').toFixed(3),'flashes (%)',(100*mean('flashes')).toFixed(3))
      }
    }
  }
  assert.deepEqual(issues,[])
  if(!env.ONLY){
    assert(levels.moon.contrast>45,'lunar reflection missing')
    assert(levels.latch.mean>levels.hatch.mean+32,'the door must reflect different hemispheres')
    assert(levels.detail.blue>24&&Math.abs(levels.skin.blue)<12,'blue Earth reflection in the tape')
    assert(levels.recovered.blue< -12,'heated capsule must show its burnt side')
  }
}finally{await browser.close()}
