import {Batch,type Point} from '../stations/frame.js'
import {CanvasTexture,Group,ShapeUtils,SRGBColorSpace,Vector2} from 'three'

export const aaltoTietotieBuilding='bhsy101769295F'
const tietotieRing=[
  [-6945.95,-1726.31],[-6922.15,-1747.78],[-6911.48,-1732.36],[-6925.15,-1722.86],
  [-6928.83,-1728.09],[-6939.17,-1718.79],[-6941.34,-1721.2],[-6944.35,-1718.48],
  [-6948.84,-1723.46],[-6945.83,-1726.17],
] as const
const black=0x202426,steel=0x484b4a,granite=0x858782,corten=0x9c5e40

function entranceSign(campus:boolean){
  const canvas=document.createElement('canvas')
  canvas.width=1024;canvas.height=128
  const c=canvas.getContext('2d')!
  c.fillStyle='#ed401c';c.fillRect(0,0,1024,79)
  c.fillStyle='#f8f6ec';c.fillRect(0,79,1024,49)
  c.textBaseline='middle'
  c.font='700 54px system-ui';c.fillText('M',21,42)
  c.font='600 43px system-ui'
  c.fillText('Aalto-yliopisto   Aalto-universitetet',103,42,805)
  c.font='500 33px system-ui';c.fillStyle='#252830'
  c.fillText(campus?'Aalto University  ·  A Bloc':'Aalto University  ·  Tietotie / Datavägen',103,103,790)
  c.fillStyle='#087aaf';c.fillRect(937,79,87,49)
  c.fillStyle='#fff';c.font='700 31px system-ui';c.fillText(campus?'A':'B',968,103)
  const map=new CanvasTexture(canvas);map.colorSpace=SRGBColorSpace
  return map
}

// x is across the verified opening, −z faces the approach. At A only the
// metro threshold is modelled: existing Väre/A Bloc owns the building.
export function aaltoPortal(site:Group,map:CanvasTexture,campus:boolean,high:boolean){
  const solid=new Batch(p=>p),signMap=entranceSign(campus),signs=new Batch(p=>p,signMap)
  const box=solid.box.bind(solid)
  function fascia(x:number,y:number,z:number,width:number){
    box(x,y-.05,z+.088,width+.09,.48,.12,black)
    signs.quad([x+width/2,y,z],[x-width/2,y,z],[x-width/2,y+.38,z],[x+width/2,y+.38,z],0xffffff)
  }
  function opening(x:number,width:number,z:number){
    for(const k of [-1,1]){
      const e=x+k*width/2
      box(e,-.03,z+.15,.12,2.77,.34,steel)
      box(e,.08,z+.34,.33,2.58,.19,black)
    }
    const a=width/2-.15
    // Inner relief suggests the two public glazed doors and the real dark
    // reveal. Start the transition in the unobstructed apron in front.
    for(const k of [-1,1]){
      const l=x+k*a/2
      solid.quad([l-a*.47,.11,z+.48],[l+a*.47,.11,z+.48],[l+a*.47,2.6,z+.48],[l-a*.47,2.6,z+.48],
        0x566367,[.38,.55,1.31,1.04])
      box(l,.92,z+.44,a*.87,.035,.038,0xa9aea9)
      box(l+Math.sign(k)*a*.48,.11,z+.45,.044,2.47,.05,steel)
    }
    box(x,2.625,z+.23,width,.11,.44,steel)
  }
  if(campus){
    const w=4.8,z=.11
    opening(0,w,z)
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
    const ring=tietotieRing.map(([x,z])=>{
      const a=x-site.position.x,b=z-site.position.z
      return new Vector2(a*c+b*s,b*c-a*s)
    })
    const h=(a:Vector2)=>4.69-(a.y<17?.098*a.y:.098*17+.03*(a.y-17))+.081*Math.min(0,a.x)
    const point=(v:Vector2,y:number):Point=>[v.x,y,v.y]
    for(const [a,b,d] of ShapeUtils.triangulateShape(ring,[])){
      const p=ring[a],q=ring[b],r=ring[d]
      solid.quad(point(p,h(p)),point(q,h(q)),point(r,h(r)),point(r,h(r)),0x394244)
    }
    for(const [i,p] of ring.entries()){
      const q=ring[(i+1)%ring.length],length=p.distanceTo(q),glazed=i===0||i===3||i===4||i===7||i===8
      const count=Math.ceil(length/(high?1.32:2.1))
      for(let j=0;j<count;j++){
        const a=p.clone().lerp(q,j/count),b=p.clone().lerp(q,(j+1)/count)
        const y=h(a),z=h(b),door=i===7&&Math.abs((a.x+b.x)/2)<1.9
        solid.quad(point(a,y-.36),point(b,z-.36),point(b,z),point(a,y),
          j%5===3?0x394345:0x303a3e,[.76,.85,1.04,1.05])
        solid.quad(point(a,-.08),point(b,-.08),point(b,.29),point(a,.29),granite,[.78,.78,.96,.96])
        if(!door){
          const tint=glazed?(j%3===0?0x677c7b:0x536b6f):corten
          solid.quad(point(a,.29),point(b,.29),point(b,z-.36),point(a,y-.36),tint,[.47,.53,.9,.82])
        }else solid.quad(point(a,2.72),point(b,2.72),point(b,z-.36),point(a,y-.36),black)
        if(glazed&&!door){
          const dx=b.x-a.x,dz=b.y-a.y
          solid.quad(point(a,.29),point(new Vector2(a.x+dx*.032,a.y+dz*.032),.29),
            point(new Vector2(a.x+dx*.032,a.y+dz*.032),y-.36),point(a,y-.36),black)
        }
      }
    }
    // A narrow dark threshold under the high side of the folded canopy.
    opening(0,3.54,.18)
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
  return {site,map:signMap,dispose(){done();doneSign();signMap.dispose();map.dispose()}}
}
