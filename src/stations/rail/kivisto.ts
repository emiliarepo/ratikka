import type {Cut} from './ground-cuts.js'
import {InstancedMesh,Object3D,PlaneGeometry,type Group} from 'three'
import {kivistoEntries} from './north-vantaa.js'
import {boardMaterial} from './platform-boards.js'
import {layFloor,slabs} from './slabs.js'
import {paint,xyz,type Batch,type LinePose,type Point} from '../../render/mesh.js'
import {glowing,type StationBatch} from './station-batch.js'

// The platform is this far above the rail centreline that the halls follow.
const PLATFORM=.55,WALL=12,BOX=8.6,INNER=3.2,CEILING=6.45,COLUMN=3.35
const panels=[0xc3cad0,0xc3cad0,0xd3d7da,0xd3d7da,0x929aa1,0x929aa1,0x747b82,0xbab4a9]
const plank=[0x9b9c9b,0x929392,0xa2a3a1,0x979896]
const concrete=0x9f9b94,grid=0x4b5053

/** The ceiling's height over a distance from the middle of the hall. */
const slope=(r:number)=>5.95+(CEILING-5.95)*(WALL-r)/(WALL-INNER)
/** The same tile gets the same colour each time. */
const pick=(i:number,j:number)=>{
  const n=Math.sin(i*127.1+j*311.7)*43758.5453
  return n-Math.floor(n)
}

