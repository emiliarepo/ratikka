import {CanvasTexture,SRGBColorSpace,type Group} from 'three'
import {Batch} from '../stations/frame.js'

const steel=0x323941, aluminium=0xb6b9b8
type Coord=[number,number]

// Hakaniemi uses a continuous two-colour strip, rather than a cube at
// head height. Keep the existing M texture in the upper part of the atlas.
export function paintStationStrip(c:CanvasRenderingContext2D,label:string,fi:string,sv:string){
  c.fillStyle='#ed351a'
  c.fillRect(0,1024,1024,132)
  c.fillStyle='#f9f8f2'
  c.fillRect(0,1156,1024,124)
  c.font='bold 101px Arial'
  c.fillText('M',19,1125)
  c.font='90px Arial'
  c.fillText(fi,123,1122,436)
  c.fillText(sv,617,1122,376)
  c.fillStyle='#006da9'
  c.fillRect(733,1156,95,124)
  c.fillRect(912,1156,112,124)
  c.fillStyle='#fff'
  c.font='bold 91px Arial'
  c.fillText('↘',738,1253,83)
  c.fillText(label,935,1253,75)
  c.fillStyle='#de4125'
  c.beginPath()
  c.moveTo(837,1262);c.lineTo(907,1262);c.lineTo(872,1173)
  c.fill()
}

