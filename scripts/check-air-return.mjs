// node scripts/check-air-return.mjs [http://127.0.0.1:4196/] [desktop|mobile]
// Uses a packaged site with its service worker. Each run gets its own
// storage, drives only the normal interface and observes frame packets.
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'

const base=new URL(process.argv[2]??'http://127.0.0.1:4196/')
const only=process.argv[3]
assert(['desktop','mobile',undefined].includes(only),'Choose desktop, mobile or omit the second argument')
const directory='artifacts/checks'
mkdirSync(directory,{recursive:true})
const address=phase=>{
  const url=new URL(base)
  url.searchParams.set('diagnostics','1')
  url.searchParams.set('chapter',phase)
  return url.href
}
const near=(x,y,tolerance,label)=>assert(Math.abs(x-y)<=tolerance,label+' '+x+' outside '+y+' ± '+tolerance)
const deg=180/Math.PI
const angle=x=>Math.acos(Math.max(-1,Math.min(1,x)))*deg
const dot=(a,b)=>a.reduce((total,v,i)=>total+v*b[i],0)
const format=n=>+n.toFixed(3)

// Observe what the renderer actually received, including merged
// instances. Do not move the camera or replace the simulation clock.
function monitor(){
  const samples=window.returnSamples=[]
  const names=['command','recovered','apexCover','recoveryDeck','service','mainPack','whip']
  const loop=now=>{
    requestAnimationFrame(loop)
    const m=window.flight,f=window.r?.frame
    if(!m||!f||!window.world||m.s.failure)return
    const s=m.s,h=s.heat
    if(!['service','orient','entry','drogue','mains','splash'].includes(s.phase))return
    const matrix=packet=>packet&&f.instances.subarray(24*packet.start,24*packet.start+16)
    const packet=mesh=>f.draws.find(p=>p.mesh===mesh)
    const objects=Object.fromEntries(names.map(name=>[name,packet(f.meshes.get(name))]))
    const cm=matrix(objects.recovered??objects.command)
    if(!cm)return
    const vp=f.cam.vp
    const ndc=(mat,dy=0)=>{
      const p=f.cam.eye.clone().set(mat[12]+dy*mat[4],mat[13]+dy*mat[5],mat[14]+dy*mat[6]).applyMatrix4(vp)
      return Math.max(Math.abs(p.x),Math.abs(p.y))
    }
    const course=h.heading-h.track
    const v=[Math.cos(course)*Math.cos(h.gamma),Math.sin(h.gamma),Math.sin(course)*Math.cos(h.gamma)]
    const jets=Array.from({length:f.jetCount},(_,j)=>f.jets.subarray(16*j,16*j+16))
    const panels={}
    for(const [k,{mesh,shape}] of world.recovery.panels){
      const mat=matrix(packet(mesh))
      if(!mat)continue
      const p=shape.p
      let span=0
      // The last row is the skirt. Opening diameter can be observed
      // independently of the flight model's effective drag area.
      for(let i=(shape.h-1)*shape.w*3;i<p.length;i+=3){
        span=Math.max(span,p[i]*p[i]+p[i+2]*p[i+2])
      }
      panels[k]={r:Math.sqrt(span),ndc:ndc(mat),y:mat[13]}
    }
    samples.push({
      now,phase:s.phase,time:s.time,elapsed:h.elapsed,age:s.age,alt:h.nav.h,signal:s.signal,
      alpha:h.alpha,rate:m.speedFactor,rollRate:h.rollRate,g:h.g,plasma:h.plasma,
      shockCount:jets.filter(a=>a[11]===5).length,cmPorts:jets.filter(a=>a[11]===4&&a[7]<3&&a[3]<.04).map(a=>a[13]),
      thermal:h.layers[0],flux:h.heat,energy:h.energy,recession:h.ablated,area:h.canopyArea,
      cover:h.cover,drogue:h.drogue,mains:h.mains,switchAt:h.switchAt,
      cm:[...cm.slice(0,3),...cm.slice(4,7),...cm.slice(8,11)],
      v,forward:f.cam.forward.toArray(),position:ndc(cm,1),jets:f.jetCount,cloth:f.texels,
      panels,deck:!!objects.recoveryDeck,cap:!!objects.apexCover,attached:!!objects.service,
      packs:objects.mainPack?.count??0,whips:objects.whip?.count??0,
      water:f.water?.contact
    })
  }
  requestAnimationFrame(loop)
}

