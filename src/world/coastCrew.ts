import {Matrix4,Quaternion,Vector3} from 'three'
import {V} from '../gpu/geometry.ts'
import {clamp,mix,smoother} from '../flight/math.ts'
import type {State} from '../flight/state.ts'
import {cabinSeats,type Seat} from '../flight/clothing.ts'
import {couchLean,type Drift} from './float.ts'
import {hatchOut,hatchWork,placeOf,quietCabin,unbelted,type Place} from './cabinActivity.ts'
export {unbelted} from './cabinActivity.ts'

// Each man moves between places in the cabin at a human pace, in viewing time: the
// flight clock may run fifty thousand times faster than a man can move. What he does
// and when is in cabinActivity.ts. Positions are in the cabin's axes: X right, Y to the
// nose, Z from feet to heads. The man in the left couch is you; your eye stays there.
export const couchX=[-.61,0,.61]
const moved=.01,headHeight=.8 // m: head off its place in the left couch; hips to head
const n=(x:number,y:number,z:number)=>V(x,y,z).normalize()
export interface Spot{at:Vector3,up:Vector3,ahead:Vector3,look:[number,number],lean:number,hands:[Vector3,Vector3],grip:[number,number],legs:[number,number],wander:number,weight:number,fold:number}
const relaxedLegs:[number,number]=[.9,1.05] // as float.ts
const straight:[number,number]=[.15,.2] // legs trailing in the tunnel
const spot=(at:Vector3,up:Vector3,ahead:Vector3,look:[number,number],o:Partial<Spot>={}):Spot=>({at,up,ahead,look,lean:.1,
  hands:o.hands??[at.clone().addScaledVector(up,.45).addScaledVector(ahead,.35),at.clone().addScaledVector(up,.45).addScaledVector(ahead,.35)],
  grip:[0,0],legs:relaxedLegs,wander:.012,weight:1,fold:0,...o})
// Loose in a couch, hands raised clear of the instruments, as you are in the left one.
const inCouch=(k:number)=>{const x=couchX[k]
  return spot(V(x,.738,-.05),V(0,0,1),V(0,1,0),[0,.36],{lean:couchLean,hands:[V(x+.205,1.06,.12),V(x-.205,1.06,.12)],grip:k?[0,0]:[1,1],wander:.005})}
const belted=(k:number)=>({...inCouch(k),weight:0})
// Asleep, the belts slack. Arms drift up in front, the head nods (Skylab's neutral posture).
const asleep=(k:number)=>({...inCouch(k),look:[0,.62] as [number,number],grip:[0,0] as [number,number],weight:.3,wander:.003})
// Risen a hand's breadth above the couch, head towards the side hatch. Out of the left
// couch you rise forward and to the right, away from your own eye, which stays.
const easeRight=spot(V(.554,.89,.212),n(-.11,.119,.987),n(-.021,.992,-.122),[.2,-.1],{legs:[.307,1.206],wander:.02})
const risen=(k:number)=>k===2?easeRight:k?spot(V(couchX[k]*.92,.98,.28),n(0,.3,1),n(0,1,-.3),[.2*Math.sign(couchX[k]),-.1],{wander:.02}):
  spot(V(-.793,.862,.078),n(-.049,-.009,.999),n(.442,.897,.029),[0,-.2],{legs:[1.75,2.1],wander:.006})
