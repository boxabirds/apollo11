// Short plain names for the labels in the picture. An article title may be a
// question or a phrase. A label has to name the thing the player is looking at.
export const names:Record<string,string>={
  'saturn-v':'Saturn V','s-ic':'First stage','f-1':'F-1 engines',fins:'Fins',interstage:'Interstage ring','s-ii':'Second stage',
  'j-2':'J-2 engines','s-ii-interstage':'Interstage sleeve','s-ivb':'Third stage','instrument-unit':'Guidance ring',
  'escape-tower':'Escape tower',adapter:'Adapter for Eagle',ullage:'Settling rockets',plume:'Exhaust',
  'pad-39a':'Pad 39A','mobile-launcher':'Launch platform',crawler:'Crawler road','launch-tower':'Launch tower',
  'hold-down':'Hold-down arms','flame-trench':'Flame trench',umbilicals:'Umbilicals','access-arm':'Access arm',
  'white-room':'White room','ground-pressure':'Pressure dials',countdown:'Countdown clock',
  'liquid-hydrogen':'Hydrogen tank','liquid-oxygen':'Oxygen tank',
  'command-module':'Columbia','service-module':'Service module',sps:'Main engine',hatch:'Side hatch',
  'command-windows':'Windows','cm-jets':'Steering jets',rcs:'Steering jets',probe:'Docking gear','docking-ring':'Docking tunnel',
  's-band':'Radio dish','heat-shield':'Heat shield',alignment:'Docking sight',
  lander:'Eagle','lunar-hatch':'Front hatch','landing-gear':'Landing leg','descent-engine':'Descent engine',
  'ascent-engine':'Ascent engine','thermal-blanket':'Gold foil',footpad:'Footpad',ladder:'Ladder','plaque-call':'Plaque','lunar-contact':'Contact probe',
  'cm-console':'Control panel',annunciator:'Warning lights',meters:'Gauges','launch-controls':'Launch controls',
  'sps-controls':'Engine controls','emergency-detection':'Emergency lights',dsky:'Computer keyboard',fdai:'Attitude ball',sextant:'Sextant and telescope',
  scs:'Attitude control',agc:'Guidance computer',imu:'Inertial platform',gdc:'Backup attitude','rcs-controls':'Jet controls',
  'lm-console':'Eagle’s panel',lpd:'Landing window','lm-tape':'Height and descent','lm-pointer':'Sideways speed','lm-radar':'Radar controls',
  'lm-stick':'Hand controls','lm-alarm':'Computer alarm','lm-programs':'Landing programs',ags:'Backup guidance','thrust-control':'Thrust controls',
  'fuel-cell':'Fuel cells',cryogenics:'Cold tanks','lm-power':'Circuit breakers','dc-bus':'Power panel',inverter:'AC power',battery:'Batteries',
  'cabin-clothes':'Crew clothes',couch:'Couch',harness:'Harness','cabin-lights':'Cabin lights','cabin-water':'Drinking water',
  'cabin-pressure':'Cabin pressure','suit-loop':'Suit oxygen',scrubber:'Air cleaner',glycol:'Cooling loop',
  intercom:'Headset',vhf:'VHF radio','tv-broadcast':'TV camera',
  suit:'Pressure suit',helmet:'Helmet',glove:'Glove','surface-checklist':'Moonwalk tasks','grip-test':'Test bar',overshoe:'Moon boot',rcu:'Chest controls',
  'oxygen-dial':'Oxygen dial','suit-radio':'Suit radio','suit-hoses':'Suit hoses',plss:'Backpack','portable-oxygen':'Emergency oxygen','thigh-pocket':'Thigh pocket','utility-pocket':'Pilot’s pocket',
  flag:'Flag','flag-staff':'Flagpole','flag-carrier':'Flag case',mesa:'Equipment bay',contingency:'First soil sample',
  scoop:'Scoop','bulk-scoop':'Box scoop',core:'Soil cores','core-tube':'Core tube','drive-core':'Core hole',hammer:'Hammer',tongs:'Tongs',
  'bag-sample':'Sample bag','sample-box':'Rock box','tool-tether':'Equipment line','jettison-bag':'Waste bag',
  'film-magazine':'Camera and film','surface-camera':'Camera','stereo-camera':'Close-up camera',
  'solar-wind':'Solar wind foil',seq:'Science bay',pallet:'Carrying handles',retroreflector:'Laser reflector','corner-cube':'Corner mirrors',
  seismometer:'Seismometer','solar-panel':'Solar panel','antenna-pse':'Instrument antenna','dust-detector':'Dust detector',level:'Bubble level',
  'sample-10072':'Rock 10072',basalt:'Basalt rock',breccia:'Breccia rock',scoria:'Frothy rock',
  regolith:'Moon soil',footprint:'Footprint',crater:'Craters',dust:'Flying dust',ejecta:'Dust from the engine',
  earth:'Earth',moon:'Moon',sun:'Sun',stars:'Stars',clouds:'Clouds',atmosphere:'Air and sky',terminator:'Day and night line',
  pacific:'Pacific Ocean',wave:'Waves',spray:'Spray',dye:'Dye marker',plasma:'Glowing air',chart:'Flight path',
  'apex-cover':'Forward cover','recovery-deck':'Parachute deck','main-chute':'Main parachute','pilot-chute':'Pilot parachute',
  drogue:'Drogue parachute',riser:'Parachute lines',bag:'Righting bags',beacon:'Flashing beacon','recovery-force':'Recovery crew'
}
export const longestName=24
export const shortName=(slug:string,title:string)=>names[slug]??(title.length<=longestName?title:title.slice(0,longestName-1).trimEnd()+'…')

