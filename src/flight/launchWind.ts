import {DEG,interpolate,smooth} from './math.ts'

// AS-506 appendix A. Approximate readings of pitch and yaw from figs.
// A-3 and A-4, constrained by the surface observation and tables A-4/5.
// Height in km above sea level, speed in m/s. Positive pitch means a
// tailwind. Positive yaw is FROM the left, blowing to the right.
// The launch azimuth is clockwise from north. The ground turns separately.
export const launchAzimuth=72.058*DEG
const [east,north]=[Math.sin(launchAzimuth),Math.cos(launchAzimuth)]
const peak=(297+180)*DEG-launchAzimuth
const samples=[
  [0,north,-east],[.5,.3,-3.6],[1,1.1,-3.8],[1.5,2.1,-4.6],[2,2.4,-2.9],
  [2.5,2.5,-3.7],[3,2.7,-5],[3.5,4.1,-4.5],[4,3.7,-4],[4.75,5.4,-6.3],
  [5.5,6.9,-5.3],[6,6.9,-3.9],[6.5,5.6,-3.3],[7.25,1,-.6],[8.25,6.7,-.3],
  [8.75,4.7,-.5],[9,4.1,0],[9.3,3.2,1.1],[9.75,1.5,2.9],[10,2.4,5.4],
  [10.3,2.7,6.7],[10.75,4.1,3.8],[11,6.6,4.4],[11.18,7.6,5.5],
  [11.4,9.6*Math.cos(peak),9.6*Math.sin(peak)],[11.75,5.3,5.6],[12.05,5.6,7.1],
  [12.5,5.2,3.6],[13.25,5.7,3.7],[13.78,6.3,.7],[14.25,4.7,2.6],
  [14.78,-1.4,3.6],[15,.3,2.6],[15.5,-2.7,5.1],[16,-7.3,1.5],[16.3,-7,0],
  [17,-7.2,-5.2],[18,-10.4,-1.7],[18.5,-13.2,-2.7],[19,-11.3,-3.8],[20,-13.8,-2.2],
  [21,-17,-6.4],[22.25,-20.6,-6.6],[22.75,-19.8,-8.4],[23.5,-20.4,-7.5],[24.25,-17.6,-8.9],
  [24.75,-16.2,-7.5],[25,-16.9,-6.8],[26,-16.1,-4.8],[27,-19.1,-3.4],
  [28,-22.5,-4.1],[29,-25.8,-5.9],[30,-26.2,-9.5],[32,-23.7,-16.3],[33,-22.7,-16.2],
  [34,-23.2,-13.5],[35,-27.9,-10.5],[36,-29.9,-8.4],[38,-36.5,-3.4],[39,-39.3,-5.4],
  [40,-40.9,-7.8],[41,-40.1,-11.2],[42,-40.1,-12.1],[44,-39.7,-17.7],[45,-43,-20],
  [46,-45.6,-18.9],[47,-50.3,-19.2],[48,-52.7,-20.2],[49,-54.5,-22.6],[50,-54,-25],
  [51,-55.1,-23.5],[52,-57.3,-21],[53,-57.9,-18.8],[54,-56.1,-19.7],
  [55,-55.6,-20.9],[56,-55.6,-24]
]
const height=samples.map(p=>p[0]),pitch=samples.map(p=>p[1]),yaw=samples.map(p=>p[2])

/** Ground-relative local wind. Pass the flight heading clockwise from
 * true north in radians. Along is forward, cross is right, all in m/s. */
export function launchWind(heightM:number,headingRad=launchAzimuth){
  // The last Loki Dart measurement is at 56 km. Above the measurement
  // range fade the last wind into the still rotating atmosphere.
  if(heightM>=80000)return {east:0,north:0,along:0,cross:0}
  const h=heightM*.001,k=1-smooth(56,80,h)
  const u=k*interpolate(h,height,pitch),v=k*interpolate(h,height,yaw)
  const turn=headingRad-launchAzimuth,c=Math.cos(turn),s=Math.sin(turn)
  return {east:east*u+north*v,north:north*u-east*v,along:c*u+s*v,cross:c*v-s*u}
}
