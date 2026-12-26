import {InstancedMesh,Matrix4,Mesh,MeshBasicMaterial,PlaneGeometry,type Group} from 'three'
import {Batch,xyz,type LinePose,type Point} from '../../render/mesh.js'
import {boardMaterial} from './platform-boards.js'
import {glowing,type StationBatch} from './station-batch.js'

const bronze=0xa8936f,seam=0x7d6b4e,white=0xe6e6e1,concrete=0xa9a69d,steel=0x5b6670,sheet=0x93a2aa,inside=0xe3ddcd,floor=0x8f8a80
/** Floor of the hall and of the glazed bridges above the tracks. */
export const FLOOR=26
/** The hall above tracks 1 to 4, and the part of it with the ways to the trains. */
const hall={r:[-20.6,6.95],s:[62.4,106.4],shop:-5.2} as const
const bridge={from:76.65,to:83.75,west:-54,east:51,door:[-26.4,-23.6]} as const
type Side=readonly [along:number,out:number,length:number]

/** The hall in bronze sheet metal, with rounded edges, and the two glazed bridges to the shopping centres. */
export function malmiHall(p:LinePose,m:StationBatch,root:Group){
  const [r0,r1]=hall.r,[s0,s1]=hall.s,R=1.3
  // The outline runs round the hall. The profile goes from the underside over the wall to the roof.
  const corner=(r:number,s:number,turn:number)=>Array.from({length:5},(_,i):Side=>{
    const a=(turn+i/4)*Math.PI/2
    return [r+R*Math.cos(a),s+R*Math.sin(a),a]
  })
  const wall=(from:Side,to:Side)=>{
    const l=Math.hypot(to[0]-from[0],to[1]-from[1]),n=Math.max(1,Math.round(l/2.6)),a=(from[2]+to[2])/2
    return Array.from({length:n-1},(_,i):Side=>[from[0]+(to[0]-from[0])*(i+1)/n,from[1]+(to[1]-from[1])*(i+1)/n,a])
  }
  const corners=[corner(r1-R,s1-R,0),corner(r0+R,s1-R,1),corner(r0+R,s0+R,2),corner(r1-R,s0+R,3)]
  corners[3][4]=[corners[3][4][0],corners[3][4][1],0]
  // The bridges enter through the two long sides.
  const ends:Side[]=[[r0,bridge.to,Math.PI],[r0,bridge.from,Math.PI]],doors:Side[]=[[r1,bridge.from,0],[r1,bridge.to,0]]
  const line=(...stops:Side[])=>stops.slice(1).flatMap((to,i)=>[...wall(stops[i],to),...i<stops.length-2?[to]:[]])
  const ring=[...corners[0],...line(corners[0][4],corners[1][0]),...corners[1],...line(corners[1][4],...ends,corners[2][0]),
    ...corners[2],...line(corners[2][4],corners[3][0]),...corners[3],...line(corners[3][4],...doors,corners[0][0])]
  const profile=[[-.7,25],[-.18,25.2],[0,25.6],[0,29.85],[-.12,30.4],[-.5,30.8],[-1.1,31]] as const
  const at=([r,s,a]:Side,[out,h]:readonly [number,number]):Point=>xyz(p,r+out*Math.cos(a),h,s+out*Math.sin(a))
  ring.forEach((a,i)=>{
    const b=ring[(i+1)%ring.length],mid=(a[1]+b[1])/2
    const open=mid>bridge.from&&mid<bridge.to&&Math.abs(a[0]-b[0])<.01
    for(let k=1;k<profile.length;k++)if(!(open&&k<4))m.quad(at(a,profile[k-1]),at(b,profile[k-1]),at(b,profile[k]),at(a,profile[k]),bronze)
    if(!open){
      m.beam(at(a,[.015,25.6]),at(a,[.015,29.85]),.05,.05,seam)
      m.beam(at(a,[.015,27.75]),at(b,[.015,27.75]),.05,.05,seam)
    }
  })
  const box=(r:readonly [number,number],h:readonly [number,number],s:readonly [number,number],c:number)=>
    m.axis(p,(r[0]+r[1])/2,(h[0]+h[1])/2,(s[0]+s[1])/2,r[1]-r[0],h[1]-h[0],s[1]-s[0],c)
  box([r0+.9,r1-.9],[30.75,30.98],[s0+.9,s1-.9],floor)
  // Ceiling, walls and shop fronts around the ways to the trains.
  box([r0+.5,r1-.5],[29.55,29.8],[s0+.5,s1-.5],inside)
  for(const r of [-2.6,3.6])box([r-.07,r+.07],[29.48,29.55],[s0+1,s1-1],0xffffff)
  for(const s of [66,72,78,84,90,96,102])m.axis(p,.6,29.5,s,5,.06,.14,glowing)
  const windows:number[]=[]
  for(const [a,b] of [[s0+.9,bridge.from],[bridge.to,s1-.9]] as const){
    box([r0+.3,hall.shop],[25,25.95],[a,b],concrete)
    box([hall.shop-.2,hall.shop],[25.95,29.55],[a,b],inside)
    box([r1-.5,r1-.3],[25.2,29.55],[a,b],inside)
    for(let s=a+1.6;s<b-2.4;s+=3.4){
      box([hall.shop-.02,hall.shop+.03],[26.5,28.7],[s,s+2.7],0x33444c)
      windows.push(s+1.35)
      box([hall.shop,hall.shop+.06],[28.7,29.05],[s,s+2.7],steel)
    }
  }
  displays(p,root,hall.shop+.035,27.6,windows)
  for(const s of [bridge.from,bridge.to])box([r0,hall.shop],[25.6,29.55],[s-.1,s+.1],inside)
  box([hall.shop,r1-.7],[25.3,29.55],[s0+.15,s0+.35],inside)
  for(const r of [[hall.shop,-3.45],[-1.15,1.15],[3.45,r1-.4]] as const)box(r,[25.6,29.55],[100.2,100.4],inside)
  // Glass around the stairwell. The stairs arrive at its north end.
  for(const r of [-.9,3.2]){
    m.axis(p,r,27.06,(s0+91.5)/2,.07,.07,91.5-s0-1,steel)
    for(let s=s0+.7;s<91.5;s+=1.9)m.axis(p,r,26.5,s,.05,1.06,.05,steel)
    m.axis(p,r,26.02,(s0+91.5)/2,.08,.1,91.5-s0-1,steel)
  }
  // Plant room with a sloping end, and the round tower at the east bridge.
  const top=35.2
  box([-13,-3],[30.9,top],[84,96],white)
  for(const side of [-13,-3])m.quad(xyz(p,side,30.9,96),xyz(p,side,30.9,102.5),xyz(p,side,30.95,102.5),xyz(p,side,top,96),white)
  m.quad(xyz(p,-13,top,96),xyz(p,-3,top,96),xyz(p,-3,30.95,102.5),xyz(p,-13,30.95,102.5),sheet)
  for(let s=85.5;s<96;s+=1.5)for(const r of [-13.02,-2.98])m.axis(p,r,33.05,s,.03,4.3,.06,0xc6c8c4)
  m.post(xyz(p,8.1,24.6,75.4),1.05,11,white,1.05,20)
  m.post(xyz(p,8.1,35.6,75.4),1.12,.5,steel,.02,20)
  // Round columns with pale rings carry the hall. None stands on a track or in the way to the stairs.
  const column=(r:number,s:number,y:number)=>{
    m.solid.whole(()=>{
      m.solid.post(xyz(p,r,y-.2,s),.42,25.2-y,concrete,.42,14)
      for(let i=0;i<4;i++)m.solid.post(xyz(p,r,y+.5+i*.34,s),.45,.16,0x9fb4c2,.45,14)
    })
  }
  for(const s of [66,77,88,99]){
    column(-19,s,18)
    column(-5.3,s,18.25)
    column(4.4,s,18.25)
  }
  for(const [r,y] of [[-42,17.4],[-28,17.2],[12,16.9],[26.8,16.7],[45.5,16.6]] as const){
    for(const s of [bridge.from+1,bridge.to-1])column(r,s,y)
    box([r-.45,r+.45],[24.6,25.25],[bridge.from-.1,bridge.to+.1],concrete)
  }
  // Parapets of the passage to the west stair.
  const {to,door:[w0,w1]}=bridge
  for(const [r,s] of [[[w1,w1+.12],[to,94.52]],[[w0-.12,w0],[to,91.6]],[[-34.22,-34.1],[91.6,94.52]],[[-34.1,w1],[94.4,94.52]],[[-31.1,w0],[91.48,91.6]]] as const)
    box(r,[25.6,27.1],s,white)
  bridges(p,m,root)
  sign(p,root,-15.2,28,s1+.03)
}