export function hakaniemiFront(frame:Batch,faces:Batch,bottom:number,north:boolean){
  const y=(h:number)=>h-bottom
  const head=north?2.36:2.56, top=north?5.82:3.74
  const height=north?.45:.54, half=north?2.7:2.06
  const floor=north?.055:.29
  const box=(x:number,t:number,z:number,w:number,h:number,d:number,c:number)=>
    frame.box(x,y(t),z,w,h,d,c)
  // Mesh the corner in plan, preserving the parallel walk along the glass.
  // The packed pedestrian axis is 1.55 m off the original wall.
  function corner(x:number){
    return north?-.06-.8*Math.sqrt(Math.max(0,1-(x/half)**2)):-.03
  }
  function panel(l:number,r:number,b:number,t:number,k:number,c:number,tone?:number[]){
    frame.quad([l,y(b),corner(l)-k],[r,y(b),corner(r)-k],
      [r,y(t),corner(r)-k],[l,y(t),corner(l)-k],c,tone)
  }
  function name(l:number,r:number){
    const t=head+.074,k=north?.25:.136
    panel(l,r,t-.04,t+height+.03,k-.01,steel)
    faces.quad([r,y(t),corner(r)-k],[l,y(t),corner(l)-k],
      [l,y(t+height),corner(l)-k],[r,y(t+height),corner(r)-k],0xffffff,undefined,1,.195,.003)
  }
  function blade(x:number,z:number,h:number,size:number){
    const d=size/2
    box(x,h,z,size,size*1.72,size,0xcf281b)
    const corners:Coord[]=[[x+d,z-d],[x-d,z-d],[x-d,z+d],[x+d,z+d]]
    for(let i=0;i<4;i++){
      const [a,u]=corners[i],[b,v]=corners[(i+1)%4]
      const dx=.01*Math.sign(a+b-2*x), dz=.01*Math.sign(u+v-2*z)
      const l=y(h+size*.7),t=l+size
      faces.quad([a+dx,l,u+dz],[b+dx,l,v+dz],[b+dx,t,v+dz],[a+dx,t,u+dz],0xffffff,undefined,1,.795,.202)
    }
  }

  const n=north?8:6,w=half*2/n
  for(let i=0;i<n;i++){
    const l=i*w-half,r=l+w
    const centre=(l+r)/2,door=Math.abs(centre)<1.17
    // Stronger sky reflection at the head; alternate reflected buildings
    // across the curved northern facade. Darken under the header and plinth.
    const glass=door&&north?0xc1b59d:door?0x808684:0x7094a1
    panel(l,r,-.31,floor,.01,aluminium,[.18,.18,.62,.62])
    panel(l,r,floor,head,.01,glass,[.12,.16,.47,.29])
    panel(l,r,head,top,.01,i%3===0?0x81979d:0x7290a5,[.16,.19,1.14,.91])
    for(const [b,t,k] of [[floor+.07,head-.03,0x939f96],[head+.57,top-.09,0x688190]]){
      const d=((i+1)%3)*w*.17+l+.03
      panel(d,d+w*.15,b,t,.027,k,[.095,.11,.73,.68])
      panel(d+w*.156,d+w*.207,b,t,.03,aluminium,[.08,.12,.87,.61])
    }
    const a=corner(l)-.046, b=corner(r)-.046
    frame.quad([l,y(1.33),a],[r,y(1.36),b],[r,y(1.66),b],[l,y(1.62),a],0x758890,[.28,.21,.17,.13])
    frame.quad([l,y(1.96),a],[r,y(2.07),b],[r,y(2.09),b],[l,y(1.98),a],0xd4dedb,[.38,.42,.49,.33])
    for(const h of [floor,head,top-.12])panel(l,r,h,h+.117,.076,steel)
    if(north)panel(l,r,4.59,4.65,.076,steel)
    const dz=corner(l)
    box(l,-.12,dz-.062,.053,top+.12,.091,steel)
    box(l-.02,floor,dz-.113,.012,head-floor,.023,aluminium)
    if(door){
      box(centre*.23,.84,corner(centre*.23)-.134,.034,.72,.041,aluminium)
      for(let j=0;j<4;j++){
        const x=l+.075+j*w*.24
        box(x,1.56,corner(x)-.096,.037,.036,.012,0xf5edd7)
      }
    }
  }
  box(half,-.12,corner(half)-.06,.062,top+.12,.098,steel)
  if(north){
    name(-2.16,-.016)
    name(.016,2.16)
    // The lightboxes have a dark return on the two streetward edges.
    for(const k of [-1,1]){
      const x=k*2.16
      box(x,head+.034,corner(x)-.096,.04,height+.07,.301,steel)
    }
    const a=1.42
    panel(a,a+.54,.92,1.81,.135,steel)
    panel(a+.03,a+.51,.95,1.76,.141,0xd7d8c6)
    panel(a+.03,a+.51,1.67,1.79,.154,0x1d7197)
    for(let i=0;i<5;i++)panel(a+.07,a+.47,1.03+.134*i,1.06+.134*i,.148,i===3?0xb9573a:0x708184)
    box(.32,3.55,-.89,.12,1.05,.51,steel)
    blade(.32,-1.23,3.45,.65)
    // Toinen linja: narrow rounded corner glazing grows into Lyyra above.
    for(const side of [-1,1])box(half*side,-.08,.12,.14,top+.08,.43,steel)
    box(0,.01,-.65,2.1,.063,1.45,0x8e9193)
  }else{
    // Siltasaarenkatu: the low square pavilion is on the raised island.
    // The street sign has its own post on the right, outside the approach.
    name(-1.72,1.72)
    box(-2.31,.24,-.26,.105,4.42,.105,aluminium)
    blade(-2.31,-.26,4.58,.69)
    box(0,top-.08,3.27,half*2+.09,.12,6.83,steel)
    for(const k of [-1,1]){
      const x=k*half
      box(x,-.3,3.31,.135,.62,6.65,0x8e887d)
      for(let j=0;j<5;j++){
        const d=1.328*j
        frame.quad([x,y(.315),d],[x,y(.315),d+1.328],[x,y(top),d+1.328],[x,y(top),d],
          0x65818b,[.087,.13,.69,.49])
        box(x,.31,d,.102,top-.31,.05,steel)
        box(x,2.63,d+.664,.083,.061,1.328,steel)
      }
    }
    box(0,-.27,6.64,half*2,top+.27,.06,0x37484e)
    faces.quad([-1.72,y(2.63),6.69],[1.72,y(2.63),6.69],[1.72,y(3.17),6.69],
      [-1.72,y(3.17),6.69],0xffffff,undefined,1,.195,.003)
    frame.quad([-1.01,y(.003),-1.6],[1.01,y(.003),-1.6],[1.01,y(.324),-.101],[-1.01,y(.324),-.101],0x9b9b92)
  }
}

// The station fascia and market-side pavilion remain where they are. Add
// dated service wayfinding rather than closing an operating retail door.
export function hakaniemiMarketNotice(site:Group,bottom:number){
  const c=document.createElement('canvas')
  c.width=768;c.height=256
  const g=c.getContext('2d')!
  g.fillStyle='#ffdf39';g.fillRect(0,0,c.width,c.height)
  g.fillStyle='#252525';g.font='bold 43px Arial'
  g.fillText('Ei kulkua metroon',32,55)
  g.fillText('Ingen passage till metron',32,111)
  g.fillText('Metro: A / B',32,181)
  g.font='30px Arial'
  g.fillText('Liiketilat · Affärslokaler',32,226)
  const map=new CanvasTexture(c);map.colorSpace=SRGBColorSpace
  const board=new Batch(([x,y,z])=>[x,y-bottom,z],map)
  board.quad([-.04,1.58,-.165],[-1.26,1.58,-.165],[-1.26,2,-.165],[-.04,2,-.165],0xffffff)
  const release=board.finish(site)
  return ()=>{release();map.dispose()}
}