// Over the main display console with the head at the forward hatch, legs off to the right.
// Into another couch he goes high over the man in the middle.
const across=spot(V(.194,1.526,.27),n(-.529,.682,.506),n(.674,-.024,.738),[0,-.2],{legs:[.955,2.1],wander:.006})
// Turned upright over his couch on the way up, clear of the shell.
const turned=spot(V(.037,1.069,.418),n(-.282,.478,.832),n(-.074,.854,-.515),[0,-.2],{legs:[1.75,2.1],wander:.006})
const mouthRim=[V(.2,2.15,.34),V(-.2,2.15,.34)] as [Vector3,Vector3]
const tunnelRail=[V(.3,2.8,.12),V(-.3,2.8,.12)] as [Vector3,Vector3]
// Up over the top of the console, facing the hatch, with his arms folded in.
const reach=spot(V(.248,1.374,.908),n(.002,.798,-.602),n(-.265,-.58,-.77),[0,-.2],{legs:[1.314,2.1],wander:.006,hands:mouthRim,fold:1})
// He puts his hands up in front of the rim first, clear of the edge of the console.
const raise=spot(V(.192,1.125,.884),n(-.001,.975,-.224),n(.084,-.223,-.971),[0,-.2],{legs:[1.356,1.613],wander:.006,hands:[V(.465,1.798,.689),V(-.465,1.798,.689)],grip:[1,1]})
// At the forward hatch he faces it, over the console, and holds its rim with both hands.
const mouth=spot(V(.003,1.486,.647),n(.139,.894,-.427),n(.101,-.442,-.892),[0,-.6],{legs:[1.059,1.682],hands:mouthRim,grip:[1,1],wander:.004})
// On his way in he takes his hands off the rim and folds his arms, to fit the opening.
const above=spot(V(-.142,1.868,.449),n(.491,.817,-.301),n(.004,-.348,-.938),[0,-.2],{legs:[.442,.287],wander:.006,hands:mouthRim,fold:1})
const roll=spot(V(.098,2.14,.421),n(-.321,.846,-.425),n(-.125,-.483,-.867),[0,-.2],{legs:[.1,.1],wander:.006,hands:tunnelRail,fold:1})
const toRail=spot(V(0,2.3,.3),n(0,1,-.3),n(0,-.3,-1),[0,0],{legs:straight,hands:[V(.299,2.332,-.146),V(-.299,2.332,-.146)],grip:[1,1],wander:.004})
const inTunnel=spot(V(0,2.3,.3),n(0,1,-.3),n(0,-.3,-1),[0,0],{legs:straight,hands:tunnelRail,grip:[1,1],wander:.004})
// Higher in the tunnel, the same way round, so the feet clear the top of the console.
const climb=spot(V(0,2.75,.27),n(0,1,-.3),n(0,-.3,-1),[0,0],{legs:straight,hands:[V(.086,3.468,.129),V(-.086,3.468,.129)],grip:[1,1],wander:.002})
const deep=spot(V(0,3.1,.1),V(0,1,0),V(0,0,-1),[0,0],{legs:straight,hands:[V(.086,3.818,-.041),V(-.086,3.818,-.041)],grip:[1,1],wander:0})
const gone=spot(V(0,3.75,.05),V(0,1,0),V(0,0,-1),[0,0],{legs:straight,hands:[V(.086,4.468,-.091),V(-.086,4.468,-.091)],grip:[1,1],wander:0})
// The two windows of the old stations: above the middle couch turned to the hatch window,
// and at the right-hand side window with a hand on its frame.
const hatchWindow=spot(V(-.1,.91,.36),n(-.12,.13,1),n(.35,1,0),[-.35,-.15],{wander:.026})
const rightWindow=spot(V(.41,1.0,-.04),n(.12,-.04,1),n(.9,.6,0),[.5,.2],{hands:[V(.88,1.13,.47),V(.6,1.2,.3)],grip:[1,0],wander:.014})
// A hand on the console, the eyes on it: the DSKY, a checklist step, a switch.
const panelPoint=(x:number)=>V(x,1.419,-.164)
const atConsole=(k:number)=>({...inCouch(k),look:[0,.1] as [number,number],hands:[panelPoint(couchX[k]*.7+.12),inCouch(k).hands[1]] as [Vector3,Vector3],grip:[1,k?0:1] as [number,number],wander:.004})
// Head down over the centre couch's foot to the lower equipment bay, hands on its rim.
// On the way to the bay he goes over head first, upright for a moment above his own couch, so
// that his legs stay clear of the men beside him.
const overLeft=spot(V(-.043,1.498,.077),n(.15,.213,.965),n(-.186,-.953,.239),[0,-.2],{legs:[1.599,2.033],wander:.006})
// From the left couch his head has to pass under the lower edge of the console.
const under=spot(V(-.602,1.019,.058),n(-.054,.8,-.598),n(.554,.38,.741),[0,-.2],{legs:[1.21,1.678],wander:.006})
const swings=[
  spot(V(-.12,1.418,.506),n(.438,.892,.115),n(.415,-.037,.909),[0,-.2],{legs:[1.652,1.708],wander:.006}),
  spot(V(.283,1.334,.339),n(-.169,.827,.536),n(-.942,-.296,.159),[0,-.2],{legs:[1.747,1.811],wander:.006}),
  spot(V(.876,.986,.087),n(-.191,-.162,.968),n(-.423,-.876,-.23),[0,-.2],{legs:[1.625,1.131],wander:.006})]
