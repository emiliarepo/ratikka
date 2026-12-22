// A word may start with keys that play the game. These beginnings leave them alone: S and A drive back and left,
// and the letters also start ordinary play far more often than a word.
const ordinary=new Set(['sa','lo'])

// Match only the longest suffix that can still complete a registered word.
// Neither unrelated keystrokes nor text-field input is collected.
export function keySequence(actions:Readonly<Record<string,()=>void>>){
  const words=Object.keys(actions)
  const prefixes=new Set<string>()
  for(const word of words){
    if(!/^[a-z0-9]{2,}$/.test(word))throw Error('Use lower-case letters or digits for game codes')
    for(let i=1;i<word.length;i++)prefixes.add(word.slice(0,i))
  }
  let pending=''
  function reset(){pending=''}
  function press(key:string){
    if(!/^[a-z0-9]$/i.test(key)){reset();return false}
    const next=pending+key.toLowerCase()
    if(Object.hasOwn(actions,next)){
      reset()
      actions[next]()
      return true
    }
    let from=0
    while(from<next.length&&!prefixes.has(next.slice(from)))from++
    pending=next.slice(from)
    // Keep an ordinary first key available for movement. Later letters
    // must not open the map, reverse, board or run other game actions.
    return pending.length>1&&!ordinary.has(pending)
  }
  return {press,reset}
}

export function installCodes(actions:Readonly<Record<string,()=>void>>){
  const sequence=keySequence(actions)
  const editable='input,textarea,select,[contenteditable],[role="textbox"],[role="searchbox"]'
  function down(e:KeyboardEvent){
    if(e.defaultPrevented||e.metaKey||e.ctrlKey||e.altKey||e.isComposing||
      (e.target instanceof Element&&e.target.closest(editable))){
      sequence.reset()
      return
    }
    if(!e.repeat&&sequence.press(e.key))e.preventDefault()
  }
  document.addEventListener('keydown',down,true)
  document.addEventListener('focusin',sequence.reset)
  window.addEventListener('blur',sequence.reset)
  return ()=>{
    document.removeEventListener('keydown',down,true)
    document.removeEventListener('focusin',sequence.reset)
    window.removeEventListener('blur',sequence.reset)
  }
}
