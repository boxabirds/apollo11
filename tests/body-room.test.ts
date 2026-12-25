import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,Vector3} from 'three'
import {bodyClear,bodyGap,BodyRoom,type Body} from '../src/world/bodyRoom.ts'

const hz=60
const man:Body={chest:new Matrix4().makeTranslation(0,.95,0),helmet:new Matrix4().makeTranslation(0,1.6,0),ankles:[new Vector3(.15,.1,0),new Vector3(-.15,.1,0)]}
test('a lens that is sent through a man goes round him, without a jump',()=>{
  const room=new BodyRoom(),eye=new Vector3(),was=new Vector3(),at=new Vector3(0,1.3,-40)
  let least=Infinity,most=0
  for(let i=0;i<=8*hz;i++){
    const t=i/hz
    eye.set(.05,1.3,2.5-5*t/8)
    room.clear(eye,at,[man],t)
    least=Math.min(least,bodyGap(eye,[man]))
    if(i)most=Math.max(most,eye.distanceTo(was)*hz)
    was.copy(eye)
  }
  assert(least>.12,'comes within '+least.toFixed(2)+' m')
  assert(most<2.5,'moves at '+most.toFixed(1)+' m/s')
})
test('it keeps the shot when nobody is near, and in a time lapse',()=>{
  const room=new BodyRoom(),eye=new Vector3(0,1.6,3),shot=eye.clone()
  for(let i=0;i<hz;i++){eye.copy(shot);room.clear(eye,new Vector3(0,1.2,0),[man],i/hz)}
  assert(eye.distanceTo(shot)<1e-3)
  const close=new Vector3(0,1.6,.5),still=close.clone()
  for(let i=0;i<hz;i++){eye.copy(close);new BodyRoom().clear(eye,shot,[man],i/hz,0)}
  assert(eye.equals(still))
  for(let i=0;i<2*hz;i++){eye.copy(close);room.clear(eye,shot,[man],1+i/hz)}
  assert(bodyGap(eye,[man])>bodyClear*.8,'and it stands clear of him otherwise')
})
