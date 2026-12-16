// Survey coordinates are pixel centres. The strips wrap across the
// meridians, including the 0° seam. Every page has its real neighbours
// in the border so bilinear filtering and reduced resolution are seamless.
const border=16
export const highWidth=7680+2*border
export const highHeight=6*800+2*928
export type Field={name:string,w:number,h:number,step:number,offset:number,pages:number,top:number}
export const globalField={name:'lola',w:5760,h:2880,step:4,offset:0,pages:1,top:0}
export const orbitField={name:'equator',w:46080,h:768,step:1,offset:0,pages:6,top:0}
export const landingField={name:'tranquility-approach',w:10240,h:896,step:.25,offset:1926,pages:2,top:4800}
const half=(()=>{
  const table=new Uint16Array(131072)
  const floats=new Float32Array(1)
  const bits=new Uint32Array(floats.buffer)
  for(let j=0;j<table.length;j++){
    floats[0]=(j-65536)*.25
    const n=bits[0]
    table[j]=n?((n>>>16)&0x8000)|(((n&0x7fffffff)-0x38000000+0x1000)>>>13):0
  }
  return table
})()

export function decodeMap(stream:Uint8Array,field:Field,target:Uint16Array,small:boolean){
  const {w,h,pages,top,step,offset}=field
  const scale=small?2:1
  const pad=pages===1?0:border/scale
  const stride=(pages===1?w:highWidth)/scale
  const span=w/(scale*pages)
  const block=h/scale+pad*2
  let pos=0
  const above=new Int32Array(w)
  const accum=new Int32Array(w/scale)
  const row=new Uint16Array(w/scale)
  for(let v=0;v<h;v++){
    let left=0,diagonal=0
    for(let i=0;i<w;i++){
      const pred=left+((3*(above[i]-diagonal))>>2)
      let u=stream[pos++]
      if(u>=128){
        const second=stream[pos++]
        u=(u&127)|((second&127)<<7)
        if(second>=128)u|=stream[pos++]<<14
      }
      diagonal=above[i]
      left=above[i]=pred+((u>>>1)^-(u&1))
      if(small)accum[i>>1]+=left
      else row[i]=half[65536+4*(step*left+offset)]
    }
    if(small){
      if(!(v&1))continue
      for(let i=0;i<row.length;i++){
        row[i]=half[65536+4*offset+Math.round(step*accum[i])]
        accum[i]=0
      }
    }
    for(let k=0;k<pages;k++){
      const y=(v-(v%scale)+top)/scale+block*k+pad
      const start=y*stride
      const col=k*span
      target.set(row.subarray(col,col+span),start+pad)
      for(let i=0;i<pad;i++){
        target[start+i]=row[(col+i-pad+row.length)%row.length]
        target[start+pad+span+i]=row[(col+span+i)%row.length]
      }
    }
  }
  if(pos!==stream.length)throw Error('Invalid elevations in '+field.name)
  for(let k=0;k<pages;k++){
    const start=(top/scale+block*k)*stride
    const end=start+block*stride
    for(let j=0;j<pad;j++){
      target.copyWithin(start+j*stride,start+pad*stride,start+(pad+1)*stride)
      target.copyWithin(end-(j+1)*stride,end-(pad+1)*stride,end-pad*stride)
    }
  }
}
