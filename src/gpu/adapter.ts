export const browser=()=>/(?:CriOS|Chrome|FxiOS|Firefox|Version)\/\d+(?:\.[1-9]\d*)?/.exec(navigator.userAgent)?.[0].replace('Version','Safari').replace('/',' ')??'unknown browser'

/** The graphics chip, or an error that tells the player what to do about it.
 * The last words name the cause and the browser, for a useful report. */
export async function graphics():Promise<GPUAdapter>{
  if(!window.isSecureContext)throw Error('The 3D scenes need a secure address. Open the link that starts with https. (Not secure · '+browser()+')')
  if(!navigator.gpu)throw Error('This browser can’t draw the 3D scenes. On an iPhone or iPad you need iOS 26 or later. (No WebGPU · '+browser()+')')
  // Some devices refuse the fast setting but allow the plain request.
  const adapter=await navigator.gpu.requestAdapter({powerPreference:'high-performance'})??await navigator.gpu.requestAdapter()
  if(!adapter)throw Error('Your device did not let the game use its graphics chip. Close other tabs and apps, then reload the page. (No adapter · '+browser()+')')
  return adapter
}