const bays=[
  spot(V(-.907,.91,-.173),n(.095,.066,-.993),n(.994,.045,.098),[0,-.45],{legs:[1.7,2.1],hands:[V(-.414,1.05,-.96),V(-.654,1.05,-.96)],grip:[1,1],wander:.006}),
  spot(V(.092,1.039,-.075),n(.454,-.129,-.882),n(-.867,-.294,-.403),[0,-.45],{legs:[.573,1.783],hands:[V(.259,1.05,-.96),V(.019,1.05,-.96)],grip:[1,1],wander:.006}),
  spot(V(.36,.914,.006),n(-.023,.052,-.998),n(.881,.473,.005),[0,-.45],{legs:[1.7,2.1],hands:[V(.53,1.05,-.96),V(.29,1.05,-.96)],grip:[1,1],wander:.006})]

export function chain(place:Place,k:number):Spot[]{
  const lift=k?[risen(k)]:[] // you stay in your couch unless you leave it
  switch(place){
    case 'couch':return k?[risen(k),inCouch(k),belted(k)]:[inCouch(0),belted(0)]
    case 'sleep':return k?[risen(k),inCouch(k),asleep(k)]:[inCouch(0),asleep(0)]
    case 'aside':return k?[risen(k),inCouch(k)]:[inCouch(0)]
    case 'loose':return k?lift:[inCouch(0)]
    case 'window':return k===1?[...lift,hatchWindow]:k===2?[...lift,rightWindow]:[inCouch(0)]
    case 'console':return k?[risen(k),inCouch(k),atConsole(k)]:[inCouch(0),atConsole(0)]
    case 'leb':return k?[risen(k),swings[k],bays[k]]:[risen(0),overLeft,swings[0],under,bays[0]]
    case 'tunnel':return [risen(k),turned,reach,raise,mouth,above,roll,toRail,inTunnel]
    case 'hatch':return [risen(k),turned,reach,raise,mouth]
    case 'eagle':return [risen(k),turned,reach,raise,mouth,above,roll,toRail,inTunnel,climb,deep,gone]
  }
}
// The way to the tunnel and the lower equipment bay is as wide as one man. One goes at a time, and
// whoever floats above the couches settles into his own first, to let him by.
const inPassage=(place:Place)=>place==='leb'||place==='tunnel'||place==='hatch'||place==='eagle'
const inTheWay=(place:Place)=>place==='loose'||place==='window'
const pace=.25,turnRate=.5,easing=6.5,shortest=1.2 // m/s, rad/s, s from belted to adrift, s
// The body turns as a whole, by the shortest rotation between two bearings.
function bearing(p:Spot){
  const y=p.up.clone().normalize(),z=p.ahead.clone().addScaledVector(y,-p.ahead.dot(y)).normalize()
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(y.clone().cross(z),y,z))
}
const turn=(a:Spot,b:Spot)=>bearing(a).angleTo(bearing(b))
const toChest=1.2 // m, and room to start and stop
function span(a:Spot,b:Spot){
  return Math.max(shortest,a.at.distanceTo(b.at)/pace,turn(a,b)/turnRate,
    Math.abs(a.weight-b.weight)*easing,...a.hands.map((h,i)=>h.distanceTo(b.hands[i])*Math.max(a.grip[i],b.grip[i])/pace),
    // A hand comes off the rail to the chest, or goes up to it, in a part of the way.
    ...a.grip.map((g,i)=>Math.abs(g-b.grip[i])*Math.max(a.fold,b.fold)*toChest/pace))
}
// A hand that kept its hold while the body turned would go through the body. It lets go for a turn
// between these two, rad, and is off the rail for the middle part of the way.
const letGo=[.35,.7] as const,offRail=[.05,.3] as const,onRail=[.35,.7] as const
export function blend(a:Spot,b:Spot,t:number):Spot{
  const u=smoother(0,1,t),hold=1-smoother(...letGo,turn(a,b))*smoother(...offRail,t)*(1-smoother(...onRail,t))
  const l=(p:Vector3,q:Vector3)=>p.clone().lerp(q,u)
  const q=bearing(a).slerp(bearing(b),u)
  return {at:l(a.at,b.at),up:V(0,1,0).applyQuaternion(q),ahead:V(0,0,1).applyQuaternion(q),look:[mix(a.look[0],b.look[0],u),mix(a.look[1],b.look[1],u)],
    lean:mix(a.lean,b.lean,u),hands:[l(a.hands[0],b.hands[0]),l(a.hands[1],b.hands[1])],grip:[hold*mix(a.grip[0],b.grip[0],u),hold*mix(a.grip[1],b.grip[1],u)],
    legs:[mix(a.legs[0],b.legs[0],u),mix(a.legs[1],b.legs[1],u)],wander:mix(a.wander,b.wander,u),weight:mix(a.weight,b.weight,u),fold:Math.max(mix(a.fold,b.fold,u),1-hold)}
}
const same=(a:Spot,b:Spot)=>a.at.distanceTo(b.at)<1e-6&&a.weight===b.weight&&a.up.distanceTo(b.up)<1e-6&&a.grip[0]===b.grip[0]&&a.grip[1]===b.grip[1]&&a.hands[0].distanceTo(b.hands[0])<1e-6

