import type {Computer} from '../agc/computer.ts'
import type {FieldStart} from './mission.ts'
import type {State,Phase} from './state.ts'
import {hasTerrain,terrainRevision} from './terrain.ts'

// These are complete solver states on the assisted path. Always copy a
// requested state before handing it to the player. No live save is here.
export type Rehearsal={
  chapters:Partial<Record<Phase,State>>
  field:Partial<Record<FieldStart,State>>
  clock:State[]
  computers?:Record<string,Computer>
}
let ready:Rehearsal|undefined,revision=-1
export const rehearsal=()=>revision===terrainRevision?ready:undefined

// Repeated impressions dominate large EVA checkpoints. Share the immutable
// source records in memory and restore an ordinary array before simulation.
export function unpackRehearsal(text:string):Rehearsal{
  const {prints,beds,lines,chapters,field,clock,computers}=JSON.parse(text)
  if(!Array.isArray(prints)||!Array.isArray(clock)||clock.length<2||!chapters||!field)throw Error('Empty rehearsal')
  let time=-Infinity
  for(const s of clock){
    if(!Number.isFinite(s.time)||s.time<=time||s.descent?.gravityModel!==2)throw Error('Inconsistent mission clock')
    time=s.time
  }
  for(const [name,s] of Object.entries<State>(chapters))if(s.phase!==name)throw Error('Unexpected chapter')
  for(const s of [...Object.values<State>(chapters),...Object.values<State>(field),...clock]){
    const id=s.descent.scour
    if(typeof id==='number'){
      if(!Number.isInteger(id)||!Array.isArray(beds?.[id]?.pulses))throw Error('Missing landing record')
      s.descent.scour=beds[id]
    }
    const w=s.astronaut.wire
    if(w&&typeof w.line==='number'){
      const line=lines?.[w.line]
      if(!Number.isInteger(w.line)||!Array.isArray(line?.p)||line.p.length!==line.previous?.length||
        line.p.length!==3*(line.lengths?.length+1))throw Error('Missing cable')
      w.line=line
    }
    s.astronaut.prints=s.astronaut.prints.map((i:number)=>{
      if(!Number.isInteger(i)||!prints[i])throw Error('Missing impression')
      return prints[i]
    })
  }
  return {chapters,field,clock,...computers?{computers}:{}}
}

export function installRehearsal(data:Rehearsal){
  if(!hasTerrain())throw Error('Missing lunar terrain')
  revision=terrainRevision
  ready=data
}

export async function loadRehearsal(path:string){
  const file=await fetch(path)
  if(!file.ok||!file.body)throw Error('Could not load rehearsal')
  const raw=file.body.pipeThrough(new DecompressionStream('gzip'))
  return unpackRehearsal(await new Response(raw).text())
}