async function run(browser,mobile){
  const label=mobile?'mobile':'desktop'
  const context=await browser.newContext(mobile?
    {viewport:{width:412,height:892},deviceScaleFactor:2,isMobile:true,hasTouch:true}:
    {viewport:{width:1512,height:924},deviceScaleFactor:1})
  const page=await context.newPage()
  const issues=[]
  page.on('pageerror',e=>issues.push(e.message))
  page.on('console',m=>{if(['warning','error'].includes(m.type()))issues.push(m.text())})
  const wait=(fn,arg,timeout=90000)=>page.waitForFunction(fn,arg,{timeout})
  const ready=()=>wait(()=>window.r?.ready&&document.documentElement.dataset.offline==='ready'&&!!navigator.serviceWorker.controller)
  const action=async id=>{
    const button=page.locator('button[data-do="'+id+'"]').first()
    if(mobile)await button.tap({timeout:8000})
    else await button.click({timeout:8000})
  }
  const shot=async name=>{
    const state=await page.evaluate(()=>[flight.s.phase,+flight.s.heat.elapsed.toFixed(2),flight.s.failure])
    assert.equal(state[2],'')
    const path=directory+'/air-'+label+'-'+name+'.png'
    await page.screenshot({path})
    console.log(label,name,...state)
  }
  const samples=()=>page.evaluate(()=>window.returnSamples)
  try{
    await directStart(page)
    await page.goto(address('arm'))
    await ready()
    const info=await page.evaluate(()=>({bundle:document.documentElement.dataset.bundle,
      gpu:!!navigator.gpu&&!!r.device,physicalWidth:r.target.width,touch:navigator.maxTouchPoints}))
    console.log(label,info)
    assert(info.gpu&&info.bundle)
    if(mobile)assert(info.touch>0)
    await page.evaluate(monitor)
    await action('chapters')
    await action('chapter:service')
    await action('start')
    await wait(()=>window.flight?.s.phase==='service'&&window.returnSamples.length>3)
    await action('act')
    // The crew turns the shield forward when the player leaves it alone.
    await wait(()=>flight.s.phase==='orient'&&flight.s.age>.3)
    await wait(()=>flight.s.shield&&flight.s.age>4)
    await shot('separation')
    await wait(()=>flight.s.phase==='entry'&&flight.s.heat.elapsed>55)
    await shot('blackout')
    // Pause through the UI so the checkpoint includes exactly the
    // temperature grid and bank angle observed before the reload.
    await action('pause')
    await wait(()=>document.querySelector('button[data-do="quit"]'))
    const before=await page.evaluate(()=>JSON.parse(localStorage.getItem('apollo11:flight.v1')).s)
    assert.equal(before.phase,'entry')
    assert(before.heat.blackout&&before.heat.layers[0]>900)
    const earlier=await samples()
    await context.setOffline(true)
    const response=await page.reload()
    assert(response?.fromServiceWorker(),'Reload failed to use the service worker')
    await ready()
    assert.deepEqual(await page.evaluate(()=>[document.documentElement.dataset.bundle,navigator.onLine]),[info.bundle,false])
    await page.evaluate(monitor)
    await action('resume')
    await wait(()=>window.flight?.s.phase==='entry'&&window.returnSamples.length>1)
    const restored=await page.evaluate(()=>window.returnSamples[0])
    assert(restored.time>=before.time-.001&&restored.time<before.time+5)
    assert(restored.energy>=before.heat.energy&&restored.recession>=before.heat.ablated)
    assert(!restored.signal&&restored.flux>1e5)
    await wait(()=>flight.s.phase==='entry'&&flight.s.signal&&flight.s.heat.elapsed>240)
    await wait(()=>flight.s.phase==='entry'&&flight.s.heat.cover>.07)
    await shot('cover')
    await wait(()=>flight.s.phase==='drogue'&&flight.s.heat.drogue>2.4)
    await shot('drogues')
    await wait(()=>flight.s.phase==='mains'&&flight.s.heat.mains>.39)
    await shot('pilots')
    await wait(()=>flight.s.heat.mains>3.2)
    await shot('reefed')
    await wait(()=>flight.s.heat.mains>13.3)
    await shot('open')
    await wait(()=>flight.s.heat.nav.h<35&&flight.s.phase==='mains')
    await shot('approach')
    await wait(()=>flight.s.phase==='splash'&&flight.s.sea.elapsed>.12)
    await shot('impact')
    const later=await samples()
    const outcome=await page.evaluate(()=>{
      const {stats,heat:h,power}=flight.s
      return {at:stats.waterAt,sink:stats.splash,peak:h.peakTemp,peakG:h.peakG,second:h.secondG,afloat:power.afloat,
        rear:h.layers.at(-1),signal:flight.s.signal}
    })
    const all=[...earlier,...later]
    validate(all,outcome,label,earlier.length)
    if(!mobile)await failures(page,action,wait,ready)
    assert.deepEqual(issues,[])
    console.log(label,'passed ·',all.length,'observed frames with no browser warnings')
  }catch(e){
    await page.screenshot({path:directory+'/air-'+label+'-failure.png'}).catch(()=>{})
    console.error(label,issues,await page.evaluate(()=>[window.flight?.s.phase,window.flight?.s.failure,document.body.innerText.slice(0,280)]).catch(()=>null))
    throw e
  }finally{await context.close()}
}

