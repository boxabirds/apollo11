import type {Matrix4} from 'three'
import {V} from '../gpu/geometry.ts'
import {smooth} from '../flight/math.ts'
import {pickup,type Hands} from './handling.ts'
import {Guide} from './guide.ts'
import {flapStroke,foldAt,pocketOn,pocketOpening} from './thighPocket.ts'

const gripAxis=V(0,0,1)

// The pile on the suit and the fastening strip on the pocket are
// detents. Between them the pull follows the two folds of the webbing.
export class PocketWork{
  readonly pull:Guide
  flat:number
  settled:number
  constructor(t:number){
    this.pull=new Guide(flapStroke(t))
    const {flat,settled}=pocketOpening(t)
    this.flat=flat
    this.settled=settled
  }
  step(dt:number,t:number,leg:Matrix4,hands:Hands,empty:boolean,seated:boolean){
    const {pull}=this
    const unlock=t<.804||t>23.08&&t<26.34
    const fasten=t>2.945&&t<3.956||t>32.13&&t<34.239
    const flat=(q:number)=>empty&&unlock?1-smooth(.024,.999,q):this.flat
    const bay=(q:number)=>pocketOn(leg,{flat:flat(q),settled:this.settled,...foldAt(q)})
    const pressing=t>25.014&&t<26.332
    const working=unlock&&(pull.q<2||pressing)||fasten&&pull.q>0
    if(working){
      const hand=pickup(hands,1,V(),gripAxis,.01,.016)
      pull.drive(dt,{frame:q=>bay(q).tab,range:[0,2],hands:[hand],rate:6.5})
      if(pull.active.length){
        if(unlock&&pull.q>1.973)pull.q=2
        if(fasten&&pull.q<.028)pull.q=0
        this.flat=flat(pull.q)
      }
    }else pull.release()
    if(!pull.q){
      if(empty&&!unlock)this.flat=Math.min(1,this.flat+dt*.777)
      if(seated)this.settled=Math.min(1,this.settled+dt*.91)
    }
    return bay(pull.q)
  }
}
