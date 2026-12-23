import type {State} from '../flight/state.ts'
import {visorNote} from '../world/visor.ts'

// Scenes whose time is not in the record say so on the picture, in Present too.
/** `visit`: the camera is with Armstrong in Eagle after the walk (restShot.ts). */
export function estimateNote(s:State,visit=false){
  if(visit)return 'Neil Armstrong in Eagle after the moonwalk. They took their helmets off to eat, before 113:18. The time here is an estimate.'
  const visor=s.phase==='eva'?visorNote(s):undefined
  return visor?`He ${visor} his gold visor. The time is an estimate.`:''
}
