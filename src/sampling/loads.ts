/** Initial conditions, in SI. The number of strokes and total mass
 * constrain the reconstruction. Their positions, local bite depths,
 * rock sequence and mass split by site are unknown. */
export const bite=[.57,.81,.503,.73,.549,.917,.703,.638,.701,.814,.696,.548,.703,.835,.642,.498,.535,.744,.789,.424,.594,.657]
export const hard=[.193,.265,.101,.187,.095,.324,.148,.112,.204,.234,.158,.091,.195,.25,.167,.108,.081,.169,.261,.062,.144,.192]
export const density=3100
export const chipRatio=.1
export const separateFraction=6*chipRatio**3
export const volume=(r:number)=>4*Math.PI*r**3/3
export const radius=(kg:number)=>Math.cbrt(.75*kg/(density*Math.PI))
// Each cut already exposes a hard fragment. Integrate
// the spherical cap below the bed, limiting the displaced soil to
// material within the bite. A protruding fragment adds its full mass
// to the ledger independently of the depth of the surrounding fines.
export const buried=(r:number,h:number)=>{
  const d=Math.min(r*.81,h)
  return Math.PI*d*d*(r-d/3)
}
