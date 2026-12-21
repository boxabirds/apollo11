// Apollo Block II. Octal addresses and mnemonics follow the Virtual AGC
// Assembly Language Manual. See docs/audit/guidance-computer.md for scope.
// A and Q have an extra sign bit. L discards overflow. Other words are
// 15-bit one's complement. Keep the two zeros distinct throughout.
const sign=0x4000,word=0x7fff,wide=0xffff,minus=0x8000,pcMask=0o7777
const extend=(x:number)=>x|((x&sign)<<1)
const narrow=(x:number)=>(x&0x3fff)|((x&minus)>>1)
const normalized=(x:number)=>extend(narrow(x))
const magnitude=(x:number)=>x&minus?wide^x:x
const value=(x:number)=>x&minus?x-wide:x
const carry=(x:number)=>x>=0x4000&&x<0x8000?1:x>=0x8000&&x<0xc000?-1:0
function add(a:number,b:number){
  const sum=a+b
  return (sum&wide)+(sum>>>16)
}
const A=0,L=1,Q=2,EB=3,FB=4,Z=5,BB=6,ZERO=7,ZRUPT=0o15,BRUPT=0o17
const TIME2=0o24,TIME1=0o25,TIME3=0o26,TIME4=0o27,TIME5=0o30,TIME6=0o31

