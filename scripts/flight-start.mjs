// Seed a fresh, disposable Playwright page for checks that need the
// controls immediately after Start. Preserve settings across reloads.
export function directStart(page,options={}){
  return page.addInitScript(settings=>{
    if(window.top!==window||!/^https?:$/.test(location.protocol))return
    const key='apollo11:settings'
    if(localStorage.getItem(key)===null)localStorage.setItem(key,JSON.stringify(settings))
  },{flightBriefing:false,walkBriefing:false,...options})
}

// Tests of first-run audio and saved preferences use the normal buttons.
export async function acceptBriefing(page,key='flightBriefing'){
  const panel=page.locator('.introduction[data-briefing="'+key+'"]')
  await panel.locator('[data-do=begin]').click()
  await panel.waitFor({state:'hidden'})
}