// The surroundings fill much of a picture and are there in most of them.
// They give way to hardware, and the things a newcomer asks about come first.
const surroundings=new Set('stars atmosphere regolith crater clouds pacific wave pad-39a mare'.split(' '))
const vehicles=new Set(['saturn-v','command-module','service-module','lander'])
const favourites=new Set(`s-ic s-ii s-ivb f-1 escape-tower launch-tower access-arm white-room sps probe
  lunar-hatch landing-gear ladder descent-engine ascent-engine flag mesa seq retroreflector seismometer solar-wind
  helmet plss rcu suit dsky fdai lpd lm-stick hatch command-windows main-chute bag recovery-force earth moon chart
  sample-box sample-10072`.split(/\s+/))
const settingScore=0,partScore=1,favouriteScore=1.6,vehicleScore=1.8,subjectScore=2,wideScore=1.6
// A part of 2% of the picture or more gets the whole credit for its size.
const fullArea=.02
const wideArea=.15 // of the picture: ground or sky that the player will surely try
const fewestCells=5

export type Side='right'|'left'|'above'|'below'
export interface Box{x:number,y:number,w:number,h:number}
/** A cell of the map well inside the visible part, and its distance from the edge of the part in cells. */
export interface Spot{x:number,y:number,depth:number}
export interface Region{slug:string,cells:number,spots:Spot[]}
export interface Label{slug:string,x:number,y:number,side:Side,spot:Spot,box:Box}

const blockCells=6,spotsKept=30
/** Group an identity picture by article and find points that stay clear of each edge. */
export function survey(grid:(string|undefined)[],cols:number,rows:number):Region[]{
  const depth=new Uint16Array(cols*rows),at=(x:number,y:number)=>y*cols+x
  const step=(x:number,y:number,dx:number,dy:number)=>{
    const u=x+dx,v=y+dy
    return u<0||v<0||u>=cols||v>=rows||grid[at(u,v)]!==grid[at(x,y)]?1:depth[at(u,v)]+1
  }
  for(let y=0;y<rows;y++)for(let x=0;x<cols;x++)
    depth[at(x,y)]=Math.min(step(x,y,-1,0),step(x,y,0,-1),step(x,y,-1,-1),step(x,y,1,-1))
  for(let y=rows-1;y>=0;y--)for(let x=cols-1;x>=0;x--)
    depth[at(x,y)]=Math.min(depth[at(x,y)],step(x,y,1,0),step(x,y,0,1),step(x,y,1,1),step(x,y,-1,1))
  const regions=new Map<string,{cells:number,blocks:Map<number,Spot>}>()
  for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
    const slug=grid[at(x,y)]
    if(!slug)continue
    let region=regions.get(slug)
    if(!region)regions.set(slug,region={cells:0,blocks:new Map()})
    region.cells++
    const block=at(Math.floor(x/blockCells),Math.floor(y/blockCells)),d=depth[at(x,y)]
    if(d>(region.blocks.get(block)?.depth??0))region.blocks.set(block,{x,y,depth:d})
  }
  return Array.from(regions,([slug,{cells,blocks}])=>{
    const all=[...blocks.values()].sort((a,b)=>b.depth-a.depth)
    // Keep the deepest points and an even sample of the rest, so that the
    // label of a wide part can move away from its neighbours.
    const keep=spotsKept/2,rest=all.slice(keep),stride=Math.max(1,rest.length/keep)
    const spots=all.slice(0,keep)
    for(let i=0;i<rest.length;i+=stride)spots.push(rest[Math.floor(i)])
    return {slug,cells,spots}
  })
}
/** The cell with an article nearest to a point, in cells. */
export function nearestCell(grid:(string|undefined)[],cols:number,x:number,y:number){
  let best=Infinity,cell=-1
  for(let i=0;i<grid.length;i++){
    if(!grid[i])continue
    const d=(i%cols-x)**2+(Math.floor(i/cols)-y)**2
    if(d<best){best=d;cell=i}
  }
  return cell<0?undefined:{x:cell%cols,y:Math.floor(cell/cols),slug:grid[cell]!}
}
export const overlaps=(a:Box,b:Box,gap=0)=>a.x<b.x+b.w+gap&&b.x<a.x+a.w+gap&&a.y<b.y+b.h+gap&&b.y<a.y+a.h+gap

