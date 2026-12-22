import {BufferGeometry,Color,DoubleSide,Float32BufferAttribute,Mesh,MeshLambertMaterial,Texture,type Group} from 'three'
import type {Building,Tile} from '../../../town/ground/spatial.js'
import {paint} from '../../parts/platforms/finishes.js'
import type {Point} from '../../parts/platforms/frame.js'

// Start each elevation at its own course in the shared section below.
// The tall east block reaches down past the upper street to the terminal.
const courses=new Map([
  ['bw542372266',0],['bw45768233',3.6],
  ['bw713901958',7.2],
])
export const ainoaPodiumIds:ReadonlySet<string>=new Set(courses.keys())
const width=21.6,height=27

function elevation(c:CanvasRenderingContext2D){
  c.scale(c.canvas.width/width,c.canvas.height/height)
  function rect(color:string,x:number,y:number,w:number,h:number){
    c.fillStyle=color;c.fillRect(x,y,w,h)
  }
  rect('#34454b',0,0,width,height)
  // 3.6 x 1.8 m fibre concrete sheets. Bake the recess and bright
  // lower reveal into the mip chain instead of modelling thousands of holes.
  for(let i=0;i<12;i++)for(let j=0;j<3;j++){
    const x=i*1.8,y=j*3.6
    rect('#b6b5b1',x,y,1.8,3.6)
    rect('#f6f5ee',x+.014,y+.018,1.78,3.57)
    for(let u=0;u<10;u++)for(let v=0;v<20;v++){
      const l=x+.036+u*.18,t=y+.036+v*.18
      rect('#b7b5af',l,t,.111,.111)
      rect('#424748',l,t,.087,.086)
      rect('#22282c',l,t,.087,.027)
    }
  }
  function glass(left:number,y:number,n:number,h:number,shop:boolean){
    const gradient=c.createLinearGradient(0,y,0,y+h)
    gradient.addColorStop(0,'#142630')
    gradient.addColorStop(.14,shop?'#826345':'#6992a6')
    gradient.addColorStop(.65,shop?'#ae8760':'#355363')
    gradient.addColorStop(1,'#192a32')
    c.fillStyle=gradient;c.fillRect(left,y,n*1.8,h)
    for(let i=0;i<n;i++){
      const x=left+i*1.8
      if(shop){
        rect('#382e29',x+.06,y+1.24,1.74,2.52)
        if(i===4||i===5){
          // Paired glazed leaves with a view through to the lit lobby.
          rect('#dbc8a7',x+.08,y+1.14,1.72,2.9)
          rect('#554335',x+.19,y+1.55,1.5,1.78)
          rect('#252f30',x+.09,y+1.08,1.72,.1)
          rect('#bdc6c1',x+(i===4?1.56:.24),y+2.01,.055,1.26)
        }else if(i>=8&&i<11){
          rect('#967055',x+.1,y+1.24,1.7,2.52)
          rect('#ccb08a',x+.12,y+2.94,1.68,.78)
          for(let k=0;k<3;k++){
            const l=x+.21+.5*k
            rect('#47342d',l,y+1.47,.045,.22)
            rect(['#bd6541','#edcea7','#273b42'][(i+k)%3],l-.09,y+1.69,.39,.78+k*.1)
          }
          rect('#ffdb9a',x+.08,y+1.44,1.72,.033)
        }else if(i===1||i===7){
          rect('#ccad82',x+.16,y+1.34,1.56,2.2)
          rect(i===1?'#854031':'#435749',x+.45,y+1.65,.96,1.02)
          rect('#fff3cf',x+.68,y+2.86,.52,.06)
        }else for(let j=0;j<4;j++){
          const t=y+1.86+.46*j
          for(let k=0;k<8;k++){
            const size=.16+.045*((i+j+k)%5)
            rect(['#dba576','#895e47','#e3cfa3','#8f9b8d'][(i+j*j+k)%4],x+.15+.19*k,t-size,.16,size)
          }
          rect('#f5ce92',x+.1,t,1.62,.038)
        }
        const glow=c.createRadialGradient(x+.9,y+.64,.03,x+.9,y+.64,1.02)
        glow.addColorStop(0,'#ffecb3');glow.addColorStop(1,'#ffa35c00')
        c.fillStyle=glow;c.fillRect(x,y,1.8,1.7)
        rect('#fff6d5',x+.66,y+.61,.48,.054)
      }else{
        rect('#233846',x,y+h*.54,1.8,h*.26)
        rect(i%3?'#acbcc145':'#c3d6e58c',x+.15,y+.18,.45,h*.55)
        rect('#152630',x,y+h*.8,1.8,.07)
      }
      rect(i%3?'#659ab33d':'#b4d2da50',x,y,1.8,h)
      c.fillStyle='#cee8ee30';c.beginPath()
      const reflection=y+h*(.73-(i%6)*.085)
      c.moveTo(x+.1,reflection);c.lineTo(x+1.8,reflection-h*.085)
      c.lineTo(x+1.8,reflection+h*.045);c.lineTo(x+.1,reflection+h*.13);c.fill()
      rect('#18242b',x,y,.081,h)
      rect('#8c999b',x+.08,y,.024,h)
    }
    rect('#202c31',left,y+h*.24,1.8*n,.063)
    rect('#1a2327',left,y,1.8*n,.17)
    rect('#1c2429',left,y+h-.24,1.8*n,.24)
  }
  glass(3.6,3.6,6,3.6,false)
  glass(0,10.8,12,4.5,true)
  glass(0,15.3,12,4.5,false)
  rect('#263339',0,19.8,width,2.7)
  for(let i=0;i<60;i++)rect('#566063',i*.36,19.8,.032,2.7)
  rect('#ffffff',0,23,5,4)
  rect('#192930',6,23,14,3.5)
  c.fillStyle='#fffef4';c.textAlign='center';c.font='2.35px Arial'
  c.fillText('A I N O A',13,25.57)
}

