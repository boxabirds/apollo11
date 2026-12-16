// Run from the repository root with node --import tsx scripts/audit-lunar-orbits.mjs
// The independent integrator below uses inertial Cartesian km, s and rad.
// Coefficients and pericynthion solutions from GSFC X-552-70-289 tables 1–3.
import assert from 'node:assert/strict'
import {Mission} from '../src/flight/mission.ts'
import {GET,LB} from '../src/flight/transfer.ts'
import {lunarTrack,lunarDirection} from '../src/flight/lunar.ts'
import {grailField} from './lunar-grail.mjs'

const {cos,sin,hypot,sqrt,PI}=Math
const DEG=PI/180,day=86400,nm=1.852,ft=.0003048,mu=4902.778,R=1738.09
const mean=1737.4,site=937.05*nm,pad=56919*100*ft,spin=2*PI/(day*27.32166)
const gameMu=4902.800118,t0=Date.UTC(1969,6,16,13,32)/86400000+40587
// Arc 4 at mean anomaly zero. MJD, a/R, e, inclination, argument of
// perilune and inertial node relative to the first epoch of the arc.
const obs=[
[40421.9629387,1.06242502,.0059770,178.4394,249.5599,167.5323],
[40422.0454810,1.06247342,.0057050,178.4649,250.5962,167.8274],
[40422.1281541,1.06241011,.0054790,178.4550,255.5073,171.4219],
[40422.2109644,1.06236627,.0052290,178.4656,259.5616,173.5490],
[40422.2936987,1.06238784,.0049900,178.4800,256.7675,172.1653],
[40422.3770300,1.06242940,.0047630,178.4647,260.4040,171.1459],
[40422.4592083,1.06248219,.0045380,178.4915,259.8027,168.8719],
[40422.5420609,1.06251866,.0043210,178.5217,264.7934,171.7437],
[40422.6248772,1.06236153,.0041610,178.5222,267.9222,172.8766],
[40422.7062675,1.06255040,.0040040,178.5871,265.4301,174.7143],
[40422.7900919,1.06238118,.0037890,178.5766,271.4727,174.3289],
].map(([t,a,e,i,w,N])=>({t:(t-t0)*day,a:a*R,e,i:i*DEG,w:w*DEG,N:N*DEG}))
function pericentre({t,a,e,i,w,N},gm=mu){
  const x=cos(w),y=sin(w),c=cos(N),s=sin(N),k=cos(i),l=sin(i)
  const r=a*(1-e),v=sqrt(gm*(1+e)/r)
  return {t,q:[r*(x*c-y*k*s),r*(x*s+y*k*c),r*y*l,-v*(y*c+x*k*s),v*(-y*s+x*k*c),v*x*l]}
}
const grail=grailField(mu,obs[0].t,spin)
function gravity(t,[X,Y,Z],order) {
  if(order===60)return grail(t,X,Y,Z)
  const c=cos(spin*(t-obs[0].t)),s=sin(spin*(t-obs[0].t))
  const r=hypot(X,Y,Z),g=mu/(r*r),k=R/r
  const x=(X*c+Y*s)/r,y=(Y*c-X*s)/r,z=Z/r
  const j=order>1?-2.07108e-4*k*k:0,b=order>1?.20716e-4*k*k:0
  const u=order>2?.21e-4*k**3:0,v=order>2?.34e-4*k**3:0
  const f=.5*j*(3*z*z-1)+3*b*(x*x-y*y)
  const h=.5*u*z*(5*z*z-3)+1.5*v*(5*z*z-1)*x
  const dx=6*b*x+1.5*v*(5*z*z-1),dy=-6*b*y,dz=3*j*z+.5*u*(15*z*z-3)+15*v*z*x
  const d=1+3*f+4*h+x*dx+y*dy+z*dz
  const fx=g*(dx-d*x),fy=g*(dy-d*y)
  return [fx*c-fy*s,fx*s+fy*c,g*(dz-d*z),mu*(1+f+h)/r]
}
function integrate(initial,stop,order,step=12) {
  const n=Math.ceil(Math.abs(stop-initial.t)/step),dt=(stop-initial.t)/n
  const q=initial.q.slice()
  const plus=(f,h)=>q.map((x,i)=>x+h*f[i])
  const slope=(t,p)=>[...p.slice(3),...gravity(t,p,order)]
  for(let j=0;j<n;j++) {
    const t=initial.t+j*dt
    const a=slope(t,q),b=slope(t+dt/2,plus(a,dt/2))
    const c=slope(t+dt/2,plus(b,dt/2)),d=slope(t+dt,plus(c,dt))
    for(let i=0;i<6;i++)q[i]+=dt*(a[i]+2*(b[i]+c[i])+d[i])/6
  }
  return {t:stop,q}
}
function apsides(r,speed,radial,reference,gm=gameMu){
  const a=1/(2/r-speed*speed/gm),H2=r*r*(speed*speed-radial*radial)
  const e=sqrt(Math.max(0,1-H2/(gm*a)))
  return {apo:(a*(1+e)-reference)/nm,peri:(a*(1-e)-reference)/nm,e}
}
function sample({t,q}) {
  const [x,y,z,X,Y,Z]=q,r=hypot(x,y,z),v=hypot(X,Y,Z),u=(x*X+y*Y+z*Z)/r
  return {get:t,r,ftps:v/ft,angle:Math.asin(u/v)/DEG,...apsides(r,v,u,site,mu)}
}
function invariant({t,q},order){
  const [x,y,,X,Y,Z]=q
  return (X*X+Y*Y+Z*Z)/2-gravity(t,q,order)[3]-spin*(x*Y-y*X)
}
const p=pericentre(obs[0]),end=obs.at(-1).t,tests=[]
const rows=obs.map(a=>sample(pericentre(a)))
// Rounded LM state at the end of DOI in table 7-II. Resolve the
// unlisted track azimuth by tilting westbound velocity to the north
// using a 1.5° plane, with meridional velocity zero at 80° east.
function afterDOI() {
  const t=GET.doi+30,r=site+57.8*nm,speed=5284.9*ft,lon=-141.88
  const a=lon*DEG+spin*(t-obs[0].t),b=-1.16*DEG,alpha=-1.5*cos((lon+10)*DEG)*DEG
  const u=speed*sin(-.06*DEG),v=speed*cos(-.06*DEG),w=v*cos(alpha),z=v*sin(alpha)
  return {t,q:[r*cos(a)*cos(b),r*sin(a)*cos(b),r*sin(b),
    cos(a)*(u*cos(b)-z*sin(b))+w*sin(a),sin(a)*(u*cos(b)-z*sin(b))-w*cos(a),u*sin(b)+z*cos(b)]}
}
for(const order of [0,2,3,60]){
  const dx=.02
  const a=[...gravity(p.t,p.q,order)]
  for(let j=0;j<3;j++){
    const val=h=>gravity(p.t,p.q.map((x,i)=>i===j?x+h:x),order)[3]
    assert(Math.abs((val(dx)-val(-dx))/(2*dx)-a[j])<5e-10)
  }
  let q=p,maxDrift=0
  const residuals=[]
  for(const target of rows.slice(1)){
    q=integrate(q,target.get,order)
    const s=sample(q)
    maxDrift=Math.max(maxDrift,Math.abs(invariant(p,order)-invariant(q,order)))
    residuals.push({apo:s.apo-target.apo,peri:s.peri-target.peri,e:s.e-target.e})
  }
  const rms=k=>sqrt(residuals.reduce((s,r)=>s+r[k]*r[k],0)/residuals.length)
  const fine=integrate(p,end,order,6)
  const separation=Math.hypot(...q.q.slice(0,3).map((x,i)=>x-fine.q[i]))*1000
  assert(maxDrift<4e-10,'Rotating energy integral drift in km²/s²')
  assert(separation<.06,'Cartesian position convergence in metres')
  const pdi=sample(integrate(afterDOI(),GET.pdi,order))
  tests.push({order,pdi,maxDrift,separationM:separation,highRms:rms('apo'),lowRms:rms('peri'),
    eccentricityRms:rms('e'),final:sample(q),circularisation:sample(integrate(p,GET.loi2+16.88,order))})
}
const initial=(r,v,reference)=>apsides(r+49376*ft,v,v*sin(.03*DEG),reference)
// Pre-R2 snapshot. LOI-2 cutoff radius (km), speed and radial component
// (ft/s), plus the old fixed PDI target (km/s). No old executable needed.
const original=reference=>apsides(1849.555622,5336.564164*ft,18.09212634*ft,reference)
const old=1.6933962,report=5564.9*ft
const datum={pad,site,mean,R,padVsTableM:1000*(pad+49376*ft-R-6.4*nm),
  oldCircular:original(mean),convertedCircular:original(site),
  old:initial(mean,old,mean),display:initial(mean,old,site),coordinate:initial(pad,old,site),
  fullSpeed:initial(pad,report,site),displayOnly:initial(mean,report,site)}
