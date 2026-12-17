import type {Group,Texture} from 'three'
import {Batch,type Point,type Station} from '../stations/frame.js'
import {harbourMouth,type HarbourJoint} from './junction.js'
import {westPanels} from './panels.js'

// One continuous return corridor from the same hall to the narrower side
// door. Both ends are open. Draw it even when the player entered through A.
export function harbourBranch(group:Group,joint:HarbourJoint,station:Station,floor:Texture,high:boolean){
  const half=harbourMouth.half,H=harbourMouth.height,L=joint.sideLength
  const toWorld=([s,h,d]:Point):Point=>{
    const p=joint.side(s,d)
    return [p.x,p.y+h,p.z]
  }
  const main=new Batch(toWorld),tiles=new Batch(toWorld,floor)
  const skins=westPanels(toWorld,station,'B',high,'exit')
  const segments=Math.ceil(L/(high?.18:.26))
  for(let i=0;i<segments;i++){
    const a=L*i/segments,b=L*(i+1)/segments
    tiles.quad([a,0,-half],[a,0,half],[b,0,half],[b,0,-half],
      0xc1bcb3,[.78,.85,.82,.77],1,(b-a)/2.52,a/2.52)
    main.quad([a,H,-half],[b,H,-half],[b,H,half],[a,H,half],0x383c42)
    for(const d of [-half,half]){
      const z=d<0?d+.022:d-.022
      main.quad([a,0,z],[b,0,z],[b,.14,z],[a,.14,z],0x777674)
      skins.panel('tile',[a,.14,d],[b,.14,d],[b,H,d],[a,H,d],0xf2eee6,
        [.69,.78,.96,1.15],[(i%7)/7,(i%7+1)/7,0,1])
      main.box((a+b)/2,H-.083,d*.65,b-a,.032,.084,0xffffff)
    }
  }
  // Wayfinding facing the common room. Leave the entire portal at eye
  // level open, with only the small illuminated fascia below the soffit.
  const s=L-.074
  main.box(s,H-.297,0,.084,.3,2.1,0x44484c)
  skins.panel('blade',[s+.046,H-.277,1.03],[s+.046,H-.277,-1.03],[s+.046,H-.032,-1.03],[s+.046,H-.032,1.03])
  const release=[main.finish(group),tiles.finish(group),skins.finish(group)]
  return ()=>release.forEach(f=>f())
}
