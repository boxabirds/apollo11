import type {State} from './state.ts'

// The walk advances in whole steps of 1/60 s, and a display frame seldom
// falls on one. At 120 Hz every other frame would show nothing new, and a
// display that is late now and then would show two steps at once. So a frame
// is drawn at its own moment between the last two steps: the crew's numbers
// are set part of the way for the length of the draw, and then put back bit
// for bit. The mission, its events, saves and recordings never see it.

type Bag=Record<string,unknown>
/** The boot prints and the dust are kept by the thousand, and still once made.
 * A step's two ends are still too: when they change it is the next step. */
const history=new Set(['prints','soil','origin','target'])
const longest=8 // a list longer than this is a record, not a pose
const leap=1.5 // m, rad or s: more than this in one step is a change of scene
const halfway=.5

const flows=(v:unknown):v is number=>typeof v==='number'
const holds=(k:string,v:unknown):v is Bag=>typeof v==='object'&&v!==null&&!history.has(k)&&!ArrayBuffer.isView(v)&&!(Array.isArray(v)&&v.length>longest)

/** One object of the state as it was before the last step. The step may have
 * put another object in its place, so it is known by where it hangs. */
class Leaf{
  private keys:string[]=[]
  private was:unknown[]=[]
  private kids=new Map<string,Leaf>()
  private bag?:Bag
  /** What was moved for the draw, and what goes back. */
  private at:string[]=[]
  private now:number[]=[]
  private moved=0
  note(bag:Bag){
    let n=0
    for(const k in bag){
      const v=bag[k]
      this.keys[n]=k;this.was[n++]=v
      if(!holds(k,v))continue
      let kid=this.kids.get(k)
      if(!kid)this.kids.set(k,kid=new Leaf())
      kid.note(v)
    }
    this.keys.length=this.was.length=n
  }
  /** Has a flag or a field changed since? Then this is a new thing, and its
   * own numbers have nothing halfway to them. What hangs from it may have. */
  private switched(bag:Bag){
    let n=0
    for(const k in bag){
      if(this.keys[n]!==k)return true
      const v=bag[k],old=this.was[n++]
      if(v!==old&&!(flows(v)&&flows(old))&&!(holds(k,v)&&holds(k,old)))return true
    }
    return n!==this.keys.length
  }
  set(bag:Bag,share:number){
    this.bag=bag
    this.moved=0
    const whole=this.switched(bag)
    for(let i=0;i<this.keys.length;i++){
      const k=this.keys[i],v=bag[k],old=this.was[i]
      if(flows(v)&&flows(old)){
        const d=v-old
        // A count goes from one whole number to the next.
        if(whole||!d||Math.abs(d)>=leap||Number.isInteger(v)&&Number.isInteger(old))continue
        this.at[this.moved]=k;this.now[this.moved++]=v
        bag[k]=old+d*share
      }else if(holds(k,v)&&holds(k,old))this.kids.get(k)!.set(v,share)
    }
  }
  restore(){
    const {bag}=this
    if(!bag)return
    this.bag=undefined
    for(let i=0;i<this.moved;i++)bag[this.at[i]]=this.now[i]
    for(const kid of this.kids.values())kid.restore()
  }
}

export class Between{
  private readonly crew=new Leaf()
  private from?:State
  private who?:State['astronaut']
  private age=0
  private time=0
  /** Before a step. */
  note(s:State){
    this.from=s;this.who=s.astronaut;this.age=s.age;this.time=s.time
    this.crew.note(s.astronaut as unknown as Bag)
  }
  /** Draw `left` of a step (−½ to ½) past the last one. It runs half a step
   * behind, so that a frame is always between two steps that have happened. */
  draw<T>(s:State,left:number,show:()=>T):T{
    const share=Math.max(0,Math.min(1,left+halfway)),crew=s.astronaut as unknown as Bag
    if(this.from!==s||this.who!==s.astronaut||s.phase!=='eva'||share===1||s.age<=this.age)return show()
    const {age,time}=s
    this.crew.set(crew,share)
    s.age=this.age+(age-this.age)*share
    s.time=this.time+(time-this.time)*share
    try{return show()}finally{
      this.crew.restore()
      s.age=age;s.time=time
    }
  }
}
