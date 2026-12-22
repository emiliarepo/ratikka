import {BufferGeometry,Float32BufferAttribute} from 'three'
import {sides,V,type Part} from '../people/kit.js'

// A cruise ferry of nobody in particular, 130 m long. The bow looks to positive z, the water is at 0.
const HALF=65,DECK=11.4
const hull=0x1f4a43,boot=0x6d2f2a,cream=0xf3ecdc,shade=0xd8d0bd,ochre=0xd99a3a,glass=0x26363f,steel=0x5d686c

/** Half the width of the hull at a place from stern to bow, at the water and at the deck. */
const beam=(z:number,up:number)=>{
  const bow=Math.max(0,(z-22+up*6)/(HALF-22+up*6)),stern=Math.max(0,(-z-46)/(HALF-46))
  return 11*Math.sqrt(Math.max(0,1-bow**(1.9+up*.9)))*(1-.16*stern**2*(1-up))
}
/** The stem leans forward, so that the deck reaches farther than the water line. */
const stem=(z:number,up:number)=>z>30?z-(1-up)*9*((z-30)/(HALF-30))**2:z

function plating(low:number,high:number){
  const pos:number[]=[],index:number[]=[],steps=26
  for(const side of sides){
    const start=pos.length/3
    for(let i=0;i<=steps;i++){
      const t=i/steps,z=-HALF+2*HALF*(t<.6?t*.9:.54+(t-.6)*1.15)
      for(const y of [low,high]){
        const up=Math.max(0,y/DECK)
        pos.push(side*beam(Math.min(z,HALF),up),y,stem(Math.min(z,HALF),up))
      }
    }
    for(let i=0;i<steps;i++){
      const a=start+i*2,quad=[a,a+2,a+1,a+1,a+2,a+3]
      index.push(...(side<0?quad:quad.reverse()))
    }
  }
  const row=(steps+1)*2
  // Transom and top
  index.push(0,1,row,row,1,row+1)
  for(let i=0;i<steps;i++){const a=i*2+1,b=row+a;index.push(a,a+2,b,b,a+2,b+2)}
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(pos,3))
  g.setIndex(index)
  const flat=g.toNonIndexed()
  flat.computeVertexNormals()
  flat.setIndex([...Array(flat.attributes.position.count).keys()])
  return flat
}
/** One deck with a rounded front: from, to, half width, height of the floor and of the deck. */
function storey(from:number,to:number,half:number,y:number,h:number,round=7,rake=0){
  const plan:[number,number][]=[[half,from]]
  for(let i=0;i<=5;i++){const a=i*Math.PI/10;plan.push([half*(.35+.65*Math.cos(a)),to-round+round*Math.sin(a)])}
  const ring=[...plan,...plan.map(([x,z]):[number,number]=>[-x,z]).reverse()],pos:number[]=[],index:number[]=[],n=ring.length
  for(const [i,[x,z]] of ring.entries()){
    const [u,w]=ring[(i+1)%n],k=pos.length/3,back=(q:number)=>q>from+1?rake:0
    pos.push(x,y,z,u,y,w,u,y+h,w-back(w),x,y+h,z-back(z))
    index.push(k,k+2,k+1,k,k+3,k+2)
  }
  const top=pos.length/3
  for(const [x,z] of ring)pos.push(x,y+h,z>from+1?z-rake:z)
  for(let i=1;i<n-1;i++)index.push(top,top+i+1,top+i)
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(pos,3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}
const decks=[[-60,45,10.6,DECK,2.7],[-60,43.5,10.6,14.1,2.7],[-57,40,8.9,16.8,2.9],[-54,38,10.7,19.7,2.7],[-50,36,10.7,22.4,2.7]] as const

export function cruiseFerry(part:Part){
  const body=part(1,({box,add,loft,rod,ball})=>{
    add(plating(-1.6,.9),boot)
    add(plating(.9,7.2),hull)
    add(plating(7.2,DECK),cream)
    // Rubbing strake, bow door line and anchors
    for(const s of sides){
      box(ochre,s*10.98,7.2,-20,.14,.45,82)
      box(steel,s*7.6,5.6,49.5,.9,1.5,1.2,0,s*.5)
    }
    // Stern: ramps to the car deck
    for(const s of sides){box(steel,s*4.6,3.6,-HALF-.05,6.6,4.8,.25);box(cream,s*4.6,6.3,-HALF-.1,6.9,.3,.3)}
    for(const [i,[from,to,half,y,h]] of decks.entries()){
      add(storey(from,to,half,y,h,8,.45),i===2?shade:cream)
      // The edge of each deck throws a line of shadow.
      add(storey(from-.25,to+.1,half+(i===2?1.75:.2),y+h-.16,.18,8),shade)
    }
    // Bridge with wings, sun deck and glass screen
    add(storey(14,37.2,9.6,25.1,2.9,5,.7),cream)
    box(cream,0,26.2,31.2,25,1.9,3)
    add(storey(26,37.55,9.75,26.15,1.15,5,.3),glass)
    for(const s of sides)box(glass,s*11.1,26.6,32.75,2.5,.95,.14)
    box(shade,0,25.2,-18,20.6,.2,62)
    for(const s of sides)box(glass,s*10.4,25.85,-8,.08,1.2,42)
    box(cream,0,26.4,-8,11,2.6,19)
    // Lifeboats hang in the recess of the third storey.
    for(const s of sides)for(let i=0;i<8;i++){
      const z=-46+i*10.4
      ball(0xe8702a,s*10.15,18.05,z,1.25,1.05,3.7)
      box(cream,s*10.15,18.75,z,1.5,.5,4.4)
      for(const w of [-2.7,2.7])rod(cream,new V(s*9,19.5,z+w),new V(s*10.6,19.2,z+w),.13,.13,4)
    }
    // Funnel with a dark top, vents and the mast
    loft(ochre,[[25.2,4.6,8.2],[31,4,7,-1.4],[33,3.8,6.6,-1.9]],16,0,0,-30)
    loft(cream,[[28.6,4.31,7.62,-.75],[29.9,4.2,7.4,-1.05]],16,0,0,-30)
    loft(0x23292c,[[33,3.8,6.6,-1.9],[34.6,3.5,6,-2.3]],16,0,0,-30)
    for(const s of sides)rod(0x23292c,new V(s*1.4,34,-32),new V(s*1.4,36.3,-33),.6,.6,6)
    rod(cream,new V(0,28,25),new V(0,36.5,23.4),.5,.25,6)
    box(cream,0,33,24,5.4,.3,.5)
    // Winches and bollards on the open bow
    for(const s of sides){box(steel,s*3,DECK+.5,51,1.3,1,2.2);rod(cream,new V(s*1.5,DECK,57),new V(s*1.5,DECK+1,57),.25,.25,5)}
  })
  // Every window is one pane. Two sets, so that not every cabin is awake.
  const panes=(awake:boolean)=>part(1,({add})=>{
    const pos:number[]=[],index:number[]=[]
    const pane=(s:number,x:number,y:number,z:number,w:number,h:number)=>{
      const k=pos.length/3
      pos.push(s*x,y,z-w/2,s*x,y,z+w/2,s*x,y+h,z+w/2,s*x,y+h,z-w/2)
      index.push(...(s>0?[k,k+2,k+1,k,k+3,k+2]:[k,k+1,k+2,k,k+2,k+3]))
    }
    for(const s of sides){
      for(const [n,[from,to,half,y]] of decks.entries())for(let z=from+2.5,i=0;z<to-9.5;z+=n===2?5.2:2.1,i++)
        if(((i*7+n*3+(s>0?1:0))%5<3)===awake)pane(s,half+.03,y+(n===2?.7:.8),z,n===2?3.9:1.25,n===2?1.5:1.15)
      // Portholes of the cabins under the car deck's line
      for(let z=-40,i=0;z<18;z+=2.6,i++)if((i*3%4<2)===awake)pane(s,11.02,8.6,z,.8,.8)
    }
    for(const [n,[from,,half,y]] of decks.entries())for(let x=-half+1.8,i=0;x<half-1.2;x+=2.3,i++)if(((i*5+n*3)%7<4)===awake){
      const k=pos.length/3
      pos.push(x-.7,y+.8,from-.04,x+.7,y+.8,from-.04,x+.7,y+1.95,from-.04,x-.7,y+1.95,from-.04)
      index.push(k,k+2,k+1,k,k+3,k+2)
    }
    const g=new BufferGeometry()
    g.setAttribute('position',new Float32BufferAttribute(pos,3))
    g.setIndex(index)
    g.computeVertexNormals()
    add(g,0xffffff)
  },'lamp')
  const lit=panes(true),dim=panes(false)
  const radar=part(1,({box})=>box(cream,0,0,0,5,.3,.45))
  return (at:Parameters<typeof body>[0],clock:number,dark:boolean)=>{
    body(at)
    lit(at,dark?0xffdc98:0x2f434d)
    dim(at,dark?0x3a3a36:0x2a3c46)
    radar(at,undefined,0,36.6,23.4,0,clock*1.4,0)
  }
}