// The forward hatch rests in its ring or lies stowed flat above the lower equipment bay,
// behind the console where the couches cannot see it. Where it was stowed is not stated.
export const hatchStowed=V(0,-.23,-.45)
const handling=25 // s to lift it out of its ring or seat it again
const rim=[V(.2,2.15,.34),V(-.2,2.15,.34)]

// Two men trade the outer couches for the dockings and the entry. From the left couch
// the man in the middle hides the one on the right, so the exchange waits until all
// three are strapped in and then shows nothing but the colour of your own hands.
const skin=[.453,.088,.61] // by seat role: CDR, LMP, CMP
const toning=3 // real seconds over which your hands take the other man's colour
const longestGap=.5 // after this long out of sight the crew are simply in place
const unseen=-1e3
const assignment=(pilot:boolean):Seat[]=>pilot?[2,1,0]:[0,1,2]
interface Man{ready?:boolean,
  /** In the passage, on the way to it or back from it. */
  passing?:boolean,
  place:Place,home:number,pose:Spot,route:Spot[],from?:Spot,u:number,leg:number,away:boolean}
/** The way home for a man who is called back before he gets there: as he came, and if he is on his way
 * back already, on. Beside the passage he goes by the space over his couch. */
function retreat(m:Man){
  if(!m.passing)return [chain('loose',m.home)[0]]
  const way=chain(m.place,m.home),i=way.findIndex(t=>same(t,m.route[0]))
  return i<0?m.route.slice():way.slice(0,i).reverse()
}
/** Where each man is, in viewing time. */
export class CoastCrew{
  private clock=unseen
  private flight?:State
  private tone=skin[0]
  roles:Seat[]=assignment(false)
  men:Man[]=[0,1,2].map(k=>({place:'couch' as Place,home:k,pose:belted(k),route:[],u:0,leg:0,away:false}))
  /** Who waits to go through the passage, first come first. */
  private queue:number[]=[]
  /** 0 with the forward hatch in its ring, 1 stowed. */
  hatch=0
  private home(role:number){return this.roles.indexOf(role as Seat)}
  private settle(s:State,next:Seat[]){
    const quiet=quietCabin(s),free=unbelted(s)
    this.roles=next;this.tone=skin[next[0]];this.queue=[]
    const places=this.men.map((_,r)=>placeOf(r as Seat,s.time,quiet,free))
    const busy=places.findIndex(p=>p!=='eagle'&&inPassage(p))
    this.men.forEach((m,r)=>{
      m.place=busy>=0&&busy!==r&&(inTheWay(places[r])||places[r]!=='eagle'&&inPassage(places[r]))?'aside':places[r];m.home=this.home(r)
      m.passing=busy===r
      const path=chain(m.place,m.home)
      m.pose=path[path.length-1];m.route=[];m.from=undefined;m.away=m.place==='eagle'
    })
    const work=hatchWork(s.time)
    this.hatch=Number(work?work.removing:hatchOut(s.time))
  }
  update(s:State,clock:number){
    const {pilot}=cabinSeats(s)
    const dt=clock-this.clock,next=assignment(pilot)
    this.clock=clock
    // A chapter starts a new flight state, and the crew start in their places.
    const fresh=s!==this.flight
    this.flight=s
    if(fresh||dt<0||dt>longestGap){this.settle(s,next);return}
    const quiet=quietCabin(s),free=unbelted(s)
    // Couches change hands by the exchange when all are strapped in, or by moving
    // into one that a man in Eagle has left.
    if(next.some((r,i)=>r!==this.roles[i])){
      const seated=this.men.every(m=>m.away||!m.route.length&&m.pose.weight===0)
      if(seated){
        this.roles=next
        // Nobody moves: each simply is the man in his new couch.
        this.men.forEach((m,r)=>{m.home=this.home(r);if(!m.away){const path=chain(m.place,m.home);m.pose=path[path.length-1]}})
      }
      else for(const [i,r] of next.entries()){
        const j=this.home(r),other=this.roles[i]
        if(j!==i&&this.men[other].away&&this.men[r].pose.weight===1){this.roles[i]=r;this.roles[j]=other}
      }
    }
    const wanted=this.men.map((_,r)=>placeOf(r as Seat,s.time,quiet,free))
    // Nobody has to pass who is through already, or who stays in Eagle. A change of couches is a passage too.
    const needs=(r:number)=>{const m=this.men[r];return !m.passing&&(m.away?wanted[r]!=='eagle':inPassage(wanted[r])||this.home(r)!==m.home)}
    this.queue=this.queue.filter(needs)
    for(const r of [0,1,2])if(needs(r)&&!this.queue.includes(r))this.queue.push(r)
    for(const m of this.men)if(m.passing&&!m.route.length&&(m.away||!inPassage(m.place)))m.passing=false
    const clear=(r:number)=>this.men.every((m,i)=>i===r||m.away||!m.passing&&!m.route.length&&!inTheWay(m.place))
    const first=this.queue[0]
    if(first!==undefined&&clear(first)){this.men[first].passing=true;this.queue.shift()}
    const busy=this.queue.length>0||this.men.some(m=>m.passing)
    this.men.forEach((m,r)=>{
      const waits=this.queue.includes(r),k=waits&&!m.away?m.home:this.home(r)
      let place=wanted[r]
      if(!m.passing){
        // He waits his turn: in Eagle, or in his couch.
        if(waits)place=m.away?'eagle':'aside'
        else if(busy&&inTheWay(place))place='aside'
      }
      const target=chain(place,k)
      // A man in Eagle keeps his place there when the couches are renamed under him.
      if(m.away&&place==='eagle')m.home=k
      // Into another couch, he comes over it first.
      if(k!==m.home&&!same(target[0],risen(k)))target.unshift(...Math.abs(k-m.home)>1&&!m.away?[across,risen(k)]:[risen(k)])
      if(place!==m.place||k!==m.home){
        // From wherever he is: back along the way he came in, then on to the new place. From the
        // stowed hatch his hands come back over the console to the rim first.
        const back=m.away?chain('eagle',k).slice(0,-1).reverse():m.route.length?retreat(m):m.place==='hatch'?chain('hatch',m.home).reverse():chain(m.place,m.home).slice(0,-1).reverse()
        // Cut the round trip where the way back meets the way on.
        const meet=back.findIndex(b=>target.some(t=>same(b,t)))
        m.route=meet<0?[...back,...target]:[...back.slice(0,meet+1),...target.slice(target.findIndex(t=>same(back[meet],t))+1)]
        if(m.away){m.pose=gone;m.away=false}
        m.from=m.pose;m.u=0;m.leg=0
        m.place=place;m.home=k
      }
      let left=dt
      while(left>0&&m.route.length){
        const to=m.route[0],from=m.from??m.pose
        if(!m.leg)m.leg=span(from,to)
        const step=Math.min(left,(1-m.u)*m.leg)
        m.u+=step/m.leg;left-=step
        m.pose=blend(from,to,m.u)
        if(m.u>=1-1e-9){m.pose=to;m.route.shift();m.from=to;m.u=0;m.leg=0}
      }
      if(!m.route.length&&m.place==='eagle')m.away=true
      // At the hatch his hands go to its rim wherever it lies, then move it.
      m.ready=false
      if(m.place==='hatch'&&!m.route.length){
        const off=this.hatchOffset(),reach=pace*dt
        let there=true
        const hands=m.pose.hands.map((h,i)=>{
          const goal=rim[i].clone().add(off),gap=goal.clone().sub(h),l=gap.length()
          if(l>reach){there=false;return h.clone().addScaledVector(gap,reach/l)}
          return goal
        }) as [Vector3,Vector3]
        m.pose={...m.pose,hands};m.ready=there
      }
    })
    // The hatch moves only in a man's hands at the tunnel mouth.
    const work=hatchWork(s.time),goal=work?Number(work.removing):Number(hatchOut(s.time))
    const holder=work?this.men[work.task.role]:undefined
    const blocked=this.men.some(m=>m!==holder&&m.passing)
    if(!blocked&&(!holder||holder.ready))this.hatch+=Math.sign(goal-this.hatch)*Math.min(Math.abs(goal-this.hatch),dt/handling)
    const change=skin[this.roles[0]]-this.tone
    this.tone+=Math.sign(change)*Math.min(Math.abs(change),dt/toning*Math.abs(skin[2]-skin[0]))
  }
  variant(seat:number){return seat?skin[this.roles[seat]]:this.tone}
  /** In Eagle, through the tunnel: not drawn. */
  away(seat:number){return this.men[this.roles[seat]].away}
  /** The belts come undone before the body leaves the couch. An empty couch has them slack. */
  belts(seat=0){const m=this.men[this.roles[seat]];return m.away?0:clamp(1-m.pose.weight*3)}
  /** Your own body, drawn without its head while your eye is in it. As soon as he moves
   * off, the head is drawn: your eye is still inside it, where its faces do not show,
   * and he floats away from it. */
  direct(seat:number){
    if(seat)return false
    const {at,up}=this.men[this.roles[0]].pose,home=inCouch(0)
    return at.clone().addScaledVector(up,headHeight).distanceTo(home.at.clone().addScaledVector(home.up,headHeight))<moved
  }
  /** Where the forward hatch lies: its offset from its ring, metres. */
  hatchOffset(){return hatchStowed.clone().multiplyScalar(smoother(0,1,this.hatch))}
  drift(seat:number):Drift|undefined{
    const r=this.roles[seat],m=this.men[r]
    return toDrift(m.pose,seat)
  }
}
/** A place in cabin axes as a drift from the couch of the given seat. */
export function toDrift(p:Spot,seat:number):Drift|undefined{
  if(p.weight<=0)return undefined
  const x=couchX[seat],local=(v:Vector3)=>v.clone().sub(V(x,0,0))
  return {weight:p.weight,at:local(p.at),up:p.up,ahead:p.ahead,look:p.look,lean:p.lean,hands:[local(p.hands[0]),local(p.hands[1])],grip:p.grip,legs:p.legs,wander:p.wander,fold:p.fold}
}
