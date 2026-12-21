import {LunarFlag,type FlagSweep} from './flag.ts'

// Only free nylon evolves here. The pole, grip, hinge and its two
// supports come from the same frame as both astronauts' suits.
const flag=new LunarFlag()
self.onmessage=({data}:MessageEvent<FlagSweep>)=>{
  const result=flag.sweep(data)
  self.postMessage(result)
}
self.postMessage('ready')
