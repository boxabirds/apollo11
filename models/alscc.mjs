// Kodak Apollo Lunar Surface Close-Up Camera. Reference for the
// telescoping post, pistol grip, hood, cover, pins and fabric pulls
// https://avpreservation.si.edu/object/nasm_A19720842000
// The span of the exposed post is estimated to fit the shelf under
// MESA. The post is partway between the museum's two measured stops.
// The cassette and catches are functional estimates from Apollo 11
// Final Lunar Surface Procedures, p. 3-44 (PDF p. 83).
import {pistol,lanyard,shutter,hoodRadius} from '../src/data/alscc.ts'
const sides=[-1,1]
export function closeupCamera(d){
  d.pipe('iron',[0,.017,0],hoodRadius,.069,.034,32)
  d.cyl('black',[0,.034,0],.069,.005,32)
  for(const k of sides){
    d.cyl('chrome',[k*.016,.032,0],.012,.006,14)
    d.cyl('darkMetal',[k*.016,.029,0],.009,.003,14)
  }
  d.cyl('chalk',[0,.127,0],.074,.19,36)
  d.cyl('steel',[0,.222,0],.078,.014,36)
  d.cyl('black',[0,.228,0],.071,.006,36)
  // Two wire clevises with black fabric pulls, retained by the
  // waist of the camera. The separate red loops are safety wires.
  for(const k of sides){
    const z=k*lanyard.offset,y=lanyard.height
    d.box('steel',[0,.19,z],[.022,.055,.007],.002)
    d.box('iron',[0,.198,z+k*.003],[.015,.031,.01],.002)
    d.rod('chrome',[-.014,y,z],[.014,y,z],.004,12)
    d.rod('brass',[0,.172,z],[0,.172,z+k*.005],.003,10)
    d.box('betaTape',[k*.024,.14,k*.07],[.011,.041,.003],.001,[0,20,0])
    d.rod('chalk',[k*.043,.004,k*.062],[k*.043,.204,k*.062],.003,10)
    d.box('chalk',[k*.061,.143,-k*.042],[.014,.157,.023],.003,[0,k*30,0])
    d.rod('chrome',[k*.061,.206,-k*.032],[k*.072,.206,-k*.055],.003,10)
    d.box('steel',[k*.068,.191,-k*.048],[.009,.04,.013],.002,[0,k*30,0])
    d.tube('red',[[.071*k,.196,-k*.053],[.087*k,.172,-k*.05],[.093*k,.149,-k*.044],
      [.088*k,.138,-k*.037],[.081*k,.144,-k*.032],[.071*k,.194,-k*.04]],.00135,7)
    for(const x of [-.029,.029]){
      const rib=(t)=>[[x-.001,.068*k],[x+.001,.068*k],[x+.001,t*k],[x-.001,t*k]]
      d.loft('chalk',[[.001,rib(.079)],[.051,rib(.069)]])
    }
  }
  d.box('cream',[.073,.096,0],[.004,.043,.042],.0015)
  for(let i=0;i<5;i++)d.box('iron',[.0753,.105-.005*i,.001],[.0008,.001,i===1?.034:.022])
  // Handle centred on the existing right or left glove grip.
  const x=-.094,z=-.045
  d.box('steel',[-.068,.204,z],[.053,.036,.04],.004)
  d.cyl('aluminium',[x,.145,z],.027,.231,20)
  d.cyl('copper',[x,.334,z],.025,.166,20)
  d.cyl('turnMetal',[x,.422,z],.027,.022,20)
  d.cyl('brass',[x,.564,z],.018,.283,20)
  for(const y of [.241,.411,.672,.699])d.cyl('chrome',[x,y,z],.022,.009,16)
  // Rounded cast handle with shallow scallops. The white switch
  // moves independently under the glove.
  const grip=[[0,pistol.left],[.017,pistol.left],[.019,-.069],[.018,-.054],
    [.017,-.035],[.019,-.017],[.0165,-.004],[.019,.012],[.0165,.026],
    [.019,.042],[.0165,.054],[.019,.068],[.022,.082],[.021,.091],[.017,pistol.right],[0,pistol.right]]
  d.lathe('gray',grip,20,[0,pistol.y,z],[0,0,-90])
  d.box('gray',[x,.716,z],[.046,.051,.043],.011)
  for(const u of [-.079,.029,.071])d.rod('darkMetal',[u,.729,z-.021],[u,.729,z+.021],.0017,8)
}
export function stereoTrigger(d){
  d.box('pearl',[0,0,0],[shutter.width,shutter.height,shutter.length],.004)
}
export function goldCover(d){
  d.pipe('chalk',[0,.08,0],.077,.072,.16,32)
  d.cyl('cream',[0,.16,0],.077,.007,32)
  d.pipe('aluminium',[0,.005,0],.08,.071,.01,32)
  for(const k of sides){
    d.rod('cream',[k*.042,.16,0],[k*.042,.206,0],.007,10)
    d.rod('cream',[k*.042,.206,0],[k*.034,.215,0],.007,10)
    d.cyl('chrome',[k*.042,.165,0],.011,.003,14)
    d.box('red',[k*.034,.164,-.034],[.014,.001,.003])
  }
  d.rod('cream',[-.035,.215,0],[.035,.215,0],.007,12)
  for(let i=0;i<4;i++)d.box('iron',[-.003,.164,-.026-.004*i],[i===2?.018:.036,.001,.001])
}
export function coverPull(d){
  const h=-lanyard.tip
  d.tube('black',[[0,0,-.009],[0,-.021,-.016],[0,-.044,-.015],
    [0,-.053,-.006],[0,-.053,.006],[0,-.044,.015],[0,-.021,.016],[0,0,.009]],.0015,8)
  d.box('black',[0,h+.017,0],[.006,.052,.017],.002)
  d.box('dark',[0,h,0],[2*lanyard.radius,.013,lanyard.width],.003)
  d.rod('chrome',[-.004,h+.036,0],[.004,h+.036,0],.002,8)
  for(let i=0;i<3;i++)d.box('dark',[0,h+.008+i*.006,0],[.007,.002,.016])
}
export function goldCassette(d){
  // Take-up spool for 35 mm film and the light seal at its mouth.
  d.cyl('steel',[0,0,0],.023,.052,24)
  d.box('black',[.022,-.002,0],[.016,.04,.019],.002)
  d.box('cream',[0,0,-.023],[.023,.031,.003],.001)
  for(const k of sides)d.cyl('darkMetal',[0,.026*k,0],.026,.005,20)
  d.cyl('chrome',[0,.032,0],.013,.01,14)
  d.cyl('brass',[0,.038,0],.016,.006,14)
  for(const k of sides)d.rod('aluminium',[k*.014,.035,0],[k*.014,.063,0],.003,8)
  d.rod('aluminium',[-.014,.063,0],[.014,.063,0],.003,8)
}
export function goldKnife(d){
  d.cyl('iron',[0,0,0],.009,.064,14)
  d.rod('chrome',[0,.032,0],[.026,.032,0],.005,10)
  d.rod('red',[.026,.032,0],[.026,.057,0],.007,12)
}
export function goldCatch(d){
  d.rod('steel',[0,-.019,0],[0,0,0],.005,10)
  d.rod('chrome',[0,0,0],[.045,0,0],.004,10)
  d.rod('rubber',[.043,0,0],[.063,0,0],.006,10)
}

