import type {Line} from '../flight/state.ts'
import lines from '../data/radio.json'

export const voices={auto:'Follow flag',us:'American',gb:'British',ca:'Canadian',de:'German',fr:'French',es:'Spanish',it:'Italian',nl:'Dutch',pt:'Portuguese'}
export type Voice=keyof typeof voices
export function accent(flag:string,preference:string='auto'):Exclude<Voice,'auto'>{
  const picked=preference==='auto'?flag:preference
  return Object.hasOwn(voices,picked)&&picked!=='auto'?picked as Exclude<Voice,'auto'>:'us'
}
/** Only the crew members change. Mission Control and the launch team
 * remain on their own English-language nets for all flag selections. */
export function clip(line:Line,flag:string,pref:string){
  const who=(lines as Record<string,string[]>)[line]?.[0]
  const voice=accent(flag,pref)
  return 'radio/'+(voice!=='us'&&(who==='LMP'||(who==='CMP'&&voice==='gb'))?voice+'/':'')+line+'.mp3'
}
