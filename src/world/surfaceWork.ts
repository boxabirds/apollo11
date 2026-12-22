import type {Pouch} from '../cloth/pouch.ts'
import type {Frame} from '../gpu/geometry.ts'
import type {State} from '../flight/state.ts'
import type {Actor} from './fieldKit.ts'
import type {equipment} from './moonwalk.ts'
import type {Bench,Hands} from './handling.ts'
import type {FlagWork} from './flagWork.ts'
import type {ContactQuery} from './contactGeometry.ts'
import type {HandSpace} from './handSpace.ts'
import {instrumentWork} from './instruments.ts'
import {sampleWork} from './sampleWork.ts'
import {caseHinges} from './caseHinges.ts'
import {stationWork} from './stationWork.ts'
import {plaqueWork} from './plaque.ts'
import {televisionWork} from './tvWork.ts'
import {utilityWork} from './utilityWork.ts'
import {stereoWork} from './stereoWork.ts'
import {magazineWork} from './magazine.ts'
import {coreWork} from './coreWork.ts'
import {cameraWork} from './cameraWork.ts'

type Field=ReturnType<typeof equipment>
type Workspace={equipment:Bench,hands:HandSpace,staffWork:FlagWork}

/** Work from the skeletons that will skin this frame. Early constraints
 * establish the surfaces seen by subsequent ones. The Director, helmet
 * views and TV all observe the same result. */
export function surfaceWork(scene:Workspace,s:State,f:Frame,field:Field,actor:Actor|undefined,
  rigs:Hands,contact?:ContactQuery,pouch?:Pouch){
  const {equipment:bench,hands:space,staffWork}=scene
  const crew=[actor,field.buddy]
  space.begin(s.age,rigs,crew.map(c=>c?.pose),contact)
  stationWork(bench,s,f,rigs,space)
  if(actor){
    sampleWork(bench,s,f,field.early,rigs,space,pouch)
    if(field.early)actor.pose.pocketFrame=field.early.pocket
  }
  cameraWork(bench,s,f,crew,rigs,space)
  magazineWork(bench,f,field.station,rigs,space)
  stereoWork(bench,s,f,rigs,space)
  utilityWork(bench,s,f,crew,rigs,space)
  televisionWork(bench,s,rigs,space)
  plaqueWork(bench,s,f,rigs,space)
  caseHinges(bench,s,f,rigs,space)
  instrumentWork(bench,f,field.science,rigs,space)
  coreWork(bench,s,f,field.core,field.station,rigs,space)
  staffWork.update(s,f,field.flag,rigs,space)
}
