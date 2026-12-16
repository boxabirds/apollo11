import {aligning} from '../flight/fieldwork.ts'
import {between,isDock,type State} from '../flight/state.ts'

/** The computer steers every burn except the departure for the Moon, and
 * that one only until the player asks for it. It also rolls for entry. */
export const computerSteers=(s:State)=>s.phase==='tli'?!s.manualInjection:
  between(s.phase,'count','sivb')||['capture','depart','rise','entry'].includes(s.phase)
/** The keys for steering, wherever steering is the task. */
export function axes(s:State){
  const p=s.phase
  if(isDock(p)&&(s.docking.roll||s.docking.contactAge>=0))return []
  if(isDock(p))return [['a','Left'],['d','Right'],['w','Up'],['s','Down'],['q','Back'],['e','Forward']]
  if(p==='final')return [['a','Left'],['d','Right'],['q','Back'],['e','Fwd'],['s',s.descent.manual?'Cut':'Sink'],['w',s.descent.manual?'Thrust':'Lift']]
  if(aligning(s))return [['a','Turn −'],['d','Turn +'],['w','Tip −'],['s','Tip +']]
  if(p==='eva')return [['a','Turn left'],['d','Turn right'],['q','Step left'],['e','Step right'],['s','Back'],['w','Fwd'],['j','Jump']]
  if(p==='arm')return [['s','Back'],['w','Walk']]
  if(p==='approach')return [['a','Aim left 2°'],['d','Aim right 2°'],['q','Aim short ½°'],['e','Aim long ½°']]
  // The computer steers every other burn. Offer this only while it is a task.
  if(p==='tli'&&s.manualInjection)return [['a','Nose down'],['d','Nose up']]
  return []
}