// Aldrin's flown left thigh. The flap wraps the medial edge. Two
// fastening strips lie just inboard of the pencil sleeves. Dimensions
// are estimated. Local Y points towards the hip, X to the wearer's left.
// https://apollojournals.org/alsj/a11/Aldrinsuit13.jpg
// https://apollojournals.org/alsj/EMUf2-1.gif
export function utilityPocket(d){
  d.box('canvas',[0,-.108,0],[.182,.218,.008],.003)
  d.box('beta',[0,-.108,.086],[.176,.208,.007],.003)
  for(const y of [-.004,-.212]){
    d.box('clothLight',[0,y,.043],[.176,.009,.086],.003)
    d.rod('stitch',[-.088,y,.086],[.085,y,.086],.0037,10)
  }
  for(const k of sides){
    d.box('canvas',[.082,-.108,.043+.02*k],[.008,.214,.046],.002,[0,11*k,0])
    d.box('insulationEdge',[-.023,-.108+.083*k,.091],[.044,.023,.003],.001)
    d.rod('stitch',[-.043,-.108+.083*k,.092],[-.003,-.108+.083*k,.092],.0012,8)
  }
  d.rod('betaTape',[-.087,-.003,.086],[-.087,-.212,.086],.003,8)
  d.rod('betaTape',[.086,0,.086],[.086,-.214,.086],.003,8)
  // Open tops of the two stitched pencil slips and the folded
  // penlight sleeve standing off the outer seam.
  for(const x of [.006,.048]){
    d.box('clothLight',[x,-.108,.095],[.042,.139,.004],.001)
    for(const y of [-.041,-.176])d.rod('stitch',[x-.021,y,.097],[x+.021,y,.097],.0014,8)
  }
  for(const x of [-.015,.027,.069]){
    d.box('betaTape',[x,-.108,.093],[.004,.139,.009],.0015)
    d.rod('stitch',[x,-.039,.098],[x,-.177,.098],.0012,8)
  }
  d.box('clothLight',[.108,-.142,.067],[.006,.103,.043],.002)
  for(const z of [.048,.086])d.box('betaTape',[.097,-.142,z],[.024,.102,.005],.002)
  d.box('beta',[.097,-.193,.067],[.024,.005,.043],.002)
  d.rod('stitch',[.108,-.091,.046],[.108,-.091,.087],.002,8)
}
// Neutral folds for the shelf preview. The live flap uses the same
// width and crease lengths as a continuous piece of sewn cloth.
export function utilityFlap(d){
  d.box('clothLight',[0,0,.046],[.216,.008,.093],.003)
  for(const k of sides)d.rod('stitch',[k*.105,0,.002],[k*.105,0,.093],.002,8)
}
export function utilityTab(d){
  d.box('beta',[0,-.031,.002],[.216,.066,.008],.003)
  d.box('betaTape',[0,-.059,.007],[.214,.008,.004],.002)
  d.rod('stitch',[-.107,-.062,.009],[.107,-.062,.009],.0014,8)
  for(const k of sides)d.box('stitch',[k*.105,-.031,.007],[.004,.066,.003],.001)
  d.box('clothLight',[0,-.062,.012],[.044,.016,.008],.003,[-34,0,0])
  d.rod('betaTape',[-.022,-.066,.018],[.022,-.066,.018],.006,10)
}
