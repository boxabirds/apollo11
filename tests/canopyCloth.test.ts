import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Canopy,goreSteps} from '../src/cloth/canopy.ts'

const full=40 // seconds after deployment, long after the last reefing cut
const mainQ=45 // Pa, the steady descent
const at=(c:Canopy,i:number,j:number)=>{const k=(j*c.w+i)*3;return {x:c.p[k],y:c.p[k+1],z:c.p[k+2],r:Math.hypot(c.p[k],c.p[k+2])}}
const settle=(c:Canopy,t:number,q:number)=>{for(let i=60;i>=0;i--)c.frame(t-i/60,q,0,undefined,0,t-i/60)}

test('cloth swells out between the suspension lines at every stage of the reefing',()=>{
  for(const main of [true,false])for(const t of [4,9.5,full]){
    const c=new Canopy(main,1)
    settle(c,t,main?mainQ:900)
    const j=c.h-1
    for(let g=0;g<c.gores;g++){
      const line=at(c,g*goreSteps,j).r,next=at(c,((g+1)%c.gores)*goreSteps,j).r
      const middle=at(c,g*goreSteps+goreSteps/2,j).r
      assert(middle>.5*(line+next),`${main?'main':'drogue'} at ${t} s, gore ${g}: ${middle} inside ${line}, ${next}`)
    }
  }
})
test('the skirt of a full main hangs in scallops below its lines',()=>{
  const c=new Canopy(true,0)
  settle(c,full,mainQ)
  for(let g=0;g<c.gores;g++)assert(at(c,g*goreSteps+goreSteps/2,c.h-1).y<at(c,g*goreSteps,c.h-1).y)
})
test('a main gives way to its neighbour and never passes the plane between them',()=>{
  const c=new Canopy(true,2),limit=8.4
  const free=new Canopy(true,2)
  let touched=false
  for(let i=0;i<240;i++){
    const t=full+i/60
    c.frame(t,mainQ,0,undefined,0,t,[{x:1,z:0,limit}]);free.frame(t,mainQ,0,undefined,0,t)
    for(let k=0;k<c.p.length;k+=3){
      assert(c.p[k]<=limit,`${c.p[k]} m is past ${limit} m`)
      touched||=free.p[k]>limit
      // The far side does not feel the contact.
      if(free.p[k]<0)assert.equal(c.p[k],free.p[k])
    }
  }
  assert(touched,'the neighbours must touch for this to mean anything')
})
test('breathing keeps the canopy near the size the flight solver gives it, and stops with the clock',()=>{
  const c=new Canopy(true,0)
  settle(c,full,mainQ)
  let low=Infinity,high=0
  for(let i=0;i<900;i++){
    c.frame(full+i/60,mainQ,0,undefined,0,full+i/60)
    let r=0
    for(let g=0;g<c.gores;g++)r+=at(c,g*goreSteps,c.h-1).r/c.gores
    low=Math.min(low,r);high=Math.max(high,r)
  }
  assert(high-low>.05,'the skirt must be seen to breathe')
  assert((high-low)/high<.12,`the skirt changes by ${high-low} m`)
  const still=c.p.slice(),t=full+899/60
  c.frame(t,mainQ,0,undefined,0,t)
  assert.deepEqual(c.p,still)
})
