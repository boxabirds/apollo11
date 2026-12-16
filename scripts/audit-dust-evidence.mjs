// node --import tsx scripts/audit-dust-evidence.mjs
// Independent supporting arithmetic for docs/audit/dust-evidence.md.
// Do not import the dust shader, scene, sampler or its launch parameters here.
import {strict as assert} from 'node:assert'
import {advanceStep,stance} from '../src/flight/steps.ts'
import {MOON_G as g} from '../src/flight/dynamics.ts'

const sum=a=>a.reduce((s,x)=>s+x,0)
const mean=a=>sum(a)/a.length
const rad=Math.PI/180
const density=3100,bulk=1500
const area=65*.0254**2
const pressure=64*4.4482216152605/area
const strength=520+pressure*Math.tan(42*rad)
const sphericalArea=(diameter,kgPerM3)=>1.5/(diameter*kgPerM3)
const nominalPrint=area*.0127*bulk

// Basu et al., 31st LPSC, 1306, first page, 0.99 g sample.
// Diameter in micrometres. The first pan is handled separately below.
const limits=[10,20,45,90,150,250,500,1000]
const retained=[.142,.119,.199,.198,.121,.081,.077,.063]
assert(Math.abs(sum(retained)-1)<1e-12)
// SLS-SPEC-159 Rev I, table 3.4.2.2.3.1-1, pp. 237–238.
// Number CDF inside the <10 μm pan. Preserve duplicate rounded .04 μm.
const upper=[.03,.04,.04,.06,.07,.09,.11,.14,.18,.22,.28,.35,.45,.57,.71,.89,1.13,1.40,1.78,2.26,2.83,3.55,4.51,5.57,7.19,9.14]
const pct=[.3,2.6,9.3,17.2,24.5,32.7,40.8,47.8,55.1,61.5,67.6,72.3,76.7,81,85.7,88.6,91.5,93.6,95.6,97.1,98.3,98.8,99.4,99.7,99.8,100]
function sieve(midpoint){
  // The first low edge (.024) continues the roughly logarithmic spacing.
  const d=upper.map((x,i)=>midpoint?Math.sqrt(x*(upper[i-1]??.024)):x)
  const n=pct.map((p,i)=>(p-(pct[i-1]??0))*.01)
  const moment=k=>sum(n.map((p,i)=>p*d[i]**k))
  const bins=d.map((x,i)=>({x,w:retained[0]*n[i]*x**3/moment(3)}))
  limits.slice(1).forEach((x,i)=>bins.push({x:Math.sqrt(x*limits[i]),w:retained[i+1]}))
  assert(Math.abs(sum(bins.map(b=>b.w))-1)<1e-12)
  const A=bins.map(b=>b.w*sphericalArea(b.x*1e-6,density))
  const N=bins.map(b=>b.w*1e-6/(density*Math.PI/6*(b.x*1e-6)**3))
  return {fineD32um:moment(3)/moment(2),bulkD32um:1/sum(bins.map(b=>b.w/b.x)),
    projectedM2perKg:sum(A),fineAreaFraction:sum(A.slice(0,n.length))/sum(A),
    countPerMg:sum(N),submicronMass:sum(bins.filter(b=>b.x<1).map(b=>b.w))}
}

// Reproduce the straight paths used in the surface audit. Interpolate
// the final descending crossing so this is independent of drawing rate.
function traverse(bodyMps,hz){
  const stride=stance({x:0,z:0,yaw:0}),trail=[[],[]]
  const h=[.003,.00635,.0127,.0254]
  const results=h.map(depth=>({depth,distances:[],approach:[]}))
  for(let j=1;j<=20*hz;j++){
    const t=j/hz
    advanceStep(stride,{x:0,z:t*bodyMps,yaw:0},1/hz,t,0,p=>{
      if(t<=4)return
      const history=trail[(p.foot+1)/2]
      for(const m of results){
        const k=history.findLastIndex(r=>r.h>=m.depth)
        assert(k>=0)
        const a=history[k],b=history[k+1]??{...p,h:0}
        const u=(a.h-m.depth)/(a.h-b.h)
        const x=a.x+(b.x-a.x)*u,z=a.z+(b.z-a.z)*u
        m.distances.push(Math.hypot(x-p.x,z-p.z))
        m.approach.push(hz*Math.hypot(a.x-b.x,a.z-b.z,a.h-b.h))
      }
    })
    for(const [i,p] of stride.pads.entries()){
      const {x,z,pitch,clearance}=p.sole
      trail[i].push({x,z,h:clearance-.127*Math.abs(pitch)})
    }
  }
  return {bodyMps,hz,prints:results[0].distances.length,nearSurface:results.map(m=>({
    clearanceMm:1000*m.depth,approachMps:mean(m.approach),remainingTravelMm:1000*mean(m.distances)}))}
}
function flight(speed,elevationDeg){
  const normal=speed*Math.sin(rad*elevationDeg)
  const airTimeS=2*normal/g
  return {speed,elevationDeg,airTimeS,heightM:.5*normal**2/g,rangeM:speed*Math.cos(rad*elevationDeg)*airTimeS}
}
function scuff(){
  // An example and a sensitivity scale. No observation determines these knobs.
  const width=.10,depth=.003,slide=.020,time=.040,fraction=.10,speed=.9
  const wedgeKg=.5*bulk*width*depth*slide
  const airborne=wedgeKg*fraction
  const forceN=strength*width*slide
  const impulseNs=forceN*time
  const workJ=forceN*slide
  const kineticJ=.5*airborne*speed**2
  const flightInfo=flight(speed,30)
  const grains=sieve(true)
  const free=.25
  const projected=free*grains.projectedM2perKg+(1-free)*sphericalArea(.0005,bulk)
  const ribbon=100*rad*.30*.05
  const covered=airborne*projected/(.65*ribbon)
  const sector=.5*100*rad*flightInfo.rangeM**2
  return {wedgeKg,airborneKg:airborne,forceN,impulseNs,workJ,kineticJ,
    impulseRatio:airborne*speed/impulseNs,workRatio:kineticJ/workJ,projectedM2perKg:projected,
    localKgPerM3:airborne/(ribbon*.06),opacityExample:1-Math.exp(-1.5*covered),
    sectorKgPerM2:airborne/sector,depositUm:1e6*airborne/(bulk*sector)}
}
const diagnostic={
  gravity:g,soleAreaM2:area,pressurePa:pressure,shearStrengthPa:strength,sweptMassKg:nominalPrint,
  optics:{upper:sieve(false),geometric:sieve(true)},
  traverse:[60,240].flatMap(hz=>[.42,.9144,1.52].map(speed=>traverse(speed,hz))),
  trajectories:[.6,.8,.9,1.2,1.6,3.6].map(v=>flight(v,v===3.6?45:30)),
  verticalExample:flight(3.6,90),illustrativeScuff:scuff()
}
console.log(JSON.stringify(diagnostic,(_,v)=>typeof v==='number'?+v.toPrecision(6):v,2))

