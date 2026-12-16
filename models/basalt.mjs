// Apollo 11, 10072,0. JSC 12522 pp. 348–350, PET photograph S69-47387
// and S76-22599 of chip 80. The unsectioned rock was 100 x 80 x 40 mm.
// Reconstruct the angular flanks and cut real vesicles at the exposed
// surfaces. Small mineral grains and sub-millimetre vugs are shaded live.
const point=p=>'('+p.map(v=>+v.toFixed(5)).join(',')+')'
function fragment(){
  let seed=10072
  const r=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
  const outline=[[-38,-15],[-30,-29],[-21,-47],[-12,-50],[19,-45],[36,-28],[34,-19],[40,8],[33,25],[10,45],[2,50],[-31,38],[-30,23],[-40,18]]
  // Cross-sections in mm, including an oblique, nearly planar broken end.
  const rows=[[-20,.31,.39,10,-14],[-15,.65,.73,10,-9],[-7,.82,.95,4,-1],
    [3,1,1,0,0],[12,.835,.81,-5,7],[18,.492,.49,-16,9],[20,.22,.25,-20,14]]
    .map(([h,u,v,dx,dz],j)=>[h,outline.map(([x,z])=>{
      const a=j===3?0:(r()-.5)*3.24*u
      const b=j===3?0:(r()-.5)*4.1*v
      return [Math.max(-40,Math.min(40,x*u+dx+a)),Math.max(-50,Math.min(50,z*v+dz+b))]
    })])
  const cuts=[]
  const pores=[]
  function cavity(x,y,z,rad){
    for(const [a,b,c,t] of pores){
      if(Math.hypot(x-a,y-b,z-c)<1.115*(rad+t))return
    }
    pores.push([x,y,z,rad])
    const scale=point([rad,rad*(.75+.33*r()),rad*(.75+.31*r())])
    cuts.push('icosphere(1,subdiv='+(rad>2.97?2:1)+') | scale'+scale+
      ' | rot'+point([r()*68,r()*87,156*r()])+' | move'+point([x,-z,y]))
  }
  // The largest open bubbles occur on one sloping face. Vary the depth
  // to get a mix of overhanging lips and shallow circular depressions.
  for(const [x,y,z,a] of [[-11,19,7,4.8],[-23,15,22,3.8],[-3,19,9,2.1],[3,17,23,3.4],
    [-18,15,-18,4.43],[13,13,-27,3.82],[-9,16,36,3.41],[-37,3,9,4.36],[31,4,21,4.21]])cavity(x,y,z,a)
  for(let i=0;i<801;i++){
    const j=Math.floor(r()*(rows.length-1)),u=r(),n=outline.length,k=Math.floor(r()*n)
    const v=r(),[y0,f]=rows[j],[y1,g]=rows[j+1]
    function coord(axis){
      const a=f[k][axis]*(1-v)+f[(k+1)%n][axis]*v
      const b=g[k][axis]*(1-v)+g[(k+1)%n][axis]*v
      return a*(1-u)+b*u
    }
    const radius=.72+3.12*r()**2.6
    const h=y0*(1-u)+y1*u
    const offset=1+(r()-.44)*radius*.039
    cavity(coord(0)*offset,h*offset,coord(1)*offset,radius)
  }
  const loft=rows.map(([h,row])=>'('+h+',['+row.map(([x,z])=>point([x,-z])).join(',')+'])')
  return 'loft(['+loft.join(',')+'],exact=true) | cut(['+cuts.join(',')+'])'
}
export function sample10072(d){
  // Keep the cuts at millimetre scale during triangulation. Scaling the
  // finished solid before tessellation drops seven sliver faces along
  // pore margins. Sculta converts the GLB positions to metres at export.
  d.units('mm')
  d.add('ilmenite',fragment())
}
