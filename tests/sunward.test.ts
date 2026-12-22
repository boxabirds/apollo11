import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {SunwardLens,facingSun,opened,upSunGain,widest} from '../src/world/sunward.ts'

const sun=new Vector3(-.947,.25,-.204),eye=new Vector3(3,1.6,2)
const azimuth=Math.atan2(sun.z,sun.x)
const toward=(degrees:number,down=0)=>{
  const a=azimuth+degrees*Math.PI/180
  return facingSun(eye,eye.clone().add(new Vector3(Math.cos(a)*Math.cos(down),-Math.sin(down),Math.sin(a)*Math.cos(down)).multiplyScalar(7)),sun)
}
test('the lens opens toward the Sun and is untouched across it and away from it',()=>{
  const base=1.14
  for(const degrees of [90,-90,120,180,-135])assert(Math.abs(opened(base,toward(degrees))-base)<1e-9,degrees+' degrees')
  assert(Math.abs(opened(base,toward(0))-base*upSunGain)<1e-9)
  let last=Infinity
  for(let d=0;d<=180;d++){
    const e=opened(base,toward(d))
    assert(e<=last+1e-12&&(last===Infinity||last-e<.03),'smooth and falling at '+d)
    last=e
  }
  assert.equal(toward(0,Math.PI/2)<1e-9,true)
})
test("facing the Sun from Eagle's shadow does not add up past the cap, nor darken a shot already open",()=>{
  for(let shade=0;shade<=1;shade+=.1)for(let f=0;f<=1;f+=.1){
    const e=1.14+1.53*shade
    assert(opened(e,f)<=widest+1e-9&&opened(e,f)>=e-1e-9)
  }
  assert.equal(opened(3.1,1),3.1)
})
test('a pan is followed without a step at any frame rate, a scrub at once',()=>{
  const at=(hz:number)=>{
    const lens=new SunwardLens();lens.follow(10,0)
    let last=0
    for(let i=1;i<=hz;i++){const v=lens.follow(10+i/hz,1);assert(v>=last&&v-last<.8/hz);last=v}
    return last
  }
  assert(Math.abs(at(30)-at(120))<1e-9&&at(60)<.6)
  const lens=new SunwardLens();lens.follow(10,0)
  assert.equal(lens.follow(400,1),1)
  assert.equal(lens.follow(20,.3),.3)
  lens.reset();assert.equal(lens.follow(20.01,.9),.9)
})
