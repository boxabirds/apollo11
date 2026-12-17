import type {Line} from '../flight/state.ts'
import radio from '../data/radio.json'
import table from '../data/variants.json'
import {pickTrack} from './score.ts'

/* Calls said in more than one way (src/data/variants.json). The first variant is the
 * script line in radio.json and plays the line's own recording; variant n (from 0)
 * plays line-(n+1).mp3 beside it, in the same voice folder.
 *
 * The hand-over ("manual"). Variant 1 is the game's original line. Its exact words were not
 * found in the Flight Journal pages searched on 17 December 2026 (Apollo 10 to 13, 15 to 17).
 * The other four are wordings from the record, there mostly handing the computer to the
 * ground for an uplink, or the stick to a pilot:
 * - "You have it." Young, Apollo 10, 097:15:57 and 098:59:59
 *   https://www.apollojournals.org/afj/ap10fj/as10-day5-pt17.html, as10-day5-pt18.html
 * - "You've got it." Aldrin, Apollo 11, 028:36:38 (Houston takes the antenna switching)
 *   https://www.apollojournals.org/afj/ap11fj/05day2-mcc.html; Stafford, Apollo 10,
 *   025:37:13 ("Going CMC Accept and P00, and you've got it.") and 135:57:22
 * - "You've got the stick." Hartsfield to Mattingly, Apollo 16, 195:03:32
 *   https://www.apollojournals.org/afj/ap16fj/25_Day9_Pt2.html
 * - "It's yours." Duke to the crew of Apollo 10, 103:03:18 ("We're through with the
 *   computer. It's yours.") https://www.apollojournals.org/afj/ap10fj/as10-day5-pt20.html;
 *   Lind, Apollo 12, 015:57:42 https://www.apollojournals.org/afj/ap12fj/05ptc_back_over_to_lm.html */
const variants=table as Partial<Record<Line,string[]>>

export function variantsOf(line:Line):readonly string[]{
  return variants[line]??(Object.hasOwn(radio,line)?[radio[line as keyof typeof radio][1]]:[])
}
/** The recording of variant n beside the first one's file. */
export const variantFile=(file:string,n=0)=>n?file.replace(/\.mp3$/,'-'+(n+1)+'.mp3'):file
/** A uniform choice of variant, never the previous one where there are several (as pickTrack). */
export function pickVariant(count:number,previous:number|undefined,rng=Math.random){
  const ids=Array.from({length:count},(_,i)=>String(i))
  return Number(pickTrack(ids,previous===undefined?undefined:String(previous),rng)??0)
}
/** The last variant of each call. Not saved and not part of the mission: a seek or a
 * reload may say a call in other words (the scrubber need not repeat effects). */
export class Variety{
  private last=new Map<Line,number>()
  constructor(private rng=Math.random){}
  next(line:Line){
    const count=variants[line]?.length??1
    if(count<2)return 0
    const n=pickVariant(count,this.last.get(line),this.rng)
    this.last.set(line,n)
    return n
  }
}
