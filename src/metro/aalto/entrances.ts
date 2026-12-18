import {stationName,signSymbol} from '../stations/wayfinding.js'
import {Batch,type Point} from '../stations/frame.js'
import {CanvasTexture,Group,ShapeUtils,SRGBColorSpace,Vector2} from 'three'

import {aaltoTietotieRing} from './b-approach.js'
export {aaltoTietotieBuilding} from './b-approach.js'
const black=0x202426,steel=0x484b4a,granite=0x858782,corten=0x9c5e40

function entranceSign(campus:boolean){
  const canvas=document.createElement('canvas')
  canvas.width=1024;canvas.height=128
  const c=canvas.getContext('2d')!
  stationName(c,0,66,'Aalto-yliopisto','Aalto-universitetet')
  c.fillStyle='#fff';c.fillRect(0,66,1024,62)
  signSymbol(c,'M',0,66,61,62);signSymbol(c,'lift',63,66,61,62);signSymbol(c,'access',126,66,61,62)
  c.fillStyle='#0874ae';c.fillRect(962,66,62,62)
  c.textAlign='center';c.fillStyle='#fff';c.font='bold 52px Arial';c.fillText(campus?'A':'B',993,100)
  const map=new CanvasTexture(canvas);map.colorSpace=SRGBColorSpace
  return map
}

