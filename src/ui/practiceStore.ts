import type {PracticeRow} from '../flight/practice.ts'

// The flight and its current retry stay in the single atomic flight save.
// Keep completed tasks separately. One record per new prompt, never a
// rewrite of a whole moonwalk per frame. An unavailable or full database
// affects the optional history only. Practice in the open tab still works.
let database:Promise<IDBDatabase|undefined>|undefined
function connect(){
  return database??=new Promise<IDBDatabase|undefined>(resolve=>{
    try{
      const request=indexedDB.open('apollo11:practice',1)
      request.onupgradeneeded=()=>request.result.createObjectStore('steps')
      request.onblocked=request.onerror=()=>resolve(undefined)
      request.onsuccess=()=>{
        request.result.onversionchange=()=>{request.result.close();database=undefined}
        resolve(request.result)
      }
    }catch{resolve(undefined)}
  })
}
function range(id:string){return IDBKeyRange.bound([id,0],[id,Number.MAX_SAFE_INTEGER])}
export async function discardPractice(id:string){
  try{
    const db=await connect()
    db?.transaction('steps','readwrite').objectStore('steps').delete(range(id))
  }catch{}
}
export class PracticeStore{
  id=''
  async open(id?:string):Promise<PracticeRow[]>{
    this.id=id||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)
    if(!id)return []
    try{
      const db=await connect()
      if(!db)return []
      return await new Promise<PracticeRow[]>(resolve=>{
        const request=db.transaction('steps').objectStore('steps').getAll(range(id))
        request.onsuccess=()=>resolve(request.result)
        request.onerror=()=>resolve([])
      })
    }catch{return []}
  }
  async append(record:PracticeRow){
    const id=this.id
    try{
      const db=await connect()
      db?.transaction('steps','readwrite').objectStore('steps').put(record,[id,record.index])
    }catch{}
  }
}
