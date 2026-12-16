import type {Line} from './state.ts'

const FOOT=.3048
// Aldrin's "40 feet, down 2 1/2. Picking up some dust." (Lunar Surface Journal
// 102:45:17). It plays once as the lander passes that height.
const heights:[Line,number][]=[['dust',40*FOOT]]
export function altitudeTapes(h:number,call:(line:Line,tag:string)=>void){
  for(const [line,at] of heights)if(h<at)call(line,line+':tape')
}
