import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {facets} from '../src/flight/staticSurface.ts'
import {rockField,stonesFrom,type Stone} from '../src/flight/rocks.ts'
import {LEG_RADIUS,compass,fromCompass,ground,measured,setTerrain} from '../src/flight/terrain.ts'
import {letteredRocks,mappedCraters} from '../src/data/siteMap.ts'
import {MAX_DRAWS} from '../src/gpu/geometry.ts'
setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)

/** The widest horizontal span of the part above the ground. */
function width(s:Stone){
  const points=facets(s).vertices.filter(p=>p.y>s.bed)
  let widest=0
  for(let a=0;a<Math.PI;a+=Math.PI/18){
    const along=points.map(p=>p.x*Math.cos(a)+p.z*Math.sin(a))
    widest=Math.max(widest,Math.max(...along)-Math.min(...along))
  }
  return widest
}
const near=(r:number)=>rockField().filter(s=>Math.hypot(s.x,s.z)<r)

test('large rocks near Eagle are as scarce as on the map, among many pebbles',()=>{
  const widths=near(30).map(width),over=(w:number)=>widths.filter(v=>v>w).length
  // The map has 14 rocks in its half-metre class within 30 m. One, gt10,
  // is about a metre wide. There were 39 over half a metre here and 13 over one.
  assert(over(.52)<=10&&over(.4)>=10&&over(.4)<=20,[over(.52),over(.4)].join(' '))
  assert(over(1.1)===0,'over a metre '+over(1.1))
  // Rocks outnumber larger ones by a steep power, so fragments dominate.
  const small=widths.filter(w=>w<.2).length
  assert(small>900&&small>20*over(.25)/2,small+' small')
})
test('the lettered boulders stand where the photographs put them, at the stated size',()=>{
  const all=rockField()
  for(const [west,north,w,h] of letteredRocks){
    const p=fromCompass(west,north)
    const s=all.find(s=>Math.hypot(s.x-p.x,s.z-p.z)<.06)
    assert(s,'no rock at '+[west,north])
    const label=[west,north,'width',width(s).toFixed(2),'height',(s.top-s.bed).toFixed(2)].join(' ')
    assert(Math.abs(width(s)/w-1)<.2,label+' for '+w)
    if(h)assert(Math.abs((s.top-s.bed)/h-1)<.1,label+' for '+h)
  }
})
test('rocks to step over and to jump over stand within reach of the routes',()=>{
  const heights=near(32).map(s=>s.top-s.bed)
  assert(heights.filter(h=>h>.19&&h<.3).length>=8)
  assert(heights.filter(h=>h>=.3&&h<.45).length>=4)
})
test('the ground where the commander steps off is level',()=>{
  // "We're essentially on a very level place here" (Armstrong, 109:26:16).
  // What is left is the survey's slope and a few centimetres of roughness.
  for(let a=0;a<2*Math.PI;a+=.2)for(let r=0;r<=5;r+=.25){
    const x=LEG_RADIUS+r*Math.cos(a),z=r*Math.sin(a)
    assert(Math.abs(ground(x,z)-measured(x,z))<.07,[x.toFixed(2),z.toFixed(2),(ground(x,z)-measured(x,z)).toFixed(3)].join(' '))
  }
})
test('the mapped craters are there, at their rims',()=>{
  for(const [west,north,r,depth] of mappedCraters){
    const c=fromCompass(west,north)
    let rim=0
    const n=24
    for(let i=0;i<n;i++){
      const a=i/n*2*Math.PI,x=c.x+r*1.05*Math.cos(a),z=c.z+r*1.05*Math.sin(a)
      rim+=(ground(x,z)-measured(x,z))/n
    }
    const floor=ground(c.x,c.z)-measured(c.x,c.z)
    assert(rim-floor>.6*depth,[west,north,'bowl',(rim-floor).toFixed(2),'for',depth].join(' '))
  }
})
test('most small craters are worn and few are fresh',()=>{
  // Slopes of the synthetic relief alone, on a grid fine enough for a 30 cm pit.
  const step=.1,relief=(x:number,z:number)=>ground(x,z)-measured(x,z)
  let steep=0,very=0,n=0
  for(let x=-30;x<30;x+=.37)for(let z=-34;z<30;z+=.37){
    const s=Math.hypot(relief(x+step,z)-relief(x-step,z),relief(x,z+step)-relief(x,z-step))/(2*step)
    n++;steep+=Number(s>Math.tan(14*Math.PI/180));very+=Number(s>Math.tan(25*Math.PI/180))
  }
  // Facing away from a Sun 14° up, such a slope is black.
  assert(steep/n<.07,'steeper than 14°: '+(100*steep/n).toFixed(1)+'%')
  assert(steep/n>.005,'some must still hold shadow')
  assert(very/n<.004,'steeper than 25°: '+(100*very/n).toFixed(2)+'%')
})
test('the stones drawn fit the frame wherever the commander walks, and none close by is left out',()=>{
  for(const [x,z] of [[0,0],[4.2,0],[-18.2,-5.8],[16,-5],[-52,0],[-30,-30],[7,-27]]){
    const seen=stonesFrom(x,z)
    assert(seen.length<Math.min(6144,MAX_DRAWS)*.55,seen.length+' at '+[x,z])
    const set=new Set(seen)
    for(const s of rockField())if(Math.hypot(s.x-x,s.z-z)<15)assert(set.has(s),'missing at '+[x,z])
  }
  assert(compass(1,0).west>.9)
})
