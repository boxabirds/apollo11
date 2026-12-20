import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {fillCloud,ownerLook,uniformFloats,mouths,deflectorTop,type CloudInputs} from '../src/world/cloudHost.ts'
import {defaults,presets} from '../src/world/cloudParams.ts'
import {blackbody,skyScale} from '../src/world/cloudLight.ts'
import {smokeHeader,earlyClimb,thrustLevel,trenchFeed} from '../src/world/launchCloud.ts'
import {CloudGovernor,cloudLevels,cloudTiers,frameTarget,missShare} from '../src/gpu/cloudGovernor.ts'

const owner=JSON.parse(readFileSync('src/data/owner-lighting-v1.json','utf8'))
const file=readFileSync('public/assets/world/launch-smoke.bin')
const frames=smokeHeader(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength) as ArrayBuffer).header.frames
// The lab's own inputs (lab/derived.json, from the game at T0, and lab/cloud.ts).
const lab=JSON.parse(readFileSync('lab/derived.json','utf8'))
function labInputs(t:number):CloudInputs{
  const climb=earlyClimb(t)
  return {eye:[0,-25,1500],right:[1,0,0],up:[0,1,0],forward:[0,0,-1],tanHalf:Math.tan(7.7*Math.PI/360),aspect:4/3,size:[1024,768,256,192],frame:0,
    frames,time:t,sun:lab.sun,beam:lab.beam,normal:lab.measured.normal,diffuse:lab.measured.diffuse,
    top:[0,climb,0],bottom:[0,Math.max(climb-ownerLook.flameLength,deflectorTop),0],thrust:thrustLevel(t),feed:trenchFeed(t),show:[1,1,1,1],look:ownerLook}
}
const vec=(u:Float32Array,i:number)=>Array.from(u.subarray(4*i,4*i+4))
const close=(a:number[],b:number[],what:string)=>a.forEach((x,i)=>assert(Math.abs(x-b[i])<=1e-5*Math.max(1,Math.abs(b[i])),what+': '+a+' against '+b))

test('the look is the lab\'s defaults with the owner\'s values, read from the shared files',()=>{
  for(const [k,v] of Object.entries(owner.values))assert.equal(ownerLook[k],v,k)
  for(const k of Object.keys(defaults))if(!(k in owner.values))assert.equal(ownerLook[k],defaults[k],k)
  // The lab opens on the same preset.
  const opening=presets[0]
  assert.equal(opening.name,owner.name)
  for(const [k,v] of Object.entries(owner.values))assert.equal(opening.values[k],v,k)
  assert(Object.isFrozen(ownerLook))
  // The game's host reads no look value of its own.
  const host=readFileSync('src/gpu/launchCloud.ts','utf8')
  for(const key of Object.keys(owner.values))assert(!new RegExp('\\b'+key+':[\\d.]').test(host),key+' typed into the host')
})

test('the host fills the lab\'s input block as the lab does, from the lab\'s own inputs',()=>{
  const u=new Float32Array(uniformFloats)
  for(const t of [2,5,10]){
    const i=labInputs(t),filled=fillCloud(u,i),s=ownerLook
    // Media, phase, octaves, heat and march: the owner's values where the lab puts them.
    close(vec(u,16),[s.steamAlbedo,s.sootAlbedo,s.steamExt,s.sootExt],'media')
    close(vec(u,17),[s.shareFloor,s.densityPower,s.steamGain,s.sootHeat],'media2')
    close(vec(u,18),[s.gForward,s.gBack,s.phaseBlend,s.octaves],'phase')
    close(vec(u,19),[s.msA,s.msB,s.msC,s.powder],'ms')
    close(vec(u,20),[s.gasT,s.heatPower,s.emission,303],'heat')
    close(vec(u,21),[s.stepSize,s.stepGrowth,s.maxSteps,s.jitter],'march')
    // The Sun: the measured beam at 100 lm/W, times the owner's 1.09 (lab/cloud.ts sunE).
    const tint=lab.beam.map((x:number)=>x/(.2126*lab.beam[0]+.7152*lab.beam[1]+.0722*lab.beam[2]))
    close(vec(u,12).slice(0,3),tint.map((x:number)=>x*lab.measured.normal*s.sunEfficacy/1000*s.sunScale),'sun')
    // The column: K lights below the film-cooled band, from the top of the column down (lab/cloud.ts fill).
    const climb=earlyClimb(t),bottom=Math.max(climb-s.flameLength,deflectorTop),coreLen=Math.max(0,climb-s.sheathLength-bottom)
    for(let k=0;k<s.columnLights;k++){
      const power=2*s.flameRadius*coreLen/s.columnLights*s.fireScale
      close(vec(u,36+2*k),[0,climb-s.sheathLength-(k+.5)/s.columnLights*coreLen,0,s.flameRadius],'light '+k)
      close(vec(u,37+2*k),[...blackbody(s.coreT).slice(0,3).map(x=>x*s.flameEmissivity*thrustLevel(t)*power),0],'light '+k)
    }
    const feed=trenchFeed(t)
    if(feed>0)mouths.forEach((m,j)=>close(vec(u,36+2*(s.columnLights+j)),[...m,Math.sqrt(s.trenchArea/Math.PI)],'trench '+j))
    assert.equal(filled.lights,s.columnLights+(feed>0?2:0))
    close(vec(u,25),[bottom,s.sheathLength,climb,filled.lights],'flame2')
  }
})