function validate(all,outcome,label,afterResume){
  assert.equal([...new Set(all.map(s=>s.phase))].join('/'),'service/orient/entry/drogue/mains/splash')
  assert(outcome.afloat&&outcome.signal)
  near(outcome.at,703115,.25,'contact GET')
  near(outcome.sink,8.676,.04,'sink speed')
  near(outcome.peak,2830,10,'peak face temperature')
  near(outcome.peakG,6.56,.03,'first pulse')
  near(outcome.second,6,.04,'second pulse')
  assert(outcome.rear<312)
  const hit=(test,name)=>{
    const s=all.find(test)
    assert(s,label+' missing '+name)
    return s
  }
  const top=hit(s=>s.cover>=0,'forward cover')
  const d=hit(s=>s.drogue>=0,'drogue release')
  const m=hit(s=>s.mains>=0,'pilot release')
  const water=hit(s=>s.phase==='splash','contact')
  near(top.elapsed-top.cover-top.switchAt,.4,.025,'cover timer')
  near(d.cover-d.drogue,1.6,.025,'drogue delay')
  // The lower pressure switch is calibrated to the duration to splash.
  near(m.elapsed-m.mains,591.117,.08,'pilot release')
  near(.948*(m.alt+63.2*m.mains)/.3048,11057,8,'pilot pressure altitude in feet')
  hit(s=>s.phase==='orient'&&s.cmPorts.length>=1,'command-module slew jets')
  hit(s=>s.phase==='entry'&&s.cmPorts.some(j=>j===11||j===12),'entry roll pulse')
  const dumping=hit(s=>s.phase==='mains'&&s.cmPorts.length===10,'depletion burn')
  assert.deepEqual(dumping.cmPorts,[11,12,14,15,16,21,22,24,25,26])
  near(water.elapsed,929.3,.12,'water time')
  assert(top.deck&&top.cap&&top.packs===3)
  assert(d.deck&&d.packs===3)
  assert(m.deck&&m.packs===3)
  assert(water.deck&&water.water>=0)
  const at=(field,time)=>hit(s=>s[field]>=time&&s[field]<time+.3,field+' +'+time)
  const visible=(s,ids,bound=1)=>{
    for(const id of ids){
      const panel=s.panels[id]
      assert(panel,'missing panel '+id+' at EI +'+s.elapsed)
      assert(Number.isFinite(panel.r)&&panel.r>0&&panel.ndc<bound,'panel '+id+' at EI +'+s.elapsed+' is off camera '+panel.ndc)
    }
  }
  visible(at('cover',.09),[8])
  assert(at('cover',.38).panels[8].r>.7,'cover parachute failed to open')
  const reefed=at('drogue',2.2),pair=hit(s=>s.drogue>12&&s.drogue<17,'full drogues')
  visible(reefed,[3,4])
  visible(pair,[3,4])
  assert(reefed.panels[3].r<pair.panels[3].r&&reefed.area<pair.area)
  const pilots=at('mains',.35),first=at('mains',3.2),second=at('mains',9.2),open=at('mains',13.1)
  visible(pilots,[5,6,7])
  for(const s of [first,second,open]){
    assert.equal(s.packs,0)
    visible(s,[0,1,2,5,6,7])
    assert(s.cloth>10000)
  }
  assert(first.area<second.area&&second.area<open.area)
  for(let i=0;i<3;i++){
    assert(first.panels[i].r<second.panels[i].r&&second.panels[i].r<open.panels[i].r)
    near(open.panels[i].r,9.14,.8,'full skirt radius')
  }
  near(open.area,1094.28,.2,'drag area')
  assert.equal(open.whips,2)
  assert(open.panels[3]&&open.panels[4],'released drogues should drift out of view')
  let maxAngle=0,maxView=0,maxTrim=0,maxCM=0,shock=0,boundary=0
  const slow=[0,0,0]
  for(let i=0;i<all.length;i++){
    const s=all[i],p=all[i-1]
    const axes=[s.cm.slice(0,3),s.cm.slice(3,6),s.cm.slice(6)]
    for(const a of axes)near(dot(a,a),1,.001,'basis length')
    for(let j=0;j<3;j++)near(dot(axes[j],axes[(j+1)%3]),0,.001,'orthogonality')
    assert(s.rate>=0&&s.rate<=147&&s.g<12)
    if(s.phase==='orient'&&s.age<8)near(s.rate,1,.001,'separation playback')
    if(s.phase==='entry'){
      const trim=angle(dot(axes[1],s.v))
      maxTrim=Math.max(maxTrim,Math.abs(trim-s.alpha))
      assert(Math.abs(s.rollRate)<=20.001)
      if(s.plasma>.75){
        assert(s.shockCount===1&&s.thermal>295)
        shock++
      }
    }
    if(s.phase==='mains'&&s.alt<28)near(s.rate,1,.001,'impact playback')
    if(s.phase!=='service')maxCM=Math.max(maxCM,s.position)
    for(const [j,v] of [s.cover,s.drogue,s.mains].entries()){
      if(v>=0&&v<.6){assert(s.rate>0&&s.rate<1);slow[j]++}
    }
    for(const threshold of ['energy','recession','elapsed'])if(p)assert(s[threshold]>=p[threshold]-1e-6,'regressed '+threshold)
    if(!p||i===afterResume)continue
    const body=angle((dot(p.cm,s.cm)-1)/2)
    const aim=angle(dot(p.forward,s.forward))
    if(p.phase!==s.phase)boundary=Math.max(boundary,body,aim)
    maxAngle=Math.max(maxAngle,body)
    maxView=Math.max(maxView,aim)
  }
  console.log(label,'peak changes in degrees, projection, slow frames',
    {maxAngle:format(maxAngle),maxView:format(maxView),maxTrim:format(maxTrim),
      boundary:format(boundary),maxCM:format(maxCM),slow,shock})
  assert(slow.every(n=>n>=8)&&shock>12)
  assert(maxAngle<18&&maxView<18&&boundary<8,'sudden pose change')
  assert(maxTrim<.03,'heat shield orientation mismatch')
  assert(maxCM<1.1,'capsule lost outside viewport')
}

async function failures(page,action,wait,ready){
  // This second run starts in the drogue chapter, still offline. Hard
  // allows an early main command and reports a recoverable failure.
  const response=await page.goto(address('drogue'))
  assert(response?.fromServiceWorker())
  await ready()
  await action('level:hard')
  await action('start')
  await wait(()=>window.flight?.s.phase==='drogue')
  await action('act')
  await wait(()=>flight.s.failure.includes('safe deployment'))
  await action('retry')
  await wait(()=>!flight.s.failure&&flight.s.phase==='drogue')
  assert(await page.evaluate(()=>flight.s.heat.nav.h>5500&&flight.s.heat.mains<0))
  console.log('Hard early deployment rejected and checkpoint restored offline')
}

const browser=await chromium.launch({channel:'chrome',headless:true})
try{
  if(only!=='mobile')await run(browser,false)
  if(only!=='desktop')await run(browser,true)
}finally{await browser.close()}
