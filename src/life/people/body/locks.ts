import {blend,bones,ease,ink,lerp,shade,type Clay,type Ink,type XYZ} from './clay.js'
import {dice} from './dice.js'
import {headPivot} from './head.js'
import type {Look} from './look.js'

export function scalpNormal(x:number,y:number,z:number,long:boolean):XYZ{
  return [x*12,Math.max(0,y-.15)*14+(long?2*ease((.012-y)/.087):0),z*10]
}

/** The forty columns of the sweep in scripts/people/groom.py run from
 * the nape, over the left temple, across the brow and back to the nape.
 * A loose lock starts inside the fitted sweep. Its neighbours can share
 * the direction of the comb without sharing the same tip. */
export function dressHair(clay:Clay,look:Look,sweep:XYZ[],fringe:number,colour:Ink){
  // Reserve the largest backpack and both straps. Each lock uses nine
  // vertices and ten triangles, up to 1,500 extra triangles per head.
  const limit=Math.floor(Math.min(150,(clay.freeVertices-268)/9,(clay.freeFaces-424)/10))
  if(limit<=0)return
  const part=22
  const {hair,head,hat}=look,covered=hat!=='none'
  const tight=hair==='buzz'||hair==='undercut',curly=hair==='afro'||hair==='curls'
  const base=blend(colour,ink(look.hairBase),look.hairLeft*.6)
  const diceRoll=dice(look.hairBase,Math.floor(look.face.bridge*1031))
  const noise=()=>2*diceRoll()-1
  // Sample the shaped head, including the tuck under a hat.
  function point(u:number,v:number):XYZ{
    const j=Math.min(7,Math.floor(v)),i=Math.floor(u),s=u-i,t=v-j
    const a=40*j+(i+40)%40,b=40*j+(i+41)%40
    const axis=(k:number)=>lerp(lerp(sweep[a][k],sweep[b][k],s),lerp(sweep[a+40][k],sweep[b+40][k],s),t)
    return [axis(0),axis(1),axis(2)]
  }

  // The upper part rests against the fitted sweep. Only the last
  // three triangles need a reverse face where the tip comes free.
  function lock(u:number,layer:'edge'|'part'|'crown'){
    const a=noise(),b=noise(),c=noise()
    const edge=layer==='edge',divide=layer==='part',dir=Math.sign(u-part)||1
    const front=ease((8-Math.abs(u-20))/4),at=point(u,8)
    const long=ease((.065-at[1])/.115),fine=edge&&c<.42
    const fall=tight?.49+front*.38:curly?1.18:1
    const width=(fine?.0024:edge?.0054:divide?.0034:.0058)*(.98+.36*b)
    const lift=(fine?.002:edge?.0026:.0015)*fall*(.89+.44*a)
    const drop=edge?(.007+.005*a+.006*long+front*(fringe+.008+.007*b))*fall:0
    const start=divide?3.5+2.35*b:edge?(covered?6.7:5.52+1.38*b):1.29+1.14*b
    const end=divide?Math.min(7.9,start+3.48):edge?8:Math.min(7.9,start+5.25+.95*c)
    const wave=Math.sin(u*Math.PI/5+look.face.bridge*6)
    const flow=divide?dir*(2.45+.84*b):front*dir*(tight?.35:1.04)+(.5+.51*long)*wave+.34*a
    const tone=shade(blend(base,colour,.5+.45*c),.98+(edge?.2:.095)*a)
    const across=.04+.19*(.5+.5*b)
    let left=0,right=0
    for(let j=0;j<=4;j++){
      const t=j/4,arc=Math.sin(Math.PI*t)
      const col=u+flow*(divide?t:t-1)+arc*(curly?.68:.27)*(b+wave)
      const [x,y,z]=point(col,lerp(start,end,t))
      const radial=Math.hypot(x,z)||1,up=Math.max(0,y-.139)*1.13
      const norm=Math.hypot(radial,up),nx=x/norm,ny=up/norm,nz=z/norm
      const out=j===0?-.001:lift*(arc+(edge?t*.78:.06))
      const curl=curly?.003*Math.sin(t*7+a*3):0
      const h=y+ny*out-drop*t*t*t
      const wide=width*(j===0?.21:j===1?.8:j===2?1:j===3?.43:0)
      const paint=shade(tone,edge?.93+.15*arc:1)
      const vertex=(side:number)=>{
        const offset=side*wide+curl
        const px=x+nx*out-z/radial*offset,pz=z+nz*out+x/radial*offset
        const v=clay.vertex([head*px,headPivot[1]+head*h,headPivot[2]+head*pz],paint,[bones.head,bones.neck,ease(-h/.1)],
          across+side*wide,(1-.75*long)*(j===4?.64:j===3?.34:side<0?.27:.14))
        // The crown reads as one surface. Only the free ends turn
        // away from it and take a highlight of their own.
        return clay.comb(v,edge&&j>=2?[nx-side*.12*z/radial,ny+.09*arc,nz+side*.12*x/radial]:scalpNormal(px,h,pz,long>0))
      }
      const l=vertex(-1),r=j===4?l:vertex(1)
      if(j){
        clay.face(left,right,r)
        if(l!==r)clay.face(left,r,l)
        if(j>=3){
          clay.face(right,left,r)
          if(l!==r)clay.face(r,left,l)
        }
      }
      left=l;right=r
    }
  }
  clay.of(curly?'curls':'hair',()=>{
    // Allocate the silhouette first, even on a coat with every accessory.
    const edge=Math.min(covered?40:77,limit)
    for(let i=0;i<edge;i++){
      const u=(i+.5+noise()*.43)/edge
      lock(covered?(u*27+26.5)%40:u*40,'edge')
    }
    if(covered)return
    const split=tight||curly?0:Math.min(16,limit-edge)
    for(let i=0;i<split;i++)lock(part+(i%2?1:-1)*(.14+.24*noise()**2),'part')
    const crown=limit-edge-split
    for(let i=0;i<crown;i++)lock((i+.5+.43*noise())*40/crown,'crown')
  })
}
