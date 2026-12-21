import type {FlagSweep,SweptFlag} from './flag.ts'

// A single outstanding step. The main thread keeps both input samples
// until successful completion, so even a failed worker can resume the
// exact Verlet solution in the current frame.
export class FlagThread{
  private worker?:Worker
  private ready=false
  private stopped=false
  private finish?:(value?:SweptFlag)=>void
  warm(){
    if(this.stopped||this.worker||typeof Worker==='undefined')return
    try{
      const w=this.worker=new Worker(new URL('./flag.worker.ts',import.meta.url),{type:'module',name:'Flag fabric'})
      w.onmessage=({data}:MessageEvent<'ready'|SweptFlag>)=>{
        if(this.worker!==w)return
        if(data==='ready')this.ready=true
        else this.finish?.(data)
      }
      w.onerror=e=>{e.preventDefault();this.fail()}
      w.onmessageerror=()=>this.fail()
    }catch{this.fail()}
  }
  private fail(){
    this.stopped=true
    this.close()
  }
  close(){
    this.worker?.terminate()
    this.worker=undefined
    this.ready=false
    this.finish?.()
  }
  run=(input:FlagSweep)=>{
    if(!this.ready||this.finish)return
    return new Promise<SweptFlag|undefined>(resolve=>{
      const timer=setTimeout(()=>this.fail(),90)
      this.finish=value=>{
        clearTimeout(timer)
        this.finish=undefined
        resolve(value)
      }
      try{this.worker!.postMessage(input)}catch{this.fail()}
    })
  }
}
