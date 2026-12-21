import {test} from 'node:test'
import assert from 'node:assert/strict'
import {M,V,Z} from '../src/gpu/geometry.ts'
import {Guide} from '../src/world/guide.ts'
import {HandSpace} from '../src/world/handSpace.ts'
import {block} from '../src/world/contactGeometry.ts'
import glove from '../src/data/glove.json' with {type:'json'}

const axis=V(0,1)
const path=(x:number)=>M(x,1)
function pull(x:number,curl:number){
  const at=path(x).multiply(Z(Math.PI/2)).multiply(M(...V(...glove.anchor).negate().toArray()))
  return {id:0,point:V(),axis,radius:.012,half:.02,hand:{glove:at,wrist:at,k:-1,curl,holding:true,radius:.012}}
}
test('a catch on a guide needs actual finger purchase and stops against an obstacle',()=>{
  const rail=new Guide(0)
  const shape=[block(.016,.05,.01)]
  const space=new HandSpace()
  space.begin(0,[],[])
  space.add({name:'housing',base:path(.185),parts:[block(.015,.1,.05)]})
  for(const curl of [.12,.97]){
    for(let i=0;i<=40;i++){
      rail.drive(1/60,{frame:path,hands:[pull(i/200,curl)],range:[0,.262],parts:shape},space)
      assert(rail.q<.156)
      if(curl<.5)assert.equal(rail.q,0)
    }
  }
  assert(rail.q>.15)
  assert(rail.stopped)
})

test('a missed latch stays shut and a free one moves down the same guide under gravity',()=>{
  const slide=new Guide(.17)
  const frame=(x:number)=>M(0,x)
  const range:[number,number]=[0,.3]
  for(let i=0;i<60;i++)slide.drive(1/60,{frame,range,hands:[]})
  assert.equal(slide.q,.17)
  slide.drive(.21,{frame,range,hands:[],free:{com:V(),inertia:1}})
  assert(Math.abs(slide.q-(.17-.5*1.62*.21**2))<.003)
  slide.drive(.4,{frame,range,hands:[],free:{com:V(),inertia:1}})
  assert.equal(slide.q,0)
})