/** The glazed bridges. White parapets, a band of windows and a low roof of sheet metal. */
function bridges(p:LinePose,m:Batch,root:Group){
  const glass=new Batch(),{from,to}=bridge
  for(const [a,b] of [[bridge.west,hall.r[0]],[hall.r[1],bridge.east]] as const){
    const mid=(a+b)/2,l=b-a
    m.axis(p,mid,25.55,(from+to)/2,l,.7,to-from,concrete)
    m.axis(p,mid,29.62,(from+to)/2,l,.1,to-from,inside)
    m.axis(p,mid,29.54,(from+to)/2,l-1,.06,.16,glowing)
    for(const [s,out] of [[from,-1],[to,1]] as const){
      m.quad(xyz(p,a,29.75,s+out*.25),xyz(p,b,29.75,s+out*.25),xyz(p,b,30.7,(from+to)/2),xyz(p,a,30.7,(from+to)/2),sheet)
      m.axis(p,mid,29.6,s+out*.1,l,.3,.3,white)
      // The stairs and lifts leave through gaps on the north side.
      const gaps=out<0?[]:a<0?[[-49.5,-46.5],bridge.door]:[[9.7,12.9],[44.5,47.5]]
      let start:number=a
      for(const [x,y] of [...gaps,[b,b]]){
        if(x-start>.2){
          m.axis(p,(start+x)/2,26.2,s,x-start,1.9,.22,white)
          m.axis(p,(start+x)/2,27.2,s,x-start,.1,.3,steel)
          glass.axis(p,(start+x)/2,28.35,s,x-start,2.2,.03,0x6f94a4)
          const n=Math.max(1,Math.round((x-start)/2.8))
          for(let i=0;i<=n;i++)m.axis(p,start+(x-start)*i/n,28.35,s,.12,2.3,.18,white)
        }
        start=y
      }
    }
    for(let r=a+2.8;r<b;r+=2.8)for(const [s,out] of [[from,-1],[to,1]] as const)
      m.beam(xyz(p,r,29.79,s+out*.22),xyz(p,r,30.74,(from+to)/2),.06,.06,0x7c8a92)
  }
  // The stripes on the side towards the platforms.
  const stripes=[[0xe0559a,19.5,24.5],[0x3aa3d8,23.5,29],[0xf0cf2c,28,33.5]] as const
  for(const [colour,a,b] of stripes)for(let i=0;i<5;i++)
    m.axis(p,(a+b)/2+i*.55-1.1,25.62+i*.3,from-.13,b-a,.13,.04,colour)
  const material=new MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.42,depthWrite:false})
  const panes=glass.mesh(material,'Lasisilta')
  if(!panes)return
  const release=panes.userData.dispose
  panes.userData.dispose=()=>{release();material.dispose()}
  root.add(panes)
}

