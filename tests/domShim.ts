// hud.ts reads the page when it loads. A test that needs its pure functions
// imports this first, then hud.ts dynamically, after the shim is in place.
import {register} from 'node:module'
register('data:text/javascript,'+encodeURIComponent('export async function load(url,context,next){return url.endsWith(".css")?{format:"module",source:"",shortCircuit:true}:next(url,context)}'))
const g=globalThis as Record<string,unknown>
g.document??={querySelector:()=>null}
g.location??={search:'',href:'http://localhost/',pathname:'/'}
g.localStorage??={getItem:()=>null,setItem(){},removeItem(){}}
g.matchMedia??=()=>({matches:false,addEventListener(){},removeEventListener(){}})
