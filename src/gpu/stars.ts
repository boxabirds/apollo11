import planets from '../data/planets.json' with {type:'json'}

// The bright stars (Yale Bright Star Catalogue to V 6.0) and the five
// naked-eye planets, for sky.wgsl. Both are in the flight's inertial frame,
// the mean equator of launch day: scripts/stars.mjs. A pixel finds its
// stars through a grid on the faces of a cube around the eye.

/** Grid cells along each cube face edge. A cell is 1.6° to 2.8° wide. */
export const cells=32
/** A star is listed in every cell within this angle, so that its image,
 * however wide the view, never needs a neighbouring cell. */
export const reach=.6*Math.PI/180
/** Planet places are tabulated every six hours from 1969-07-16 12:00 UT,
 * which is 5,520 s before launch. */
export const planetStep=21600,planetStart=-5520
// B−V of the planets: Pace (1971), JPL; table in Wikipedia "Color index".
const planetColour:Record<string,number>={Mercury:.97,Venus:.81,Mars:1.43,Jupiter:.87,Saturn:1.09}
const header=4,recordWords=5

/** Face and cell of a direction, as in sky.wgsl. */
export function cellOf(x:number,y:number,z:number){
  const ax=Math.abs(x),ay=Math.abs(y),az=Math.abs(z)
  let face:number,u:number,v:number
  if(ax>=ay&&ax>=az){face=x>0?0:1;u=y/ax;v=z/ax}
  else if(ay>=az){face=y>0?2:3;u=x/ay;v=z/ay}
  else{face=z>0?4:5;u=x/az;v=y/az}
  const i=Math.min(cells-1,Math.floor((u*.5+.5)*cells)),j=Math.min(cells-1,Math.floor((v*.5+.5)*cells))
  return (face*cells+j)*cells+i
}

/** Linear sRGB of a star of colour index B−V, at unit luminance. The
 * temperature is Ballesteros's (2012) fit, the chromaticity the Planckian
 * locus fit of Kim et al. (2002). */
export function starColour(bv:number){
  const T=Math.min(25000,Math.max(1667,4600*(1/(.92*bv+1.7)+1/(.92*bv+.62))))
  const k=1e3/T
  const x=T<4000?-.2661239*k**3-.234358*k*k+.8776956*k+.17991:-3.0258469*k**3+2.1070379*k*k+.2226347*k+.24039
  const y=T<2222?-1.1063814*x**3-1.3481102*x*x+2.18555832*x-.20219683
    :T<4000?-.9549476*x**3-1.37418593*x*x+2.09137015*x-.16748867
    :3.081758*x**3-5.8733867*x*x+3.75112997*x-.37001483
  const X=x/y,Z=(1-x-y)/y
  const rgb=[3.2406*X-1.5372-.4986*Z,-.9689*X+1.8758+.0415*Z,.0557*X-.204+1.057*Z].map(c=>Math.max(0,c))
  const luminance=.2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2]
  return rgb.map(c=>c/luminance)
}
function pack(rgb:number[]){
  const top=Math.max(...rgb)
  return rgb.reduce((word,c,i)=>word|Math.round(255*c/top)<<(8*i),0)>>>0
}

/** The storage buffer for sky.wgsl: a header, the cell offsets, the planet
 * table and the star records. Each record holds the direction in the
 * shader's sky frame (x, pole, y), the magnitude and the colour. */
export function starBuffer(catalogue:Int16Array){
  const count=catalogue.length/5,names=Object.keys(planets) as (keyof typeof planets)[]
  const samples=planets.Venus.length,lists:number[][]=Array.from({length:6*cells*cells},()=>[])
  const unit:number[][]=[]
  for(let i=0;i<count;i++){
    const e=[0,1,2].map(j=>catalogue[i*5+j]/32767),n=Math.hypot(...e)
    const d=[e[0]/n,e[2]/n,e[1]/n]
    unit.push(d)
    // The cells under a ring at the reach, and the star's own.
    const side=Math.abs(d[1])<.9?[0,1,0]:[1,0,0]
    const a=[d[1]*side[2]-d[2]*side[1],d[2]*side[0]-d[0]*side[2],d[0]*side[1]-d[1]*side[0]],an=Math.hypot(...a)
    const b=[d[1]*a[2]-d[2]*a[1],d[2]*a[0]-d[0]*a[2],d[0]*a[1]-d[1]*a[0]].map(c=>c/an)
    const seen=new Set([cellOf(d[0],d[1],d[2])])
    for(let k=0;k<24;k++){
      const c=Math.cos(k*Math.PI/12)*Math.sin(reach),s=Math.sin(k*Math.PI/12)*Math.sin(reach),r=Math.cos(reach)
      seen.add(cellOf(...[0,1,2].map(j=>d[j]*r+a[j]/an*c+b[j]*s) as [number,number,number]))
    }
    for(const cell of seen)lists[cell].push(i)
  }
  const entries=lists.reduce((sum,l)=>sum+l.length,0)
  const planetWords=names.length*samples*4
  const offsets=header,table=offsets+lists.length+1,records=table+names.length*samples*4+names.length
  const words=new Uint32Array(records+entries*recordWords),floats=new Float32Array(words.buffer)
  words.set([cells,samples,table,records])
  let next=0
  lists.forEach((list,cell)=>{
    words[offsets+cell]=next
    for(const i of list){
      const at=records+next*recordWords
      floats.set(unit[i],at)
      floats[at+3]=catalogue[i*5+3]/1000
      words[at+4]=pack(starColour(catalogue[i*5+4]/1000))
      next++
    }
  })
  words[offsets+lists.length]=next
  names.forEach((name,p)=>{
    planets[name].forEach(([x,y,z,mag],k)=>floats.set([x,z,y,mag],table+(p*samples+k)*4))
    words[table+planetWords+p]=pack(starColour(planetColour[name]))
  })
  return words
}
