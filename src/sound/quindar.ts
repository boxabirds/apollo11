// ALSJ, "Quindar Tones". The tones keyed a ground station for CAPCOM.
// They were audible on the ground loop and mostly rejected in the uplink.
// https://www.apollojournals.org/alsj/quindar.html
export const keyHz=2525,releaseHz=2475,duration=.25
export const isUplink=(role:string)=>role==='Houston'
export function writeTone(output:Float32Array,rate:number,start:number,hz:number) {
  const count=Math.round(rate*duration)
  const fade=Math.max(1,Math.round(.003*rate))
  for(let i=0;i<count;i++){
    // Equal-amplitude sine with a short raised-cosine switch to avoid
    // a digital click when the transmitter opens and closes.
    const edge=Math.min(1,i/fade,(count-1-i)/fade)
    output[start+i]=.046*(1-Math.cos(Math.PI*edge))*Math.sin(2*Math.PI*hz*i/rate)
  }
}
export function withTones(ctx:BaseAudioContext,voice:AudioBuffer){
  // One buffer means a skip, LOS, pause or urgent call stops the voice
  // and both tones together. There is no timer to fire on the next scene.
  const rate=voice.sampleRate
  const pad=Math.round((duration+.024)*rate)
  const result=ctx.createBuffer(voice.numberOfChannels,voice.length+pad*2,rate)
  for(let i=0;i<result.numberOfChannels;i++){
    const channel=result.getChannelData(i)
    writeTone(channel,rate,0,keyHz)
    channel.set(voice.getChannelData(i),pad)
    writeTone(channel,rate,channel.length-Math.round(duration*rate),releaseHz)
  }
  return result
}