let atlas:Texture|undefined,users=0
export function ainoaPodium(tile:Tile,group:Group):()=>void{
  const blocks=tile.buildings.filter(b=>ainoaPodiumIds.has(b.id))
  if(!blocks.length)return ()=>{}
  const positions:number[]=[],colors:number[]=[],uv:number[]=[],indices:number[]=[]
  const color=new Color()
  function vertex(p:Point,tint:number,u=2,v=25){
    positions.push(...p)
    color.setHex(tint)
    colors.push(color.r,color.g,color.b)
    uv.push(u/width,1-v/height)
  }
  function quad(a:Point,b:Point,c:Point,d:Point,tint:number,logo=false){
    const i=positions.length/3
    if(logo){
      vertex(a,tint,6.1,26.4);vertex(b,tint,19.9,26.4)
      vertex(c,tint,19.9,23.1);vertex(d,tint,6.1,23.1)
    }else for(const p of [a,b,c,d])vertex(p,tint)
    indices.push(i,i+1,i+2,i,i+2,i+3)
  }
  function shell(b:Building){
    const source=b.tri,mesh=b.renderTri??source,start=courses.get(b.id)!
    const point=(a:typeof mesh,i:number):Point=>[tile.x+96+a[i]*.01,a[i+1]*.01,tile.z+96+a[i+2]*.01]
    // Both halves of a wall use the same horizontal edge, even when
    // a doorway has split one source triangle into many small fragments.
    const faces=new Map<number,ReturnType<typeof wall>>()
    function wall(q:number){
      const a=point(source,q),b=point(source,q+3),c=point(source,q+6)
      if(a[1]===b[1]&&a[1]===c[1])return
      const [u,v,w]=a[1]===b[1]?[a,b,c]:b[1]===c[1]?[b,c,a]:[c,a,b]
      const upper=u[1]>w[1]
      const [l,r]=upper?[u,v]:[v,u]
      const length=Math.hypot(r[0]-l[0],r[2]-l[2])
      if(!length)return
      const dx=(r[0]-l[0])/length,dz=(r[2]-l[2])/length
      return {upper,l,dx,dz,length,top:Math.max(a[1],b[1],c[1]),bottom:Math.min(a[1],b[1],c[1])}
    }
    for(let q=0;q<source.length;q+=9)faces.set(q,wall(q))
    for(let i=0;i<mesh.length;i+=9){
      const face=faces.get((b.renderSource?.[i/9]??i/9)*9)
      for(let j=i;j<i+9;j+=3){
        const p=point(mesh,j)
        indices.push(positions.length/3)
        if(!face)vertex(p,0x899092)
        else{
          const {l,dx,dz,top}=face
          vertex(p,0xffffff,-(p[0]-l[0])*dx-(p[2]-l[2])*dz,start+top-p[1])
        }
      }
    }
    for(const face of faces.values()){
      if(!face?.upper||face.length<2||face.top-face.bottom<3)continue
      const {l,dx,dz,length,top,bottom}=face
      const at=(s:number,y:number,d:number):Point=>[l[0]+s*dx+d*dz,y,l[2]+s*dz-d*dx]
      // Return the slab edge and vertical blades into the original wall.
      function trim(a:number,z:number,low:number,high:number,depth:number,tint:number,logo=false){
        const A=at(a,low,depth),B=at(z,low,depth),C=at(z,high,depth),D=at(a,high,depth)
        const e=at(a,low,0),f=at(z,low,0),g=at(z,high,0),h=at(a,high,0)
        if(b.decorationCut?.([A,B,C,D,e,f,g,h]))return
        quad(B,A,D,C,tint,logo)
        quad(A,e,h,D,0x888b89);quad(f,B,C,g,0x999b98)
        quad(e,A,B,f,0x685748);quad(D,h,g,C,0xcacac6)
      }
      trim(.01,length-.01,top-.21,top,.19,0xf5f3ed)
      const head=top+start-10.8
      if(head<top-.3)trim(.03,length-.03,head-.17,head,.43,0xebe8de)
      const upper=Math.min(top-.22,head-.18)
      const lower=Math.max(bottom+.1,head-4.46)
      for(let s=1.8;s<length-.18&&upper>lower;s+=1.8){
        const pier=Math.round(s/1.8)%4===0
        trim(s-.055,s+(pier?.16:.035),lower,upper,pier?.32:.12,pier?0xe1dfd7:0x38454a)
      }
      if(start===0&&length>35){
        for(let s=.35;s<length-7.5;s+=width)
          for(let j=0;j<12;j++){
            const x=s+j*.57
            trim(x,x+.095,top-7.18,top-3.62,.36,0xf6f5ef)
          }
        if(dz<0||dx<-.9)trim(4,16,top-3.28,top-.47,.23,0xffffff,true)
      }
      if(b.id==='bw713901958'&&dx<-.9)trim(1,10,top-3.14,top-.68,.22,0xffffff,true)
    }
  }
  for(const block of blocks)shell(block)
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new Float32BufferAttribute(colors,3))
  geometry.setAttribute('uv',new Float32BufferAttribute(uv,2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  atlas??=typeof document==='undefined'?new Texture():paint(1024,1024,elevation)
  users++
  const material=new MeshLambertMaterial({map:atlas,vertexColors:true,side:DoubleSide})
  const podium=new Mesh(geometry,material)
  podium.name='AINOA '+tile.key
  podium.receiveShadow=podium.castShadow=true
  group.add(podium)
  let disposed=false
  return ()=>{
    if(disposed)return
    disposed=true
    podium.removeFromParent()
    geometry.dispose();material.dispose()
    if(!--users){atlas?.dispose();atlas=undefined}
  }
}
