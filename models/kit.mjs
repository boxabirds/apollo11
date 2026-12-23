// Adapted from Jellyracer's Sculta-Pipe drawing convention. Public coordinates
// are metres, Y up, +Z towards the observer. Sculta authoring space is Z up.
const fmt=v=>+v.toFixed(6)
const vec=v=>'('+v.map(fmt).join(',')+')'
const path=v=>'['+v.map(vec).join(',')+']'
const pos=([x,y,z])=>[x,-z,y]
const rad=a=>a*Math.PI/180
export const sides=[-1,1]
export function around(n,fn,start=0) {
  for(let i=0;i<n;i++)fn(i*360/n+start,i)
}
export function polar(a,r,y=0){return [Math.sin(rad(a))*r,y,Math.cos(rad(a))*r]}
export function arc(n,fn){return Array.from({length:n+1},(_,i)=>fn(i/n,i))}
export const finishes={
  rcuFace:['e5e2d6',73],rcuTalk:['f3f1ea',74],rcuSelector:['d2cdbf',75],
  rcuBottom:['e5e2d6',76],packBadge:['e6e4dc',77],roleTape:['e4e1d4',78],slate:['303345',110],
  oxBlue:['24529b',1],oxRed:['c02318',1],pinScreen:['752a13',110],
  insulationEdge:['a5a296',68],canvas:['d8d6c8',67],clothLight:['e9e5dc',67],
  turnMetal:['a79d81',1],alloy:['d6c6a6',1],warmStitch:['afa58a',69],
  pullLoop:['92633a',68],beta:['f4f2ea',67],betaTape:['e9e6dc',68],stitch:['dad7ce',69],
  handSkin:['d19a7b',52],knuckle:['cb8d73',52],nail:['e4aa91',52],hair:['473528',53],strand:['553e2c',53],
  ilmenite:['989691',50],silica:['5b708d',61],
  silicone:['69778a',122],toeRubber:['798799',122],soleEdge:['677487',122],
  chromel:['777979',104],bootBinding:['747678',68],bootThread:['bcbcb3',69],
  bootLining:['53555a',12],bootTape:['d9d3bd',67],bootWeb:['969181',68],
  lmFace:["535b5d",45],tape:["272a28",46],etch:["f3d398",47],etchRear:["bdac82",48],lmLamp:["90edfe",49],
  cameraPaint:['dfe1e2',100],cameraChart:['e79832',101],cameraGlass:['25394d',102],
  magazineLabel:['dc732b',103],
  padFilm:['fed76e',99],padSilver:['d0d2d5',99],
  copperFilm:['c15f33',3],blanketBlack:['34353c',4],heatShield:['4e4e58',1],
  // Eagle's own finishes, shaded by eagleFinish in surface.wgsl: crumpled
  // black blanket, riveted thin skin (pale or black-painted), name plate, flag.
  // Codes 90 to 93 are theirs alone.
  lmBlanket:['2c2e37',90],lmSkin:['b5ae9b',91],lmSkinDark:['202126',91],lmSkinPale:['aaa38f',91],
  // The same film and blanket hung in sheets on the bay faces, lamps that go
  // dark on the Moon, and the engraved plaque (codes 94 to 97).
  hungGold:['e99c33',94],hungCopper:['c15f33',94],hungBlack:['2c2e37',97],
  navRed:['ff3529',95],navGreen:['83fdb9',95],navWhite:['fff7de',95],plaque:['c8c4c0',96],
  lmPlate:['e7e1cd',92],lmFlag:['dddddc',93],silverFoil:['c4c7cc',3],
  gauge:['efe7d4',44],capCloth:['1f1716',12],capTape:['151414',12],capStrap:['aaa493',12],webbing:['756f61',120],cap:['e2ddd4',12],collar:['232525',12],complexion:['d29676',42],eyelid:['af7158',42],
  sclera:['b6aea2',0],iris:['503f2e',2],brow:['523927',12],nostril:['522d20',4],lip:['a46456',42],
  face:["839194",35],lens:["2b2421",79],scaleBall:["d9d7c9",36],greenDigits:["7dffb9",37],dialGlass:["a2d7ce",38],
  consoleRim:["868a87",110],interior:["bbbfb8",110],cabinCloth:["74776f",118],response:["99ffb2",39],
  annunciator:["b3bbca",40],mic:["303234",124],helmetShell:["5b686d",41],
  armPaint:["dd4824",111],armWeb:["a22711",111],armRed:["b3391a",111],meshRed:["982d10",111],
  porcelain:["efefe7",110],grating:["9e432c",111],console:["656d70",110],sign:["eee9dd",29],
  warmGlass:["ffedbf",7],nonskid:["3a3633",130],warning:["e1a819",32],duct:["ebe7d8",128],
  // Finishes 110 to 139 are drawn by src/gpu/materials.wgsl, which names them.
  // Colours are albedos. Bare metals carry their reflectance instead: oxidised
  // aluminium about .75, stainless steel .55, titanium .4 (estimates).
  millAlu:['dcdcda',114],millSteel:['c3c1bc',114],wroughtAlu:['c6c5c0',113],blackAnodise:['3b3b3d',113],
  spunAlu:['e0e0dd',115],blastTitanium:['a39c93',116],castGrey:['8d8d8a',116],plated:['dfdfdc',117],yellowMetal:['c9a45c',114],
  // The White Room in NASA photographs S69-25884 and S69-35316: cream walls, a
  // grey-blue instrument case, white cloth ducts in plain metal clamps, grey plate floor.
  roomWhite:['e4dfd1',110],roomGrey:['72736f',110],instrumentBlue:['a9b3b9',110],floorPlate:['7a7972',130],dial:['ece7d9',129],
  // Columbia's grey-green paint is matched to S75-22747, Eagle's drilled
  // off-white liner to AS11-36-5390. The couch cloth's tan is an estimate.
  // The equipment bay's frames are silver-grey and white in AS11-40-5931
  // (docs/moonwalk-record/4-equipment.md). The value and the coating are estimates.
  shelfPaint:['c9c9c5',110],
  cabinPaint:['b3b7ac',110],cabinGrey:['85887f',110],armalon:['cbc1aa',119],upholstery:['5d5f5c',123],velcro:['d8d4c4',131],
  cabinPanel:['b3b7ac',132],linerPanel:['cfcdc0',132],greyPanel:['85887f',132],roomPanel:['e4dfd1',133],
  linerCloth:['d2cfc0',125],drilledLiner:['d2cfc0',126],fibreglass:['cfccbd',127],
  chalk:['efeeea',110],cream:['efe7d4',110], pearl:['ffffff',110],gray:['969ea4',110], dark:['343536',110],
  // Anodised aluminium of the neck ring and helmet ring: KSC-69PC-347, 69PC-377, 69PC-373. By eye.
  anodRed:['b24a28',1],
  black:['17181a',124], rubber:['262626',121], gap:['090b0e',4],red:['c82213',110], blue:['10488f',110],
  oxide:['b73f21',5], gantry:['bc4626',5], rust:['91331d',5], rust2:['682318',5], primer:['df633a',5],
  concrete:['9c958c',9], gravel:['817972',9], asphalt:['434752',9],grass:['5b6639',9],
  // Ground at the Cape, drawn by src/gpu/capeGround.wgsl.
  padConcrete:['b9b2a4',166],riverRock:['a3937d',167],refractory:['93887a',170],farWhite:['cfd0cb',172],farBlack:['303236',172],farSteel:['8b9296',172],farRust:['8a4c37',172],
  steel:['8b929c',1], aluminium:['d4d6d7',1], iron:['545966',1],chrome:['e7eaeb',2],
  goldTube:['d5a643',2],goldGrip:['b4965e',1],
  darkMetal:['54555a',2], titanium:['8b8280',1], brass:['d89c46',1],copper:['a04c29',1],
  exhaust:['533f36',1],gold:['fdbc55',3],foil:['e99c33',3], brightGold:['ffcd73',3], kapton:['9a4b1f',3],
  insulation:['353333',4], blanket:['ddddcf',12],cloth:['efefeb',12],boot:['9ea2a6',12],
  pressureGlass:['c9dce6',70],outerGlass:['bbcce3',71],sightGold:['ffcf4b',72],
  visor:['f5a737',8],glass:['2f414f',8], window:['1c2732',2],mirror:['bdced7',2],
  amber:['ff8636',6],lamp:['fff7de',7], green:['83fdb9',7], redLamp:['ff3529',6],
  caution:['edaa20',110],orange:['ef5126',110],lcd:['152821',8],
  stage1:['f7f6f1',13],stage2:['f7f6f1',14],stage3:['f6f4ee',15],
  heat:['633c28',16],dust:['91908c',9], suit:['ffffff',12], cm:['ced0d3',20], sm:['d7d7d6',21],
  fin:['f5f5ed',22],mark:['dddddc',23],ridge:['eeeae3',24],
  solar:['141e3c',2],solarBlue:['192445',2],
  collarStripe:['1f7a5c',160],collarCloth:['ec7048',160],wetSuit:['1b1f24',161],swimFin:['20252a',161],portGlass:['10161c',162],navyWhite:['ecebe5',163],navyGray:['8d959b',164],
  lunarRock:['969490',25],badge:['f3f3ed',26], patch:['ebedec',27],tank:['f8f8f8',28],
}
// Bare metal as it looks close to, indoors and in the hand. The older steel,
// aluminium and iron are blue-grey stand-ins that only hold up at a distance.
export const bareMetal={steel:'millSteel',aluminium:'millAlu',iron:'castGrey',titanium:'blastTitanium',
  chrome:'plated',darkMetal:'blackAnodise',brass:'yellowMetal'}
