import {Batch,type Point} from '../stations/frame.js'
import {CanvasTexture,Group,SRGBColorSpace} from 'three'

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
    box(x,y-.05,z+.036,width+.09,.48,.12,black)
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
    box(0,3.52,-.72,5.75,.20,1.85,0xcacccd)
    for(let i=0;i<5;i++){
      const d=-.28-i*.28
      box(0,3.43,d,5.6,.09,.055,0xe1e0d9)
    }
    box(0,3.425,-1.34,.53,.061,.084,0xe4dec8)
  }else{
    // B: the low glazed wedge runs away west of the door. An overhanging
    // copper underside frames its doors; the plinth is one pavement step.
    opening(.38,3.54,.018)
    fascia(.38,2.75,-.14,3.89)
    const l=-10.64,r=3.0
    const roof=(x:number)=>1.15+(x-l)*4.34/(r-l)
    const tail=(x:number)=>1.05+(x-l)*.16
    const count=21
    for(let i=0;i<count;i++){
      const a=l+(r-l)*i/count,b=l+(r-l)*(i+1)/count
      const ax=roof(a),bx=roof(b)
      const gl=zGlass(a),gr=zGlass(b)
      solid.quad([a,ax,gl-.018],[b,bx,gr-.018],[b,bx-.55,gr-.018],[a,ax-.55,gl-.018],i%4===0?0x445557:0x384849,[.78,1.05,.6,.72])
      solid.quad([a,ax-.55,gl],[b,bx-.55,gr],[b,tail(b),3.7],[a,tail(a),3.7],i%3===0?0x9b6244:corten,[.58,.72,.69,.66])
      if(a<-1.46)solid.quad([a,.29,gl],[Math.min(-1.46,b),.29,gr],[Math.min(-1.46,b),bx-.55,gr],[a,ax-.55,gl],i%4===0?0x7d8f8a:0x738a8d,[.29,.38,1.12,1.22])
      if(i&&a<-1.45&&high)box(a,.28,gl-.025,.035,ax-.8,.052,0x303b3c)
    }
    box(-6.07,-.18,.27,9.21,.47,.8,granite)
    box(2.84,-.12,.16,.47,4.4,.57,black)
    box(2.42,-.07,1.59,1.17,4.48,2.35,0x424e4b)
    box(.32,3.14,-.27,1.75,.049,.10,0xffd49c)
    // Entrance remains clear. Rail follows the left guard face, not the door.
    box(-4.37,.91,-.44,4.0,.07,.07,0xaeb9bb)
    for(let j=0;j<4;j++)box(-6.36+j*1.32,-.13,-.44,.061,1.12,.061,0xaeb9bb)
    function zGlass(x:number){return x<-1.38?.62+(x+1.38)*-.075:-.43}
  }
  const done=solid.finish(site),doneSign=signs.finish(site)
  return {site,map:signMap,dispose(){done();doneSign();signMap.dispose();map.dispose()}}
}
