import {fieldPath} from './tableRoute.ts'
import {mark,surfaceRoute,walkFraction,type Mark} from './surfaceRoute.ts'
import {atCable,tvSpot} from './tvDeploy.ts'
import {setupCrew,releaseStance} from './operations.ts'
import {atTable,levelTable,atRack,bagOut,backAtTable,finalAim,homeBy,stowTV} from './windTimes.ts'
import {stationSite,tableYaw,windSite} from './mesa.ts'
import type {State} from './state.ts'

type Crew=State['astronaut']
// Table loops on the pilot's side, weigh bag at the other end. Both
// moves are his. The two routes round the front rail are estimates.
const support={...stationSite(-.518,-.813),heading:tableYaw}
const rack={...stationSite(.394,-.846),heading:tableYaw}
export function windPilot(a:Crew):Mark{
  const t=a.windAt!
  if(t>=backAtTable)return setupCrew(true,a.workAt)
  return surfaceRoute([[0,atCable],[atTable,support],[levelTable,support],
    [atRack,rack],[bagOut,rack],[backAtTable,support]],t)
}

// Pustynski's plot, approx. 7.3 m west and 5.6 m north of the collector,
// rotated to Eagle's axes. Both exposures are from the same spot.
// https://apollojournals.org/alsj/a11/a11map5872-75and76-80.jpg
const point=mark(7.92,15.41,Math.atan2(windSite.x-7.92,windSite.z-15.41))
// Bend away from the flag and the pilot’s return to the sampler.
// The record fixes the stops. This clear path between them is inferred.
const toLadder=fieldPath(point,{x:7.82,z:6.31},{x:9.13,z:.28},releaseStance)
const startBack=stowTV+2.3,atLadder=homeBy-1.64
export function windCommander(a:Crew):Mark{
  const t=a.windAt!
  if(t<finalAim+4.4)return tvSpot(a.tvAt)
  const aside=tvSpot(84.4)
  const h=Math.atan2(point.x-aside.x,point.z-aside.z)
  if(t>=startBack){
    // Accelerate and decelerate over a fifth of the walk. Arc length
    // keeps the outside of the turn within the walking pace.
    const spot=toLadder.along(walkFraction(startBack,atLadder,t))
    return t<=atLadder?spot:surfaceRoute([[atLadder,spot],[homeBy,releaseStance]],t)
  }
  return surfaceRoute([[finalAim+4.4,aside],[finalAim+5.02,{...aside,heading:h}],
    [finalAim+15.27,{...point,heading:h}],[finalAim+16.31,point],[stowTV,point],
    [startBack,toLadder.along(0)]],t)
}
