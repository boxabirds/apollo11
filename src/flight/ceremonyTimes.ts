import {flagSeconds} from './flagProgram.ts'

// Time within the two ceremonies. On new walks mobility.ts leaves room
// for the gait trial between the photographs and the President's call.
export const planted=flagSeconds
export const photoAt=[34.6,41.4] as const // AS11-40-5874, 5875
export const pictureEnd=42.5
export const calledAt=43.5 // 110:16:02
export const presidentAt=53 // 110:16:30
export const honorAt=65 // 110:17:44
export const thanksAt=80 // 110:18:21
export const ceremonyEnd=87 // 110:18:31
const met=(h:number,m:number,s:number)=>h*3600+m*60+s
/** Mission clock after the flag stands, for operations.ts. */
export const ceremonyClock=[[pictureEnd,met(110,12,0)],[calledAt,met(110,16,2)],[presidentAt,met(110,16,30)],
  [honorAt,met(110,17,44)],[thanksAt,met(110,18,21)],[ceremonyEnd,met(110,18,31)]] as const
