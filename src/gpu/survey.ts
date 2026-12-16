// An installed page can acquire a new service worker just as Chrome
// fetches a module worker. A failed module fetch reports an empty error.
// Restart the worker against the same immutable inputs without reloading
// the game. Do not retry an exception in the terrain generator.
export async function startSurvey(name:string,run:()=>Promise<void>){
  for(const delay of [0,125,480,1200]){
    if(delay)await new Promise(resolve=>setTimeout(resolve,delay))
    try{return await run()}
    catch(e){
      if(!(e instanceof SurveyUnavailable))throw e
      if(delay===1200)throw Error('Unable to load '+name+'. Reconnect to finish saving the offline files.')
    }
  }
}
export class SurveyUnavailable extends Error{}
export function workerFailure(e:ErrorEvent){
  e.preventDefault()
  return e.message?Error(e.message):new SurveyUnavailable()
}
