// Eagle local frame. X points out from the ladder, Z to the north
// leg. In the bench frame, u is along the table and v is into the bay.
export const tableYaw=-3*Math.PI/4
export function stationSite(u=0,v=0){
  const r=4.12-v
  return {x:Math.SQRT1_2*(r-u),z:Math.SQRT1_2*(r+u)}
}
// The folded table and bag frame project into the approach path. Both
// are out of the way by the time he works on the open sample boxes.
export const waitingAtBay=stationSite(.426,-1.13)
export const blanketStand=stationSite(.394,-.991)
export const cdrStation=stationSite(.428,-.684)
export const lmpStation=stationSite(-.489,-.688)
export const bulkStation=stationSite(-.642,-.891)
export const boxStation=stationSite(-.267,-.796)
export const buddyReturn={x:5.18,z:1.12}
export const boardSite={x:5.4,z:0}
export const windSite={x:2.101,z:8.368}


// Allow time to unfold the bench and release the collector restraints.
export const stationDelay=10
// ALSJ. Deployment reported at 110:03:20. At 110:03:36 the pilot
// described sighting the staff by its shadow.
export const collectorPlanted=30.452,collectorReleased=30.843
