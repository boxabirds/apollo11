import {Matrix4,Vector3,WebGPUCoordinateSystem} from 'three'

// All three rectangles see the same sunbeams. The upper square follows
// the boots. The two half-height strips cover the work area and the site.
// At low Sun a strip projects onto a much longer stretch of level ground.
export const widths=[10,40,176]
export const sunNear=.05
export function moonShadows(at:Vector3,sun:Vector3,depth:number,dim:number){
  const from=at.clone().addScaledVector(sun,depth*.5)
  const view=new Matrix4().lookAt(from,at,new Vector3(0,1,0)).setPosition(from).invert()
  let nearer:Matrix4|undefined
  let y=0,baseX=0,baseY=0
  return widths.map((width,i)=>{
    const height=i?dim/2:dim,pitch=width/dim
    const w=width/2,h=height*pitch/2
    // Quantise the projected world origin, independently on each grid.
    const snap=(q:number)=>Math.round(q/pitch)*pitch
    const u=snap(view.elements[12]),v=snap(view.elements[13])
    if(i===0){baseX=u;baseY=v}
    const vp=new Matrix4().makeOrthographic(-w,w,h,-h,sunNear,depth,WebGPUCoordinateSystem).multiply(view)
    vp.elements[12]=u/w
    vp.elements[13]=v/h
    const transform=[widths[0]/(2*w),widths[0]/(2*h),(u-baseX)/w,(v-baseY)/h]
    // fieldShadow uses only the nearer grid up to .78 on both axes.
    // Preserve seven outer texels for the 5.3-texel solar disk, bilinear
    // footprint and rasterisation. The inset uses the snapped grid above.
    const pad=nearer?14*pitch/widths[i-1]:0
    const covered=nearer?{matrix:nearer,x:.78-pad,y:.78-pad*(i===1?1:2),pitch}:undefined
    nearer=vp
    const tile={vp,transform,y,height,pitch,covered}
    y+=height
    return tile
  })
}