// Etched and anodised, as flight hardware for the lunar surface was finished.
export const fieldMetal={...bareMetal,aluminium:'wroughtAlu'}
/** The same drawings with their finishes changed by a map. */
export const dressed=(map,parts)=>Object.fromEntries(Object.entries(parts).map(([id,fn])=>[id,d=>d.dress(map,()=>fn(d))]))
const material=(id)=>{
  const [hex,k]=finishes[id]
  return ' | mat("'+id+'",color='+vec(hex.match(/../g).map(x=>parseInt(x,16)/255))+',metallic='+([1,2,3,20,21,113,114,115,116,117].includes(k)?.8:0)+',roughness='+([2,8].includes(k)?.18:.63)+')'
}
export function drawing(){
  const lines=['units("m")','smooth(45)']
  function units(unit){
    if(lines.length!==2||!['m','mm'].includes(unit))throw Error('Set drawing units before adding parts')
    lines[0]='units("'+unit+'")'
  }
  const frames=[],outfits=[]
  // Parts drawn inside fn take the finishes named in the map, so that one
  // shared drawing can be made of different stuff in different places.
  function dress(map,fn){outfits.push(map);fn();outfits.pop()}
  function add(id,shape,at=[0,0,0],rot=[0,0,0]){
    for(let i=outfits.length-1;i>=0;i--)id=outfits[i][id]??id
    if (!finishes[id])throw new Error('Unknown finish '+id)
    let code=shape
    const apply=(point,rotation)=>{
      if(rotation.some(x=>x))code+=' | rot'+vec(pos(rotation))
      if(point.some(x=>x))code+=' | move'+vec(pos(point))
    }
    apply(at,rot)
    for(let i=frames.length-1;i>=0;i--)apply(...frames[i])
    lines.push(id+'_'+lines.length+' = '+code+material(id))
  }
  function frame(point,rotation,fn){
    frames.push([point,typeof rotation==='number'?[0,rotation,0]:rotation]);fn();frames.pop()
  }
  const circle=(n,fn,a=0)=>around(n,(deg,i)=>frame([0,0,0],deg,()=>fn(i,deg)),a)
  function box(id,p,[w,h,d],r=0,rot,segs=2) {
    add(id,'box'+vec([w,d,h])+(r?' | bevel(all,'+fmt(r)+','+segs+')':''),p,rot)
  }
  function ball(id,p,[w,h,d],segs=24,rings=14,rot){
    add(id,'sphere(1,segs='+segs+',rings='+rings+') | scale'+vec([w,d,h]),p,rot)
  }
  function cyl(id,p,r,h,segs=36,rot){
    add(id,'cyl('+fmt(r)+','+fmt(h)+',segs='+segs+')',p,rot)
  }
  function cone(id,p,a,b,h,segs=48,rot){
    add(id,'cone('+[a,b,h].map(fmt).join(',')+',segs='+segs+')',p,rot)
  }
  function pipe(id,p,outer,inner,h,segs=32,rot) {
    add(id,'pipe('+[outer,inner,h].map(fmt).join(',')+',segs='+segs+')',p,rot)
  }
  function lathe(id,contour,segs=64,p,rot){
    add(id,'revolve('+path(contour)+',segs='+segs+')',p,rot)
  }
  function ring(id,p,r,tube,segs=36,rings=6,rot){
    add(id,'torus('+[r,tube].map(fmt).join(',')+',segs='+segs+',rings='+rings+')',p,rot)
  }
  function tube(id,points,r,segs=8){
    add(id,'tube('+path(points.map(pos))+',r='+fmt(r)+',segs='+segs+')')
  }
  function rod(id,a,b,r,segs=8,r2=r){
    const [x,y,z]=b.map((x,i)=>x-a[i])
    const len=Math.hypot(x,y,z)
    const rotation=[-Math.atan2(z,y)*180/Math.PI,0,0]
    const pitch=Math.acos(y/len)*180/Math.PI
    const heading=Math.atan2(x,z)*180/Math.PI
    const mid=b.map((x,i)=>(x+a[i])*.5)
    if(r===r2)cyl(id,mid,r,len,segs,[pitch,heading,0])
    else cone(id,mid,r,r2,len,segs,[pitch,heading,0])
  }
  function panel(id,xy,z,t,p,rot){
    add(id,'extrude2d('+path(xy)+','+fmt(-t/2)+','+fmt(t/2)+') | rot(90,0,0) | move(0,'+fmt(-z)+',0)',p,rot)
  }
  function loft(id,profiles,p,rot){
    const curves=profiles.map(([y,xz])=>'('+fmt(y)+','+path(xz.map(([x,z])=>[x,-z]))+')')
    add(id,'loft(['+curves.join(',')+'],exact=true)',p,rot)
  }
  function sheet(id,rows,t){
    add(id,'sheet(['+rows.map(row=>path(row.map(pos))).join(',')+'],t='+fmt(t)+')')
  }
  function band(id,y,h,r,segments=96){
    // Cladding a thin ring on the tank avoids internals spanning the bore.
    pipe(id,[0,y,0],r,r-Math.min(.045,r*.025),h,segments)
  }
  return {units,add,frame,dress,circle,box,ball,cyl,cone,pipe,lathe,ring,tube,rod,panel,loft,sheet,band,code:()=>lines.join('\n')}
}
