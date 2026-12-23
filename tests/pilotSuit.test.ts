import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {V} from '../src/gpu/geometry.ts'
import {ports} from '../src/data/umbilicals.ts'
import {play} from './cameraTrace.ts'
import {partsOf} from './faceView.ts'
import {World} from '../src/world/world.ts'
import type {Frame} from '../src/gpu/geometry.ts'
import {SightMesh} from './sight-line.ts'

// NASA TN D-8093, p. 10: the suit of the man who stays in the command module "requires only one set
// of inlet and outlet gas connectors", and has no water connector. Fig. 12: "left gas connectors
// removed". Fig. 13 and NASA image 6900550 show his on his right, below the comms.
const right=['electrical','emergency','purge'] as const,left=['water','inlet','return'] as const
const near=.022,proud=.012 // m: the middle of a fitting, and how far it stands off its seat
const fitted=(mesh:string,port:keyof typeof ports)=>{
  const [x,y,z]=ports[port]
  return SightMesh.read(mesh).points.some(p=>Math.hypot(p.x-x,p.y-y)<near&&p.z>z+proud)
}
test('Collins has connectors on his right only, the two others on both sides',()=>{
  for(const port of [...right,...left])for(const mesh of ['torso','padTorso'])assert(fitted(mesh,port),`${mesh} lost ${port}`)
  for(const port of right)assert(fitted('pilotTorso',port),'his '+port)
  for(const port of left)assert(!fitted('pilotTorso',port),`he has ${port}`)
})
// Every place where a man in a flight suit is drawn: the arm and the launch in the couches.
const draw=World.prototype.draw
World.prototype.draw=function(this:World,f,s,...rest){draw.call(this,f,s,...rest);last=f}
let last:Frame
test('in the couch his hoses go to the connectors he has, and theirs to the left',()=>{
  let looked=false
  for(const _ of play({start:'ready',hz:2,until:()=>looked})){
    const parts=partsOf(last),torsos=parts.filter(p=>/^(padTorso|pilotTorso)$/.test(p.name)),joints=parts.filter(p=>p.name==='hoseJoint')
    if(!torsos.length||!joints.length)continue
    looked=true
    assert.equal(torsos.length,3);assert.equal(torsos.filter(p=>p.name==='pilotTorso').length,1)
    for(const {name,at} of torsos){
      const back=at.clone().invert(),ends=joints.map(p=>new Vector3().setFromMatrixPosition(p.at).applyMatrix4(back))
      const joined=(port:keyof typeof ports)=>{const [x,y,z]=ports[port];return ends.some(p=>p.distanceTo(V(x,y,z+.045))<.004)}
      const his=name==='pilotTorso'
      assert.deepEqual([...right,...left].filter(joined),his?[...right]:['electrical','inlet','return'],name)
    }
  }
  assert(looked,'nobody seen in the couches with his hoses')
})
