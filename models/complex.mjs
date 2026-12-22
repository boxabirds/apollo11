// Mobile launcher and Pad 39A. The tower, swing-arm pivots and hammerhead
// crane use the horizontal datum and floor elevations in TM X-62812, fig. 8.
import {sides} from './kit.mjs'
import {ingress} from "./ingress.mjs"
function railing(d,x,y,z,w,h=1.12,finish='caution'){
  const n=Math.ceil(w/2)
  for(let j=0;j<=n;j++)d.box(finish,[x-w/2+w*j/n,y+h/2,z],[.04,h,.04])
  for(let j of [.48,1])d.box(finish,[x,y+h*j,z],[w,.045,.043])
  d.box('iron',[x,y+.07,z],[w,.12,.05])
}
function deck(d) {
  // Open flame trench through two storeys of the launcher base.
  for(const [x,z,w,l] of [[-10.57,0,7.5,41.1],[21.63,0,29.62,41.1],[0,13.685,13.64,13.73],[0,-13.685,13.64,13.73]]){
    d.box('iron',[x,-3.82,z],[w,7.6,l])
    d.box('steel',[x,-.14,z],[w+.12,.26,l+.08])
    d.box('black',[x,-7.57,z],[w+.17,.34,l+.13])
  }
  for(const sn of sides){
    d.frame([11.06,0,20.62*sn],sn===1?0:180,()=>{
      d.box('steel',[0,-3.8,0],[50.86,7.45,.26])
      for(let i=-10;i<=10;i++){
        const x=i*2.414
        d.box('iron',[x,-3.84,.23],[.15,7.35,.38])
        for(let j of [0,1]){
          const y=-1.98-j*3.49
          if(i%3===j||i%4===0){
            d.box('dark',[x-.98,y,.16],[1.38,2.63,.16])
            for(let k=0;k<10;k++)d.box('steel',[x-.98,y-1.19+k*.259,.26],[1.22,.109,.14])
          }
        }
      }
      for(let j of [0,-3.75,-7.45])d.box('iron',[0,j,.32],[50.86,.18,.36])
      railing(d,0,.06,0,50.4,1.1,'oxide')
    })
    d.frame([sn>0?36.48:-14.36,0,0],sn*90,()=>{
      for(let i=-8;i<=8;i++){
        d.box('steel',[i*2.45,-3.8,0],[2.37,7.51,.26])
        d.box('iron',[i*2.45-1.22,-3.8,.14],[.22,7.51,.43])
      }
      railing(d,0,.01,0,40,1.1,'oxide')
      d.box('iron',[0,-3.76,.27],[41,.19,.32])
    })
  }
  d.circle(4,()=>{
    for(const sign of sides) {
      d.rod('steel',[0,3.18,5.3],[1.9*sign,0,7.68],.36,8)
      d.rod('dark',[0,2.94,5.44],[.26*sign,.1,8.52],.29,8)
    }
    d.box('darkMetal',[0,2.83,5.52],[1.78,.95,1.77],.16)
    d.cyl('steel',[0,2.58,5.81],.53,2.4,24,[0,0,90])
    d.box('iron',[0,.3,7.8],[4.8,.56,3.18])
    d.box('rust',[0,3.47,5.4],[.76,.42,.91])
  },45)
  for(const a of [20,157,250])d.frame([0,0,0],a,()=>{
    d.box('iron',[0,2.16,8.2],[1.73,4.4,1.37],.23,[-7,0,0])
    d.box('steel',[0,4.54,6.96],[1.92,1.24,3.44],.09)
    d.box('rust2',[0,4.62,5.27],[1.4,.83,.44])
    for(const sign of sides)d.tube('aluminium',[[.43*sign,.04,9.3],[.43*sign,3.9,8.95],[.43*sign,4.6,8.72],[.43*sign,4.7,6.22]],.112)
  })
  for(const side of sides)for(let j=0;j<6;j++){
    const z=(11+j*.68)*side
    d.tube(j%2?'steel':'aluminium',[[28,-4,z],[27,.53,z],[25,.67,z],[5,.67,z],[2,.62,z],[0,.62,z-side*.64],[-1,.62,z-side*2.6]],.158)
  }
}
// Repeated 20 ft steel bay, with cross-bracing, stairwell, protected lift
// and service lines. One WebGPU instanced draw per bay family.
function bay(d,open=false){
  const width=12.192,h=6.096,r=width/2
  d.box('rust2',[0,.055,0],[width+.13,.26,width+.13])
  d.box('oxide',[0,h*.5,-.77],[4.52,h,5.11])
  if(open)d.frame([-2.266,0,0],-90,()=>{
    d.box('dark',[0,1.39,0],[2.566,2.815,.103])
    for(const k of sides){
      d.box('steel',[k*.578,1.415,.038],[1.149,2.493,.043])
      d.box('iron',[k*1.213,1.45,.083],[.112,2.625,.108])
      for(let i=0;i<4;i++)d.box('darkMetal',[k*(i*.222+.241),1.46,.059],[.009,2.372,.006])
      d.box('dark',[k*.448,1.755,.059],[.486,.483,.011])
      d.box('window',[k*.448,1.755,.063],[.428,.416,.013])
      d.box('cream',[k*.584,2.302,.064],[.634,.016,.008])
      d.box('dark',[k*1.533,1.414,.082],[.232,.414,.143])
      for(let j=0;j<2;j++)d.cyl(j?'green':'rubber',[k*1.533,1.337+j*.157,.147],.045,.063,12,[90,0,0])
      d.cyl('steel',[k*1.704,1.916,.098],.034,3.557,12)
    }
    d.box('armRed',[0,2.647,.076],[2.518,.131,.133])
    d.box('dark',[0,2.845,.056],[1.227,.176,.122])
    d.box('lamp',[0,2.843,.121],[1.163,.113,.054])
  })
  for(const k of sides) {
    d.box('iron',[k*1.04,1.94,1.83],[1.84,3.53,.28])
    d.box('steel',[k*1.04,1.88,1.99],[1.65,3.21,.04])
    d.box('dark',[k*1.04,1.88,2.02],[.053,3.19,.057])
    d.box('lamp',[k*1.04,3.75,2],[1.22,.14,.11])
    d.box('caution',[k*2.41,.62,2.01],[.12,1.09,.13])
  }
  d.circle(4,i=>{
    const gate=open&&i===3
    d.box('gantry',[r,h/2,r],[.57,h,.54])
    d.box('primer',[r,h/2,r+.32],[.73,h,.10])
    d.box('rust',[r,h/2,r-.32],[.73,h,.1])
    if(gate){
      d.box('armPaint',[0,-.097,r],[width+.4,.38,.32])
      d.box('grating',[0,.143,r-.122],[2.055,.088,.827])
      d.box('warning',[0,.191,r-.637],[2.18,.013,.233])
      d.box('steel',[0,2.926,r-.159],[2.75,.113,.652])
      d.box('lamp',[0,2.837,r-.163],[1.42,.062,.193])
    }else d.box('oxide',[0,.13,r],[width+.4,.52,.32])
    for(const y of gate?[-.13]:[-.13,.42])d.box('gantry',[0,y,r],[width+.58,.09,.61])
    d.rod('oxide',[-r,.45,r],[0,h-.07,r],.209,4)
    d.rod('oxide',[r,.45,r],[0,h-.07,r],.209,4)
    if(gate){
      for(const k of sides){
        d.box('armPaint',[k*1.264,h*.45,r],[.174,h*.9,.148])
        d.box('rust',[k*1.174,h*.45,r],[.02,h*.9,.237])
        d.box('armRed',[k*1.328,h*.45,r],[.02,h*.9,.237])
        d.box('gantry',[k*1.357,2.69,r],[.39,.351,.25])
        d.box('steel',[k*1.317,1.46,r],[.325,.419,.185])
        d.box('amber',[k*1.321,1.532,r+.09],[.176,.094,.042])
      }
      d.box('rust',[0,4.303,r],[.2,3.57,.21])
      d.box('gantry',[0,2.631,r],[2.771,.185,.185])
    }else d.box('rust',[0,h/2,r],[.2,h,.21])
    d.box('gantry',[0,h-.36,r],[.95,.84,.24])
    d.box('primer',[r,.62,r+.31],[.67,.61,.092])
    for(let y=1.3;y<h;y+=1.8)d.box('rust',[r,y,r+.36],[.72,.16,.07])
    if(gate){
      for(const k of sides)railing(d,k*3.429,.24,r-.49,4.58,1.08,'gantry')
    }else railing(d,0,.24,r-.49,width-.63,1.08,'gantry')
  })
  // Steam, purge, cryogen and electrical risers
  for(let side of sides)for(let j=0;j<9;j++){
    const x=side*(5.09-.49*(j%2)),z=-5.32+j*.774,radius=[.12,.239,.08,.214,.139,.118,.228,.093,.219][j]
    if(open&&side<0&&Math.abs(z)<1.34){
      const other=z<0?-1.48-j*.007:1.75+(j-7)*.55
      d.tube(j%2?'steel':'aluminium',[[x,0,other],[x,3.422,other],[x,4.12,z],[x,h,z]],radius,14)
      continue
    }
    d.cyl(j%4===0?'rust':j%2===0?'aluminium':'steel',[x,h*.5,z],radius,h,12)
    d.cyl('iron',[x,.74,z],radius+.054,.147,12)
    d.box('oxide',[side*5.35,3.15,z],[1.48,.13,.22])
  }
  for(let j=0;j<2;j++){
    const xp=2.9*(1-j*2)
    for(let step=0;step<16;step++)d.box('steel',[xp+step*.155*(j*2-1),j*h*.5+.24+step*.19,4.23],[.245,.072,1.51])
    for(const sign of sides) {
      const z=4.23+sign*.81
      d.rod('oxide',[xp,.1+j*h*.5,z],[xp*.125,3.21+j*h*.5,z],.117,4)
      d.rod('caution',[xp,1.12+j*h*.5,z],[xp*.125,4.23+j*h*.5,z],.039)
    }
    d.box('oxide',[xp*.126,3.23+j*h*.5,4.23],[1.22,.16,1.66])
  }
  d.box('steel',[0,1.83,-5.08],[6.21,3.31,1.44],.13)
  d.box('dark',[0,1.73,-5.85],[5.82,2.72,.17])
  for(let j=0;j<10;j++)d.box('iron',[0,.41+j*.282,-5.98],[5.92,.096,.2])
  for(const sign of sides){
    d.box('lamp',[sign*4.4,5.75,4.5],[1.93,.11,.3])
    d.box('amber',[sign*6.34,1.68,6.34],[.11,.1,.1])
  }
}
function base(d){
  d.circle(4,()=>{
    d.rod('rust',[11.35,0,11.35],[6.1,30.48,6.1],.752,4)
    d.rod('gantry',[11.68,0,11.68],[6.41,30.4,6.41],.32,4)
    d.rod('oxide',[2.35,0,11.35],[.17,30.38,6.1],.48,4)
    for(let j=0;j<5;j++){
      const y=j*6.096,r=11.35-j*1.05
      d.box('gantry',[0,y,r],[2*r,.64,.54])
      for(const sn of sides)d.rod('oxide',[sn*r,y,r],[0,y+6.096,r-1.05],.286,4)
    }
    d.box('iron',[11.35,.53,11.35],[2.23,1.08,2.23])
  })
}
function umbilical(d){
  // Arm pivot is (0,0,0), service head faces -X.
  const len=12.55
  for(const k of sides){
    const z=k*1.34
    d.box('oxide',[-len/2,-.86,z],[len,.31,.31])
    d.box('primer',[-len/2,1.63,z],[len,.21,.18])
    for(let i=0;i<=6;i++){
      const x=-len*i/6
      d.box('gantry',[x,.42,z],[.18,2.64,.24])
      if(i<6)d.rod('oxide',[x,i%2?-.73:1.51,z],[x-len/6,i%2?1.51:-.73,z],.102,4)
    }
    d.rod('steel',[-9.84,1.61,z],[.24,3.8,z],.074)
    d.box('rust',[0,1.16,z],[.58,5.38,.62])
    railing(d,-len/2,-.64,z,len,1.1,'caution')
    d.cyl('iron',[-.24,.9,z],.275,5.53,16)
  }
  d.box('iron',[-len/2,-.77,0],[len,.19,2.81])
  for(let j=0;j<6;j++){
    const z=-1.11+j*.43
    d.rod(j%2?'aluminium':'steel',[1.82,.24,z],[-len,.24,z],j%2?.128:.167)
    for(let i=0;i<5;i++)d.rod('iron',[-1-2.64*i,.24,z],[-1.14-2.64*i,.24,z],.203,8)
  }
  d.box('iron',[-len,.37,0],[1.02,2.19,3.06],.1)
  d.box('steel',[-len-.347,.47,0],[.68,2.43,2.11],.15)
  d.box('rubber',[-len-.733,.46,0],[.25,1.79,1.73],.11)
  for(const s of sides)d.box('amber',[-len,1.81,s*1.3],[.21,.22,.21])
}
function crane(d){
  d.box('gantry',[0,-.12,0],[13,.56,13])
  d.cyl('rust',[0,.72,0],4.84,1.33,32)
  d.cyl('caution',[0,1.63,0],4.63,1.06,32)
  d.box('caution',[4.28,3.29,0],[11.61,2.94,5.5],.24)
  d.box('dark',[8.58,3.15,0],[3.67,2.69,5.76])
  d.box('oxide',[9.72,3.23,0],[2.31,3.53,6.18])
  d.box('caution',[-1.33,3.89,3.68],[3.31,3.6,2.51],.16)
  d.box('glass',[-1.52,4.48,3.78],[3.14,1.71,2.45],.095)
  d.box('caution',[-1.5,5.74,3.68],[3.83,.24,2.87])
  // Apollo 11 press kit, Mobile Launcher. The 85 ft radius is to the
  // hook. Keep a short tip beyond it and taper the truss over 11 bays.
  const reach=85*.3048,bays=11,pitch=(reach+.6)/bays,drop=2.38/bays
  // The jib truss is red like the tower. The cab and counterweight housing stay yellow (KSC-69PC-241, -442).
  for(const k of sides) {
    const z=k*1.78
    for(let i=0;i<bays;i++){
      const x=-i*pitch,y=3.34-i*drop
      d.box('gantry',[x-pitch/2,2,z],[pitch+.05,.27,.27])
      d.rod('gantry',[x,2+y,z],[x-pitch,2+y-drop,z],.16,6)
      d.rod('gantry',[x,i%2?2:2+y,z],[x-pitch,i%2?2+y-drop:2,z],.097,4)
      d.box('gantry',[x,2,0],[.14,.17,3.59])
    }
    d.rod('iron',[-4,6.2,z],[-10*pitch,5.34-10*drop,z],.036)
    d.rod('black',[-2.77,6.47,z],[-5*pitch,5.34-5*drop,z],.029)
    railing(d,4.1,4.92,z*1.41,11.61)
  }
  d.cyl('chalk',[1.5,7,0],.51,5.02,24)
  d.cone('iron',[1.5,16.9,0],.24,.044,15.98,16)
  d.ball('redLamp',[1.5,24.99,0],[.146,.19,.146],12,8)
  for(const k of sides)d.rod('iron',[-reach,2,k*.56],[-reach,-2.4,0],.033)
  d.box('dark',[-reach,-2.6,0],[.56,.79,.52])
}
function pad(d){
  // +X points north towards the LUT. The hardstand is 390 ft by 325 ft
  // and the flame trench is 58 ft wide, 450 ft long and 42 ft deep (press
  // kit pp.170–171). The vehicle stands over the middle of the trench.
  // Where the south mouth meets the crawlerway is an estimate: the median
  // is drawn as an apron climbing from the trench floor to the ramp.
  // The slopes are paved, and the ramp narrows from the hardstand to the
  // 131 ft crawlerway at the perimeter road: USDA frame CYS-1KK-113, 1969.
  const trench=8.84,top=-14.31,floor=-27.1,mouth=68.6,edge=59.5,toe=92
  const half=(l,r,w,c,k)=>[[l,trench],[r,trench],[r,w-c],[r-c,w],[l+c,w],[l,w-c]].map(([x,z])=>[x,k*z])
  const grade=x=>-14.427-(-edge-x)*.0494
  // Ramp: south end, crest and north end, half width at the crest, at the
  // foot of its slope there, and at the south end.
  const south=-420,crest=-60,north=-20,brow=51,foot=77.7,narrow=26
  for(const k of sides){
    d.loft('padConcrete',[[-33,half(-toe,toe,78,19,k)],[-16.01,half(-edge,edge,51,11,k)],[top,half(-edge,edge,51,11,k)]])
    // Paired crawler tracks approach from the south at a five percent grade.
    d.loft('padConcrete',[
      [-32.21,[[south,trench],[north,trench],[north,foot],[crest,foot],[south,narrow]].map(([x,z])=>[x,k*z])],
      [-14.427,[[crest-.5,trench],[north,trench],[north,brow],[crest,brow],[crest-.5,brow]].map(([x,z])=>[x,k*z])]])
  }
  d.panel('refractory',[[-mouth,floor],[toe,floor],[135,-32.5],[135,-33],[-mouth,-33]],0,2*trench+.4)
  d.panel('padConcrete',[[-420,-33],[-420,-32.21],[-135,grade(-135)],[-mouth,floor],[-mouth,-33]],0,2*trench+.4)
  d.box('refractory',[0,floor+.06,0],[2*mouth,.12,2*trench-.5])
  for(const k of sides){
    d.box('padConcrete',[0,-12.969,k*10.3],[2*edge,2.802,2.75])
    d.box('iron',[0,-11.546,k*10.3],[2*edge,.195,2.95])
    d.box('padConcrete',[40,-11.08,k*17.4],[32,6.47,8.96])
    for(let i=0;i<8;i++){
      const x=-52+i*14.9
      d.cyl('iron',[x,-8.64,k*44.41],.064,11.28,8)
      d.box('aluminium',[x,-3.08,k*44.41],[1.04,.54,.17])
      d.box('cream',[x,-3.06,k*44.24],[.92,.43,.061])
      d.box('steel',[x,-14.17,k*39.34],[.022,.276,19.63])
    }
    for(let x of [-11,13,34]){
      d.box('iron',[x,-10.87,17*k],[3.06,7.21,3.09])
      d.box('steel',[x,-13.65,17*k],[4.01,1.67,4.17])
    }
    // Side arrays of equipment and the sloping conduits over the berm.
    for(let j=0;j<4;j++){
      d.box('warmGlass',[30+j*7,-8.083,22*k],[3.426,.334,.063])
      d.box('dark',[30+j*7,-11.764,21.924*k],[3.641,3.035,.096])
      d.cyl('steel',[30+j*7,-6.44,17.6*k],.633,2.951,14)
      d.rod('aluminium',[40+j*.8,-13.98,46*k],[40+j*.8,-31.41,80*k],.219,8)
      d.box('iron',[40+j*.8,-13.883,34.711*k],[.414,.569,22])
    }
    d.box('iron',[28,-14.17,k*25.5],[58,.207,.777])
    d.box('steel',[28,-14.12,k*26.5],[56,.23,.487])
    d.box('aluminium',[28,-14.11,k*27.3],[58,.28,.519])
    // Remote storage and the exposed pipe runs crossing the green.
    const x=k>0?256:264,z=k>0?373:-404
    d.cyl('padConcrete',[x,-31.91,z],36,.454,28)
    d.ball('chalk',[x,-15.07,z],[11.74,11.74,11.74],32,20)
    for(let j=0;j<8;j++){
      const t=j*Math.PI/4,dx=Math.sin(t),dz=Math.cos(t)
      d.cyl('cream',[x+dx*9.26,-25.989,z+dz*9.26],.553,12.08,10)
      d.rod('iron',[x+dx*9.26,-30.85,z+dz*9.26],[x+Math.sin(t+.785)*9.26,-20.42,z+Math.cos(t+.785)*9.26],.124,6)
    }
    d.ring('steel',[x,-14.97,z],11.72,.193,32,6)
    d.cyl('steel',[x,-2.676,z],1.71,1.437,16)
    d.box('chalk',[x+9,-27.434,z-k*16],[12.6,8.99,8.61])
    d.box('steel',[x+9,-22.872,z-k*16],[13.37,.548,9.777])
    for(let j=0;j<3;j++){
      d.rod('chalk',[x,-30.819,z-k*7.2+j*1.27],[25,-30.819,k*64+j*1.27],.31,9)
      d.rod('steel',[25,-30.819,k*64+j*1.27],[25,-12.41,k*47+j*1.27],.307,9)
    }
    d.rod('iron',[x-k*22,-32,z+12],[x-k*22,10,z+12],.199,8,.071)
    d.box('padConcrete',[0,-11.239,k*16.65],[68,6.149,15.62])
    d.rod('iron',[-416,-31.941,23.6*k],[-58,-14.394,23.6*k],.141)
    d.box('riverRock',[-238.6,-23.2,k*15.1],[358,.261,12.224],0,[0,0,2.83])
    for(let j=0;j<15;j++)d.box('iron',[-62-j*21,-15.095-j*1.037,23.4*k],[.133,1.66,.139])
  }
  // The press kit gives the trench and deflector the same 42 ft height.
  // The wedge models the exposed refractory concrete over its steel core.
  d.panel('refractory',[[-12,floor],[-1,top],[1,top],[12,floor]],0,2*trench-.4)
}
// What stands on the plain round Pad 39A: the equipment inside the perimeter
// fence, in the pad's axes. Plan positions are read from USDA frame
// CYS-1KK-113. Heights and shapes are estimates from launch photographs.
const plain=-31.95
function padYard(d){
  // Holding pond walls, north-east and north-west.
  for(const [x,z,turn] of [[280,125,0],[235,-160,40]])d.frame([x,plain,z],turn,()=>{
    for(const k of sides){
      d.box('padConcrete',[0,.35,k*19],[38.8,.7,.8])
      d.box('padConcrete',[k*19,.35,0],[.8,.7,38.8])
    }
  })
  // RP-1: three tanks of 86,000 gal lie side by side (press kit).
  for(let j=0;j<3;j++){
    const x=-118-j*9,z=-222+j*14
    d.cyl('chalk',[x,plain+3.6,z],2.45,18,20,[0,0,90])
    for(const k of sides)d.box('padConcrete',[x+k*6.2,plain+.7,z],[1.1,1.6,4.6])
  }
  d.box('farSteel',[-172,plain+2.6,-250],[16,5.2,9])
  d.box('farWhite',[-196,plain+2.2,-268],[22,4.4,8])
  // Camera stations: mounds of fill with a blockhouse or a braced tower.
  // The press kit counts sixty television cameras; these ten are the ones
  // that stand clear of the launcher.
  for(const [x,z,h] of [[118,190,9],[150,-120,9],[-52,232,7],[-60,-300,7],[-212,120,9],[-245,-128,9],[322,40,12],[300,-250,12],[118,330,7],[-300,190,12]]){
    for(const i of sides)for(const j of sides)d.rod('farSteel',[x+i*1.7,plain,z+j*1.7],[x+i*1.1,plain+h,z+j*1.1],.09,5)
    for(let y=0;y<h-2.9;y+=3)for(const i of sides){
      d.rod('farSteel',[x-1.6,plain+y,z+i*1.6],[x+1.4,plain+y+3,z+i*1.4],.05,4)
      d.rod('farSteel',[x+i*1.6,plain+y,z+1.6],[x+i*1.4,plain+y+3,z-1.4],.05,4)
    }
    d.box('farSteel',[x,plain+h,z],[2.9,.16,2.9])
    d.box('farWhite',[x,plain+h+.75,z],[1.5,1.1,1])
    d.box('farWhite',[x+4.6,plain+1.4,z+2],[4.8,2.8,2.6])
  }
  // Trailers and vans at the foot of the slope.
  for(const [x,z,turn] of [[44,90,10],[-34,92,-6],[30,-94,4],[-22,-99,14],[4,-110,0]])d.frame([x,plain,z],turn,()=>{
    d.box('farWhite',[0,1.95,0],[7.4,2.6,2.44])
    for(const i of sides)d.cyl('farBlack',[i*2.4,.5,0],.5,2.5,10,[90,0,0])
  })
  // Floodlight masts at the corners of the hardstand's foot.
  for(const [x,z] of [[96,88],[96,-88],[-96,92],[-96,-92]]){
    d.rod('farSteel',[x,plain,z],[x,plain+27,z],.42,8,.18)
    d.box('farSteel',[x,plain+27,z],[.4,2.6,4.6])
    for(let j=-1;j<=1;j++)for(const i of sides)d.box('farWhite',[x-Math.sign(x)*.3,plain+27+i*.65,z+j*1.45],[.25,.95,.95])
  }
}
// Vehicle Assembly Building, launch control centre and the mobile launchers'
// park, 5 km from the pad. Origin: middle of the high bays, on the ground.
// 716 by 518 ft and 525 ft high are the usual published figures. The plan
// of the lower blocks and the pattern of black panels are estimates.
function assembly(d){
  const long=134.7,wide=157.9,high=160
  d.box('farWhite',[0,high/2,0],[long,high,wide])
  d.box('farWhite',[-long/2-41.8,32,0],[83.6,64,134])
  d.box('farBlack',[0,high+.4,0],[long-3,.8,wide-3])
  for(const k of sides){
    // Two high-bay doors a side, inverted T.
    for(const j of sides){
      d.box('farSteel',[j*33,69.5,k*(wide/2+.3)],[21.6,139,.9])
      d.box('farSteel',[j*33,17.4,k*(wide/2+.4)],[46,34.7,.9])
      d.box('farBlack',[j*33,148,k*(wide/2+.3)],[30,10,.7])
    }
    d.box('farBlack',[0,high/2,k*(wide/2+.3)],[7,high,.6])
    for(const j of sides)d.box('farBlack',[j*(long/2-4),high/2,k*(wide/2+.3)],[6,high,.6])
    d.box('farBlack',[long/2+.3,high/2,k*(wide/2-9)],[.6,high,13])
    d.box('farBlack',[-long/2-.3,112,k*(wide/2-9)],[.6,96,13])
  }
  d.box('farBlack',[long/2+.3,high/2,0],[.6,high,24])
  d.box('farWhite',[-30,12,wide/2+75],[115,23,55])
  d.box('farBlack',[-30,17,wide/2+103],[108,6,1])
}
export const launchSite={deck,bay,entryBay:d=>bay(d,true),base,umbilical,...ingress,crane,pad,padYard,assembly}
