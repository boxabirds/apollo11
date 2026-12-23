import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {job} from '../src/flight/fieldwork.ts'
import {clearOf,FlagRoom} from '../src/world/flagRoom.ts'

const V=(x=0,y=0,z=0)=>new Vector3(x,y,z)
const wide=1.2,tall=.9,top=2.7 // m
const planted=()=>{const r=new FlagRoom();r.stand(0,V(0,top,0),V(wide),V(0,-tall));return r}
const gap=(p:Vector3)=>Math.hypot(Math.max(0,-p.x,p.x-wide),Math.max(0,p.y-top,top-tall-p.y),p.z)
const far=2.1 // m: past this the flag does nothing
const hz=60,pace=1.3 // m/s
function pass(from:Vector3,to:Vector3,work:number){
  const r=planted(),n=Math.ceil(from.distanceTo(to)/pace*hz),out:{asked:Vector3,eye:Vector3}[]=[]
  for(let i=0;i<=n;i++){
    const asked=from.clone().lerp(to,i/n),eye=asked.clone()
    r.clear(eye,{work,workAt:0},i/hz);out.push({asked,eye})
  }
  return out
}
test('a lens that would go through the flag goes round it, in one curve',()=>{
  const fastest=4.2,hardest=14 // m/s, m/s2
  for(const work of [0,job.bulk,job.inspection,job.coreA,job.coreB])for(const drift of [0,.4])for(const way of [1,-1])for(let x=.05;x<wide;x+=.23)for(const y of [1.95,2.2,2.5]){
    const path=pass(V(x,y,far*way),V(x+drift,y,-far*way),work),where=`job ${work} ${x.toFixed(2)} ${y}`
    for(let i=0;i<path.length;i++){
      assert(gap(path[i].eye)>clearOf*.8,where+': '+gap(path[i].eye).toFixed(3)+' m')
      if(i>1){
        const [a,b,c]=[path[i-2].eye,path[i-1].eye,path[i].eye]
        assert(c.distanceTo(b)*hz<fastest,where+': '+(c.distanceTo(b)*hz).toFixed(1)+' m/s')
        assert(c.clone().addScaledVector(b,-2).add(a).length()*hz*hz<hardest,where+': '+(c.clone().addScaledVector(b,-2).add(a).length()*hz*hz).toFixed(1)+' m/s2')
      }
    }
    for(const end of [path[0],path.at(-1)!])assert(end.eye.equals(end.asked),where+': back on its path')
  }
})
test('a lens that swings by the pole, or stays behind the flag and leaves past either end, keeps clear and keeps its pace',()=>{
  const most=2.6 // times its own pace
  for(const line of [[V(-1.5,2.3,1.6),V(-.5,2.3,-1.2)],[V(-1.2,2.3,-1.6),V(-.4,2.3,1.6)],[V(3,2.3,1),V(1.6,2.3,-1)],[V(-3,2.3,.6),V(-1,2.3,-.4)]]){
    const path=pass(line[0],line[1],0)
    for(let i=1;i<path.length;i++){
      assert(gap(path[i].eye)>clearOf*.8,line[0].toArray()+': '+gap(path[i].eye))
      assert(path[i].eye.distanceTo(path[i-1].eye)*hz<most*pace,line[0].toArray()+': '+path[i].eye.distanceTo(path[i-1].eye)*hz)
    }
  }
})
test('a lens that passes well over, under or beside the flag, or stays away from it, is left alone',()=>{
  for(const [from,to] of [[V(.5,1,2),V(.5,1,-2)],[V(.5,3.6,2),V(.5,3.6,-2)],[V(2.3,2.3,2),V(2.3,2.3,-2)],[V(-1.2,2.3,2),V(-1.2,2.3,-2)],[V(-1.2,2.3,-2),V(-1.2,2.3,2)],[V(-3,2.3,2),V(-3.5,2.3,-2)],
    [V(-1,2.3,far),V(2,2.3,far)]])
    for(const {asked,eye} of pass(from,to,0))assert(eye.distanceTo(asked)<1e-9)
})