test('the sky\'s integral is taken every frame at full quality, and may lag the Sun a little at the lower levels',()=>{
  const u=new Float32Array(uniformFloats),v=new Float32Array(uniformFloats)
  const base=labInputs(5),s=ownerLook
  const horizontal=base.diffuse*s.skyEfficacy*1e-3*s.skyScale
  const exact=skyScale(base.sun as number[],horizontal,s.skyBlue)
  fillCloud(u,base)
  assert.equal(u[13*4],Math.fround(exact.zenith))
  assert.deepEqual(Array.from(u.subarray(14*4,14*4+3)),exact.mean.map(Math.fround))
  // With a tolerance the shape is kept and scaled by the irradiance: the same to float precision.
  fillCloud(v,{...base,skyTolerance:1e-3})
  close(vec(v,13),vec(u,13),'zenith');close(vec(v,14),vec(u,14),'mean')
  // The Sun moves less than the tolerance: kept. Further: taken again, exactly.
  const kept=v[13*4],near=[base.sun[0]+4e-4,base.sun[1],base.sun[2]]
  fillCloud(v,{...base,sun:near,skyTolerance:1e-3})
  assert.equal(v[13*4],kept)
  assert.notEqual(skyScale(near,horizontal,s.skyBlue).zenith,exact.zenith)
  const far=[base.sun[0]+.05,base.sun[1]-.02,base.sun[2]],moved=skyScale(far,horizontal,s.skyBlue)
  fillCloud(v,{...base,sun:far,skyTolerance:1e-3})
  close([v[13*4]],[moved.zenith],'zenith after the Sun moved')
})

test('the governor changes quality multipliers alone, and starts at the lab\'s full quality',()=>{
  for(const level of cloudLevels)assert.deepEqual(Object.keys(level).sort(),['bake','every','light','scale','steps'])
  // Full quality: the lab's still image at the owner's opening settings (a quarter, 512 steps, both volumes full, solved every frame).
  assert.deepEqual(cloudLevels[cloudTiers.high],{scale:1/[1/3,1/2,1,1/4][owner.openingSettings.scale],steps:defaults.maxSteps,bake:2,light:1,every:1})
  for(let i=1;i<cloudLevels.length;i++){
    const a=cloudLevels[i-1],b=cloudLevels[i]
    assert(b.scale>=a.scale&&b.steps<=a.steps&&b.bake<=a.bake&&b.light<=a.light&&b.every>=a.every)
  }
})

// A simulated GPU, as the lab tests its governor with a slowed GPU: each frame
// costs the scene plus the cloud at the governor's level, and a display with
// vsync shows it at the next refresh. Returns the level and interval per frame.
const refresh=1000/60
function fly(g:CloudGovernor,cost:(level:number,ms:number)=>number,seconds:number,{vsync=true,gpu=true}={}){
  const out:{level:number,ms:number,at:number}[]=[]
  for(let at=0;at<seconds*1000;){
    const c=cost(g.level,at),ms=vsync?Math.ceil(c/refresh-1e-9)*refresh:c
    out.push({level:g.level,ms,at})
    g.frame(ms)
    if(gpu)g.report(c)
    at+=ms
  }
  return out
}
// The cloud's cost per level on an Apple M2 at 2560 by 1664 (measured, ms, rounded).
const m2Cloud=[24,7,5,4,3.2,2.2]
const missedShare=(f:{ms:number}[])=>f.filter(x=>x.ms>missShare*frameTarget).length/f.length

