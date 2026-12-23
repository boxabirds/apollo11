import type {State} from '../flight/state.ts'
import {visorNote} from '../world/visor.ts'

// Scenes whose time is not in the record say so on the picture, in Present too.
export function estimateNote(s:State){
  const visor=s.phase==='eva'?visorNote(s):undefined
  return visor?`He ${visor} his gold visor. The time is an estimate.`:''
}