/** 2.048 MHz divided by 24 pulses per memory cycle. */
export const cyclesPerSecond=256000/3
// Only this plain data travels with a save or recording. A resumed
// instruction can be in the middle of its memory cycles.
function powerOn(){
  const ram=Array<number>(2048).fill(0),channels=Array<number>(512).fill(0)
  ram[Z]=0o4000
  channels.fill(word,0o30,0o34)
  channels[0o30]=0o37777
  return {ram,channels,relays:Array<number>(16).fill(0),cycles:0,
    debt:0,waiting:false,tick:0,enabled:false,interrupt:false,
    pending:1<<8,substitute:false,extra:false,index:0,downlink:0,nextPair:0,warning:0,radar:0,drive:[0,0,0]}
}
export type Core=ReturnType<typeof powerOn>
export class BlockII{
  readonly ram:number[]
  readonly channels:number[]
  readonly relays:number[]
  readonly rope:Uint16Array
  readonly core:Core
  constructor(rope:Uint16Array,core:Core=powerOn()){
    this.rope=rope
    this.core=core
    this.ram=core.ram
    this.channels=core.channels
    this.relays=core.relays
  }
  get cycles(){return this.core.cycles}
  read(k:number){
    const r=this.ram
    if(k<0o1400)return r[k]
    if(k<0o2000)return r[r[EB]|(k&255)]
    if(k>=0o4000)return this.rope[k]
    let bank=r[FB]
    if(bank>=0o60000&&(this.channels[7]&0o100))bank+=0o20000
    return this.rope[bank|(k&1023)]??0
  }
  // Destructive core reads restore the word through the editing circuits.
  private operand(k:number,edit=true){
    const x=this.read(k)
    if(edit&&k>=0o20&&k<=0o23)this.store(k,extend(x))
    return k<Q+1?x:extend(x)
  }
  private store(k:number,x:number){
    const r=this.ram
    if(k<=Q){r[k]=x;return}
    if(k>=0o2000)return
    let y=narrow(x)
    switch(k){
      case EB:y&=0o3400;r[BB]=r[FB]|(y>>8);break
      case FB:y&=0o76000;r[BB]=y|(r[EB]>>8);break
      case BB:y&=0o76007;r[EB]=(y&7)<<8;r[FB]=y&0o76000;break
      case Z:y&=pcMask;break
      case ZERO:return
      case 0o20:y=(y>>1)|((y&1)<<14);break // CYR
      case 0o21:y=(y>>1)|(y&sign);break    // SR
      case 0o22:y=((y<<1)&word)|(y>>14);break // CYL
      case 0o23:y=(y>>7)&127;break // EDOP
    }
    r[k<0o1400?k:r[EB]|(k&255)]=y
  }
  private exchange(reg:number,k:number){
    const x=this.operand(k,false)
    this.store(k,this.ram[reg])
    this.ram[reg]=x
  }
  input(channel:number,data:number){
    this.channels[channel]=data&word
    if(channel===0o15&&data)this.core.pending|=1<<5
    if(channel===0o16&&(data&31))this.core.pending|=1<<6
  }
  private output(k:number,x:number){
    if(k===L||k===Q){this.ram[k]=x;return}
    const data=narrow(x)
    // Channel 7 exposes the bank extension. The hand-controller trap
    // resets are strobes. Channel 33 resets the latched discrete inputs.
    if(k===7)this.channels[k]=data&0o160
    else if(k===0o13)this.channels[k]=data&0o43777
    else if(k===0o33){
      this.channels[k]|=0o76000
      if(this.core.warning>1333)this.channels[k]&=~0o20000
    }
    else this.channels[k]=data
    if(k===0o10)this.relays[data>>11]=data&2047
    if(k===0o34||k===0o35){
      this.core.downlink|=1<<(k-0o34)
      if(this.core.downlink===3){
        this.core.downlink=0
        this.core.nextPair=this.cycles+Math.ceil(cyclesPerSecond/50)
      }
    }
  }
  private count(k:number,irq:number){
    const r=this.ram
    this.core.debt++
    if(r[k]===0o37777){
      r[k]=0
      if(k===TIME1)this.count(TIME2,0)
      if(irq)this.core.pending|=1<<irq
    }else r[k]=narrow(add(extend(r[k]),1))
  }
  // 3200 pulses per second. The three 100 Hz clocks have different
  // phases. The counters share memory cycles with instructions.
  private scaler(){
    const t=++this.core.tick
    this.channels[4]=t&0o37777
    this.channels[3]=(t>>>14)&0o37777
    // Approximate the lamp-test warning integrator at its 400 Hz
    // sampling rate. Charge at the 160 ms phase, leak between samples.
    // The active-low warning feedback on channel 33 is latched.
    if(!(t&7)){
      if((t&511)===256&&this.channels[0o13]&0o1000)this.core.warning=Math.min(9333,this.core.warning+1000)
      else if(this.core.warning)this.core.warning--
      if(this.core.warning>1333)this.channels[0o33]&=~0o20000
    }
    if((t&31)===8)this.count(TIME4,4)
    if((t&31)===16){this.count(TIME1,0);this.count(TIME3,3)}
    if((t&31)===0){
      this.count(TIME5,2)
      if(this.channels[0o13]&8)this.core.radar++
    }
    // A radar read takes nine 100 Hz gates, then ends on scaler
    // phase 30. Even without a lock RADARUPT must wake the waiting
    // job. The high-altitude rig leaves both data-good discretes off.
    if((t&31)===30&&this.core.radar===9){
      this.core.radar=0
      this.channels[0o13]&=~8
      this.core.pending|=1<<9
    }
    if((t&1)&&(this.channels[0o13]&sign)){
      const x=this.ram[TIME6]
      this.core.debt++
      if(!x||x===word){
        this.core.pending|=1<<1
        this.channels[0o13]&=~sign
      }else{
        // DINC counts towards zero using one's-complement addition.
        // Both +1 and −1 reach −0. CCS in T6RUPT tests its sign.
        this.ram[TIME6]=narrow(add(extend(x),x&sign?1:wide-1))
      }
    }
  }
  run(n:number){
    const target=this.cycles+n
    while(this.cycles<target){
      this.core.cycles++
      if(this.core.nextPair&&this.cycles>=this.core.nextPair){this.core.nextPair=0;this.core.pending|=1<<8}
      // Scaler time accrues on every cycle. A counter transfer waits
      // for the earlier memory cycles of a multi-cycle instruction or
      // an earlier counter transfer, then takes its own memory cycle.
      if(this.core.debt){this.core.debt--;continue}
      if(this.cycles*3>=(this.core.tick+1)*80){
        this.scaler()
        if(this.core.debt){this.core.debt--;continue}
      }
      // Drain the enabled IMU CDU command counters on the transfer
      // cycle. Keep signed counts for the simulated platform.
      const drive=this.channels[0o14]&0o70000
      if(drive){
        for(let axis=0;axis<3;axis++){
          const count=this.ram[0o50+axis]
          if(count&&(drive&(0o40000>>axis))){
            this.core.drive[axis]+=count&sign?count-word:count
            this.ram[0o50+axis]=0
          }
        }
      }
      this.execute()
    }
  }
  private execute(){
    const r=this.ram,z=r[Z]
    let code=this.core.substitute?r[BRUPT]:this.read(z)
    if(this.core.index)code=narrow(add(extend(code),this.core.index))
    const ext=this.core.extra
    if(!this.core.waiting&&this.core.pending&&this.core.enabled&&!this.core.interrupt&&!ext&&
        !carry(r[A])&&code!==3&&code!==4&&code!==6){
      const irq=31-Math.clz32(this.core.pending&-this.core.pending)
      this.core.pending&=~(1<<irq)
      r[ZRUPT]=(z+1)&pcMask
      r[BRUPT]=code
      r[Z]=0o4000+irq*4
      this.core.interrupt=true
      this.core.index=0
      this.core.substitute=false
      this.core.debt++
      return
    }
    const group=code>>10
    if(!this.core.waiting){
      const n=ext?(group===4?6:group>=28||group>=12&&group<20?3:
        (group>=5&&group<8||group>24&&group<28)?1:2):
        group<4||group>=5&&group<8?1:group===8||group===21?3:2
      if(n>1){this.core.waiting=true;this.core.debt+=n-2;return}
    }
    this.core.waiting=false
    this.core.extra=this.core.substitute=false
    this.core.index=0
    r[Z]=(z+1)&pcMask
    const k=code&pcMask,j=code&0o1777
    const a=r[A],l=r[L]
    if(ext){this.extended(code,k,j,group,a,l);r[L]=normalized(r[L]);return}
    switch(group){
      case 0:case 1:case 2:case 3: // TC and its control encodings
        if(k===3)this.core.enabled=true
        else if(k===4)this.core.enabled=false
        else if(k===6)this.core.extra=true
        else{
          if(k!==Q)r[Q]=r[Z]
          r[Z]=k
        }
        break
      case 4:{ // CCS
        const x=this.operand(k)
        r[A]=Math.max(0,magnitude(x)-1)
        r[Z]+=x===0?1:x===wide?3:x&minus?2:0
        break
      }
      case 5:case 6:case 7:r[Z]=k;break // TCF
      case 8:{ // DAS, including DDOUBL
        const low=add(l,this.operand(j,false)),c=carry(low)
        const h=(j-1)&1023
        let high=add(a,this.operand(h,false))
        if(c)high=add(high,c<0?wide-1:1)
        this.store(j,normalized(low))
        this.store(h,high)
        if(h!==A){const o=carry(high);r[A]=o<0?wide-1:o;r[L]=0}
        break
      }
      case 9:this.exchange(L,j);break // LXCH
      case 10:this.store(j,add(this.operand(j,false),1));break // INCR
      case 11:r[A]=add(a,this.operand(j,false));this.store(j,r[A]);break // ADS
      case 12:case 13:case 14:case 15:r[A]=this.operand(k);break // CA
      case 16:case 17:case 18:case 19:r[A]=wide^this.operand(k);break // CS
      case 20: // INDEX or RESUME
        if(j===BRUPT){
          r[Z]=(r[ZRUPT]-1)&pcMask
          this.core.substitute=true
          this.core.interrupt=false
        }else this.core.index=this.operand(j,false)
        break
      case 21: // DXCH
        this.exchange(L,j)
        this.exchange(A,(j-1)&1023)
        break
      case 22:{ // TS
        const o=carry(a)
        this.store(j,a)
        if(o){if(j!==A)r[A]=o<0?wide-1:1;r[Z]++}
        break
      }
      case 23:this.exchange(A,j);break // XCH
      case 24:case 25:case 26:case 27:r[A]=add(a,this.operand(k));break // AD
      default:r[A]=k<=Q?a&r[k]:normalized(a)&this.operand(k,false) // MASK
    }
    r[L]=normalized(r[L])
    r[Z]&=pcMask
  }
  private extended(code:number,k:number,j:number,group:number,a:number,l:number){
    const r=this.ram
    switch(group){
      case 0:case 1:case 2:case 3:{
        const op=code>>9,ch=code&511,reg=ch===1||ch===2
        const b=reg?r[ch]:extend(this.channels[ch]),x=reg?a:normalized(a)
        if(op===7){ // EDRUPT
          r[ZRUPT]=r[Z];r[BRUPT]=0;r[Z]=0;this.core.interrupt=true;this.core.debt++
          break
        }
        if(op!==1)r[A]=op===0?b:op<=3?x&b:op<=5?x|b:x^b
        if(op&1)this.output(ch,r[A])
        break
      }
      case 4:{ // DV
        const raw=value(normalized(a)),bottom=value(normalized(l))
        // Normalising a positive high word followed by minus zero
        // borrows one high-order unit before the division.
        const top=raw>0&&l===wide?raw-1:raw
        const numerator=top*16384+bottom
        const divisor=normalized(this.operand(j,false))
        const negative=(top?a:l)&minus
        const d=magnitude(divisor)
        const q=d?Math.min(16383,Math.floor(Math.abs(numerator)/d)):16383
        const rem=Math.abs(numerator)-q*d
        r[A]=q^((negative^divisor)&minus?wide:0)
        r[L]=rem^(negative?wide:0)

        break
      }
      case 5:case 6:case 7: // BZF
        if(!a||a===wide)r[Z]=k
        break
      case 8:{ // MSU
        const d=j===Q?a-r[Q]:narrow(a)-narrow(this.operand(j,false))
        r[A]=j===Q?(d<0?wide+d:d):extend(d<0?word+d:d)
        break
      }
      case 9:this.exchange(Q,j);break // QXCH
      case 10:case 11:{ // AUG and DIM
        const x=this.operand(j,false)
        if(group===10||magnitude(x))this.store(j,add(x,!!(x&minus)===(group===10)?wide-1:1))
        break
      }
      case 12:case 13:case 14:case 15:
      case 16:case 17:case 18:case 19:{ // DCA and DCS
        const xor=group>=16?wide:0
        const low=this.operand(k)
        r[A]=this.operand((k-1)&pcMask)^xor
        r[L]=normalized(low^xor)
        break
      }
      case 20:case 21:case 22:case 23: // extended INDEX
        this.core.index=this.operand(k,false)
        this.core.extra=true
        break
      case 24:r[A]=add(a,wide^this.operand(j));break // SU
      case 25:case 26:case 27: // BZMF
        if(!a||(a&minus))r[Z]=k
        break
      default:{ // MP
        const x=normalized(a),y=normalized(this.operand(k,false))
        const product=magnitude(x)*magnitude(y)
        const xor=(x^y)&minus&&magnitude(y)?wide:0
        r[A]=(product>>14)^xor
        r[L]=(product&0x3fff)^xor
          }
    }
  }
}
