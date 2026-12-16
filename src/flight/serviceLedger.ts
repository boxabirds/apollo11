import {GET,LB} from './transfer.ts'
import {G0} from './math.ts'
import {approachFuel,jetIsp} from './docking.ts'

// Report A-I. Estimated non-main-engine gross mass losses in pounds,
// bounded by event times. While Eagle flies separately only Columbia
// carries this budget. The RCS fraction closes the *whole* mission's
// measured SM jet consumption (report §8.11.2), not individual quads.
// Explicit translation and docking debits are charged separately.
const separationLb=-37100.5*Math.expm1(-2.2*.3048/(G0*jetIsp))
const homewardLb=6.265/LB
const intervals=[
  [GET.clearance+2.9,GET.outboundFix,99.36],
  [GET.outboundFix+3.1,GET.loi,96204.2-96061.6],
  [GET.loi+357.53,GET.loi2,72037.6-72019.9],
  [GET.loi2+16.88,GET.undock-3,70905.9-70760.3],
  [GET.undock-3,GET.dock,70760.3-33683.5-36847.4],
  [GET.dock,GET.discard,42585.4-42563],
  [GET.finalSep+7.2,GET.tei,37100.5-36965.7-separationLb],
  [GET.tei+151.4,GET.sm,26792.7-26656.5-homewardLb],
]
const resolved=47.59+approachFuel/LB+separationLb+homewardLb
export const rcsShare=(560-resolved)/intervals.reduce((sum,q)=>sum+q[2],0)
export function serviceLoss(start:number,end:number){
  if(end<=GET.clearance||start>=GET.sm)return 0
  let total=0
  for(const [a,b,lb] of intervals){
    if(end<=a)break
    if(start<b)total+=lb*(Math.min(end,b)-Math.max(start,a))/(b-a)
  }
  return total*LB
}
