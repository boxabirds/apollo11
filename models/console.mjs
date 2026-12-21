// The main display console of CSM 107 (panels 1, 2 and 3). The table holds pixel
// positions read from the handbook drawing. Everything here is in mm on the face,
// x to the right and y up from the middle of the console.
import layout from './console-layout.json' with {type:'json'}
export const {scale}=layout
const [cx,cy]=layout.centre
export const place=(panel,x,y)=>[(x+(panel===3?layout.sheet2:0)-cx)*scale,(cy-y)*scale]
export const outlines=layout.outline.map((ring,i)=>ring.map(([x,y])=>place(i+1,x,y)))
// State as drawn: u up, c centre, d down, g guard cover closed, s striped cover, L large lever.
export const switches=layout.rows.flatMap(({panel,y,top,bottom,keys})=>keys.map(([x,above,below,state,topic,id])=>{
  const [X,Y]=place(panel,x,y)
  return {x:X,y:Y,top:place(panel,x,top)[1],bottom:place(panel,x,bottom)[1],above,below,state,topic,id,panel}
}))
export const knobs=layout.knobs.map(([panel,x,y,r,angle,topic,title,marks])=>{
  const [X,Y]=place(panel,x,y)
  return {x:X,y:Y,r:r*scale,angle,topic,title,marks}
})
export const dials=layout.dials.map(([panel,x,y,r,kind,topic])=>{
  const [X,Y]=place(panel,x,y)
  return {x:X,y:Y,r:r*scale,kind,topic}
})
export const tapes=layout.tapes.map(([panel,x,y,w,h,kind,topic])=>{
  const [X,Y]=place(panel,x,y)
  return {x:X,y:Y,w:w*scale,h:h*scale,kind,topic}
})
const spots=list=>list.map(([panel,x,y,topic])=>{
  const [X,Y]=place(panel,x,y)
  return {x:X,y:Y,topic}
})
export const poles=spots(layout.poles)
export const wheels=spots(layout.wheels)
export const fdai=spots(layout.fdai)
export const bolts=spots(layout.bolts)
export const screws=spots(layout.screws)
export const [dsky]=spots([layout.dsky])
// One set of centres for key caps, legends and hit tests.
export const dskyKeys=[[1711,908,'VERB'],[1711,940,'NOUN'],[1907,908,'ENTR'],[1907,940,'RSET']]
;[['+','7','8','9','CLR'],['−','4','5','6','PRO'],['0','1','2','3','KEY REL']].forEach((row,j)=>{
  row.forEach((key,i)=>dskyKeys.push([1742+i*32.8,892+j*32.5,key]))
})
// Lamp centres and sizes are whole mm. The lit lens finds its legend from them.
const lamp=(id,panel,x,y,w,h,text,colour,topic)=>{
  const [X,Y]=place(panel,x,y).map(Math.round)
  return {id,x:X,y:Y,w:Math.round(w*scale),h:Math.round(h*scale),text,colour,topic,round:w===h&&w<20}
}
const cautionTopics={'CO₂':'scrubber',BMAG:'gdc',PITCH:'thrust-control',YAW:'thrust-control',CRYO:'cryogenics',GLYCOL:'glycol','CM RCS':'rcs-controls','SM RCS':'rcs-controls',
  FC:'fuel-cell',INV:'inverter',SPS:'sps-controls',AC:'inverter',CMC:'agc',MN:'dc-bus',ISS:'imu','O₂':'suit-loop',SUIT:'suit-loop'}
const c=layout.cautions
export const lamps=[
  ...Object.entries(layout.lamps).map(([id,[panel,...rest]])=>lamp(id,panel,...rest)),
  ...[c.left,c.right].flatMap((bank,side)=>bank.names.flatMap((row,j)=>row.map((text,i)=>{
    const key=Object.keys(cautionTopics).find(k=>text.startsWith(k)&&!text.startsWith('C/'))
    return lamp(text?text.replace('\n',' '):'blank '+side+i+j,2,bank.x[i],c.y[j],...c.size,text,'yellow',cautionTopics[key]??'annunciator')
  })))
]
export const readouts=Object.fromEntries(Object.entries(layout.readouts).map(([id,[panel,x,y,w,h]])=>{
  const [X,Y]=place(panel,x,y)
  return [id,{x:X,y:Y,w:w*scale,h:h*scale}]
}))
export const headings=layout.headings.map(([panel,x0,x1,y,text,side=1])=>{
  const [a,Y]=place(panel,x0,y)
  return {x0:a,x1:place(panel,x1,y)[0],y:Y,text,side}
})
export const texts=layout.texts.map(([panel,x,y,text])=>{
  const [X,Y]=place(panel,x,y)
  return {x:X,y:Y,text}
})
// Position on a round dial: degrees clockwise from the top, from the printed scales.
export const dialScale={
  altimeter:[[0,-180],[1000,-149],[2000,-121],[3000,-91],[4000,-62],[6000,-29],[8000,0],[10000,23],[20000,79],[30000,113],[40000,139],[50000,157],[60000,170]],
  g:[[-1,-105],[15,135]],
  pc:[[0,-124],[150,122]],amps:[[0,-120],[100,120]],volts:[[20,-118],[45,120]],ac:[[90,-120],[130,120]],
  unbalance:[[-6,-230],[6,50]],antenna:[[0,0],[1,360]],cross:[[0,0],[1,360]]
}