// The separate western box and station follow the paired rail centrelines.
// The station architect's photos show the panels, columns, ceiling and signs.
export function kivisto(covers:Point[][],m:StationBatch,floor:Batch,root:Group){
  const cuts:{a:Point,b:Point,width:number}[]=[],columns:LinePose[]=[]
  const signed:{p:LinePose,side:number}[]=[]
  const stones=slabs('#b3b0aa',(i,j)=>208+(i*7+j*3)%5*4,true),paving=paint({map:stones}),deck=floor.add(root,paving,'Laiturikiveys')
  if(deck){
    // Small pale stones, laid along the platform.
    layFloor(deck,kivistoEntries[1].tx,kivistoEntries[1].tz,3.6)
    const release=deck.userData.dispose
    deck.userData.dispose=()=>{release();stones.dispose();paving.dispose()}
  }
  // The straight shafts meet a curved ceiling sampled at six-metre intervals.
  for(const p of kivistoEntries){
    const h=5.86
    for(const side of [-1,1])m.axis(p,side*3.96,h,p.run/2+2,2.88,.16,p.run+16,concrete)
    m.axis(p,0,h,-3,5.1,.16,5.8,concrete)
    m.axis(p,0,h,p.run+9,5.1,.16,7,concrete)
  }
  const inStairs=(x:number,z:number,before:number,after:number)=>kivistoEntries.some(p=>{
    const s=(x-p.x)*p.tx+(z-p.z)*p.tz
    return s>-before&&s<p.run+after
  })
  for(const [index,points] of covers.entries()){
    const hall=index===1,width=hall?WALL:BOX
    const frames=points.map(([x,y,z],i)=>{
      const a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)]
      const dx=b[0]-a[0],dz=b[2]-a[2],len=Math.hypot(dx,dz)
      return {x,y,z,tx:dx/len,tz:dz/len}
    })
    const between=(a:LinePose,b:LinePose,u:number):LinePose=>({x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u,z:a.z+(b.z-a.z)*u,tx:a.tx,tz:a.tz})
    for(let i=1;i<frames.length;i++){
      const a=frames[i-1],b=frames[i],bright=hall&&i>=9&&i<=62
      m.stripe(a,b,-width,width,-.44,0x353639)
      const opening=hall&&inStairs(a.x,a.z,6,11)
      if(!bright){
        m.stripe(a,b,-width,width,CEILING,0x5d5e60)
        for(const side of [-1,1]){
          m.quad(xyz(a,side*width,-.45),xyz(a,side*width,CEILING),xyz(b,side*width,CEILING),xyz(b,side*width,-.45),0x67696b)
          m.beam(xyz(a,side*width,-.45),xyz(a,side*width,CEILING),.23,.25,0x878789)
        }
        continue
      }
      for(const side of [-1,1]){
        // Painted panels, two metres by one, under a band of bare concrete.
        for(let k=0;k<3;k++){
          const p=k?between(a,b,k/3):a,q=k===2?b:between(a,b,(k+1)/3)
          for(let j=0;j<5;j++){
            const h=-.45+j*1.12
            const colour=panels[Math.floor(pick(i*3+k+(side<0?500:0),j)*panels.length)]
            m.quad(xyz(p,side*width,h),xyz(p,side*width,h+1.12),xyz(q,side*width,h+1.12),xyz(q,side*width,h),colour)
          }
        }
        m.quad(xyz(a,side*width,5.13),xyz(a,side*width,CEILING),xyz(b,side*width,CEILING),xyz(b,side*width,5.13),concrete)
        // Concrete cast against boards rises from the walls to the middle of the hall.
        for(let j=0;j<8;j++){
          const r=width-(width-INNER)*j/8,s=width-(width-INNER)*(j+1)/8
          m.stripe(a,b,side*r,side*s,slope(r),plank[j%4],slope(s))
        }
      }
      if(opening)continue
      // Pale glass between the rows of columns, in a thin dark frame.
      m.glow.stripe(a,b,INNER,-INNER,6.4,0xaab5b2)
      m.stripe(a,b,-.03,.03,6.385,grid)
      for(const r of [-INNER,INNER])m.beam(xyz(a,r,6.38),xyz(b,r,6.38),.14,.07,grid)
      for(let k=0;k<3;k++){
        m.stripe(between(a,b,k/3),between(a,b,k/3+.01),-INNER,INNER,6.385,grid)
      }
      if(i%4===0){
        const [x,y,z]=xyz(a,0,6.33),rim=24
        const edge=(n:number,r:number):Point=>[x+r*Math.cos(n*2*Math.PI/rim),y,z+r*Math.sin(n*2*Math.PI/rim)]
        for(let n=0;n<rim;n+=2)m.glow.quad([x,y,z],edge(n,1.5),edge(n+1,1.5),edge(n+2,1.5),glowing)
        m.post([x,y-.04,z],1.52,.12,0xf2f2ee,1.52,rim)
        m.lamp([x,y-.2,z],12,60)
      }
      if(i%2)continue
      // Pairs of round columns, each with a spotlight on an arm towards its track.
      for(const side of [-1,1]){
        const [x,y,z]=xyz(a,side*COLUMN,PLATFORM)
        if(inStairs(x,z,1.5,9))continue
        columns.push({...a,x,y,z})
        m.post([x,y,z],.42,CEILING-PLATFORM,concrete,.42,14)
        m.beam(xyz(a,side*(COLUMN+.4),4.7),xyz(a,side*(COLUMN+1.5),4.7),.07,.07,0xb9bdbe)
        m.beam(xyz(a,side*(COLUMN+1.1),4.7),xyz(a,side*(COLUMN+1.1),slope(COLUMN+1.1)),.06,.06,0xb9bdbe)
        m.axis(a,side*(COLUMN+1.5),4.62,0,.2,.12,.34,glowing)
        if(i%4===2)signed.push({p:a,side})
      }
    }
    for(const i of [0,frames.length-1]){
      const p=frames[i]
      m.axis(p,0,6.9,0,2*width+.6,1,.65,0x999994)
      for(const side of [-1,1])m.axis(p,side*width,3.1,0,.62,7,.65,0x969592)
    }
    for(let i=0;i<points.length-1;i+=8){
      cuts.push({a:points[i],b:points[Math.min(i+8,points.length-1)],width})
    }
  }
  trackSigns(root,signed)
  return {
    cuts:cuts.map(({a,b,width}):Cut=>{
      const dx=b[0]-a[0],dz=b[2]-a[2],length=Math.hypot(dx,dz)
      return {p:{x:a[0],y:a[1],z:a[2],tx:dx/length,tz:dz/length},s:[-3,length+3],r:[-width-.3,width+.3],
        below:Math.max(a[1],b[1])+6.45,floor:Math.min(a[1],b[1])-.5}
    }),
    blocked:(x:number,z:number)=>columns.some(p=>Math.hypot(x-p.x,z-p.z)<.62)
  }
}

/** Blue signs on the columns, with the track number above the name. One draw for each track. */
function trackSigns(root:Group,columns:readonly {p:LinePose,side:number}[]){
  const panel=new PlaneGeometry(1.5,.75),turn=new Object3D()
  for(const track of [1,2]){
    const ink=boardMaterial(512,256,c=>{
      c.fillStyle='#173f96'
      c.fillRect(0,0,512,256)
      c.fillStyle='white'
      c.font='bold 170px Arial'
      c.textAlign='center'
      c.fillText(String(track),256,150)
      c.font='bold 72px Arial'
      c.fillText('Kivistö',256,232)
    })
    const own=columns.filter(c=>c.side<0===(track===1)),signs=new InstancedMesh(panel,ink,own.length*2)
    signs.name='Raiteiden kyltit'
    own.forEach(({p,side},i)=>{
      for(const [j,face] of [-1,1].entries()){
        turn.position.set(...xyz(p,side*COLUMN+face*.03,3.3,1.35))
        turn.rotation.y=Math.atan2(-face*p.tz,face*p.tx)
        turn.updateMatrix()
        signs.setMatrixAt(i*2+j,turn.matrix)
      }
    })
    signs.userData.dispose=()=>{panel.dispose();ink.map?.dispose();ink.dispose();signs.dispose()}
    root.add(signs)
  }
}
