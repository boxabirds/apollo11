// node --import tsx scripts/audit-heating.mjs
// Offline diagnostic. No runtime solver imports this reconstruction.
// See docs/audit/heat.md for source pages, conventions and uncertainties.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {Mission} from '../src/flight/mission.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {heatFlux,aeroHeating,conduct,initAvcoat,kineticRecession,penetration,stations} from '../src/flight/entryThermal.ts'
import {recoveryAir} from '../src/flight/entryMotion.ts'
import {interpolate} from '../src/flight/math.ts'

const raw=readFileSync(new URL('../public/assets/world/tranquility.bin',import.meta.url))
setTerrain(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength))
const ft=.3048,btu=1055.056/ft**2,pcf=.45359237/ft**3
const seaLevel=1.225

// TM X-58091 fig. 16, approximate chart readings, deliberately rounded.
// First column is thousands of ft/s. Each following entry gives the density
// ratio, parts per million of sea level, at the corresponding flux below.
// Straight segments in the two log axes interpolate the printed curves.
const levels=[.1,.3,1,3,10,30,100,300].map(Math.log)
const contours=[
  [14,452,941,2320,5660],
  [16,267,423,1000,2390],
  [18,189,269,549,1180],
  [20,140,176,306,622,1400,2770],
  [22,97,125,195,378,887,1780,3750],
  [24,66.4,88.4,136,253,629,1330,2750],
  [26,45.5,62.4,97.2,173,440,1010,2140],
  [27,38,52.2,80,141,350,832,1830,3440],
  [28,31.5,44,69.3,119,293,723,1600,3010],
  [29,25.5,36.4,58.4,98.4,229,593,1380,2630],
  [30,20.7,29.5,46.6,76,161,413,1020,2220],
  [31,16.9,23.9,36.6,58.7,114,285,780,1750],
  [32,13.4,18,26.4,39.1,68.1,142,416,1040],
  [33,11.2,15.2,21.7,31.7,51.2,87.9,207,564],
  [34,9.17,12.4,17.4,25.1,39.9,66.2,140,370],
  [35,7.58,10.2,14.4,20.3,31.6,50,102,250],
  [36,6.47,8.69,12.1,16.6,25.4,39.4,72.7,186]
].map(([v,...density])=>({v:v*1000*ft,logRho:density.map(d=>Math.log(d*1e-6*seaLevel))}))
function chart(rho,v){
  if(v<contours[0].v||rho<=0)return 0
  const d=Math.log(rho)
  const sample=({logRho:a})=>{
    if(d<a[0])return levels[0]+4*(d-a[0])
    if(d>=a.at(-1))return levels[a.length-1]
    return interpolate(d,a,levels)
  }
  const j=contours.findIndex(r=>r.v>=v)
  if(j<0)throw Error('Speed outside the digitised range')
  if(j===0)return Math.exp(sample(contours[0]))
  const a=contours[j-1],b=contours[j]
  const q=sample(a)
  const flux=Math.exp(q+(sample(b)-q)*(v-a.v)/(b.v-a.v))
  return flux<.1?0:flux
}

// One-foot sphere at the 300 K reference wall, NASA CR-144386 eq. 1.
// Apollo-specific shape and windward station multipliers applied below.
function point(t,v,rho,alpha,rad){
  const dkr=17600*Math.sqrt(rho/seaLevel)*(v/ft/26000)**3.15
  return {t,v,rho,alpha,dkr,rad,qr:chart(rho,v),sg:heatFlux(rho,v)/btu}
}
function collect11(){
  const m=Mission.start('entry','easy'),s=m.s,h=s.heat,dt=1/60
  const a=[]
  while(s.phase==='entry'&&!s.failure&&h.elapsed<600){
    m.step(dt)
    a.push(point(h.elapsed,h.speed,recoveryAir(h.nav.h).rho,180-h.alpha,h.shockRadiation/btu))
  }
  assert.equal(s.phase,'drogue')
  return a
}