function flight(){
  const m=Mission.start('loi','easy'),s=m.s,result={}
  function record(label){
    const {r,u,v,theta}=s.orbit,speed=hypot(u,v),loc=lunarTrack(s)
    const pair=R=>apsides(.001*r,.001*speed,.001*u,R)
    result[label]={get:s.time,r:r/1000,speed:speed/1000/ft,radial:u/1000/ft,angle:Math.atan2(u,v)/DEG,
      theta:theta/DEG,lon:loc.lon/DEG,lat:loc.lat/DEG,massLb:s.telemetry.mass/LB,
      remainingLb:s.telemetry.prop/LB,mean:pair(mean),site:pair(site),nominal:pair(R)}
  }
  record('arrival')
  m.act()
  m.expedite()
  record('capture')
  m.act()
  m.expedite()
  record('secondIgnition')
  m.expedite()
  record('secondCut')
  for(const a of obs.slice(0,-1)){
    m.step(a.t-s.time)
    record('perilune'+(obs.indexOf(a)+3))
  }
  m.expedite()
  m.act()
  m.step(3)
  record('undock')
  m.act()
  record('doi')
  m.expedite()
  record('cut')
  assert.equal(s.phase,'low',s.failure)
  m.step(s.target-s.time-1e-4)
  record('coastEnd')
  m.expedite()
  assert.equal(s.phase,'pdi',s.failure)
  record('pdi')
  return result
}
function rates() {
  const result=[]
  for(const [phase,leg] of [['orbit',0],['orbit',2],['low',0]]){
    const m=Mission.start(phase,'easy'),s=m.s
    if(phase==='orbit')m.act()
    if(leg===2){m.expedite();m.expedite()}
    assert.equal(s.leg,leg)
    const interval=(s.target-s.time)/32,dt=1/60
    let low=Infinity,high=0,peakPercent=0,predicted=0,actual=0
    for(let i=0;i<32;i++){
      const a=lunarTrack(s),rate=s.orbit.v/s.orbit.r+spin
      m.step(dt)
      const [x,y,z]=lunarDirection(a,lunarTrack(s))
      const observed=Math.atan2(hypot(x,z),y)/dt
      const speed=1000*mean*observed
      peakPercent=Math.max(peakPercent,100*Math.abs(observed/rate-1))
      predicted+=1000*mean*rate/32
      actual+=speed/32
      low=Math.min(low,speed)
      high=Math.max(high,speed)
      if(i<31)m.step(interval-dt)
    }
    result.push({phase,leg,predicted,actual,low,high,peakPercent})
  }
  return result
}
const game=flight()
const rms=k=>sqrt(rows.slice(0,-1).reduce((acc,x,i)=>acc+(game['perilune'+(i+3)].site[k]-x[k])**2,0)/10)
const originalRms=k=>sqrt(rows.slice(0,-1).reduce((acc,x)=>acc+(original(site)[k]-x[k])**2,0)/10)
const comparison={highRms:rms('apo'),lowRms:rms('peri'),
  formerHighRms:originalRms('apo'),formerLowRms:originalRms('peri')}
assert(comparison.highRms<.45&&comparison.lowRms<.28)
assert(tests[2].highRms<.23&&tests[2].lowRms<.25)
assert(tests[3].highRms<.09&&tests[3].lowRms<.13)

console.log(JSON.stringify({observations:rows,tests,doiInitial:sample(afterDOI()),datum,game,comparison,rates:rates()},
  (_,v)=>typeof v==='number'?+v.toPrecision(10):v,2))

