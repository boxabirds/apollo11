import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DEG} from '../src/flight/math.ts'
import {launchAzimuth,launchWind} from '../src/flight/launchWind.ts'

function close(actual:number,expected:number,tol=1e-9){
  assert.ok(Math.abs(actual-expected)<tol,`${actual} vs ${expected}`)
}
test('AS-506 launch wind uses meteorological bearings and a heading clockwise from north',()=>{
  const s=launchWind(0),p=launchWind(11400)
  close(launchAzimuth/DEG,72.058)
  close(s.north,1)
  close(s.east,0)
  close(s.along,.3,.05)
  assert.ok(s.cross<0)
  close(Math.atan2(-p.east,-p.north)/DEG+360,297)
  close(Math.hypot(p.east,p.north),9.6)
  close(p.along,6.8,.01)
  close(p.cross,6.78,.01)
  for(const h of [0,5000,9250,12500,30000,56000]){
    const w=launchWind(h,0),e=launchWind(h,90*DEG),r=launchWind(h,213*DEG)
    close(w.along,w.north)
    close(w.cross,w.east)
    close(e.along,w.east)
    close(e.cross,-w.north)
    close(r.east,w.east)
    close(r.north,w.north)
    close(Math.hypot(r.along,r.cross),Math.hypot(w.east,w.north))
  }
})
test('AS-506 tables A-4 and A-5 retain component peaks and 1 km shears in the high-q band',()=>{
  const peak=(get:(h:number)=>number,start=8000)=>{
    let height=start,value=get(start)
    for(let h=start+10;h<=16000;h+=10){
      const next=get(h)
      if(next>value){height=h;value=next}
    }
    return [height,value]
  }
  const speed=(h:number)=>Math.hypot(launchWind(h).east,launchWind(h).north)
  const along=(h:number)=>launchWind(h).along,cross=(h:number)=>launchWind(h).cross
  const shear=(v:(h:number)=>number)=>(h:number)=>Math.abs(v(h)-v(h-1000))/1000
  for(const [i,[h,v]] of [peak(speed),peak(along),peak(cross),peak(shear(along),9000),peak(shear(cross),9000)].entries()){
    close(h,[11400,11180,12050,14780,10300][i])
    close(v,[9.6,7.6,7.1,.0077,.0056][i])
  }
})
test('Launch wind direction reverses aloft and blends to calm beyond the final sounding',()=>{
  assert.deepEqual(launchWind(-25),launchWind(0))
  assert.ok(launchWind(8500).cross<0&&launchWind(11300).cross>0&&launchWind(17000).cross<0)
  assert.ok(launchWind(30000).along<0&&launchWind(50000).east<0)
  const top=launchWind(56000)
  close(Math.hypot(top.along,top.cross),60.56,.08)
  close(launchWind(68000).north,top.north*.5)
  assert.ok(Math.abs(launchWind(79999).along)<1e-6)
  for(const h of [80000,121920,300000])assert.deepEqual(launchWind(h),{east:0,north:0,along:0,cross:0})
})
