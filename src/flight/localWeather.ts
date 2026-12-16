import {launchWind} from './launchWind.ts'
import {lee,windSpeed} from './sea.ts'

// Local ensembles at the Cape and the recovery point. AS-506 table A-1
// gives the first two launch bases. Top heights, cloud water and the
// cirrostratus base are estimated. Extinction uses the large-droplet
// limit. For ice, use an equivalent liquid radius and optical depth.
export const cloudBanks=[
  {kind:'cumulus',base:2400*.3048,thickness:1270,domain:17380,grams:.208,microns:12,sky:.1},
  {kind:'altocumulus',base:15000*.3048,thickness:1070,domain:22730,grams:.128,microns:12,sky:.2},
  {kind:'cirrostratus',base:8840,thickness:2820,domain:82500,grams:.0112,microns:35,sky:.9},
  {kind:'marine',base:1500*.3048,thickness:1050,domain:14600,grams:.208,microns:12,sky:.6}
] as const
export function extinction(grams:number,microns:number){
  const water=grams*.001,radius=microns*1e-6
  return 1.5*water/(1000*radius)
}
// Five height stations per bank. The marine field rides in the globe's moving
// air instead (recoveryAir.ts), so its entries here are not read.
export function windProfile(k:number){
  const bank=cloudBanks[k]
  return Array.from({length:5},(_,j)=>{
    if(bank.kind==='marine')return [lee.x*windSpeed,lee.z*windSpeed] as const
    const {north,east}=launchWind(bank.base+bank.thickness*j*.25)
    return [north,east] as const
  })
}