// Independent trajectory from TM X-58091 table I. The first three rows
// have calculated local convection but no measured density. Their small
// cold-wall contribution is estimated separately from the listed rates.
// Columns are GET − 30,000 seconds, ft/s, 10⁻⁶ lbm/ft³, local Btu/ft²/s.
const table4=[
  [0,35302,.484,32],[4,35292,.99,46],[10,35236,2.24,74],[16,35088,4.60,107],[20,34909,7.08,129],
  [22,34697,8.80,140],[24,34485,10.8,151],[26,34273,13,162],[28,34061,15.6,179],[30,33848,18.7,191],
  [32,33636,21.3,200],[34,33304,24.6,209],[36,32946,26.9,212],[38,32560,29.1,213],[40,32146,31.3,214],
  [44,31280,34.4,206],[48,30411,35.7,191],[52,29583,35,175],[60,28150,30.3,140],
  [70,26877,22.3,103],[80,25933,19.3,86],[90,25132,18.6,76],[100,24413,17,67],[110,23808,14.6,57],
  [120,23329,12,48],[130,22995,9.50,41],[140,22661,7.95,36],[150,22430,6.45,30],[200,21712,3.74,19],
  [250,21225,3.4,18],[300,20721,4.64,20],[320,20454,5.76,22],[340,20084,8.97,26],
  [360,19507,15,31],[380,18545,28.3,36],[400,17038,48.9,37],[420,14936,82.7,31],
  [440,12459,123,22],[460,10159,161,13],[480,8266,189,7.3],[500,6741,253,4.5],[520,5327,409,2.7],
]
const shield=initAvcoat()
function radiation(rho,v){
  aeroHeating(shield,rho,v,250,30)
  return shield.shockRadiation/btu
}
function collect4(){
  // At 25°, F at the radiometer station S/R=0.732 is about 1.14.
  const rows=[[-32,1.2],[-30,2.7],[-16,7.1]].map(([t,local])=>({
    t:30000+t,local,dkr:local/(.27*1.14),qr:0,rad:0,alpha:25
  }))
  for(const [t,v,r,c] of table4){
    const rho=r*1e-6*pcf
    rows.push({...point(30000+t,v*ft,rho,25,radiation(rho,v*ft)),local:c})
  }
  return rows
}
// Independent A4 reference trajectory from TM X-58091 table I.
// No A11 guidance, temperature or measured core depths enter the drive.
// The measured-density span excludes preheating and late cooling. The
// surface-temperature curve gives a counterfactual integrated recession
// at the computed wall temperatures, not a second coupled simulation.
function material4(hz){
  const dt=1/hz,intervals=table4.length
  const columns=Object.fromEntries(Object.entries(stations).map(([label,station])=>
    [label,{column:initAvcoat(station.inches*.0254),station,kineticOnly:0}]))
  for(let j=1;j<intervals;j++){
    const [a,v0,r0]=table4[j-1],[b,v1,r1]=table4[j]
    const count=(b-a)*hz
    for(let i=0;i<count;i++){
      const u=(i+.5)/count
      const rho=(r0+u*(r1-r0))*1e-6*pcf,v=(v0+u*(v1-v0))*ft
      for(const item of Object.values(columns)){
        const c=item.column
        aeroHeating(c,rho,v,230,v/300,25,item.station)
        item.kineticOnly+=dt*kineticRecession(c.layers[0])
        conduct(c,dt)
      }
    }
  }
  return Object.fromEntries(Object.entries(columns).map(([label,{column:c,kineticOnly}])=>[label,{
    coldPeak:c.coldPeak/btu,coldLoad:c.coldLoad/btu,hotPeak:c.peakFlux/btu,hotLoad:c.energy/btu,
    faceK:c.peakTemp,kineticMm:1000*kineticOnly,recessionMm:1000*c.ablated,penetrationMm:1000*penetration(c)
  }]))
}

const eleven=collect11(),four=collect4()

function evaluate(rows,fn){
  let peak=0,load=0,when,previous=0,last=rows[0].t
  for(const p of rows){
    const q=fn(p)
    assert(Number.isFinite(q)&&q>=0)
    load+=(q+previous)*.5*(p.t-last)
    previous=q;last=p.t
    if(q>peak){peak=q;when=p.t}
  }
  return {peak,load,when}
}
const factor=alpha=>interpolate(alpha,[18,20,25],[1.38,1.43,1.61])
function station(rows,{shape=.27,angle=rows===eleven?20:25,rad=.4,modern=false}={}){
  const q=evaluate(rows,p=>p.dkr*shape*factor(angle==='trim'?p.alpha:angle)+rad*(modern?p.rad:p.qr))
  const [peak,load]=rows===eleven?[286,26482]:[425,37522]
  return {...q,deltaPeakPct:100*(q.peak/peak-1),deltaLoadPct:100*(q.load/load-1)}
}
function cases(rows){
  return {
    convectionOnly:station(rows,{rad:0}),chart:station(rows),tauberSutton:station(rows,{modern:true}),
    shapeLower:station(rows,{shape:.265}),shapeUpper:station(rows,{shape:.275}),
    radiationLower:station(rows,{rad:.35}),radiationUpper:station(rows,{rad:.45}),
    fixed18:station(rows,{angle:18}),fixed20:station(rows,{angle:20}),fixed25:station(rows,{angle:25}),
    trim:rows===eleven?station(rows,{angle:'trim'}):undefined
  }
}
const rho=1.82e-5*pcf,v=33500*ft
const result={
  units:'Btu/ft²/s for peak, Btu/ft² for load. Time since EI for Apollo 11, GET seconds for Apollo 4.',
  exampleRadiation:{publishedQRAD:178,chart:chart(rho,v),tauberSutton:radiation(rho,v)},
  apollo4:{...cases(four),material:material4(60),publishedLocalConvection:evaluate(four,p=>p.local),
    estimatedLocalConvection:evaluate(four,p=>p.dkr*.27*1.14),
    localConvectionPlusChart:evaluate(four,p=>p.local+p.qr),localConvectionPlusTS:evaluate(four,p=>p.local+p.rad)},
  apollo11:{...cases(eleven),gross:evaluate(eleven,p=>p.sg+p.rad),stagnationSuttonGraves:evaluate(eleven,p=>p.sg),
    chartRadiation:evaluate(eleven,p=>p.qr),tauberSuttonRadiation:evaluate(eleven,p=>p.rad)}
}
assert(Math.abs(result.apollo4.convectionOnly.peak-300)<12)
assert(Math.abs(result.apollo4.estimatedLocalConvection.load/result.apollo4.publishedLocalConvection.load-1)<.04)
// D-7564 reports temperatures approaching 5000 °F on Apollo 4.
const m=result.apollo4.material
assert(Math.abs(m.wind.faceK-(5000+459.67)/1.8)<200)
assert(m.wind.recessionMm<m.wind.kineticMm&&m.center.recessionMm<m.wind.recessionMm)
assert(m.lee.penetrationMm<m.center.penetrationMm&&m.center.penetrationMm<m.wind.penetrationMm)
assert(result.apollo11.chart.peak>250&&result.apollo11.chart.peak<340)
assert(Math.abs(result.apollo11.chart.deltaLoadPct)<10)
console.log(JSON.stringify(result,(_,x)=>typeof x==='number'?+x.toFixed(3):x,2))
