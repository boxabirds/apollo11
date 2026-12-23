import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Meter,bins,burning,burnt,darkest,limited,most,perStop,sunlit} from '../src/gpu/metering.ts'

// Two pictures of the walk, counted by the game's own meter: the share of the picture in every step of brightness,
// before any exposure. In the first, sunlit suits stand close beside the dark instrument bay (110:53:58, job 6).
// In the second the men work in the shade of Eagle (109:53:36, job 2).
const bay=[.3487,.0138,.0151,.0164,.02,.0206,.0235,.0261,.0275,.0326,.037,.0418,.0411,.0185,.0184,.0242,.0135,.0157,.0133,.016,.0208,.0249,.029,.0238,.0201,.0225,.024,.0246,.0144,.0061,.0037,.001,.0003,.0001,.0003,.0002,.0001,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]
const shade=[.9118,.025,.027,.0192,.0076,.0037,.0042,.0008,.0003,.0004,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]
const bayShot=2.918,shadeShot=2.67 // the exposures the two shots ask for
const picture=1/60 // s
const near=.02     // share of the picture that may burn out, and a little for the rounding of the search
const count=(share:number[])=>Uint32Array.from(share,v=>Math.round(v*1e5))
/** The exposure of every picture while the scene follows `at`. */
function run(seconds:number,at:(t:number)=>{share:number[],exposure:number},meter=new Meter()){
  const out:number[]=[]
  for(let t=0;t<seconds;t+=picture){
    const {share,exposure}=at(t)
    meter.read(count(share))
    out.push(meter.limit(exposure,t))
  }
  return out
}

test('beside the open bay the sunlit suits keep their folds, at an exposure that still shows the shade',()=>{
  assert.equal(bay.length,bins)
  assert.ok(burning(bay,bayShot)>.2,'the shot as it is set burns out '+(burning(bay,bayShot)*100).toFixed(0)+'% of the picture')
  const seen=run(2,()=>({share:bay,exposure:bayShot})).at(-1)!
  assert.ok(burning(bay,seen)<near*1.5,(burning(bay,seen)*100).toFixed(1)+'% burns out at '+seen.toFixed(2))
  assert.ok(seen>=sunlit)
})
test('a picture with no sunlit cloth keeps the exposure of its shot',()=>{
  assert.equal(limited(shade,shadeShot),shadeShot)
  assert.ok(run(2,()=>({share:shade,exposure:shadeShot})).every(e=>Math.abs(e/shadeShot-1)<1e-6))
})
test('the lens never opens further than the shot, nor closes further than sunlight asks for',()=>{
  const white=Array.from({length:bins},(_,i)=>Number(i===bins-1))
  for(const share of [bay,shade,white])for(let e=.5;e<9;e*=1.1){
    const seen=limited(share,e)
    assert.ok(seen<=e+1e-9&&seen>=Math.min(e,sunlit)-1e-9,e+' becomes '+seen)
  }
  // What the shot was opened for stays readable, however much is burnt.
  assert.ok(limited(white,4.7)>=4.7*most-1e-9)
  // The black sky asks for nothing: a picture of it is not opened.
  const sky=Array.from({length:bins},(_,i)=>Number(i===0))
  for(const e of [sunlit,2,4])assert.equal(limited(sky,e),e)
  // Nor when the shot closes the lens itself just after the meter has.
  const seen=run(3,t=>({share:bay,exposure:t<1?bayShot:sunlit}))
  assert.ok(Math.min(...seen)>=sunlit-1e-9)
})
test('the exposure moves without steps when the bright share changes a little',()=>{
  for(let e=1.2,before=limited(bay,1.19);e<4;e+=.01){
    const seen=limited(bay,e)
    assert.ok(Math.abs(seen-before)<.03,'at '+e.toFixed(2)+' from '+before.toFixed(3)+' to '+seen.toFixed(3))
    before=seen
  }
})
test('an arm that crosses the picture again and again does not make it pump',()=>{
  // From the second on: the first reading of a new scene counts at once.
  const seen=run(8,t=>({share:t%1<.5?shade:bay,exposure:bayShot})).slice(Math.round(.25/picture))
  const steps=seen.slice(1).map((v,i)=>Math.log2(v/seen[i]))
  assert.ok(Math.max(...steps.map(Math.abs))<.1,'the largest step is '+Math.max(...steps.map(Math.abs)).toFixed(3)+' stops')
  const late=seen.slice(Math.round(4/picture))
  assert.ok(Math.log2(Math.max(...late)/Math.min(...late))<.35,'it swings by '+Math.log2(Math.max(...late)/Math.min(...late)).toFixed(2)+' stops')
})
test('soon after the sunlit cloth has left, the picture is as bright as its shot asks',()=>{
  const gone=2,soon=2 // s
  const seen=run(gone+soon,t=>({share:t<gone?bay:shade,exposure:bayShot})).at(-1)!
  assert.ok(Math.log2(bayShot/seen)<.25,'still '+Math.log2(bayShot/seen).toFixed(2)+' stops darker')
})
test('after a scrub the first reading counts at once, and one of the scene before it does not count',()=>{
  const meter=new Meter()
  run(1,()=>({share:shade,exposure:shadeShot}),meter)
  const old=meter.scene
  assert.equal(meter.limit(bayShot,500),bayShot)
  meter.read(count(shade),old)
  assert.equal(meter.limit(bayShot,500+picture),bayShot)
  meter.read(count(bay))
  const seen=meter.limit(bayShot,500+2*picture)
  assert.ok(Math.abs(seen/limited(bay,bayShot)-1)<.01)
  // The picture's brightness is counted in the units of the shader.
  assert.ok(2**(darkest+bins/perStop)>burnt)
})
