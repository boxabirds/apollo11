import {icon} from './kit.ts'
import {presentationLink} from './present.ts'

/** How long the button says that the link was copied, ms. */
const copiedFor=2500
const face=(label:string)=>icon('Link',18)+label
export const copyButton=(label='Copy link at current time',kind='btn')=>
  '<button id="copy-link" class="'+kind+'" aria-live="polite" title="The link opens Present at this mission time">'+face(label)+'</button>'

/** Copies a link that plays the mission from the time asked for when the button is pressed. */
export function copiesLink(button:HTMLButtonElement,seconds:()=>number){
  const label=button.innerHTML
  let timer=0
  button.onclick=async()=>{
    const url=presentationLink(location.href,seconds())
    try{
      await navigator.clipboard.writeText(url)
      button.innerHTML=icon('Check',18)+'Link copied'
      window.clearTimeout(timer)
      timer=window.setTimeout(()=>{button.innerHTML=label},copiedFor)
    }catch{
      // The browser may forbid clipboard writes. Leave a selectable URL.
      const field=document.createElement('input')
      field.id='link-field'
      field.readOnly=true
      field.value=url
      field.setAttribute('aria-label','Link to this mission time')
      field.className=button.className
      button.replaceWith(field)
      field.select()
    }
  }
}