/** The wide window of the café in the north wall. */
function sign(p:LinePose,root:Group,r:number,h:number,s:number){
  const material=boardMaterial(1024,480,c=>{
    c.fillStyle='#c4c7c9';c.fillRect(0,0,1024,480)
    for(const x of [70,370,670]){
      c.fillStyle='#39484f';c.fillRect(x,70,284,340)
      c.fillStyle='#51636b';c.fillRect(x,250,284,8)
    }
    c.fillStyle='#d8efe2';c.font='bold 76px Arial';c.textAlign='center'
    c.fillText('BAR',212,160);c.fillText('CAFE',812,160)
  })
  const panel=new PlaneGeometry(7.6,3.56),face=new Mesh(panel,material)
  face.position.set(...xyz(p,r,h,s))
  face.rotation.y=Math.atan2(p.tx,p.tz)
  face.userData.dispose=()=>{panel.dispose();material.dispose();material.map?.dispose()}
  root.add(face)
}

const goods=['#b5483a','#d9a441','#4f7d5c','#3d6a94','#e4dccb','#8a4f6d','#c9763f']
/** Clothes on a rail, or shelves with goods, in the light of the shop. */
function shop(c:CanvasRenderingContext2D,clothes:boolean){
  const back=c.createLinearGradient(0,0,0,416)
  back.addColorStop(0,'#fff0cf');back.addColorStop(.35,'#e2c69a');back.addColorStop(1,'#8c7253')
  c.fillStyle=back;c.fillRect(0,0,512,416)
  c.fillStyle='#fffbe9'
  for(const x of [60,215,370])c.fillRect(x,14,90,9)
  const pick=(i:number)=>goods[(i*5+3)%goods.length]
  if(clothes){
    c.fillStyle='#4b4a48';c.fillRect(40,104,432,6)
    for(let i=0;i<13;i++){
      const x=54+i*31,l=112+(i*37)%46
      c.fillStyle=pick(i);c.beginPath()
      c.moveTo(x+4,112);c.lineTo(x+22,112);c.lineTo(x+27,112+l);c.lineTo(x-1,112+l);c.fill()
    }
    c.fillStyle='#6f5a42';c.fillRect(70,322,372,22);c.fillRect(90,344,14,60);c.fillRect(408,344,14,60)
    for(let i=0;i<7;i++){c.fillStyle=pick(i+4);c.fillRect(88+i*49,300-(i%3)*8,38,22+(i%3)*8)}
  }else for(let row=0;row<4;row++){
    const y=118+row*82
    c.fillStyle='#5f4d39';c.fillRect(26,y,460,8)
    for(let i=0,x=34;x<462;i++){
      const w=14+(i*7+row*5)%17,h=26+(i*11+row*13)%28
      c.fillStyle=pick(i+row*2);c.fillRect(x,y-h,w,h);x+=w+4+(i%5===4?16:0)
    }
  }
  // The frame, and a pale reflection of the hall across the glass.
  c.fillStyle='#39434a';c.fillRect(0,0,512,8);c.fillRect(0,406,512,10);c.fillRect(0,0,8,416);c.fillRect(504,0,8,416);c.fillRect(252,0,8,416)
  c.fillStyle='rgba(255,255,255,.1)';c.beginPath();c.moveTo(90,8);c.lineTo(190,8);c.lineTo(60,406);c.lineTo(8,406);c.lineTo(8,250);c.fill()
}

/** The shop windows along the way to the trains. They are lit from inside, day and night. */
function displays(p:LinePose,root:Group,r:number,h:number,along:readonly number[]){
  for(const kind of [0,1]){
    const spots=along.filter((_,i)=>i%2===kind)
    if(!spots.length)continue
    const material=boardMaterial(512,416,c=>shop(c,!kind)),panel=new PlaneGeometry(2.7,2.2)
    const panes=new InstancedMesh(panel,material,spots.length),turn=new Matrix4().makeRotationY(Math.atan2(-p.tz,p.tx))
    spots.forEach((s,i)=>panes.setMatrixAt(i,turn.setPosition(...xyz(p,r,h,s))))
    panes.computeBoundingSphere()
    panes.userData.dispose=()=>{panes.dispose();panel.dispose();material.dispose();material.map?.dispose()}
    root.add(panes)
  }
}