export interface Style{
  /** Half the width of the round dot's area, and the height of the part that can be tapped. */
  dot:number,height:number
  text:(name:string)=>number
}
export const mouseStyle={dot:11,height:28},touchStyle={dot:15,height:44}
/** The area a label takes, with its dot on the point (x, y). */
export function labelBox(x:number,y:number,side:Side,text:number,{dot,height}:Pick<Style,'dot'|'height'>):Box{
  if(side==='right')return {x:x-dot,y:y-height/2,w:2*dot+text,h:height}
  if(side==='left')return {x:x-dot-text,y:y-height/2,w:2*dot+text,h:height}
  const w=Math.max(2*dot,text),h=dot+height
  return {x:x-w/2,y:side==='below'?y-dot:y+dot-h,w,h}
}
const fewest=5,most=10,areaPerLabel=90000 // square CSS pixels
export const labelLimit=(w:number,h:number)=>Math.min(most,fewest+Math.floor(w*h/areaPerLabel))
const gap=4,edge=6
const sides:[Side,number][]=[['right',0],['left',.05],['below',.16],['above',.16]]
const clearDepth=16,farApart=170 // CSS pixels
// A point on a thin edge is correct but looks like a label of something else.
const solidShare=.6,spreadWeight=.6
/** Choose the subjects that matter most and give each a place that is free. */
export function arrange(regions:Region[],cols:number,rows:number,w:number,h:number,reserved:Box[],style:Style,label:(slug:string)=>string,subject=''):Label[]{
  const widest=regions.filter(r=>surroundings.has(r.slug)&&r.cells>cols*rows*wideArea).sort((a,b)=>b.cells-a.cells)[0]
  const score=(r:Region)=>{
    const {slug,cells}=r,subjectBonus=slug===subject?subjectScore:0
    if(r===widest)return wideScore+subjectBonus
    const base=surroundings.has(slug)?settingScore:vehicles.has(slug)?vehicleScore:favourites.has(slug)?favouriteScore:partScore
    return base+subjectBonus+Math.min(1,Math.sqrt(cells/(cols*rows*fullArea)))
  }
  const ranked=regions.filter(r=>r.cells>=fewestCells).map(r=>({r,s:score(r)})).sort((a,b)=>b.s-a.s)
  const limit=labelLimit(w,h),placed:Label[]=[]
  const used=new Set<string>()
  for(const {r} of ranked){
    if(placed.length>=limit)break
    const name=label(r.slug)
    if(used.has(name))continue
    const text=style.text(name)
    let best:Label|undefined,value=-Infinity
    const clear=(p:Spot)=>Math.min(1,p.depth*w/cols/clearDepth),deepest=Math.max(0,...r.spots.map(clear))
    for(const solid of [true,false])if(!best)for(const spot of r.spots){
      if(clear(spot)>=solidShare*deepest!==solid)continue
      const x=(spot.x+.5)*w/cols,y=(spot.y+.5)*h/rows
      const apart=Math.min(farApart,...placed.map(p=>Math.hypot(p.x-x,p.y-y)))
      const merit=clear(spot)+spreadWeight*apart/farApart
      if(merit<=value)continue
      for(const [side,cost] of sides){
        if(merit-cost<=value)continue
        const box=labelBox(x,y,side,text,style)
        if(box.x<edge||box.y<edge||box.x+box.w>w-edge||box.y+box.h>h-edge)continue
        if(reserved.some(b=>overlaps(b,box,gap))||placed.some(p=>overlaps(p.box,box,gap)))continue
        value=merit-cost;best={slug:r.slug,x,y,side,spot,box}
      }
    }
    if(best){placed.push(best);used.add(name)}
  }
  // Read, and step through with Tab, from the top of the picture to the bottom.
  return placed.sort((a,b)=>a.y-b.y)
}