// x is across the verified opening, −z faces the approach. At A only the
// metro threshold is modelled: existing Väre/A Bloc owns the building.
export function aaltoPortal(site:Group,map:CanvasTexture|undefined,campus:boolean,high:boolean,openCampus=false,openTietotie=false){
  const solid=new Batch(p=>p),signMap=entranceSign(campus),signs=new Batch(p=>p,signMap)
  const box=solid.box.bind(solid)
  function fascia(x:number,y:number,z:number,width:number){
    box(x,y-.05,z+.088,width+.09,.48,.12,black)
    signs.quad([x+width/2,y,z],[x-width/2,y,z],[x-width/2,y+.38,z],[x+width/2,y+.38,z],0xffffff)
  }
  function opening(x:number,width:number,z:number,retracted=false){
    for(const k of [-1,1]){
      const e=x+k*width/2
      box(e,-.03,z+.15,.12,2.77,.34,steel)
      box(e,.08,z+.34,.33,2.58,.19,black)
    }
    const edge=width/2-.15, gap=retracted?1.36:0, a=edge-gap
    // Keep the campus portal open in the physical pilot: the opaque
    // legacy door relief must not cover the actual walkable aperture.
    for(const k of [-1,1]){
      const l=x+k*(gap+a/2)
      solid.quad([l-a*.47,.11,z+.48],[l+a*.47,.11,z+.48],[l+a*.47,2.6,z+.48],[l-a*.47,2.6,z+.48],
        0x566367,[.38,.55,1.31,1.04])
      box(l,.92,z+.44,a*.87,.035,.038,0xa9aea9)
      box(l+Math.sign(k)*a*.48,.11,z+.45,.044,2.47,.05,steel)
    }
    box(x,2.625,z+.23,width,.11,.44,steel)
  }
  if(campus){
    const w=4.8,z=.11
    opening(0,w,z,openCampus)
    box(0,2.72,.24,w+.55,.84,.83,black)
    fascia(0,2.83,-.2,4.84)
    box(-w*.54,-.055,.45,.54,3.54,.9,0x423e38)
    box(w*.54,-.055,.45,.62,3.54,.9,0x423e38)
    // Restrained A Bloc lintel and white blade soffit at the public door.
    box(0,3.52,-.72,5.75,.20,1.85,black)
    for(let i=0;i<5;i++){
      const d=-.28-i*.28
      box(0,3.49,d,5.45,.031,.071,0xe1e0d9)
    }
    box(0,3.425,-1.34,.53,.061,.084,0xe4dec8)
  }else{
    // B's actual 2017 roof footprint comes from the same HSY feature as
    // the packed solid and collision polygon. The canopy and façade
    // replace only that render shell, not the adjacent building.
    const n=-site.rotation.y,c=Math.cos(n),s=Math.sin(n)
    const ring=aaltoTietotieRing.map(([x,z])=>{
      const a=x-site.position.x,b=z-site.position.z
      return new Vector2(a*c+b*s,b*c-a*s)
    })
    const h=(a:Vector2)=>5.22+.031*a.y-.041*a.x
    const point=(v:Vector2,y:number):Point=>[v.x,y,v.y]
    for(const [a,b,d] of ShapeUtils.triangulateShape(ring,[])){
      const p=ring[a],q=ring[b],r=ring[d]
      solid.quad(point(p,h(p)),point(q,h(q)),point(r,h(r)),point(r,h(r)),0x394244)
    }
    for(const [i,p] of ring.entries()){
      const q=ring[(i+1)%ring.length],length=p.distanceTo(q),glazed=i===0||i===3||i===4||i===7||i===8
      const count=Math.ceil(length/(high?1.32:2.1))
      const bank=openTietotie&&i===2,from=.247,to=.878
      const splits=Array.from({length:count+1},(_,j)=>j/count)
      if(bank){
        splits.push(from,to)
        splits.sort((a,b)=>a-b)
        const hood=(u:number,run:number,y:number):Point=>[
          p.x+(q.x-p.x)*u+(q.y-p.y)*run/length,y,p.y+(q.y-p.y)*u-(q.x-p.x)*run/length]
        for(const u of [from,to]){
          solid.quad(hood(u,0,-.32),hood(u,4,-.32),hood(u,4,-.2),hood(u,0,2.18),corten)
        }
        for(let l=0;l<12;l++){
          const a=from+(to-from)*l/12,b=a+(to-from)/12
          solid.quad(hood(a,0,2.18),hood(b,0,2.18),hood(b,4,-.2),hood(a,4,-.2),l%3?0x4c5153:0x43494b)
        }
      }
      for(let j=0;j+1<splits.length;j++){
        const a=p.clone().lerp(q,splits[j]),b=p.clone().lerp(q,splits[j+1])
        const shaft=bank&&splits[j]>=from&&splits[j+1]<=to
        const y=h(a),z=h(b),door=i===7&&Math.abs((a.x+b.x)/2)<1.9
        solid.quad(point(a,y-.36),point(b,z-.36),point(b,z),point(a,y),
          j%5===3?0x394345:0x303a3e,[.76,.85,1.04,1.05])
        if(!shaft&&!(openTietotie&&door))solid.quad(point(a,-.08),point(b,-.08),point(b,.29),point(a,.29),granite,[.78,.78,.96,.96])
        if(!door){
          const tint=glazed?(j%3===0?0x677c7b:0x536b6f):corten
          const lower=shaft?2.16:.29
          solid.quad(point(a,lower),point(b,lower),point(b,z-.36),point(a,y-.36),tint,[.47,.53,.9,.82])
        }else solid.quad(point(a,2.72),point(b,2.72),point(b,z-.36),point(a,y-.36),black)
        if(glazed&&!door){
          const dx=b.x-a.x,dz=b.y-a.y
          solid.quad(point(a,.29),point(new Vector2(a.x+dx*.032,a.y+dz*.032),.29),
            point(new Vector2(a.x+dx*.032,a.y+dz*.032),y-.36),point(a,y-.36),black)
        }
      }
    }
    // A narrow dark threshold under the high side of the folded canopy.
    opening(0,3.54,.18,openTietotie)
    fascia(0,2.76,-.07,3.99)
    const l=-2.56,r=4.03
    solid.quad([l,4.35,-.67],[r,4.73,-.67],[r,4.35,1.02],[l,4.21,.97],black)
    solid.quad([l,4.22,-.67],[r,4.6,-.67],[r,4.35,1.03],[l,4.21,.98],corten,[.82,.94,1.15,.85])
    solid.quad([l,4.22,-.667],[r,4.60,-.667],[r,4.74,-.667],[l,4.35,-.667],black)
    for(const x of [-1.6,.65,2.48])box(x,4.27+(x+1.6)*.059,-.11,.46,.046,.078,0xffd49c)
    // Fit to the paved entrance pad; never fence across the approach trigger.
    box(2.84,.91,-.97,1.55,.064,.067,0xa5adad)
    for(const x of [2.11,3.59])box(x,-.1,-.97,.055,1.08,.055,0xa5adad)
  }
  const done=solid.finish(site),doneSign=signs.finish(site)
  return {site,map:signMap,dispose(){done();doneSign();signMap.dispose();map?.dispose()}}
}
