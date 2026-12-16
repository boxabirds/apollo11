import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {orbits} from '../src/learn/orbits.ts'
import {Mission} from '../src/flight/mission.ts'
import {neutral} from '../src/flight/state.ts'
import {EARTH,MOON} from '../src/flight/dynamics.ts'
import {DEG} from '../src/flight/math.ts'
import {TLI_SHUTDOWN} from '../src/flight/saturn.ts'
import {earthAxes,groundTrack,sunlight} from '../src/flight/geography.ts'

const plate=(file:string)=>readFileSync(new URL('../public/assets/learn/'+file,import.meta.url))
const diagram=(key:string)=>plate(orbits[key].photo!.file).toString()
const near=(value:number,target:number,eps:number)=>assert(Math.abs(value-target)<=eps,value+' vs '+target)

test('each orbital comparison is credited, local and independent of external assets',()=>{
  for(const [id,a] of Object.entries(orbits)){
    assert.ok(a.photo,id)
    const files=new Set<string>(),labels=new Set<string>()
    for(const p of [a.photo,...a.alternatives??[]]){
      assert(!files.has(p.file),id)
      files.add(p.file)
      if(a.alternatives){
        assert(p.label&&!labels.has(p.label),id)
        labels.add(p.label)
      }
      assert(p.caption&&p.credit&&new URL(p.url).protocol==='https:',id)
      const b=plate(p.file)
      if(p.file.endsWith('.svg')){
        const svg=b.toString()
        assert.match(p.credit,/reconstruction/)
        assert.match(svg,/<title>[^<]+<\/title>/)
        assert.match(svg,/<desc>[^<]+<\/desc>/)
        assert.doesNotMatch(svg,/<(?:script|image|foreignObject)|href=|NaN|Infinity/)
      }else if(p.file.endsWith('.png')){
        assert.equal(b.subarray(0,8).toString('hex'),'89504e470d0a1a0a',p.file)
        assert.equal(b.subarray(-12).toString('hex'),'0000000049454e44ae426082',p.file)
      }else{
        assert.equal(b.readUInt16BE(0),0xffd8,p.file)
        assert.equal(b.readUInt16BE(b.length-2),0xffd9,p.file)
      }
    }
  }
  // The eclipse article opens on Apollo 11's own corona photograph. The Apollo 12 view is an alternative.
  assert.match(orbits.eclipse.photo!.credit,/AS11-42-6179/)
  assert.match(orbits.eclipse.alternatives!.map(p=>p.credit).join(),/AS12/)
  assert(orbits.eclipse.alternatives!.some(p=>/Apollo 12/.test(p.caption)))
  assert.match(orbits['docking-ring'].photo!.credit,/P-129/)
})

test('nominal sunrise ray and velocity triangle refer to two different injection times',()=>{
  const m=Mission.start('tli','easy'),s=m.s
  m.rate=1
  function fly(t:number){
    while(s.time<t-1/120&&s.phase==='tli'&&!s.failure&&s.running)m.advance(1/60,neutral())
    near(s.time,t,1/120)
  }
  fly(2*3600+48*60+50)
  const h=s.orbit.r-EARTH.radius
  const alpha=Math.asin(sunlight(earthAxes(groundTrack(s)),s.time)[1])/DEG
  const dip=Math.acos(EARTH.radius/s.orbit.r)/DEG
  near(h/1000,248.70,.02)
  near(alpha,-13.60,.01)
  near(dip+alpha,2.16,.01)
  assert.match(diagram('sunrise'),/2.16° of clearance/)
  fly(TLI_SHUTDOWN)
  near(Math.hypot(s.orbit.u,s.orbit.v),10842,.6)
  near(s.orbit.u,1305,.6)
  near(Math.atan2(s.orbit.u,s.orbit.v)/DEG,6.91,.006)
  assert.match(diagram('velocity'),/6\.91°/)
})

test('labelled lunar speeds close with the reported high and low points',()=>{
  const ra=MOON.radius+169.7*1852,rp=MOON.radius+60*1852
  const a=(ra+rp)/2
  const speed=(r:number)=>Math.sqrt(MOON.mu*(2/r-1/a))
  const v1=speed(ra),v2=speed(rp)
  near(v1*ra,v2*rp,1e-5)
  for(const v of [v1,v2])assert(diagram('apoapsis').includes((v/1000).toFixed(3)+' km/s'))
  assert.equal(diagram('apoapsis'),diagram('periapsis'))
})

test('the transfer illustration marks halfway through the assisted flight in the rotating frame',()=>{
  const points=Mission.start('outward','easy').trajectory()
  const t=(points[0].time+points.at(-1)!.time)/2
  const mid=points.reduce((a,b)=>Math.abs(a.time-t)<Math.abs(b.time-t)?a:b)
  near(mid.time,t,.1)
  near(mid.x,.658,.0005)
  const picture=diagram('chart')
  assert(picture.includes((mid.x*100).toFixed(1)+'%'))
  // Equal axes. The Earth and Moon centres are at x=74 and x=724.
  const mark=picture.match(/<circle cx="([\d.]+)" cy="([\d.]+)" r="15"/)
  assert(mark)
  near(Number(mark[1]),74+650*mid.x,.01)
  near(Number(mark[2]),302-650*mid.y,.01)
})
