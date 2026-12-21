// PORT=4197 node scripts/check-thermal-skin.mjs
// Inspect the reflective covering on each spacecraft and on the foil
// collector. ONLY=earth,detail,moon,skin,pass,service PAN=1 for a slow pan.
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {chromium} from 'playwright'
import gear from '../src/data/spacecraft.json' with {type:'json'}
import {directStart} from './flight-start.mjs'

const env=process.env,dir=env.CHECK_DIR||'artifacts/thermal-skin'
mkdirSync(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
  const page=await browser.newPage({viewport:{width:1440,height:900}})
  const issues=[]
  const issue=text=>{
    if(!issues.length)console.error(text)
    issues.push(text)
  }
  page.on('pageerror',e=>issue(e.message))
  page.on('console',m=>{if(['warning','error'].includes(m.type()))issue(m.text())})
  await directStart(page,{quality:'high',captions:false})
  await page.goto('http://127.0.0.1:'+(env.PORT||4197)+'/?diagnostics&chapter=park')
  await page.waitForFunction(()=>!!document.querySelector('.broken')||window.r?.ready&&document.documentElement.dataset.offline==='ready',null,{timeout:90000})
  assert.deepEqual(issues,[])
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
        const [part,number]=body.split('#')
        let i=-1
        for(let j=0;j<=Number(number||0);j++){
          i=f.names.indexOf(part,i+1)
          if(i<0||i>=f.count){i=-1;break}
        }
        if(i>=0){
          // Synthetic witness to check that dust can mask a specular reflection.
          if(window.shot.dust)f.instances[24*i+19]=5.63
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
  // Use a fixed centre crop, inside the cone in the two frontal views.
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
  const hanging={sling:2.85,clip:2.85,lowered:4.31}
  const inspection={give:18.8,take:19.08,onRail:38,railSide:38,holding:44.58,receiving:125.88}
  const [,z]=gear.socket
  const padViews={}
  for(let i=0;i<4;i++){
    padViews['pad'+i]=[[.61,.76,z+1.07],[0,.095,z],48,'shoe#'+i]
    padViews['rim'+i]=[[-.82,.197,z+.63],[0,.075,z],36,'shoe#'+i]
    padViews['inner'+i]=[[-.4,.84,z-.73],[0,.095,z],51,'shoe#'+i]
  }
  const probe={seaHatch:'wind',seaRear:'lee',seaSide:'yaw',seaJet:'shoulder'}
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
    ['splash',{
      recovered:front,seaSide:side,seaHatch:hatch,seaRear:aft,
      seaJet:[[1.94,1.12,2.29],[1.29,.69,1.29],42],
      seaGold:[[-1.65,2.6,-2.29],[-.89,1.23,-1.26],44],
      seaFar:[[5.1,3.62,7.45],[0,1.02,0],37],
      seaTop:[[.22,6.95,2.1],[0,1.44,0],46]
    }],
    ['eva',{
      edc:[[-.23,.123,.268],[0,-.032,.004],39,'filmBody'],
      lens:[[.012,.014,.263],[0,0,.093],34,'filmBody'],
      edcRight:[[-.325,.054,.023],[0,-.032,.009],38,'filmBody'],
      edcLeft:[[.306,-.01,.143],[0,-.032,.009],38,'filmBody'],
      grip:[[-.117,-.127,.231],[0,-.076,.035],39,'filmBody'],
      mount:[[.29,.019,-.065],[0,-.074,-.078],37,'filmBody'],
      mag:[[.022,.179,-.034],[0,.038,0],39,'filmBack'],
      motor:[[.114,-.143,.154],[0,-.064,.021],37,'filmBody'],
      worn:[[-.259,.144,.75],[0,-.063,-.06],38,'filmBody'],
      ...padViews,dusty:padViews.pad1,
      bay:[[-.15,1.9,3.4],[-.15,1.9,2.45],40],
      strut:[[3.4,1.2,3.4],[2.4,1,2.4],40],
      gold:[[-.51,2.23,-3.01],[-.54,2.15,-2.1],28],
      copper:[[.37,2.22,-3.05],[.34,2.18,-2.22],31],
      rear:[[0,2.2,-3.9],[0,2.2,-2.2],40],
      leg:[[1.7,1.35,3.93],[.22,1.4,3.74],48],
      blanket:[[2.28,2.2,2.28],[1.7,2.2,1.7],46],
      stage:[[-1,3.1,12.4],[0,3,0],42],
      sheet:[[-1.53,-.65,.12],[0,-.65,0],54,'windFoil'],
      reverse:[[1.53,-.65,.12],[0,-.65,0],54,'windFoil'],
      sun:[[-.43,-1.2,0],[0,-1.2,0],42,'windFoil'],
      shade:[[.43,-1.2,0],[0,-1.2,0],42,'windFoil'],
      deployment:[[2.79,.08,2.55],[0,-.65,0],23,'windFoil'],
      diagonal:[[2.14,.04,3.14],[0,-.65,0],23,'windFoil'],
      glint:[[-.36,-.72,.12],[0,-.73,0],38,'windFoil'],
      crease:[[.35,-.315,.12],[0,-.380,0],38,'windFoil'],
      low:[[.81,-1.4,.41],[0,-.78,0],58,'windFoil'],
      high:[[-.79,-.3,.36],[0,-.78,0],58,'windFoil'],
      hook:[[-1.1,-.56,1.15],[0,-.59,0],55,'windFoil',8.2],
      reeling:[[-.77,-.29,.7],[0,-.28,0],49,'windFoil',9.26],
      rolled:[[-.37,.05,.32],[0,-.02,0],46,'windFoil',10.59],
      sling:[[.481,.09,-.31],[0,-.027,-.08],42,'filmBody'],
      clip:[[.098,.037,-.254],[0,0,-.022],39,'filmBack'],
      lowered:[[-.51,.13,.29],[0,-.04,-.03],47,'filmBody'],
      give:[[.075,.23,.54],[0,-.05,-.02],46,'filmBody'],
      take:[[-.014,.27,.55],[0,-.05,-.02],46,'filmBody'],
      onRail:[[-.337,.12,-.327],[0,-.059,-.01],51,'filmBody'],
      railSide:[[-.218,.024,-.152],[0,-.094,-.021],51,'filmBody'],
      holding:[[-.302,.193,.29],[0,-.067,-.02],56,'filmBody'],
      receiving:[[0,.24,.61],[0,-.027,.01],41,'filmBody']
    }]
  ]){
    for(const [name,[eye,at,fov,body,wind]] of Object.entries(shots)){
      if(env.ONLY&&!env.ONLY.split(',').includes(name))continue
      assert([...eye,...at,fov].every(Number.isFinite),name+' camera')
      const data=await page.evaluate(async shot=>{
        const m=flight
        window.drawn=false
        window.shot=shot
        if(shot.inspection||shot.hanging){
          const route=shot.inspection?'inspection':'sill'
          if(window.route!==route){
            window.route=route
            m.s=shot.inspection?m.constructor.field(route,'easy','us').s:m.constructor.start('eva','easy','us').s
            m.onPhase(m.s)
            world.reset()
            world.mode=0
          }
          m.s.running=true
          const a=m.s.astronaut
          const reached=()=>shot.inspection?a.work===5&&!a.staging&&a.workAt>=shot.inspection:
            a.ladder>=1&&a.printAt>=0&&m.s.age-a.printAt+.71>=shot.hanging
          for(let i=0;i<12000&&!reached();i++){
            if(m.s.hold||shot.inspection&&!a.move&&!a.work&&i%15===0)m.act()
            m.step(1/60)
          }
          if(!reached())throw Error('Camera transfer missed '+[a.work,a.workAt,a.done,a.ladder,a.printAt,m.s.age,m.s.failure])
          m.s.running=false
        }
        if(shot.wind&&!window.winding){
          window.winding=true
          m.s=m.constructor.field('basalt','easy','us').s
          m.onPhase(m.s)
          world.reset()
          world.mode=0
        }
        if(shot.wind){
          m.s.running=true
          for(let i=0;i<1200&&m.s.astronaut.foilTime<shot.wind;i++)m.step(1/60)
          if(Math.abs(m.s.astronaut.foilTime-shot.wind)>.017)throw Error('foil recovery timing '+m.s.astronaut.foilTime+' vs '+shot.wind)
          m.s.running=false
        }
        if(m.s.phase!==shot.phase){
          m.s=shot.phase==='eva'?m.constructor.field('bulk','easy','us').s:m.constructor.start(shot.phase,'easy','us').s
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
        // The recovery cloud map is populated in strips. Its last strip
        // replaces the provisional sky in both the sea and the tape.
        const pending=()=>shot.phase==='eva'?r.land.pending:shot.phase==='splash'&&!r.recoveryClouds.ready
        for(let i=0;i<8||pending();i++){
          if(i>240)throw Error(shot.phase+' did not settle')
          await new Promise(requestAnimationFrame)
        }
        if(shot.body.startsWith('shoe#')&&!window.seated){
          window.seated=true
          const {params,scour}=r.frame
          if(params[254]!==4||params[255]!==1||scour?.pads?.length!==4)throw Error('four supports')
          for(const [i,pad] of scour.pads.entries()){
            if(!(pad[3]>=.02&&pad[3]<=.05))throw Error('seated '+i+' at '+pad[3])
            if(pad.some((v,k)=>Math.abs(v-params[160+4*i+k])>1e-5))throw Error('shadow offset '+i)
          }
        }
        if(shot.wind){
          const {p,w,h}=world.collector.shape
          const y=-p[3*w*(h-1)+1]
          if(shot.wind<9?y<1.25:shot.wind<10?y<.58||y>.78:y>.002)throw Error('foil exposed '+y)
        }
        return window.drawn
      },{phase,eye,at,fov,wind,hanging:hanging[name],inspection:inspection[name],dust:name==='dusty',released:name==='eagle'||name==='pass',body:body??(phase==='eva'?'descent':phase==='splash'?'recovered':'command')})
      assert(data,name+' missing from frame')
      const png=await page.screenshot({path:dir+'/'+name+'.png'})
      const a=levels[name]=await measure(png)
      console.log(name,...[a.mean,a.contrast,a.blue].map(x=>x.toFixed(2)))
      if(probe[name]&&!env.PAN){
        // Turn off just one integrated heat load in this disposable flight.
        // Leave temperature, total char depth, camera and ocean unchanged.
        const change=value=>page.evaluate(async ([station,value])=>{
          const h=flight.s.heat
          const c=station==='wind'?h:h.profile[station]
          const energy=c.energy
          c.energy=value
          for(let i=0;i<3;i++)await new Promise(requestAnimationFrame)
          return energy
        },[probe[name],value])
        const original=await change(0)
        assert(original>0,name+' missing energy')
        const missing=await measure(await page.screenshot(),1)
        await change(original)
        const restored=await measure(await page.screenshot())
        console.log('load',probe[name],(original/1e6).toFixed(2),'MJ/m², mean change',missing.delta.toFixed(3),'restored',Math.abs(restored.mean-a.mean).toFixed(3))
        assert(missing.delta>.5,name+' ignores '+probe[name]+' heating')
        assert(Math.abs(restored.mean-a.mean)<.12,name+' failed to restore the flight')
      }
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
  if(levels.edc&&levels.mag&&!env.PAN){
    assert(levels.edc.mean>60,'lost silver finish on the worn camera')
    assert(levels.mag.blue< -25,'missing orange exposure chart')
    await page.evaluate(()=>{
      const m=flight
      m.s=m.constructor.field('bulk','easy','us').s
      m.onPhase(m.s)
      m.s.running=false
      world.reset()
      window.shot={body:'filmBody',eye:[-.32,.146,.066],at:[0,-.043,-.016],fov:42}
      document.querySelector('[data-do=learn]').click()
    })
    await page.waitForFunction(()=>!!window.study?.slug&&!r.land.pending)
    const hits=await page.evaluate(async()=>{
      for(let i=0;i<12;i++)await new Promise(requestAnimationFrame)
      const point=id=>{
        const f=r.frame,index=f.names.indexOf(id)
        if(index<0||index>=f.count)throw Error('missing camera part '+id)
        const ndc=f.cam.ndc(f.cam.eye.clone().fromArray(f.instances,index*24+12))
        return [(1+ndc.x)/2,(1-ndc.y)/2]
      }
      const picks=[]
      for(const touch of [false,true])for(const id of ['filmBody','filmBack']){
        const [u,v]=point(id)
        const item=await study.inspect(u,v,touch)
        picks.push([item?.hit.id,item?.slug])
      }
      return picks
    })
    const expected=[['filmBody','surface-camera'],['filmBack','film-magazine']]
    assert.deepEqual(hits,[...expected,...expected])
    console.log('camera and magazine selected by mouse and touch')
  }
  assert.deepEqual(issues,[])
  if(levels.pad1&&levels.dusty){
    assert(levels.pad1.blue< -24&&levels.pad1.contrast>32,'lost pad folds')
    assert(levels.dusty.blue>levels.pad1.blue+12,'grains failed to cover the film')
  }
  if(!env.ONLY){
    assert(levels.moon.contrast>45,'lunar reflection missing')
    assert(levels.latch.mean>levels.hatch.mean+32,'the door must reflect different hemispheres')
    assert(levels.detail.blue>24&&Math.abs(levels.skin.blue)<12,'blue Earth reflection in the tape')
    assert(levels.sun.mean>levels.shade.mean+60,'foil faces are indistinguishable')
    assert(levels.glint.mean<225&&levels.glint.contrast>23,'lost folds in the foil highlights')
    assert(levels.crease.mean>56&&levels.crease.contrast>6,'lost folds behind the pole')
    assert(levels.rear.contrast>44&&levels.rear.blue< -20,'lost colour or contrast in Eagle’s rear bay')
    assert(levels.recovered.blue< -12,'heated capsule must show its burnt side')
  }
}finally{await browser.close()}
