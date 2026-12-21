// Keys follow the player's layout where the browser can tell us about it.
let layout:{get(code:string):string|undefined}|undefined
if(typeof navigator!=='undefined'&&'keyboard' in navigator){
  const keys=navigator.keyboard as {getLayoutMap?():Promise<NonNullable<typeof layout>>}
  keys.getLayoutMap?.().then(map=>{layout=map}).catch(()=>{})
}
/** The letter printed on a physical key. */
export const cap=(code:string)=>layout?.get(code)?.trim().toUpperCase()||code.replace(/^Key|^Digit/,'')
