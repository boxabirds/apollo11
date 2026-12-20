// Shared by the cloud lab (lab/cloud.ts) and the game (src/gpu/launchCloud.ts):
// moved from lab/params.ts; the owner's preset now reads src/data/owner-lighting-v1.json.
import owner from '../data/owner-lighting-v1.json' with {type:'json'}
// Every constant of the cloud lab's lighting, with its range, a one-line
// hint and where its value comes from. "Report" is
// docs/research/Real-Time Fire-Lit Smoke for a Saturn V Launch on WebGPU_
// State of the Art and Recommended Architecture.md, section given.
export type Param={key:string,group:string,label:string,min:number,max:number,step:number,value:number,
  hint:string,source:string,log?:boolean,choices?:string[],unit?:string}
const p=(group:string,key:string,label:string,min:number,max:number,step:number,value:number,hint:string,source:string,extra:Partial<Param>={}):Param=>
  ({key,group,label,min,max,step,value,hint,source,...extra})
const guess='guess'
export const params:Param[]=[
  // Data
  p('Data','time','Mission time',-6.2,48,.1,4.7,'Seconds from T0. The solved frames run from -6.2 to 48 s.','launch-smoke.bin',{unit:'s'}),
  p('Data','playRate','Play speed',.02,1,.01,.1,'Share of real time when playing (P).',guess),
  p('Data','advect','Blend along flow',0,1,1,1,'Carry each frame along its own flow to the time between them (as the game does), or plain crossfade.','src/gpu/launchCloudBake.wgsl',{choices:['crossfade','along flow']}),
  p('Data','shareFloor','Least exhaust share',.0001,.1,.0001,.001,'Share of exhaust in the air at which density reaches 0. Density rises with log(share) up to pure exhaust.','game leastShare (launchCloudBake.wgsl)',{log:true}),
  p('Data','densityPower','Density curve',.25,4,.01,1,'Power on the log-share ramp: above 1 thins the fringes, below 1 fills them.',guess),
  p('Data','steamGain','Steam share gain',0,4,.01,1,'Multiplies the solved share of steam (deck water) before the rest is taken as soot.',guess),
  p('Data','sootHeat','Soot where hot',0,1,.01,0,'Turns hot fresh exhaust into soot: steam share times (1 - this x heat).',guess),
  // Media
  p('Media','steamAlbedo','Steam albedo',.9,.9999,.0001,.99,'Single-scattering albedo of steam and condensate.','report §2.3: 0.95 to 0.99 (estimate)'),
  p('Media','sootAlbedo','Soot albedo',.05,.7,.01,.3,'Single-scattering albedo of the sooty exhaust.','report §2.3: 0.2 to 0.4 (estimate)'),
  p('Media','steamExt','Steam extinction',.003,2,.001,.15,'Extinction per metre of steam at full density.',guess,{log:true,unit:'/m'}),
  p('Media','sootExt','Soot extinction',.003,2,.001,.1,'Extinction per metre of soot at full density.',guess,{log:true,unit:'/m'}),
  // Phase
  p('Phase','gForward','g forward',0,.97,.01,.8,'Henyey-Greenstein anisotropy of the forward lobe.','report §2.3, Hillaire 2016: 0.8'),
  p('Phase','gBack','g back',-.9,0,.01,-.5,'Anisotropy of the back lobe.','report §2.3, Hillaire 2016: -0.5'),
  p('Phase','phaseBlend','Forward share',0,1,.01,.5,'Weight of the forward lobe; the back lobe takes the rest.','report §2.3, Hillaire 2016: 0.5'),
  // Multiple scattering
  p('Multiple scattering','octaves','Octaves',1,8,1,3,'Wrenninge octaves: 1 is single scattering only.','report §2.2 (Wrenninge 2013); 3 in §5.2'),
  p('Multiple scattering','msA','a (energy)',0,1,.01,.5,'Octave n carries a^n of the energy.','brief: Frostbite 0.5 (not checked against the paper)'),
  p('Multiple scattering','msB','b (optical depth)',0,1,.01,.5,'Octave n sees b^n of the optical depth.','brief: Frostbite 0.5 (not checked against the paper)'),
  p('Multiple scattering','msC','c (anisotropy)',0,1,.01,.5,'Octave n has phase anisotropy c^n g.','brief: Frostbite 0.5 (not checked against the paper)'),
  p('Multiple scattering','powder','Beer-powder (steam)',0,1,.01,0,'Darkens steam facing away from the Sun: 0 off, 1 full (Schneider 2015). Sun term, steam only.','report §2.3'),
  // Sun and sky
  p('Sun and sky','sunScale','Sunlight',0,3,.01,1,'Multiplies the measured direct beam, 318 W/m2 normal at 9:32 EDT.','AS-506 Table A-2 via src/flight/daylight.ts'),
  p('Sun and sky','skyScale','Skylight',0,3,.01,1,'Multiplies the measured diffuse light, 227 W/m2 horizontal.','AS-506 Table A-2 via src/flight/daylight.ts'),
  p('Sun and sky','sunEfficacy','Sun efficacy',60,130,1,100,'Lumens per watt of the direct beam; sets sunlight against the Planck table.',guess,{unit:'lm/W'}),
  p('Sun and sky','skyEfficacy','Sky efficacy',60,160,1,125,'Lumens per watt of the diffuse skylight.',guess,{unit:'lm/W'}),
  p('Sun and sky','groundAlbedo','Ground albedo',0,.8,.01,.25,'Albedo of grass and sand; concrete is 1.6 times this. Lights the cloud from below.',guess),
  p('Sun and sky','skyBlue','Sky blueness',0,1,.01,.55,'Colour of the zenith, from white haze to deep blue. Brightness spread follows the CIE clear sky.',guess),
  // Fire
  p('Fire','fireScale','Firelight',0,8,.01,1,'Multiplies every fire light (not the hot gas emission).',guess),
  p('Fire','columnLights','Column lights',0,6,1,3,'Virtual lights along the flame column (K).','report §2.2, §5.2: K = 3 to 6'),
  p('Fire','trenchLights','Trench lights',0,1,1,1,'Two more lights at the trench mouths, fed by trenchFeed(t).','src/world/launchCloud.ts',{choices:['off','on']}),
  p('Fire','coreT','Flame temperature',800,4000,1,2500,'Blackbody temperature of the bright flame column.','guess; F-1 chamber 3,573 K (report §2.1)',{unit:'K'}),
  p('Fire','sheathT','Sheath temperature',300,2000,1,888,'Temperature of the film-cooled band below the nozzles.','R-3896-1 via report §2.1: 1,138 °F',{unit:'K'}),
  p('Fire','sheathLength','Sheath length',0,30,.1,6,'Length of the dark film-cooled band at the top of the column.',guess,{unit:'m'}),
  p('Fire','flameEmissivity','Flame emissivity',0,1,.01,.3,'Share of blackbody radiance the flame column gives.',guess),
  p('Fire','flameRadius','Flame radius',1,12,.1,5.5,'Radius of the flame column.',guess,{unit:'m'}),
  p('Fire','flameLength','Flame length',5,200,1,60,'Length of the luminous column; cut by the deflector while on the pad.',guess,{unit:'m'}),
  p('Fire','trenchT','Trench fire temperature',600,3000,1,1800,'Temperature of the burning gas at each trench mouth.',guess,{unit:'K'}),
  p('Fire','trenchArea','Trench fire area',0,3000,1,400,'Projected area of each trench-mouth fire.',guess,{unit:'m2'}),
  p('Fire','trenchEmissivity','Trench fire emissivity',0,1,.01,.5,'Share of blackbody radiance the trench fires give.',guess),
  p('Fire','gasT','Hot gas temperature',600,3600,1,1600,'Temperature of the gas where the solved heat is 1.',guess,{unit:'K'}),
  p('Fire','heatPower','Heat curve',.25,4,.01,1,'Temperature rises with heat to this power.',guess),
  p('Fire','emission','Gas emission',0,4,.01,1,'Multiplies emission sigma_a B(T): 1 is physical.','Kirchhoff (physics)'),
  // Image
  p('Image','ev','Exposure',-8,6,.05,0,'Stops. 0 shows a white sunlit surface at 1.0 before the tone map.',guess,{unit:'EV'}),
  p('Image','toneMap','Tone map',0,3,1,1,'Filmic operator.',guess,{choices:['ACES (game)','AgX','AgX punchy','clamp']}),
  p('Image','bloom','Bloom',0,.5,.001,.04,'Share of light spread by the bloom.',guess),
  p('Image','saturation','Saturation',0,2,.01,1,'Colour saturation after exposure.',guess),
  p('Image','balance','White balance',2500,12000,10,6500,'Colour temperature taken as white. Below 6500 K cools the image, above warms it.',guess,{unit:'K'}),
  // Render
  p('Render','quality','Quality',0,1,1,0,'Low: a third of the size, trilinear grid, half-size light volumes, at most 256 steps of 3 m or more, no fine noise, and one canvas pixel per CSS pixel. For slow machines.',guess,{choices:['normal','low']}),
  p('Render','scale','Render scale',0,3,1,1,'Resolution of the cloud pass once the view rests. While anything moves it is a quarter or less (governor).','game: a third on large targets',{choices:['third','half','full','quarter']}),
  p('Render','governor','Governor',0,1,1,1,'While anything moves, lower an internal quality level until a frame fits the target; full quality again once at rest. Never changes a slider.',guess,{choices:['off','on']}),
  p('Render','targetMs','Frame target',10,100,1,33,'Milliseconds per frame the governor holds while you drag a slider or the view.',guess,{unit:'ms'}),
  p('Render','bakeRes','Detail volume',0,1,1,1,'Size of the volume the tricubic and erosion layers are baked into: the grid\'s size, or twice it along each axis (finer erosion, 8 times the memory).',guess,{choices:['1x grid','2x grid']}),
  p('Render','accumulate','Accumulate',0,1,1,1,'Average frames while the view is still (jitter changes each frame).',guess,{choices:['off','on']}),
  p('Render','stepSize','Step size',.25,10,.05,2,'Ray step near the eye.',guess,{unit:'m'}),
  p('Render','stepGrowth','Step growth',0,.02,.0005,.004,'Step grows by this share of the distance from the eye.',guess),
  p('Render','maxSteps','Max steps',32,2048,1,512,'Steps per ray at most.',guess),
  p('Render','jitter','Jitter',0,1,.01,1,'Random start offset of each ray, in steps.',guess),
  p('Render','lightSteps','Light steps',4,96,1,32,'Steps of each march in the sun, sky and fire volumes.',guess),
  p('Render','lightRes','Light volume',0,1,1,1,'Lighting volumes at half or at the full data resolution.',guess,{choices:['half','full']}),
  p('Render','mode','Renderer',0,2,1,0,'Fast octaves, reference path tracer, or split (fast left, reference right).',guess,{choices:['fast','reference','split']}),
  p('Render','bounces','Reference bounces',1,512,1,128,'Scattering events per reference path at most.',guess),
  // Detail for the coarse grid (lab/detail.wgsl). A stored cell is several metres; these hide or break its edges.
  p('Detail','cubic','Tricubic sampling',0,1,1,1,'Read the grid with a cubic B-spline (smooth, a little blurred) instead of trilinear, which shows each cell as a step where smoke edges are sharp.','Sigg and Hadwiger, GPU Gems 2 ch. 20',{choices:['trilinear','tricubic']}),
  p('Detail','gameDetail','Game erosion detail',0,1,1,0,'The game\'s own detail: billows and wisps carried with the flow, eroding the grid value, then steepened (launchCloud.wgsl carried, eroded, sharpen).','src/gpu/launchCloud.wgsl',{choices:['off','on']}),
  p('Detail','detailErosion','Erosion share',0,1,.01,.6,'Share of the grid value the detail may take away.','game: erosion .6'),
  p('Detail','detailSharpen','Sharpen power',.1,1,.01,.36,'Power that steepens what is left into a body with a soft fringe. 1 leaves it as it is.','game: sharpen .36'),
  p('Detail','profileFloor','Profile floor',0,.6,.01,.2,'Grid value below which the game draws no cloud.','game: profileFloor .2'),
  p('Detail','fineStrength','Fine noise',0,1,.01,0,'Strength of a fine noise layer that varies density, carried with the flow. 0 is off.',guess),
  p('Detail','fineScale','Fine noise scale',1,40,.5,6,'Size of its features.',guess,{unit:'m'}),
  p('Detail','fineWarp','Fine noise warp',0,20,.1,4,'How far a curl-noise warp moves the grid where it is read: breaks the straight cell edges.',guess,{unit:'m'}),
  // Supercell (MIT, Blendi): cheaper or more sculpted alternatives. All off is the physically based renderer.
  p('Supercell tricks','fireTaps','Fire shadow',0,1,1,0,'How firelight is shadowed: the light volume marched towards each light, or three density taps along the way lit by exp(-shade).','Supercell sky/clouds.js:657-661 (taps), :773 and vortex.js:505 (lamp falloff, the same as ours)',{choices:['volume march','3 taps']}),
  p('Supercell tricks','litSide','Lit side',0,1,.01,0,'Brighter where smoke thins towards a light, darker where it thickens: sculpted light and dark sides. Not physics.','Supercell sky/clouds.js:670'),
  p('Supercell tricks','litReach','Lit side reach',1,60,.5,10,'How far towards each light the lit-side term looks (theirs is 82 m on a km-wide storm).',guess,{unit:'m'}),
  p('Supercell tricks','litSlope','Lit side slope',.1,10,.1,2,'How strongly a change of density towards the light shows.',guess),
  p('Supercell tricks','sharpen','Unsharp mask',0,1,.01,0,'Sharpens the cloud after the upscale: c + k(c - mean of 4 neighbours). Theirs is .34.','Supercell sky/common.js:164-168'),
  p('Supercell tricks','msModel','Scattering model',0,1,1,0,'Wrenninge octaves, or Supercell\'s three terms: extinction 1.62, .76, .24 on the same optical depth, weights 1, .36, .12.','Supercell sky/upper.js:155-158, weights from its colours at :165-167',{choices:['Wrenninge octaves','Supercell three-term']}),
  p('Supercell tricks','skip','Empty-space skip',0,1,1,0,'Step through clear air by the distance to the nearest smoke in a coarse grid of 8³-cell blocks. Same image, faster.','Supercell sky/clouds.js:640 (sphere-tracing step)',{choices:['off','distance skip']}),
  // Debug: which terms to draw
  p('Terms','showSun','Sun term',0,1,1,1,'Draw sunlight in the cloud.','',{choices:['off','on']}),
  p('Terms','showSky','Sky term',0,1,1,1,'Draw skylight and ground light in the cloud.','',{choices:['off','on']}),
  p('Terms','showFire','Fire term',0,1,1,1,'Draw firelight in the cloud.','',{choices:['off','on']}),
  p('Terms','showGlow','Emission term',0,1,1,1,'Draw the glow of the hot gas.','',{choices:['off','on']}),
]
export type Values=Record<string,number>
export const defaults:Values=Object.fromEntries(params.map(q=>[q.key,q.value]))
export const byKey=new Map(params.map(q=>[q.key,q]))
// Parameters that change only the image after the cloud is lit: they
// never reset the accumulation.
export const postOnly=new Set(['ev','toneMap','bloom','saturation','balance','playRate','sharpen','targetMs','governor'])

