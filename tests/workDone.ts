import {Mission} from '../src/flight/mission.ts'
import {neutral} from '../src/flight/state.ts'
import {labelOf,watch,type Still} from './jointTrace.ts'

// The crew's hands move real, live objects. When a hand misses its hold the
// clock runs on, the men go through the motions and the work stays undone:
// a cover on the reflector, a film in its camera. No measure of movement sees
// that. So play the walk as it is shown and look at what each job leaves.
type Guide={q:number}
type Drill={out:boolean,sealed:boolean,stowed:boolean}
type Works={
  'hip pocket':{inside:boolean},sampler:{separated:boolean},
  blanket:Guide,table:Guide,plaque:{hinge:Guide},
  dust:{ring:{free:boolean},lid:{free:boolean}},
  aiming:{open:boolean,stage:number},alignment:{turned:boolean},
  'laser carrier':Carrier,'seismic carrier':Carrier,
  'tip laser':{rail:Guide},'tip seismic':{rail:Guide},
  corer:{split:boolean,tube:Drill,barrels:Drill[]},
  'film handoff':{taken:boolean,seated:boolean,latched:boolean},
  'documented lid':{lid:Guide,lever:Guide[]}
}
type Carrier={pin:{tool:{free:boolean}},boom:{tool:{free:boolean}}}
type Bench={items:Map<string,{stand?:{key:string}}>,mechanisms:Map<string,unknown>}
const bench=(s:Still)=>s.world.equipment as unknown as Bench
const work=<K extends keyof Works>(s:Still,name:K)=>bench(s).mechanisms.get(name) as Works[K]|undefined
const on=(item:string,place:string)=>(s:Still)=>bench(s).items.get(item)?.stand?.key===place

const full=.99 // of a mechanism's travel
const coverOpen=1.5 // rad
const leverHome=.05 // of its travel
const lidShut=.05 // rad
const aimed=3 // the last stage of the aiming handle
const carried=(k:'laser carrier'|'seismic carrier')=>(s:Still)=>!!work(s,k)?.pin.tool.free&&!!work(s,k)?.boom.tool.free
const down=(k:'tip laser'|'tip seismic')=>(s:Still)=>(work(s,k)?.rail.q??0)>full
const kept=(d?:Drill)=>!!d&&d.out&&d.sealed&&d.stowed

/** What must be true when a job ends, by the label of the job. */
export const done:Record<string,Record<string,(s:Still)=>boolean>>={
  'job 1':{
    'the contingency sample is in the pocket':s=>!!work(s,'hip pocket')?.inside&&on('contingency pouch','pocket')(s),
    'the bag is off the sampler':s=>!!work(s,'sampler')?.separated
  },
  'job 2':{
    'the blanket is off the table':s=>(work(s,'blanket')?.q??0)>full,
    'the table is level':s=>(work(s,'table')?.q??0)>full,
    'the plaque is uncovered':s=>(work(s,'plaque')?.hinge.q??0)>coverOpen,
    'the television camera is on its tripod':on('television','head'),
    'the tripod stands on the soil':on('tripod','soil')
  },
  'job 4':{'the pilot has the camera':on('camera','chest1')},
  'job 5':{'the commander has the camera back':on('camera','chest0')},
  'job 7':{
    'the reflector is off its carrier':carried('laser carrier'),
    'the seismometer is off its carrier':carried('seismic carrier'),
    'the ring has come off with the cover':s=>!!work(s,'dust')?.ring.free,
    'the dust cover is off the reflector':s=>!!work(s,'dust')?.lid.free,
    'the aiming handle is out':s=>!!work(s,'aiming')?.open,
    'the reflector is aimed':s=>work(s,'aiming')?.stage===aimed,
    'the alignment post is turned':s=>!!work(s,'alignment')?.turned,
    'the reflector is flat on the soil':down('tip laser'),
    'the seismometer is flat on the soil':down('tip seismic')
  },
  'job 8':{
    'the first core is in the box':on('core0','liner'),
    'its bit is on the tray':on('bit0','tray'),
    'its tube is off, sealed and stowed':s=>kept(work(s,'corer')?.tube)
  },
  'job 9':{
    'the second core is in the box':on('core1','liner'),
    'its bit is on the tray':on('bit1','tray'),
    'both tubes are stowed':s=>kept(work(s,'corer')?.tube)&&kept(work(s,'corer')?.barrels[0])
  },
  'job 12':{
    'the film has changed hands':s=>!!work(s,'film handoff')?.taken,
    'the film is in the pilot’s pouch':s=>!!work(s,'film handoff')?.seated,
    'the pouch is shut':s=>!!work(s,'film handoff')?.latched,
    'the camera is on its rail':on('camera','rail'),
    'the magazine is in its place':on('magazine','first'),
    'the stereo camera lies in the shadow':on('stereo','shadow'),
    'the box of samples is shut':s=>{
      const box=work(s,'documented lid')
      return !!box&&box.lid.q<lidShut&&box.lever.every(l=>l.q<leverHome)
    }
  }
}
const warmUp=1/60 // s

/** Plays the walk between two ages. Returns the work left undone, and the
 * jobs seen from start to end. A job under way at the start does not count. */
export async function undone(from:number,until:number){
  const m=Mission.start('eva','easy')
  m.setAutoPlay(true)
  while(m.s.age<from)m.advance(warmUp,neutral())
  let label=labelOf(m.s),seenStart=false
  const missed:string[]=[],ended:string[]=[]
  for await(const s of watch({from:m.s,until:s=>s.age>=until})){
    if(s.label===label)continue
    if(seenStart&&done[label]){
      for(const [what,ok] of Object.entries(done[label]))if(!ok(s))missed.push(label+': '+what)
      ended.push(label)
    }
    label=s.label
    seenStart=true
  }
  return {missed,ended}
}
