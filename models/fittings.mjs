import {ports} from '../src/data/umbilicals.ts'

// A7L front cluster. Local Y is the coupling axis. References include
// ALSJ photographs 20050929-011, 012, 013, 014, 016 and 039.
// Photo-plane contact positions approximate the insert seen in 011.
// They describe the visible surface only, without a pinout.
const pins=[[78,148],[70,177],[62,209],[54,242],[46,276],[80,268],[88,237],
  [111,262],[115,228],[125,195],[159,187],[153,217],[142,247],[175,239],
  [162,271],[196,263],[103,291],[128,314],[155,308],[188,299],[119,330],
  [150,340],[178,331],[141,369],[174,362],[205,352],[237,343],[266,332],
  [239,220],[228,255],[268,214],[254,157],[231,132],[276,180],[299,205]]
const holes=[[113,135],[143,127],[175,119],[205,113],[105,169],[137,160],
  [168,151],[199,142],[193,175],[225,165],[97,203],[73,299],[99,324],
  [124,347],[136,282],[209,230],[185,207],[216,198],[249,190],[266,243],
  [225,286],[216,317],[250,309],[257,277],[281,300],[288,268],[294,235]]
function electrical(d){
  d.pipe('steel',[0,.021,0],.018,.0115,.026,24)
  d.ring('chrome',[0,.034,0],.0139,.0025,24)
  d.ring('titanium',[0,.026,0],.0179,.0018,24)
  d.cyl('pinScreen',[0,.028,0],.0125,.001,24)
  const pos=([x,y],h)=>[(x-174)*.000076,h,(y-245)*.000076]
  for(const p of holes)d.cyl('darkMetal',pos(p,.0286),.00051,.00032,6)
  for(const p of pins)d.cyl('brass',pos(p,.03043),.00043,.0042,6)
}
function lockingRing(d,colour){
  d.lathe(colour,[[.016,.010],[.026,.010],[.026,.014],[.024,.017],[.025,.027],
    [.024,.031],[.021,.032],[.019,.03],[.019,.023],[.016,.022]],22)
  d.ring('iron',[0,.019,0],.024,.00095,24)
  for(let i=0;i<3;i++){
    d.frame([0,0,0],35+i*120,()=>{
      d.box('brass',[0,.028,.024],[.009,.008,.007],.001)
      d.box(colour,[.010,.028,.02],[.007,.008,.009],.001,[0,29,0])
    })
  }
}
export function fittings(d,places=ports){
  for(const [name,[x,y,z]] of Object.entries(places)){
    const inlet=name==='inlet'||name==='emergency'
    const red=name==='return'||name==='purge'
    const colour=red?'oxRed':name==='inlet'?'steel':'oxBlue'
    const r=(red||inlet)?.033:.029
    d.frame([x,y,z],[90,0,0],()=>{
      d.cyl('iron',[0,0,0],r+.001,.014,22)
      d.cyl(colour,[0,.008,0],r,.007,24)
      d.ring(colour,[0,.01,0],r-.0015,.0021,24)
      for(let i=0;i<6;i++){
        d.frame([0,0,0],(name==='electrical'?30:12)+i*60,()=>{
          d.cyl('aluminium',[0,.01155,r-.005],.002,.0015,9)
          d.box('iron',[0,.01236,r-.005],[.0028,.00028,.0005],0,[0,23+i*47,0])
        })
      }
      if(name==='electrical'){electrical(d);return}
      d.cyl('darkMetal',[0,.014,0],.0205,.009,18)
      lockingRing(d,colour)
      if(inlet){
        const k=x>0?1:-1
        d.rod('titanium',[k*(r-.006),.017,-.006],[k*(r+.015),.019,-.017],.007)
        d.cyl(colour,[k*(r+.016),.023,-.017],.012,.011,14)
        d.box(colour,[k*(r+.016),.03,-.017],[.023,.005,.004],.001)
        d.cyl('aluminium',[k*(r+.016),.032,-.017],.0021,.0019,8)
      }
      if(name==='purge'){
        d.ring('oxRed',[0,.021,0],.014,.0028,20)
        d.cyl('oxRed',[0,.0195,0],.014,.002,18)
        d.rod('oxRed',[0,.022,.004],[0,.038,.039],.003,10)
        d.cyl('turnMetal',[0,.039,.035],.004,.008,10)
        d.box('brass',[0,.032,-.017],[.008,.006,.007],.0013)
      }else if(name==='emergency'){
        d.ring('orange',[0,.022,0],.014,.0014,18)
        d.cyl('aluminium',[0,.021,0],.009,.003,16)
        d.cyl('iron',[0,.023,0],.005,.003,8)
      }else{
        // Protective plugs in the uncovered connector view.
        d.cyl(colour,[0,.028,0],.015,.021,20)
        d.ring(colour,[0,.037,0],.014,.0018,20)
        if(name==='water'){
          d.box('brass',[0,.04,0],[.027,.0016,.0042],.0006,[0,49,0])
        }
      }
    })
  }
}