export type Preset={name:string,note:string,values:Partial<Values>,sourced:string[],
  /** A camera to go with it: where it was set up. */
  camera?:{from:string,eye:[number,number,number],target:[number,number,number],fov:number}}
// Starting guesses. "sourced" lists the values that come from a source;
// every other value is a guess.
export const presets:Preset[]=[
  // Tuned by the owner by hand in the lab on 17 December (via the coordinator); the page opens on it.
  {name:'Owner v1 (17 Dec)',note:'tuned by the owner by hand in the lab, \'passable\'',
    // The values are read from the owner's file, which the game reads too.
    values:{...owner.values,
      // Opens light: a quarter-size still image with the governor on; the owner can raise it.
      scale:owner.openingSettings.scale,governor:owner.openingSettings.governor},
    camera:{from:'default',eye:owner.camera.eye as [number,number,number],target:owner.camera.target as [number,number,number],fov:owner.camera.fovDegrees},
    sourced:['the owner\'s eye, by hand']},
  {name:'Current game',note:'As near today\'s launchCloud.wgsl as this renderer allows: albedo .88 steam and .6 grey smoke, one multiple term of .6, a hand phase near g .6, log density with sqrt opacity, a third of the size, no accumulation, trilinear grid with the game\'s erosion detail.',
    values:{steamAlbedo:.9,sootAlbedo:.6,steamExt:.35,sootExt:.35,densityPower:.5,gForward:.6,gBack:-.2,phaseBlend:.85,octaves:2,msA:.6,msB:.5,msC:.5,powder:0,
      coreT:2600,flameEmissivity:.3,fireScale:1,gasT:1900,scale:0,accumulate:0,toneMap:0,ev:-.5,bloom:.02,cubic:0,gameDetail:1},
    sourced:['shareFloor .001 (game)','albedo .88/.6 and multiple .6 (game constants, used as albedo here)']},
  {name:'Hillaire 2016 / Frostbite',note:'Dual-lobe HG g .8, -.5, blend .5; 3 octaves a b c .5; steam albedo .99; powder on steam.',
    values:{gForward:.8,gBack:-.5,phaseBlend:.5,octaves:3,msA:.5,msB:.5,msC:.5,steamAlbedo:.99,sootAlbedo:.3,powder:1},
    sourced:['g .8 / -.5 / .5 (report §2.3)','3 octaves (report §5.2)','steam .99 (report §2.3, estimate)','a b c .5 (brief; not checked in the paper)']},
  {name:'Steam heavy',note:'High-albedo white ground cloud, little soot: twice the solved steam share, albedo .995.',
    values:{steamGain:2.5,sootHeat:0,steamAlbedo:.995,sootAlbedo:.4,steamExt:.2,sootExt:.08,octaves:4,msA:.6,msB:.4,msC:.5,powder:.5},
    sourced:['steam is 99.9% of the exhaust products with water (TM X-2935 via report §3.1)']},
  {name:'Sooty exhaust near the nozzles',note:'Fresh hot exhaust taken as soot, low albedo; steam only where the deck water made it.',
    values:{steamGain:.7,sootHeat:.9,steamAlbedo:.95,sootAlbedo:.2,sootExt:.25,steamExt:.15,octaves:3,powder:0},
    sourced:['soot .2 (report §2.3 range)','fuel-rich gas generator exhaust (report §3.1)']},
  {name:'Firelit, strong',note:'F-1 chamber 3,573 K (3,300 °C) for the flame colour, film-cooled sheath 888 K (1,138 °F), brighter lights, six along the column.',
    values:{coreT:3573,sheathT:888,sheathLength:8,flameEmissivity:.8,fireScale:2.5,columnLights:6,trenchT:2200,trenchArea:600,trenchEmissivity:.7,gasT:2200,ev:-1},
    sourced:['3,573 K and 888 K: Rocketdyne R-3896-1 via report §2.1']},
  {name:'Supercell tricks on',note:'Hillaire 2016 values with all five Supercell tricks: fire taps, lit side, unsharp mask .34, three-term scattering, empty-space skip.',
    values:{gForward:.8,gBack:-.5,phaseBlend:.5,octaves:3,msA:.5,msB:.5,msC:.5,steamAlbedo:.99,sootAlbedo:.3,powder:1,
      fireTaps:1,litSide:.6,sharpen:.34,msModel:1,skip:1},
    sourced:['g .8 / -.5 / .5 (report §2.3)','unsharp .34, three-term 1.62/.76/.24 (Supercell, MIT)','lit-side reach and slope are guesses']},
  {name:'Film stock look',note:'Exposed for the flame as the 1969 film and KSC-69PC-442 were: darker, punchier, warmer, more saturated.',
    values:{ev:-1.3,toneMap:2,saturation:1.35,balance:7200,bloom:.08,skyBlue:.85},
    sourced:['film exposed for the flame (game: flameExposure, KSC-69PC-442)']},
]

// The hash holds the values that differ from the defaults.
export function encode(v:Values){
  const out:Record<string,number>={}
  for(const q of params)if(v[q.key]!==q.value)out[q.key]=v[q.key]
  return out
}
export function decode(o:unknown):Values{
  const v={...defaults}
  if(o&&typeof o==='object')for(const [k,x] of Object.entries(o)){
    const q=byKey.get(k)
    if(q&&typeof x==='number'&&isFinite(x))v[k]=Math.min(q.max,Math.max(q.min,x))
  }
  return v
}
