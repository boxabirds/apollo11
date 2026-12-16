import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {staff} from '../src/data/flagKit.ts'
import {barTravel,shoulderAngle} from '../src/flight/flagProgram.ts'
import {LunarFlag,loadFlagVideo,flagStep,flagStart,flagDuration,BAR,flagBoundary,FLAG_WIDTH,FLAG_HEIGHT} from '../src/cloth/flag.ts'
import {GeometryVideo,CosineFrame} from '../src/cloth/geometryVideo.ts'

test('separable XYZ DCT is orthonormal on non-square panels',()=>{
  const w=13,h=22
  const p=Float32Array.from({length:w*h*3},(_,i)=>Math.sin(1.632*i)+Math.cos(.0578*i))
  const t=p.slice()
  new CosineFrame(w,h,false).transform(t,t)
  new CosineFrame(w,h,true).transform(t,t)
  assert.ok(Math.max(...p.map((x,i)=>Math.abs(x-t[i])))<.000001)
})
test('all encoded flag frames match the live XPBD model, including unordered seeks and pinned hems',()=>{
  const f=new LunarFlag()
  const base=f.p.slice()
  const raw=gunzipSync(readFileSync('public/assets/models/nylon.gv'))
  const movie=new GeometryVideo(Uint8Array.from(raw).buffer,f.w,f.h)
  const p=base.slice()
  assert.equal(movie.rate,1/flagStep)
  assert.equal(movie.count,2161)
  let rms=0,max=0
  const jumps=new Map<number,Float32Array>()
  for(let j=0;j<movie.count;j++){
    movie.sample(j*flagStep,p,base,flagBoundary)
    if(j%137===0||j===180||j===179||j===movie.count-1)jumps.set(j,p.slice())
    for(let k=0;k<p.length;k+=3){
      const d=(p[k]-f.p[k])**2+(p[k+1]-f.p[k+1])**2+(p[k+2]-f.p[k+2])**2
      rms+=d;max=Math.max(max,d)
      if(k<3*f.w||k%(3*f.w)===0)assert.equal(d,0)
    }
    f.tick()
  }
  assert.ok(Math.sqrt(max)<.0054)
  assert.ok(Math.sqrt(rms/(movie.count*f.n))<.00033)
  for(const [j,pts] of [...jumps].reverse()){
    movie.sample(j*flagStep,p,base,flagBoundary)
    assert.deepEqual(p,pts)
  }
  movie.sample(1000,p,base,flagBoundary)
  assert.deepEqual(p,jumps.get(movie.count-1))
})
test('a folded upper rod can pass through vertical and take up play without detaching',()=>{
  const f=new LunarFlag()
  for(let i=0;i<201;i++){
    const u=i/200,angle=Math.min(.065,Math.PI*(u-.5))
    const span=staff.reach+(BAR-staff.reach)*u
    f.deploy(6*u,angle,span,u)
    const k=(f.w-1)*3
    assert.ok(Math.hypot(f.p[k]-Math.cos(angle)*span,f.p[k+1]-Math.sin(angle)*span)<.000001)
  }
})

test('the displayed nylon winds around the sleeve and clears it while unfolding, pulling and settling',()=>{
  loadFlagVideo(Uint8Array.from(gunzipSync(readFileSync('public/assets/models/nylon.gv'))).buffer)
  const f=new LunarFlag(),{w,h,p}=f
  const du=FLAG_WIDTH/(w-1),dv=FLAG_HEIGHT/(h-1)
  let worst=0,squares=0,count=0,gap=1
  const replay=(time:number)=>{
    const a=shoulderAngle(time),u=barTravel(time)
    f.deploy(time,a,staff.reach+u*staff.play,u)
  }
  const saved=new Map<number,Float32Array>()
  for(let frame=0;frame<=flagDuration/flagStep;frame++){
    const time=flagStart+frame*flagStep
    replay(time)
    if(frame%157===0)saved.set(time,p.slice())
    const co=Math.cos(shoulderAngle(time)),si=Math.sin(shoulderAngle(time))
    assert.ok(Math.abs(p[3*w*(h-1)]+staff.tieOffset)<1e-7)
    for(let j=1;j<h;j++)for(let i=1;i<w;i++){
      const k=(j*w+i)*3,x=p[k],y=p[k+1],z=p[k+2]
      const at=co*x+si*y
      if(at>0&&at<staff.reach)gap=Math.min(gap,Math.hypot(x*si-y*co,z)-staff.sleeve)
      if(!frame)assert.ok(Math.hypot(x,z)<.01766)
      const u=Math.hypot(x-p[k-3],y-p[k-2],z-p[k-1])/du-1
      const v=Math.hypot(x-p[k-3*w],y-p[k-3*w+1],z-p[k-3*w+2])/dv-1
      squares+=u*u+v*v;count+=2
      worst=Math.max(worst,u,v)
    }
  }
  assert.ok(gap>=-1e-6,'vertex inside the sleeve by '+(-1000*gap)+' mm')
  assert.ok(worst<.09,'edge extended by '+(100*worst)+'%')
  assert.ok(Math.sqrt(squares/count)<.01)
  for(const [t,pts] of [...saved].reverse()){
    replay(t)
    assert.deepEqual(p,pts)
  }
})
