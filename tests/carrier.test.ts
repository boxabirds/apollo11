import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Ray} from 'three'
import {V} from '../src/gpu/geometry.ts'
import {SightMesh} from './sight-line.ts'

test('the communications cap clears both eyes and brows on the packed face',()=>{
  // The standard headset and the suited carrier share face(). Use the
  // uncovered version as the reference at the eye coordinates in surface.wgsl.
  const bare=SightMesh.read('headset'),suited=SightMesh.read('carrier')
  for(const side of [-1,1])for(let x=15;x<=51;x+=3){
    for(const y of [170,174,177,180,182,187,194,198]){
      const ray=new Ray(V(side*x/1000,y/1000,.3),V(0,0,-1))
      const face=bare.firstHit(ray),hit=suited.firstHit(ray)
      assert(face&&hit)
      assert(hit.distanceTo(face)<.0001,'cap covers face at '+side*x+', '+y+' mm')
    }
  }
})