test('on a slow GPU the governor steps down to the best level that holds 60 frames a second, and stays there',()=>{
  const g=new CloudGovernor(cloudTiers.high)
  const scene=11
  const f=fly(g,level=>scene+m2Cloud[level],120)
  // The best level that fits: the first whose frame takes one refresh.
  const best=m2Cloud.findIndex(c=>scene+c<=refresh)
  const settled=f.filter(x=>x.at>3000)
  // Above it only for the odd try of the level above, a third of a second each.
  assert(settled.filter(x=>x.level<best).length/settled.length<.03,'tries above the level that fits')
  assert(settled.filter(x=>x.level===best).length/settled.length>.9,'mostly at the best level')
  assert(missedShare(settled)<.05,'misses after settling: '+missedShare(settled))
  // Tries of the level above fail; each doubles the wait, so there are few.
  assert(g.changes<=12,'changes '+g.changes)
  // The same without vsync (a headless measurement), and with no usable GPU time (it read 0 on the M2).
  const h=new CloudGovernor(cloudTiers.high)
  const free=fly(h,level=>scene+m2Cloud[level],60,{vsync:false,gpu:false}).filter(x=>x.at>3000)
  assert(free.filter(x=>x.level<best).length/free.length<.03&&missedShare(free)<.05)
})

test('the governor gives the quality back when frames have room again, without going up and down',()=>{
  const g=new CloudGovernor(cloudTiers.high)
  // A heavy view for 20 s, then a lighter one: the cloud fills a third of the view, the scene is cheaper.
  const f=fly(g,(level,at)=>at<20000?13+m2Cloud[level]:6+m2Cloud[level]/3,60)
  assert(f.some(x=>x.at<20000&&x.level>0))
  assert.equal(f.at(-1)!.level,0,'back at full quality')
  // Once back, it stays: no level changes in the last 20 s.
  const end=f.filter(x=>x.at>40000)
  assert(end.every(x=>x.level===0))
  // A fast machine never leaves full quality.
  const fast=new CloudGovernor(cloudTiers.high)
  fly(fast,level=>4+m2Cloud[level]*.25,30)
  assert.equal(fast.changes,0)
})

test('the governor holds the lowest level when even that misses, and ignores stalls and single long frames',()=>{
  const g=new CloudGovernor(cloudTiers.high)
  fly(g,level=>22+m2Cloud[level],60)
  assert.equal(g.level,cloudLevels.length-1)
  assert(g.changes<=4,'changes '+g.changes)
  const h=new CloudGovernor(cloudTiers.high)
  for(let i=0;i<200;i++)h.frame(i===50?3*frameTarget:refresh)
  h.frame(500);h.frame(2000)
  assert.equal(h.level,0)
  // The player's quality or a phone sets the floor; the level does not come up past it.
  h.limit(cloudTiers.phone)
  assert.equal(h.level,cloudTiers.phone)
  fly(h,()=>2,30)
  assert.equal(h.level,cloudTiers.phone)
})

test('without frame intervals the governor falls back to the GPU time, and ignores a GPU time that reads 0',()=>{
  const g=new CloudGovernor(cloudTiers.high)
  for(let i=0;i<7;i++)g.report(1.1*frameTarget)
  assert.equal(g.level,1)
  for(let i=0;i<7;i++)g.report(2.5*frameTarget)
  assert.equal(g.level,4)
  let n=0
  while(g.level>0&&n<1000){g.report(.3*frameTarget);n++}
  assert.equal(g.level,0)
  // The M2 under Chrome: onSubmittedWorkDone settles at once. That is no measure.
  const z=new CloudGovernor(cloudTiers.high)
  for(let i=0;i<100;i++)z.report(0)
  assert.equal(z.level,0);assert.equal(z.gpu,0)
  // With intervals coming in, the GPU time does not steer.
  const both=new CloudGovernor(cloudTiers.high)
  for(let i=0;i<100;i++){both.frame(refresh);both.report(3*frameTarget)}
  assert.equal(both.level,0)
})

test('regular missed refreshes matter even with a 60 Hz median',()=>{
  const g=new CloudGovernor()
  g.watchMisses=true
  for(let i=0;i<120;i++)g.frame(i%10===0&&g.level===0?refresh*2:refresh)
  assert.equal(g.level,1)
  const h=new CloudGovernor()
  h.watchMisses=true
  for(let i=0;i<120;i++)h.frame(i===33||i===34?refresh*2:refresh)
  assert.equal(h.level,0)
})
