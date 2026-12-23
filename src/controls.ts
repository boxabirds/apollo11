import {isDock,neutral,type Input,type State} from './flight/state.ts'
import type {World} from './world/world.ts'
import {clamp} from './flight/math.ts'
import {suitControls,walkDevice,type WalkDevice} from './flight/suitControls.ts'
import {aligning} from './flight/fieldwork.ts'
import {computerSteers} from './ui/axes.ts'
import {closest,widest} from './world/lensLimits.ts'
import {canvas,prefs} from './ui/kit.ts'
import {keyActions} from './keyActions.ts'
import {PointerHide} from './ui/pointer.ts'

const keys:Record<string,string>={ArrowUp:'w',ArrowDown:'s',ArrowLeft:'a',ArrowRight:'d'}
// A wheel or a key has no release. Count the camera as held this long
// after the last one, which also covers a trackpad's coasting scroll.
const touchGrace=350 // ms
// Walking with the mouse, a drag this fast turns the commander at his full
// rate, px/s at normal sensitivity. The suit's own turn rate limits it.
const fullTurnDrag=480
const walkKeys=['w','s','a','d','q','e']
export class Controls{
  held=new Set<string>()
  points=new Map<number,{x:number,y:number}>()
  touches=new Map<number,string>()
  jumpPulse=false
  /** A new key, touch, click or scroll since the last change of scene. A key still
   * down from the scene before, and repeating, is not one. */
  pressed=false
  // Keys pressed since the last step. A tap can be shorter than a slow frame.
  private taps=new Set<string>()
  stick={id:-1,x:0,z:0}
  private touchedAt=-Infinity
  /** How the player walks on the Moon, from the last input that tells (suitControls.ts). */
  device:WalkDevice='keyboard'
  // The pointer whose drag is steering the walk, and the drag since the last step, px.
  private steerer=-1
  private steered=0
  private steeredAt=performance.now()
  /** The pointer hides over the picture while keys or a drag fly it (pointer.ts). */
  private pointer=new PointerHide()
  private pointerHidden=false
  private showPointer(){
    if(this.pointer.hidden===this.pointerHidden)return
    this.pointerHidden=this.pointer.hidden
    document.documentElement.toggleAttribute('data-hide-pointer',this.pointerHidden)
  }
  /** The player is dragging, pinching or scrolling the camera now. A drag
   * that steers the walk is not holding the camera: the director follows him. */
  get holding(){return [...this.points.keys()].some(id=>id!==this.steerer)||performance.now()-this.touchedAt<touchGrace}
  private use(device:WalkDevice){
    if(device===this.device)return
    this.device=device
    document.documentElement.dataset.walk=device
  }
  /** Any key that walks, or the stick: the commander is being walked. */
  private get walking(){return walkKeys.some(k=>this.held.has(k))||this.stick.id!==-1}
  touch(){this.touchedAt=performance.now();this.pressed=true}
  consume(){this.jumpPulse=false;this.taps.clear()}
  get steering(){return this.held.size>0||this.touches.size>0||this.stick.id!==-1}
  cabinKey?:(e:KeyboardEvent)=>boolean
  constructor(world:()=>World|undefined,playing:()=>boolean,act:(name:string)=>void,eva:()=>boolean,canFrame=playing,paused=()=>false){
    const key=(e:KeyboardEvent)=>e.key===' '&&eva()?'j':keys[e.key]??e.key.toLowerCase()
    const mark=(k:string,state:boolean)=>{
      if(state){
        if(k==='j'&&!this.held.has(k))this.jumpPulse=true
        this.held.add(k);this.taps.add(k)
      }
      else this.held.delete(k)
      document.querySelector('[data-control="'+k+'"]')?.classList.toggle('held',state)
    }
    window.addEventListener('keydown',e=>{
      if(e.metaKey||e.ctrlKey||e.altKey)return
      if(!e.repeat)this.pressed=true
      const hud=document.getElementById('app')
      if(eva()&&canFrame()&&!hud?.inert&&!hud?.classList.contains('bare')){
        const list=document.getElementById('cuff-picker'),views=document.getElementById('crew-picker')
        const k=e.key.toLowerCase()
        const picker=k==='t'?list:k==='c'?views:null
        if(e.shiftKey&&picker&&!picker.hidden){
          e.preventDefault()
          if(!e.repeat)picker.click()
          return
        }
        // Native popovers own dismissal, scrolling and button activation.
        const reading=document.getElementById('cuff-panel')?.matches(':popover-open')
        const choosing=document.getElementById('crew-views')?.matches(':popover-open')
        if((reading||choosing)&&['Escape','Enter',' ','Tab'].includes(e.key))return
        if(reading&&['ArrowDown','ArrowUp','PageDown','PageUp','Home','End'].includes(e.key))return
        if((e.target===list||e.target===views)&&(e.key==='Enter'||e.key===' '))return
      }
      if(e.key==='Escape'){e.preventDefault();if(!e.repeat)act('escape');return}
      if(e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement)return
      const k=key(e)
      if(!e.repeat&&(k==='p'||e.code==='BracketLeft'||e.code==='BracketRight')){
        e.preventDefault()
        act(k==='p'?'play':(e.code==='BracketLeft'?'rewind':'forward')+(e.shiftKey?':minute':''))
        return
      }
      if(k==='b'){e.preventDefault();if(!e.repeat)act('marble');return}
      if(k==='k'&&canFrame()){e.preventDefault();if(!e.repeat)act('learn');return}
      if((k==='v'||k==='c')&&canFrame()){e.preventDefault();if(!e.repeat)act(k==='v'?'cockpit':'view');return}
      // A paused flight still needs its resume key. On the Moon Space maps to J.
      if(!playing()&&!(k===' '&&paused()))return
      this.pointer.key(k);this.showPointer()
      const lens=world()?.lens
      if(lens?.active){
        const cmd=({'+':'lens-in','=':'lens-in','-':'lens-out',l:'lens-light','0':'lens-reset'} as Record<string,string>)[k]
        if(cmd){e.preventDefault();if(!e.repeat)act(cmd);return}
        if(['a','s','d','w'].includes(k)){
          e.preventDefault();this.touch()
          lens.yaw+=k==='a'?.123:k==='d'?-.123:0
          lens.tilt(k==='w'?.093:k==='s'?-.093:0)
          return
        }
      }
      if(e.key===' '&&document.activeElement instanceof HTMLButtonElement&&document.activeElement.matches(':focus-visible'))return
      if(this.cabinKey?.(e)){e.preventDefault();return}
      const action=keyActions[k]
      if(action){
        if((e.key==='Enter'||e.key===' ')&&document.activeElement instanceof HTMLButtonElement&&document.activeElement.matches(':focus-visible'))return
        e.preventDefault()
        if(!e.repeat)act(action)
        return
      }
      if(['a','s','d','w','q','e','j','shift'].includes(k)){e.preventDefault();mark(k,true);if(eva())this.use(walkDevice(this.device,{key:k}))}
    })
    window.addEventListener('keyup',e=>{if(this.held.has(key(e)))mark(key(e),false)})
    window.addEventListener('blur',()=>this.clear())
    const steer=(e:PointerEvent)=>{
      const pad=document.getElementById('steer')
      if(!pad||e.pointerId!==this.stick.id)return
      const bounds=pad.getBoundingClientRect()
      const x=e.clientX-bounds.x-bounds.width/2,z=e.clientY-bounds.y-bounds.height/2
      const r=Math.hypot(x,z),max=bounds.width*.32
      const strength=clamp((r/max-.1)/.9)/Math.max(r,.1)
      this.stick.x=x*strength;this.stick.z=z*strength
      pad.style.setProperty('--x',this.stick.x*max+'px')
      pad.style.setProperty('--z',this.stick.z*max+'px')
    }
    document.addEventListener('pointermove',steer)
    document.addEventListener('pointermove',e=>{
      if(!this.pointer.hidden)return
      this.pointer.move(e.pointerType,e.movementX,e.movementY);this.showPointer()
    },{passive:true})
    document.addEventListener('pointerdown',e=>{
      const t=e.target as HTMLElement
      this.pressed=true
      if(t===canvas&&canFrame()){
        canvas.setPointerCapture(e.pointerId)
        this.points.set(e.pointerId,{x:e.clientX,y:e.clientY})
        return
      }
      if(!playing())return
      if(t.id==='steer'&&this.stick.id===-1){
        e.preventDefault()
        this.stick.id=e.pointerId
        t.setPointerCapture(e.pointerId)
        steer(e)
      }
      if(t.dataset.control){
        e.preventDefault()
        t.setPointerCapture(e.pointerId)
        this.touches.set(e.pointerId,t.dataset.control)
        mark(t.dataset.control,true)
      }
    })
    const up=(e:PointerEvent)=>{
      if(this.stick.id===e.pointerId)this.center()
      if(this.steerer===e.pointerId)this.steerer=-1
      if(this.points.delete(e.pointerId)&&!this.points.size){this.pointer.release();this.showPointer()}
      const k=this.touches.get(e.pointerId)
      if(k){this.touches.delete(e.pointerId);mark(k,false)}
    }
    document.addEventListener('pointerup',up)
    document.addEventListener('pointercancel',up)
    canvas.addEventListener('lostpointercapture',up)
    canvas.addEventListener('pointermove',e=>{
      const p=this.points.get(e.pointerId)
      const w=world()
      if(!p||!w)return
      const dx=e.clientX-p.x,dy=e.clientY-p.y
      // A drag of the picture with a mouse means the mouse walks him too.
      const mouse=e.pointerType==='mouse'&&this.points.size===1
      if(mouse&&(dx||dy))this.use(walkDevice(this.device,{drag:true}))
      if(mouse){this.pointer.drag(e.pointerType,dx,dy);this.showPointer()}
      if(this.points.size>1){
        const b=[...this.points.values()].find(x=>x!==p)!
        w.orbitInput.zoom=clamp(w.orbitInput.zoom*Math.hypot(p.x-b.x,p.y-b.y)/Math.max(4,Math.hypot(e.clientX-b.x,e.clientY-b.y)),closest,widest)
        w.strafe(dx*.5,dy*.5,canvas.clientHeight)
      }else if(e.buttons===2||e.buttons===4||e.shiftKey&&!eva()){
        w.strafe(dx,dy,canvas.clientHeight)
      }else if(mouse&&eva()&&playing()&&this.walking){
        // Walking with the mouse: the drag steers him and the camera follows.
        // Standing still it falls through to a look around that leaves him be.
        this.steerer=e.pointerId
        this.steered+=dx
      }else if(canFrame()){
        if(this.steerer===e.pointerId)this.steerer=-1
        const orbit=w.orbitInput
        orbit.yaw-=dx*.005*prefs.sensitivity
        const tilt=dy*.005*prefs.sensitivity
        if(orbit===w.lens)w.lens.tilt(tilt)
        else orbit.pitch=clamp(orbit.pitch+tilt,-1.53,1.53)
      }
      p.x=e.clientX;p.y=e.clientY
    })
    canvas.addEventListener('contextmenu',e=>e.preventDefault())
    canvas.addEventListener('wheel',e=>{
      const w=world()
      if(w&&canFrame()){e.preventDefault();this.touch();w.orbitInput.zoom=clamp(w.orbitInput.zoom*Math.exp(e.deltaY*.001),closest,widest)}
    },{passive:false})
    canvas.addEventListener('dblclick',()=>{const w=world();if(w?.studyOrbit)w.studyOrbit.reset();else if(w?.lens.active)w.lens.reset();else w?.reset(false)})
  }
  // The mouse's turn since the last step, from the speed of the drag: positive to the left.
  private steer(){
    const now=performance.now(),seconds=Math.max(1e-3,(now-this.steeredAt)*.001)
    const turn=clamp(-this.steered/seconds/(fullTurnDrag/prefs.sensitivity),-1,1)
    this.steered=0;this.steeredAt=now
    return turn
  }
  center(){
    this.stick={id:-1,x:0,z:0}
    document.getElementById('steer')?.removeAttribute('style')
  }
  /** Let go of every key. A drag of the camera survives a change of scene. */
  clear(camera=true){
    this.consume();this.center();this.held.clear();this.touches.clear();this.pressed=false
    if(camera)this.points.clear()
    this.pointer.reset(camera);this.showPointer()
    document.querySelectorAll('.held').forEach(x=>x.classList.remove('held'))
  }
  input(s:State,_w:World):Input{
    // The launch switches count presses. Everything else is held.
    const k=(name:string)=>Number(this.held.has(name)||s.phase==='return'&&this.taps.has(name))
    if(s.phase==='eva'&&!aligning(s))return suitControls(this.held,this.stick,this.jumpPulse,this.device,this.steer())
    const walk=s.phase==='arm'||s.phase==='eva'
    // Let the pilot brake before lifting their other finger from Close.
    const axial=isDock(s.phase)&&k('q')?-1:k('e')-k('q')
    if(computerSteers(s))return neutral()
    return {x:k('d')-k('a'),y:walk?0:k('w')-k('s'),z:walk?(k('w')-k('s'))*(s.phase==='eva'?-1:1):axial,jump:false,yaw:0}
  }
}
