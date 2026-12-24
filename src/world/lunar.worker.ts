import {decodeMap,globalField,orbitField,landingField,highWidth,highHeight,type Field} from './moon-height.ts'
import {counted} from '../gpu/loading.ts'
const fetchCounted=async(url:string)=>counted(await fetch(url),received=>self.postMessage({received}))
async function unpack(root:string,field:Field,target:Uint16Array,small:boolean){
  const res=await fetchCounted(root+field.name+'.bin')
  if(!res.ok||!res.body)throw Error('Could not load lunar survey '+field.name)
  const bytes=await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  decodeMap(new Uint8Array(bytes),field,target,small)
}
self.onmessage=async({data})=>{
  const {root,small}=data
  try{
    const scale=small?2:1
    function send(name:string,w:number,h:number,buffer:Uint16Array<ArrayBuffer>|Uint8Array<ArrayBuffer>){
      self.postMessage({name,w:w/scale,h:h/scale,buffer},{transfer:[buffer.buffer]})
    }
    const global=new Uint16Array(globalField.w*globalField.h/scale**2)
    await unpack(root,globalField,global,small)
    send('relief',globalField.w,globalField.h,global)
    const high=new Uint16Array(highWidth*highHeight/scale**2)
    for(const field of [orbitField,landingField])await unpack(root,field,high,small)
    send('selenography',highWidth,highHeight,high)
    const response=await fetchCounted(root+'wac.bin')
    if(!response.ok||!response.body)throw Error('Could not load LROC reflectance')
    const content=new Response(response.body.pipeThrough(new DecompressionStream('gzip')))
    const w=6912,h=4672
    const bytes=new Uint8Array(await content.arrayBuffer())
    if(bytes.length!==w*h)throw Error('Incomplete LROC reflectance')
    for(let i=0;i<bytes.length;i+=w){
      for(let j=i+1;j<i+w;j++)bytes[j]+=bytes[j-1]
    }
    if(small){
      const half=new Uint8Array(w*h/4)
      let k=0
      for(let y=0;y<h;y+=2)for(let x=y*w;x<(y+1)*w;x+=2){
        half[k++]=(bytes[x]+bytes[x+1]+bytes[x+w]+bytes[x+w+1]+2)>>2
      }
      send('wac',w,h,half)
    }else send('wac',w,h,bytes)
  }catch(error){self.postMessage({error:String(error),unavailable:error instanceof TypeError||String(error).startsWith('Error: Could not load')})}
}
