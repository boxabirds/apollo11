import type {Line} from './state.ts'

const FOOT=.3048
// Aldrin's "40 feet, down 2 1/2. Picking up some dust." (Lunar Surface Journal
// 102:45:17). It plays once as the lander passes that height.
const heights:[Line,number][]=[['dust',40*FOOT]]
export function altitudeTapes(h:number,call:(line:Line,tag:string)=>void){
  for(const [line,at] of heights)if(h<at)call(line,line+':tape')
}
// Armstrong's "Apollo 11 at 1,500 feet" (Flight Journal 195:17:24). It is said at the height, not at the
// time, because the game's descent under the parachutes takes the capsule there at its own pace.
const chuteHeights:[Line,number][]=[['feet1500',1500*FOOT]]
export function chuteTapes(alt:number,call:(line:Line,tag:string)=>void){
  for(const [line,at] of chuteHeights)if(alt<at)call(line,line+':tape')
}
