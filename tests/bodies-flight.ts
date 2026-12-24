import './domShim.ts'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Mission} from '../src/flight/mission.ts'
import {neutral,type Phase} from '../src/flight/state.ts'
import {Frame,type Mesh} from '../src/gpu/geometry.ts'
import {World} from '../src/world/world.ts'
import {PressureCover} from '../src/cloth/cover.ts'
import {BodyWatch,type Known} from './bodies.ts'

// Every phase of the flight as it plays by itself, seen from the cabin, ten pictures a second. The film
// of the suits is left out: it takes time and moves nobody.
const pictures=10,onBoard=2 // a second; the view from the couch
const longest=150 // s of a phase
class Buffers extends Map<string,Mesh>{override get(){return {} as Mesh}}
if(!globalThis.GPUBufferUsage)Object.assign(globalThis,{GPUBufferUsage:{INDEX:16,VERTEX:32,COPY_DST:8}})
const device={createBuffer:({size}:GPUBufferDescriptor)=>({getMappedRange:()=>new ArrayBuffer(size),unmap(){}})} as unknown as GPUDevice
export function noLimbInside(phases:readonly Phase[],known:readonly Known[]=[]){
  test('no limb of the crew is inside a body: '+phases.join(', '),async()=>{
    PressureCover.prototype.update=(()=>{}) as never
    const watch=new BodyWatch()
    for(const phase of phases){
      const mission=Mission.start(phase,'easy'),world=new World(device),frame=new Frame(new Buffers()),before=watch.pictures
      mission.setAutoPlay(true);world.shake=false
      if(phase!=='arm')world.mode=onBoard
      await world.loose.prepare()
      for(let n=1;n<=longest*pictures;n++){
        mission.advance(1/pictures,neutral())
        if(mission.s.phase!==phase)break
        frame.reset();frame.clock=n/pictures
        world.draw(frame,mission.s,1.6,frame.clock,mission.speedFactor)
        watch.see(phase+' '+mission.s.time.toFixed(1)+' s',1/pictures)
      }
      assert(watch.pictures>before,'nobody was drawn in '+phase)
    }
    const {fresh,mended}=watch.end(known)
    assert.deepEqual(fresh,[],'a limb inside a body')
    assert.deepEqual(mended,[],'mended: take these off the list')
  })
}
