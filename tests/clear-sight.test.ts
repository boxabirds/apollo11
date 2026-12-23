import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,Vector3} from 'three'
import {covered,play} from './cameraTrace.ts'
import {ClearView} from '../src/world/clearView.ts'

// Seconds in which something large covers the helmet or most of the body of a
// man the shot is about, seen against the real meshes, job by job. Measured on
// the shots before they came down to eye level (93fa759), by this same test.
// Since the lens goes round to the front of the men: 4.25 s on walk 3 is down to
// 1.75, and the pole and the flag pass in front of them for .75 s on walks 2 and 7.
const hz=4
const before:Record<'false'|'true',Record<string,number>>={
  false:{ladder:5.5,'job 2':7,'job 3':4,'walk 2':.5,'walk 7':.5,'walk 3':1.5,'job 4':.25,'job 5':.25,'job 6':.25,'job 8':.5,'job 9':.75,'job 10':.5,'walk 10':.5,'job 13':2.75},
  true:{ladder:5.5,'job 2':7,'job 3':4,'walk 2':.5,'walk 7':.5,'walk 3':1.5,'job 4':7.5,'job 5':.25,'job 6':.25,'job 8':.5,'job 9':.75,'job 10':.5,'walk 10':.5,'job 13':2.75}
}
for(const trueClock of [false,true])test('coming down to eye level puts nothing in front of the men, '+(trueClock?'on one clock':'at the usual pace'),()=>{
  const seconds:Record<string,number>={},when:Record<string,string>={}
  for(const s of play({start:'eva',hz,seconds:4200,cover:true,trueClock,until:s=>s.phase!=='eva'})){
    const c=s.cover?.find(covered)
    if(!c)continue
    const job=s.label.replace(/ at .*/,'')
    seconds[job]=(seconds[job]??0)+1/hz
    when[job]=(when[job]??'')+' '+s.wall.toFixed(2)+' '+c.by
  }
  for(const [job,t] of Object.entries(seconds))
    // One picture is as fine as this can tell.
    assert(t<=(before[`${trueClock}`][job]??0)+1/hz,job+': '+t+' s covered, '+(before[`${trueClock}`][job]??0)+' before:'+when[job])
})
const clock=1/60
test('the lens goes up and round behind nothing gradually, and stays as composed where no place is clear',()=>{
  const view=new ClearView(),man=[new Vector3(0,1.7,0)],far=new Matrix4().makeTranslation(0,0,500)
  const place=(low:number,turn:number,out:{x:number,y:number,z:number})=>{out.x=6*Math.sin(turn);out.y=5-3.3*low;out.z=6*Math.cos(turn)}
  const flag=(x:number)=>({eagle:far,flag:{corner:new Vector3(x,2.6,3),across:new Vector3(1.5,0,0),down:new Vector3(0,-.9,0)}})
  let t=0
  for(;t<2;t+=clock)view.follow(1,man,()=>flag(20),t,place)
  assert.equal(view.low,1);assert.equal(view.turn,0)
  let {low,turn}=view
  for(;t<8;t+=clock){
    view.follow(1,man,()=>flag(-.75),t,place)
    assert(Math.abs(view.low-low)<.06&&Math.abs(view.turn-turn)<.02,'gradual at '+t.toFixed(2))
    ;({low,turn}=view)
  }
  assert(low<.6||Math.abs(turn)>.25,'out of the way: '+[low,turn])
  // The hull all round him.
  const shut=new ClearView(),hull=()=>({eagle:new Matrix4().makeTranslation(0,-1,0)})
  shut.follow(1,man,hull,0,place)
  assert.equal(shut.low,0);assert.equal(shut.turn,0)
})
