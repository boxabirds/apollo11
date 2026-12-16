import flags from './flags.json' with {type:'json'}

const lookup=new Map(flags.map(item=>[item.code,item]))
const letter=(c:string)=>c===' '?-1:c.charCodeAt(0)-65+16

export function missionMarkings(code:string) {
  const {alpha3,name}=lookup.get(code)??lookup.get('us')!
  const stencil=name.normalize('NFKD').toUpperCase().replace(/[\u0300-\u036f]/g,'').replace(/[^A-Z ]/g,'').trim()
  const title=code==='us'?'UNITED STATES':stencil.length<=16&&stencil.length>2?stencil:alpha3
  const data=new Float32Array(20).fill(-1)
  data.set([...alpha3].map(letter))
  data[3]=title.length
  data.set([...title].map(letter),4)
  return data
}
