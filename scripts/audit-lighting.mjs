// node --import tsx scripts/audit-lighting.mjs
import assert from 'node:assert/strict'
import {Frame} from '../src/gpu/geometry.ts'
import {Mission} from '../src/flight/mission.ts'
import {groundTrack,subsolar} from '../src/flight/geography.ts'
import {EARTH,atmosphere} from '../src/flight/dynamics.ts'
import {a,e2,f,primeVertical} from '../src/flight/earthFigure.ts'
import {earthView,padSky} from '../src/world/celestial.ts'
import {measuredSun,slant,tsi} from '../src/flight/daylight.ts'
import {DEG,G0} from '../src/flight/math.ts'

const frame=new Frame(new Map())
const round=x=>Math.round(x*1e6)/1e6
const k=(name,x,ref,tolerance)=>assert.ok(Math.abs(x-ref)<=tolerance,name+' '+x+' vs '+ref)
const flux=()=>Array.from(frame.params.subarray(128,131),x=>x*frame.light*tsi)
const records=[]
for(const time of [-9300,-7631,-5520,-1920,-10,0]){
  padSky(frame,time)
  const [r,g,b]=flux()
  const [sky,gain,power]=frame.params.slice(132,135)
  const solar=measuredSun(time)
  records.push({time,elevation:Math.asin(frame.sun.y)/DEG,azimuth:Math.atan2(frame.sun.z,frame.sun.x)/DEG,
    diskDiameter:2*frame.params[131]/DEG,exo:power*tsi,red:r,green:g,blue:b,sky:sky*tsi,gain,
    directTarget:solar.normal,horizontalTarget:solar.global,projected:solar.normal*frame.sun.y+solar.diffuse})
}

// Reference integral along the actual ray with fixed-length midpoint
// bins. Compare with the fast split Gaussian quadrature used in flight.
const columns=[]
for(const [height,cos] of [[0,1],[0,.5942],[0,.06],[0,0],[12000,.12],...[0,2e3,6e3,12e3,25e3,60e3].map(h=>
  [235e3,-Math.sqrt(1-((EARTH.radius+h)/(EARTH.radius+235e3))**2)])]){
  const r=EARTH.radius+height,b2=r*r*(1-cos**2)
  const outer=Math.sqrt((EARTH.radius+1e5)**2-b2)
  const z=Math.max(-outer,r*cos)
  const n=32768,ds=(outer-z)/n
  let ray=0,dust=0
  for(let i=0;i<n;i++){
    const h=Math.sqrt(b2+(z+ds*(i+.5))**2)-EARTH.radius
    ray+=atmosphere(h).rho*ds*G0/101325
    dust+=Math.exp(-h/1200)*ds/1200
  }
  const {gas,haze}=slant(height,cos)
  const gasPercent=100*(gas-ray)/ray,aeroPercent=100*(haze-dust)/dust
  k('gas column %',gasPercent,0,.060)
  k('aerosol column %',aeroPercent,0,.011)
  columns.push({height,cos,gas,haze,gasPercent,aeroPercent})
}

// The game uses a spherical visual horizon. Independently test when a
// straight ray from the same geodetic orbit just grazes WGS 84 by
// scaling Earth-fixed coordinates to a unit sphere.
function wgs(s){
  const track=groundTrack(s),solar=subsolar(s.time)
  const h=s.orbit.r-EARTH.radius,n=primeVertical(track.lat)
  const x=(n+h)*Math.cos(track.lat)/a
  const z=(n*(1-e2)+h)*Math.sin(track.lat)/(a*(1-f))
  const length=Math.hypot(x,z)
  const u=Math.cos(solar.lat),v=Math.sin(solar.lat)/(1-f)
  const mu=(x*u*Math.cos(solar.lon-track.lon)+z*v)/(length*Math.hypot(u,v))
  return mu+Math.sqrt(1-1/(length*length))
}
const crossings=[]
for(const [phase,near] of [['park',2625],['park',4863],['park',7924],['tli',10109]]){
  const m=Mission.start(phase,'easy')
  if(phase==='park')m.step(near-35-m.s.time)
  else while(m.s.time<near-35)m.step(1/60)
  const rising=wgs(m.s)<0
  const events={phase,rising},times={}
  while(m.s.time<near+35){
    earthView(frame,m.s)
    const t=m.s.time,light=frame.light
    const [r,g,b]=flux()
    const green=g/(tsi*frame.params[134])
    const set=(key,x)=>{if((x>0)===rising)times[key]??=t}
    set('wgs',wgs(m.s))
    set('begin',light-(rising?0:.999999))
    set('half',light-.5)
    set('end',light-(rising?.999999:0))
    set('faint',green-.01)
    set('red',r/(tsi*frame.params[134])-.5)
    set('green',green-.5)
    set('blue',b/(tsi*frame.params[134])-.5)
    set('clear',green-.99)
    m.step(1/60)
  }
  for(const key of ['begin','half','end','wgs','red','green','blue','clear'])assert.ok(times[key])
  k('visual Earth vs ellipsoid',times.half,times.wgs,.10)
  crossings.push({...events,...times})
}
console.log(JSON.stringify({records,columns,crossings},(_,v)=>typeof v==='number'?round(v):v,2))

