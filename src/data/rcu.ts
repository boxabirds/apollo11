// TN D-8093 fig. 40, CSD-A-789-1 fig. 2-43 and Apollo 11 flight photos.
// Crew chest frame. +Y goes towards the collar, +Z out of the chest,
// so the astronaut's left (fan and flags) is the positive-X end.
export const controller={
  width:.164,height:.149,depth:.061,
  y:.420,z:.252,
  dial:{x:-.020,z:.2425,r:.0306,start:-.406,end:1.058},
  switches:{x:.051,z:.256},
  selector:{x:-.056,z:.256},
  needle:.4975
} as const

// The face indicates the usable fraction, not a later J-mission
// bottle calibration. Physical stops hold the pointer on the scale.
export function needleAngle(fraction:number){
  const {start,end}=controller.dial
  return start+Math.min(1,Math.max(0,fraction))*(end-start)
}
