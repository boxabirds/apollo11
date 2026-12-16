// Direction uses the recent peak or trough. A smooth ramp produces
// one announcement. Small control-loop corrections do not flash it.
export class RateNotice {
  private extreme=1
  private state:'idle'|'up'|'down'|'normal'='idle'
  private elapsed=0
  private anchor=1
  private stable=0
  update(rate:number,dt:number){
    const r=rate>0&&Math.abs(rate-1)>.025?rate:1
    const last=this.state
    this.elapsed+=dt
    this.stable+=dt
    if(Math.abs(r-this.anchor)>.03*this.anchor){
      if(this.stable>.8)this.elapsed=0
      this.stable=0;this.anchor=r
    }
    if(!rate){
      this.state='idle'
      this.extreme=1
    }else if(r===1){
      if(last==='up'||last==='down')this.state='normal'
      if(last==='normal'&&this.elapsed>=1.65)this.state='idle'
      this.extreme=1
    }else if(last==='normal'||last==='idle'){
      this.state=r>1?'up':'down'
      this.extreme=r
    }else if(last==='up'){
      this.extreme=Math.max(this.extreme,r)
      if(r<this.extreme*.92||r<1&&this.extreme>1){this.state='down';this.extreme=r}
    }else{
      this.extreme=Math.min(this.extreme,r)
      if(r>this.extreme*1.08||r>1&&this.extreme<1){this.state='up';this.extreme=r}
    }
    if(this.state!==last)this.elapsed=0
    return {
      visible:this.state!=='idle',
      compact:this.elapsed>=1.85&&r!==1,
      label:this.state==='up'?'Accelerating time…':this.state==='down'?'Slowing time…':this.state==='normal'?'Real time':'',
      state:this.state
    }
  }
}

const integer=new Intl.NumberFormat('en-US',{maximumFractionDigits:0})
export function rateText(rate:number,short=false){
  if(rate<=0)return 'Paused'
  if(short&&rate>=1000)return (rate/1000).toFixed(1)+'k×'
  if(rate<10&&Math.abs(rate-Math.round(rate))>.025){
    const fraction=rate.toFixed(1)
    return (fraction.endsWith('.0')?rate.toFixed(2):fraction)+'×'
  }
  return integer.format(rate)+'×'
}

// The crew move in local, gravity-scaled seconds during the EVA. GET
// covers the longer historical interval, including omitted preparation.
// Compare those two clocks, separately from the speed selected by the user.
export class MissionTimeNotice{
  private age=NaN
  private get=NaN
  private gap=0
  private remaining=0
  private elapsed=0
  private since=0
  private factor=1
  private duration=0
  private interval=0
  private lastRate=0
  jump(seconds:number){
    if(seconds>6){
      this.gap=Math.round(seconds)
      this.remaining=2.8
    }
  }
  update(surface:boolean,age:number,get:number,rate:number,dt:number){
    const delta=age-this.age,advance=get-this.get
    this.age=surface?age:NaN
    this.get=surface?get:NaN
    this.remaining=Math.max(0,this.remaining-dt)
    if(!surface||!rate||delta<0||advance<0){
      this.factor=1
      this.since=this.duration=this.interval=this.elapsed=0
    }else if(delta>0){
      this.duration+=delta
      this.interval+=advance
      this.since+=dt
      if(this.since>=.23||this.lastRate===0||this.factor===1&&advance>delta*1.12){
        const q=this.interval/this.duration
        this.factor=q>(this.factor===1?1.12:1.045)?q:1
        this.since=this.duration=this.interval=0
      }
      if(this.factor===1)this.elapsed=0
      else this.elapsed+=dt
    }
    this.lastRate=rate
    if(this.remaining>0){
      const h=Math.floor(this.gap/3600),m=Math.floor(this.gap%3600/60),s=this.gap%60
      const text='+'+(h?h+'h ':'')+(h||m?m+'m ':'')+s+'s'
      return {label:'Time advanced',text,compact:false,state:'jump'}
    }
    if(this.factor!==1){
      return {label:'Accelerating time…',multiplier:rateText(this.factor*rate),text:'Clock '+rateText(this.factor*rate),compact:this.elapsed>=1.85,state:'clock'}
    }
  }
}
