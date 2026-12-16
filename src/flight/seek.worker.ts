import {FlightArchive,type SeekRequest,type SeekUpdate} from './seek.ts'
import {setTerrain} from './terrain.ts'
import type {State} from './state.ts'

let archive=new FlightArchive()
let ticket=0

self.onmessage=({data}:MessageEvent<SeekRequest|{terrain:ArrayBuffer,clock?:State[]}|null>)=>{
  const turn=++ticket
  if(!data)return
  if('terrain' in data){setTerrain(data.terrain);archive=new FlightArchive(data.clock);return}
  const {id,time,level,flag}=data
  const task=archive.seek(time,level,flag)
  const emit=(update:SeekUpdate)=>self.postMessage(update)
  function advance(){
    if(turn!==ticket)return
    try{
      const next=task.next()
      if(next.done)emit({id,progress:1,state:next.value})
      else{
        emit({id,progress:next.value})
        setTimeout(advance,0)
      }
    }catch(e){
      emit({id,progress:0,error:String(e)})
    }
  }
  advance()
}
