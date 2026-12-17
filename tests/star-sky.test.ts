import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {DEG} from '../src/flight/math.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {greenwich} from '../src/flight/transferFrame.ts'
import {sunAt,moonAt,unit,plus} from '../src/flight/ephemeris.ts'
import {Frame} from '../src/gpu/geometry.ts'
import {earthView,lunarView,separationPlace} from '../src/world/celestial.ts'
import {groundTrack} from '../src/flight/geography.ts'
import {starBuffer,cellOf,cells,reach,starColour} from '../src/gpu/stars.ts'
import planets from '../src/data/planets.json' with {type:'json'}
setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)

const catalogue=new Int16Array(readFileSync('public/assets/world/stars.bin').buffer.slice(0) as ArrayBuffer)
const star=(i:number)=>[0,1,2].map(j=>catalogue[i*5+j]/32767)
const angle=(a:number[],b:number[])=>Math.acos(Math.min(1,a.reduce((s,x,i)=>s+x*b[i],0)/Math.hypot(...a)/Math.hypot(...b)))

// sky.wgsl fixedSky(): render direction to the inertial frame, as (x, y, z).
function inertial(f:Frame,v:number[],time:number){
  const b=f.basis!,e=[0,3,6].map(k=>b[k]*v[0]+b[k+1]*v[1]+b[k+2]*v[2]),g=greenwich(time)
  return [Math.cos(g)*e[0]-Math.sin(g)*e[1],Math.sin(g)*e[0]+Math.cos(g)*e[1],e[2]]
}

test('the sky frame puts the Sun where the ephemeris has it, from Earth orbit and from the Moon',()=>{
  for(const chapter of ['park','orbit'] as const){
    const s=Mission.start(chapter,'easy').s,f=new Frame(new Map())
    if(chapter==='park')earthView(f,s);else lunarView(f,s,false)
    const centre=chapter==='park'?{x:0,y:0,z:0}:moonAt(s.time)
    const sun=unit(plus(sunAt(s.time),centre,-1))
    const seen=inertial(f,f.sun.toArray(),s.time)
    assert(angle(seen,[sun.x,sun.y,sun.z])<.5*DEG,chapter+' '+(angle(seen,[sun.x,sun.y,sun.z])/DEG).toFixed(2)+'°')
  }
})

test('the catalogue holds the naked-eye stars, Sirius brightest, and Venus 3° from Aldebaran',()=>{
  const count=catalogue.length/5
  assert(count>5000&&count<5200,String(count)) // V ≤ 6.0
  assert.equal(catalogue[3],-1460) // Sirius, V −1.46
  for(let i=1;i<count;i++)assert(catalogue[i*5+3]>=catalogue[i*5-2]&&catalogue[i*5+3]<=6000)
  // Aldebaran, V 0.85: J2000 4h35m55s +16°30′33″. Venus on 16 July 1969, 12:00 UT,
  // Horizons: 69.510° +19.468°. Separation 2.99°, the same in any equatorial frame.
  let aldebaran=-1
  for(let i=0;i<40;i++)if(catalogue[i*5+3]===850)aldebaran=i
  const venus=planets.Venus[0]
  assert(Math.abs(angle(star(aldebaran),venus.slice(0,3))/DEG-2.99)<.03)
  assert(venus[3]< -4)
})

test('every star is found from any point of its image',()=>{
  const words=starBuffer(catalogue),floats=new Float32Array(words.buffer)
  const [n,,,records]=words
  assert.equal(n,cells)
  assert.equal(Number(readFileSync('src/gpu/sky.wgsl','utf8').match(/const starCells=(\d+)u;/)![1]),cells)
  for(let i=0;i<catalogue.length/5;i+=7){
    const e=star(i),d=[e[0],e[2],e[1]].map(x=>x/Math.hypot(...e))
    // A point at 90 % of the reach, in a direction of its own.
    const side=[Math.sin(i),Math.cos(i*1.3),Math.sin(i*.7)],dot=side.reduce((s,x,k)=>s+x*d[k],0)
    const t=side.map((x,k)=>x-dot*d[k]),tn=Math.hypot(...t),r=.9*reach
    const p=d.map((x,k)=>x*Math.cos(r)+t[k]/tn*Math.sin(r))
    const cell=cellOf(p[0],p[1],p[2])
    let found=false
    for(let k=words[4+cell];k<words[5+cell]&&!found;k++)found=angle([0,1,2].map(j=>floats[records+k*5+j]),d)<1e-5
    assert(found,'star '+i)
  }
})

test('star colours follow the colour index at unit luminance',()=>{
  const hot=starColour(-.1),cool=starColour(1.6),sun=starColour(.65)
  for(const c of [hot,cool,sun])assert(Math.abs(.2126*c[0]+.7152*c[1]+.0722*c[2]-1)<1e-9)
  assert(hot[2]>hot[0]&&cool[0]>cool[2])
  assert(Math.abs(sun[0]-sun[2])<.45)
})

test('the title picture of Columbia alone is where the flight puts it at 003:20, far above low orbit',()=>{
  const m=Mission.start('separate','easy'),s=m.s,p=separationPlace
  m.coastTo(p.time,false)
  const t=groundTrack(s)
  assert.equal(s.phase,'separate')
  // SP-4029: separated from the S-IVB at 003:15:23, docked with Eagle at 003:24:04.
  assert(p.time>3*3600+15*60+23&&p.time<3*3600+24*60+4)
  for(const k of ['lat','lon','hdg'] as const)assert(Math.abs(t[k]-p[k])<.01*DEG,k)
  assert(Math.abs(s.orbit.r-p.r)<2e3)
  // Earth's disc is about 51° across, not the flat horizon of parking orbit.
  assert(Math.abs(2*Math.asin(6371e3/p.r)/DEG-50.5)<1)
})

test('the planets keep inside the band of sky where sky.wgsl looks for them',()=>{
  const sky=readFileSync('src/gpu/sky.wgsl','utf8')
  const band=Number(sky.match(/const planetBand=([\d.]+);/)![1])
  const pole=sky.match(/const eclipticPole=vec3f\(([-\d.]+),([-\d.]+),([-\d.]+)\);/)!.slice(1).map(Number)
  for(const rows of Object.values(planets))for(const [x,y,z] of rows){
    // The shader's sky frame is (x, pole, y) of the equatorial frame.
    assert(Math.abs(pole[0]*x+pole[1]*z+pole[2]*y)<band*.8)
  }
})
