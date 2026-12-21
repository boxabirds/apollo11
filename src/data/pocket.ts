// Half-widths of the free cavity, in metres. +X out of the left thigh,
// +Y up the seam, +Z forward. Estimated from S69-38889 and the known
// diameter of the contingency sampler ring. Shared with Sculta.
export const pocketDimensions={
  x:.059, z:.09, floor:-.120, mouth:.126, wall:.007, edge:.066,
  hingeX:-.063,hingeY:.133,cover:.137,apron:.089,
  pullX:.073,pullY:-.063,foldRadius:.0105
} as const

// Only the unloaded cloth above the gathered neck relaxes. The same
// displacement is applied to the moving fabric in surface.wgsl.
export function pocketX(x:number,y:number,slack:number){
  const t=Math.min(1,Math.max(0,(y-.052)/.074))
  return x-.32*slack*t*t*(3-2*t)*Math.max(0,x+.062)
}
