// Float geometry video. Each sample is an XYZ *displacement* in metres
// relative to the same cloth at release. Full resolution on all three
// axes, no colour transform, and no duplicated border or normal stream.
// The encoder is in scripts/flag-motion.mjs.
export function cosineBasis(n:number,inverse:boolean){
  const b=new Float32Array(n*n)
  for(let k=0;k<n;k++)for(let x=0;x<n;x++)
    b[inverse?x*n+k:k*n+x]=Math.sqrt((k?2:1)/n)*Math.cos(Math.PI*(x+.5)*k/n)
  return b
}

// Separable orthonormal 2D DCT-II (transpose for IDCT), XYZ interleaved.
// Rows of the source transform into columns, so the second pass is identical.
export class CosineFrame{
  private basisX:Float32Array
  private basisY:Float32Array
  private temp:Float32Array
  constructor(readonly w:number,readonly h:number,inverse:boolean){
    this.basisX=cosineBasis(w,inverse)
    this.basisY=cosineBasis(h,inverse)
    this.temp=new Float32Array(w*h*3)
  }
  private pass(src:Float32Array,dest:Float32Array,m:Float32Array,w:number,h:number){
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      let x=0,y=0,z=0,k=j*w*3
      for(let n=i*w,end=n+w;n<end;n++,k+=3){
        const a=m[n]
        x+=src[k]*a;y+=src[k+1]*a;z+=src[k+2]*a
      }
      const p=(i*h+j)*3
      dest[p]=x;dest[p+1]=y;dest[p+2]=z
    }
  }
  transform(src:Float32Array,dest:Float32Array){
    this.pass(src,this.temp,this.basisX,this.w,this.h)
    this.pass(this.temp,dest,this.basisY,this.h,this.w)
  }
}
export class GeometryVideo{
  readonly rate:number
  readonly count:number
  private step:number
  private interval:number
  private data:Uint8Array
  private index:Uint32Array
  private pointer=0
  private dct:CosineFrame
  private coef:Float32Array
  private decoded=-1
  private a:Float32Array
  private b:Float32Array
  private get(){
    let n=0,k=0
    for(;;){
      if(this.pointer>=this.data.length||k>28)throw Error('Invalid geometry video')
      const c=this.data[this.pointer++]
      n|=(c&127)<<k
      if(c<128)return n
      k+=7
    }
  }
  constructor(data:ArrayBuffer,readonly w:number,readonly h:number){
    const header=new DataView(data)
    if(header.getUint32(0)!==0x47563131||header.getUint16(4)!==w||header.getUint16(6)!==h)
      throw Error('Unexpected geometry video dimensions')
    this.data=new Uint8Array(data)
    this.count=header.getUint16(8)
    this.rate=header.getUint16(10)
    this.interval=header.getUint16(12)
    this.step=header.getFloat32(16)
    this.index=new Uint32Array(this.count)
    for(let f=0;f<this.count;f++)this.index[f]=header.getUint32(20+4*f)
    this.dct=new CosineFrame(w,h,true)
    this.coef=new Float32Array(w*h*3)
    this.a=new Float32Array(this.coef.length)
    this.b=new Float32Array(this.coef.length)
  }
  private decode(f:number,output?:Float32Array){
    if(f%this.interval===0)this.coef.fill(0)
    this.pointer=this.index[f]
    const end=this.index[f+1]??this.data.length
    let i=-1
    while(this.pointer<end){
      i+=this.get()+1
      const diff=this.get()
      this.coef[i]+=((diff>>>1)^-(diff&1))*this.step
    }
    if(output)this.dct.transform(this.coef,output)
    this.decoded=f
  }
  sample(time:number,dst:Float32Array,reference:Float32Array,boundary?:(t:number,p:Float32Array)=>void){
    const t=Math.min(this.count-1,Math.max(0,time*this.rate))
    const f=Math.min(this.count-2,Math.floor(t))
    if(this.decoded!==f+1){
      if(this.decoded===f){
        const last=this.a
        this.a=this.b;this.b=last
      }else{
        // Accumulate sparse frequency deltas only, then invert the two
        // bracketing frames. No need to simulate a skipped interval.
        const first=f-f%this.interval
        for(let n=first;n<f;n++)this.decode(n)
        this.decode(f,this.a)
      }
      this.decode(f+1,this.b)
    }
    const q=t-f
    for(let i=0;i<dst.length;i++)
      dst[i]=reference[i]+this.a[i]+q*(this.b[i]-this.a[i])
    // The top sleeve and hoist are constrained by the rod and staff.
    // Restore the shared boundary exactly after quantisation.
    if(boundary){boundary(t/this.rate,dst);return}
    dst.set(reference.subarray(0,3*this.w))
    for(let j=1;j<this.h;j++){
      const k=3*this.w*j
      dst[k]=reference[k];dst[k+1]=reference[k+1];dst[k+2]=reference[k+2]
    }
  }
}
