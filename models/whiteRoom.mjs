import {sides,around,arc,bareMetal,dressed} from './kit.mjs'
const axial=[0,0,90],lateral=[90,0,0]
function fasteners(d,x0,y0,z0,w,h){
  for(const s of sides){
    const count=Math.max(2,Math.floor(w/.14))
    for(let j=0;j<=count;j++)d.cyl('steel',[x0,y0+s*h*.5,z0+w*(j/count-.5)],.005,.009,6,axial)
    for(let j=1;j<h/.135;j++)d.cyl('steel',[x0,y0-h*.5+j*.135,z0+s*w*.5],.005,.009,6,axial)
  }
}
// Gauge face normal is +X. A hand-painted scale is legible at arm's length.
function gauge(d,x,y,z,r,angle,dial=false){
  d.frame([x,y,z],0,()=>{
    d.cyl('black',[0,0,0],r,.064,36,axial)
    d.cyl('aluminium',[.035,0,0],r*.93,.019,36,axial)
    d.cyl('cream',[.047,0,0],r*.878,.006,38,axial)
    d.ring('rubber',[.051,0,0],r*.862,r*.046,36,6,axial)
    if(dial)around(60,(a,i)=>{
      d.frame([0,0,0],[a,0,0],()=>{
        d.box('black',[.051,r*.727,0],[.002,r*(i%5?.09:.162),r*(i%5?.018:.052)])
      })
    })
    d.frame([0,0,0],[angle,0,0],()=>d.box(dial?'dark':'red',[.055,r*.274,0],[.006,r*.861,r*.066]))
    if(dial)d.frame([0,0,0],[208,0,0],()=>d.box('black',[.061,r*.178,0],[.007,r*.626,r*.075]))
    d.cyl('black',[.065,0,0],r*.068,.013,10,axial)
    d.box('dark',[.051,-r*.325,0],[.002,r*.057,r*.312])
  })
}
function panel(d){
  d.box('instrumentBlue',[0,0,0],[.342,1.016,.928],.014)
  d.box('instrumentBlue',[.169,.012,0],[.013,.938,.866])
  d.box('instrumentBlue',[.179,.012,0],[.019,.925,.854],.004)
  fasteners(d,.19,.012,0,.819,.89)
  for(const s of sides){
    gauge(d,.215,.226,s*.195,.135,s*61)
    for(let j=0;j<3;j++){
      const z=.195*s+(j-1)*.09
      d.cyl('black',[.204,-.012,z],.032,.041,16,axial)
      d.cyl(j===1?'green':'red',[.23,-.012,z],.021,.014,16,axial)
      d.cyl('aluminium',[.213,-.141,z],.028,.046,14,axial)
      d.rod('steel',[.228,-.141,z],[.279,-.114,z],.008)
      d.box('cream',[.194,-.211,z],[.009,.026,.065])
    }
    d.box('rubber',[.203,-.34,s*.199],[.039,.087,.279])
    for(let j=-1;j<=1;j++) {
      d.cyl('steel',[.242,-.34,s*.199+.085*j],.026,.043,12,axial)
      d.cyl('gap',[.269,-.34,s*.199+.085*j],.019,.014,12,axial)
    }
    for(let j=0;j<3;j++)d.box('dark',[.192,.009-j*.012,s*.19],[.003,.004,.22])
  }
  for(const k of [-1,1])for(const j of [-1,1]){
    const sk=k*.199+j*.085
    d.tube(j>0?'black':'aluminium',[[.27,-.34,sk],[.314,-.34,sk],[.342,-.36,sk],[.358,-.436,sk],[.365,-.574,sk],[.342,-.632,sk],[.27,-.694,sk],[.179,-.735,sk]],.012,10)
    d.cyl('brass',[.282,-.34,sk],.02,.042,12,axial)
  }
}
function lightPanel(d){
  d.box('iron',[0,.067,0],[1.664,.094,.416],.02)
  d.box('steel',[0,.018,0],[1.613,.046,.384],.015)
  d.box('porcelain',[0,.002,0],[1.577,.037,.332])
  for(let j=-1;j<=1;j++)d.cyl('warmGlass',[0,-.029,j*.097],.031,1.493,12,axial)
  for(let j=-18;j<=18;j++)d.box('steel',[.042*j,-.066,0],[.004,.006,.341])
  for(let j=-3;j<=3;j++)d.box('iron',[0,-.064,j*.056],[1.547,.005,.003])
  for(const k of sides)d.box('porcelain',[k*.797,-.019,0],[.044,.113,.361],.011)
}
// Clean-room floor, door jambs, wall cupboards and equipment. The apparatus
// is positioned from Apollo-era KSC photos, not a surveyed room plan.
function whiteRoom(d){
  d.box('nonskid',[-14.893,.146,0],[3.56,.023,1.233],.008)
  d.box('warning',[-12.97,.074,0],[.486,.024,1.296],0,[0,0,-16.3])
  d.box('aluminium',[-13.232,.157,0],[.113,.012,1.299],.005)
  d.box('steel',[-13.547,.157,0],[.041,.008,1.28])
  for(const k of sides){
    d.box('steel',[-14.895,.153,.631*k],[3.563,.019,.033])
    d.box('chrome',[-13.207,1.284,k*.652],[.241,2.342,.053],.011)
    d.box('rubber',[-13.08,1.275,k*.648],[.048,2.358,.043],.012)
    d.box('porcelain',[-13.064,1.275,k*.692],[.057,2.409,.077],.009)
    d.box('porcelain',[-13.151,2.365,k*.559],[.229,.245,.054],0,[k*45,0,0])
    d.box('steel',[-13.068,1.04,k*.831],[.063,.562,.069],.014)
    d.tube('chrome',[[-13.023,.816,k*.83],[-12.938,.816,k*.83],[-12.912,.842,k*.83],[-12.912,1.224,k*.83],[-12.938,1.249,k*.83],[-13.023,1.249,k*.83]],.018,12)
    fasteners(d,-13.103,1.336,k*1.308,1.09,2.52)
    d.cyl('porcelain',[-13.069,2.039,.958*k],.106,.074,24,axial)
    d.cyl('iron',[-13.012,2.039,.958*k],.088,.057,24,axial)
    d.cyl(k===1?'green':'amber',[-12.983,2.039,.958*k],.064,.054,22,axial)
    d.ring('steel',[-12.948,2.039,.958*k],.073,.008,28,6,axial)
    d.box('porcelain',[-13.11,.303,k*1.347],[.094,.31,.998],.013)
    for(let j=0;j<4;j++){
      d.box('steel',[-13.58-j*.861,1.467,k*1.895],[.036,2.632,.048])
      d.box('porcelain',[-13.58-j*.861,1.467,k*1.876],[.018,2.632,.054])
    }
    d.box('porcelain',[-14.775,.613,k*1.606],[2.678,.956,.552],.037)
    d.box('steel',[-14.78,1.097,k*1.607],[2.758,.057,.59],.018)
    for(let j=0;j<4;j++){
      const x=-13.77-.67*j
      d.box('console',[x,.616,k*1.325],[.643,.856,.013])
      d.box('cream',[x,.616,k*1.312],[.632,.842,.037],.009)
      d.box('steel',[x,.924,k*1.289],[.174,.062,.012])
      d.cyl('chrome',[x,.934,k*1.249],.016,.147,12,axial)
      for(const s of sides)d.cyl('aluminium',[x+s*.061,.931,k*1.27],.014,.056,10,lateral)
      d.box('dark',[x,.801,k*1.291],[.154,.036,.013])
      d.box('porcelain',[x,.801,k*1.281],[.135,.023,.016])
    }
    d.frame([-15.017,2.877,.91*k],0,()=>lightPanel(d))
    for(let j=0;j<3;j++){
      d.box('steel',[-13.81-j*1.07,2.912,1.519*k],[.673,.086,.362],.021)
      for(let n=0;n<12;n++)d.box('porcelain',[-13.81-j*1.07+(n-5.5)*.051,2.869,k*1.51],[.037,.031,.31],0,[0,0,16])
    }
    d.cyl('duct',[-16.244,1.775,k*1.101],.128,2.051,24)
    d.tube('porcelain',[...arc(6,t=>[-16.244,2.674+.24*Math.sin(t*Math.PI/2),(.861+.24*Math.cos(t*Math.PI/2))*k]),[-16.244,2.914,.147*k]],.127,16)
    for(const y of [.79,1.2,2.31,2.78]){
      d.cyl('aluminium',[-16.244,y,1.101*k],.137,.029,20)
      d.cyl('orange',[-16.244,y+.031,1.101*k],.132,.026,20)
    }
    for(const x of [-16.584,-16.389])d.cyl('porcelain',[x,1.576,k*1.351],.083,2.775,18)
    d.box('porcelain',[-16.811,1.668,k*.916],[.724,2.547,.123])
    d.box('porcelain',[-16.966,2.724,k*.421],[.785,.245,.981])
    d.box('iron',[-16.164,.838,k*.797],[.067,1.25,.054])
    d.tube('chrome',[[-16.316,1.396,.801*k],[-16.143,1.419,.801*k],[-16.113,1.391,.801*k],[-16.113,.881,.801*k],[-16.13,.841,.801*k],[-16.302,.804,.801*k]],.026,14)
  }
  d.box('porcelain',[-13.15,2.415,0],[.221,.087,1.396],.022)
  d.box('iron',[-13.058,2.388,0],[.042,.039,1.339])
  d.box('porcelain',[-15.067,2.963,0],[3.411,.052,1.141],.013)
  for(let j=0;j<6;j++)d.box('gray',[-13.508-j*.575,2.934,0],[.012,.008,1.118])
  d.frame([-15.577,1.724,1.684],90,()=>panel(d))
  d.frame([-14.28,1.721,-1.711],-90,()=>panel(d))
  gauge(d,-16.422,2.165,-1.578,.227,342,true)
  for(let j=-1;j<=1;j++){
    const z=-1.558+j*.138
    d.cyl('iron',[-16.4,1.807,z],.037,.076,16,axial)
    d.cyl(j===0?'black':'red',[-16.35,1.807,z],.028,.041,10,axial)
  }
  d.tube('rubber',[[-14.235,2.711,1.89],[-14.277,2.613,1.629],[-14.34,2.665,.721],[-14.524,2.728,-.333],[-14.754,2.931,-1.228]],.019,10)
  d.tube('duct',[[-14.571,2.798,-1.89],[-14.637,2.509,-1.676],[-14.812,1.632,-1.461],[-14.908,1.417,-1.459],[-15.108,1.234,-1.66]],.069,14)
  // The hatch sill stands 0.77 m above this floor, and the crew's walk climbs it in
  // four rises. No photograph found shows these steps, so they are left plain white,
  // like the block below the hatch in KSC-69PC-338, without invented stripes.
  for(let j=0;j<4;j++){
    d.box('porcelain',[-16.308+j*.246,1.073-.256*j,0],[.266,.214,1.367])
    d.box('steel',[-16.31+j*.246,1.187-.256*j,0],[.297,.041,1.417],.013)
    d.box('porcelain',[-16.321+j*.246,1.216-.256*j,0],[.225,.023,1.351],.008)
  }
  // A posted sheet with a red tab above the hatch, as in KSC-69PC-338.
  d.box('chalk',[-16.036,2.69,0],[.006,.3,.23])
  for(let j=0;j<9;j++)d.box('gray',[-16.032,2.795-j*.024,-.012*(j%3)],[.002,.006,.17-.04*(j%3)])
  d.box('red',[-16.031,2.845,0],[.004,.03,.05])
}
// Colours from NASA photographs S69-25884 and S69-35316 (Apollo 9 and 10, the
// same room). They show plain metal clamps round the ducts, not orange bands.
const roomFinishes={...bareMetal,iron:'roomGrey',porcelain:'roomWhite',cream:'roomWhite',gray:'roomGrey',
  nonskid:'floorPlate',orange:'millSteel'}
export const white=dressed(roomFinishes,{whiteRoom})
