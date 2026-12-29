/** Milliseconds of a press after which a phone may give no click. Safari gives none after about 0.75 s. */
const LONG=500
/** How long the browser has for a click of its own, and for one that comes too late. */
const WAIT=120,LATE=700

/** Lets a button answer when the finger is lifted, however long it was held. */
export function answerLongPress(root:Document,now=()=>performance.now()){
  let held:{id:number;button:HTMLButtonElement;since:number}|undefined
  let clicked=-Infinity,answered:{button:HTMLButtonElement;at:number}|undefined
  const buttonAt=(target:EventTarget|null)=>target instanceof Element?target.closest('button'):null
  root.addEventListener('pointerdown',e=>{
    answered=undefined
    const button=e.pointerType==='touch'&&e.isPrimary?buttonAt(e.target):null
    // What answers while it is held has no click.
    held=button&&!button.dataset.hold?{id:e.pointerId,button,since:now()}:undefined
  },true)
  root.addEventListener('pointercancel',e=>{if(e.pointerId===held?.id)held=undefined},true)
  root.addEventListener('pointerup',e=>{
    if(e.pointerId!==held?.id)return
    const {button,since}=held,up=now()
    held=undefined
    // A finger that slid off has changed its mind.
    if(up-since<LONG||buttonAt(root.elementFromPoint(e.clientX,e.clientY))!==button)return
    setTimeout(()=>{
      if(clicked>=up||!button.isConnected||button.disabled||button.closest('[hidden],[inert]'))return
      answered={button,at:now()}
      button.click()
    },WAIT)
  },true)
  root.addEventListener('click',e=>{
    if(!e.isTrusted)return
    clicked=now()
    if(answered&&answered.button===buttonAt(e.target)&&clicked-answered.at<LATE){
      answered=undefined
      e.preventDefault()
      e.stopImmediatePropagation()
    }
  },true)
}
