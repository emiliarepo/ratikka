export type Press='accept'|'next'|'previous'|'other'
type Pad=Pick<Gamepad,'buttons'>|null

/** Reports a button of any gamepad once when it goes down. Those already held at the start do not count. */
export function createPadPress(read:()=>readonly Pad[]):()=>Press|undefined{
  let held:Set<string>|undefined
  return ()=>{
    const down=new Set<string>()
    let fresh:Press|undefined
    for(const [n,pad] of read().entries())for(const [i,button] of (pad?.buttons??[]).entries()){
      if(!button.pressed)continue
      const id=n+' '+i
      down.add(id)
      if(held&&!held.has(id))fresh=i===0?'accept':i===13||i===15?'next':i===12||i===14?'previous':'other'
    }
    held=down
    return fresh
  }
}
