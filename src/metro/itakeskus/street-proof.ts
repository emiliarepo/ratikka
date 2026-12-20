import {BufferGeometry,Color,DoubleSide,Float32BufferAttribute,Group,Mesh,MeshBasicMaterial} from 'three'
import {Batch,type Point} from '../stations/frame.js'
import {batchArtwork,paint} from '../stations/finishes.js'
import {exitBoard,signSymbol} from '../stations/wayfinding.js'
import {doors,itisWorld,streetY} from './layout.js'
import {derivedStreets,streetFaces,streetVerts} from './street-faces.js'
import {tallinnanaukioSign,windowBatch} from './halls.js'

type Door='A'|'B'|'C'|'D'
type Face=[number,number,number,number]
type Q=[number,number]

export const itisVestibule={
  outer:{id:'n663817614',p:[112.567,15.186] as Q},
  join:{id:'n664811223',p:[112.55,20.1] as Q},
  hall:{id:doors.D.id,p:doors.D.at},
  // There is a lateral public mall connection here in real life.
  // This is its observed corner only, not a second selectable game exit.
  mall:{id:'w52087497',toward:[112.88,47.41] as Q},
}
export const streetTie={at:derivedStreets.A[0],packedY:10.493}
const colors=[0xa48676,0xa6a597,0x939390,0xb3ada1,0x8c8780]
const step=.075
const pitch=3.0
const bins=new Map<string,Face[]>()
const key=(x:number,z:number)=>Math.floor(x/pitch)+':'+Math.floor(z/pitch)
for(const tri of streetFaces){
  const [a,b,c]=tri.slice(0,3).map(i=>streetVerts[i])
  for(let x=Math.floor(Math.min(a[0],b[0],c[0])/pitch);x<=Math.floor(Math.max(a[0],b[0],c[0])/pitch);x++){
    for(let z=Math.floor(Math.min(a[2],b[2],c[2])/pitch);z<=Math.floor(Math.max(a[2],b[2],c[2])/pitch);z++){
      const tag=x+':'+z
      if(!bins.has(tag))bins.set(tag,[])
      bins.get(tag)!.push(tri)
    }
  }
}

function area(a:Point,b:Point,x:number,z:number){
  return (b[0]-a[0])*(z-a[2])-(b[2]-a[2])*(x-a[0])
}
function rawHeight(x:number,z:number){
  let y:number|undefined
  for(const [ia,ib,ic] of bins.get(key(x,z))??[]){
    const a=streetVerts[ia],b=streetVerts[ib],c=streetVerts[ic]
    const d=area(a,b,c[0],c[2])
    if(Math.abs(d)<1e-10)continue
    const u=area(b,c,x,z)/d,v=area(c,a,x,z)/d,w=1-u-v
    if(Math.min(u,v,w)<-1e-6)continue
    const h=u*a[1]+v*b[1]+w*c[1]
    if(y!==undefined&&Math.abs(y-h)>.005)return undefined
    y=h
  }
  return y
}

export function itisProofFoot([x,y,z]:Point,radius=.32) {
  if(![x,y,z,radius].every(Number.isFinite)||radius<0||radius>.6)return undefined
  const h=rawHeight(x,z)
  // Choose only an already reached layer. Never turn a rail-level or
  // uninitialized foot into a raised deck spawn.
  if(h===undefined||Math.abs(h-y)>.18)return
  for(let i=0;i<12&&radius>0;i++){
    const a=i*Math.PI/6,near=rawHeight(x+radius*Math.cos(a),z+radius*Math.sin(a))
    if(near===undefined||Math.abs(near-h)>.098)return
  }
  return h
}

export function advanceItisProof(from:Point,x:number,z:number):Point|undefined{
  const d=Math.hypot(x-from[0],z-from[2])
  let y=itisProofFoot(from)
  if(y===undefined||!Number.isFinite(d)||d>1.3)return
  const n=Math.max(1,Math.ceil(d/step))
  for(let i=1;i<=n;i++){
    const t=i/n,h=itisProofFoot([from[0]+(x-from[0])*t,y,from[2]+(z-from[2])*t])
    if(h===undefined||Math.abs(h-y)>Math.max(.00002,.19*d/n))return
    y=h
  }
  return [x,y,z]
}

export function itisStreetRoute(door:Door) {
  const way=derivedStreets[door].slice(0,-1).map(([x,z])=>[x,rawHeight(x,z)??Number.NaN,z] as Point)
  return way
}

function mallEntrance(b:Batch,x:number,z:number){
  const y=11.04,roof=16.78,steel=0x486573,frame=0x303f47
  const at=(d:number,h:number,inset=0):Point=>[x+d,h,z-.112-.01285*d-inset]
  function pane(l:number,r:number,a:number,e:number,tint:number,inset=0){
    b.quad(at(l,a,inset),at(r,a,inset),at(r,e,inset),at(l,e,inset),tint,[.51,.72,1.08,.87])
  }
  pane(-6.72,6.72,9.98,y-.24,0x404346)
  pane(-6.72,6.72,y-.29,y-.24,steel,.025)
  for(let i=-6;i<6;i++){
    const l=i*1.12,r=l+1.12
    if(i!==-1&&i!==0){
      pane(l,r,y-.24,y+2.44,0x293740)
      pane(l+.06,r-.06,y+.17,y+2.311,i<0?0x795948:0x5d7881,.016)
      pane(l+.07,r-.07,y+.25,y+.32,steel,.024)
      pane(l+.08,r-.08,y+2.14,y+2.172,0xf5c772,.024)
      if(i<-2){
        pane(l+.1,r-.1,y+.41,y+1.9,[0xb12345,0xceb237,0x573371][-i%3],.026)
        for(let j=0;j<6;j++)pane(l+.19,r-.26,y+1.56-.076*j,y+1.59-.076*j,0xffe6c6,.031)
      }
    }
    pane(l,r,13.47,roof,i>3?0x455760:0x67818b)
    pane(l+.036,r-.036,13.55,14.32,0x3c393a,.014)
    pane(l+.036,r-.036,14.51,15.77,0x89a1a2,.014)
    pane(l+.036,r-.036,15.84,16.69,0xb0bec1,.014)
    const [u,,v]=at(l,0,.053),low=i===0?13.45:y-.19
    b.box(u,low,v,.066,roof-low,.088,i%3?frame:steel)
  }
  for(const h of [13.45,14.46,15.82,16.72])pane(-6.72,6.72,h,h+.047,steel,.095)
  for(let i=0;i<5;i++){
    const s=3.45+i*.638
    pane(s,s+.604,11.081,13.418,0x354752,.026)
    for(let j=0;j<4;j++)for(let k=0;k<15;k++){
      const u=s+.025+j*.144,h=11.12+k*.151
      pane(u,u+.134,h,h+.141,(j+k)%3?0x5b6d72:0x70858a,.041)
      pane(u,u+.114,h+.122,h+.138,0xa0aaa8,.048)
    }
  }
  for(const d of [-3.35,3.35]){
    b.box(x+d,y-.19,z-.36,.114,roof-y+.19,.442,steel)
    b.box(x+d,13.417,z-.509,.826,3.312,.126,frame)
    b.box(x+d,13.47,z-.584,.73,3.208,.058,0xc3cfcc)
    for(let i=1;i<5;i++)b.box(x+d,13.472+.638*i,z-.614,.738,.05,.058,steel)
  }
  b.box(x+2.24,y+.149,z-.202,.059,2.191,.037,frame)
  b.box(x,14.352,z-.497,6.69,.122,.923,frame)
  for(let i=0;i<7;i++){
    const u=x-3.24+i*1.08
    b.box(u,14.438,z-.72,.036,.034,1.22,steel)
    if(i>0)b.box(u-.54,14.463,z-.716,1.036,.025,1.19,0x8eaaaf)
  }
  for(const d of [-2.84,-1.43,0,1.43,2.84])b.box(x+d,14.32,z-.597,.196,.033,.195,0xffefd7)
  b.box(x,13.47,z-.238,4.35,.567,.125,frame)
}

function vestibuleSigns(group:Group,x:number,out:number,back:number){
  if(typeof document==='undefined')return ()=>{}
  const height=1696
  const map=batchArtwork(1024,height,p=>{
    tallinnanaukioSign(p,152,'D')
    p.fillStyle='#fffcf4';p.fillRect(0,152,1024,152)
    signSymbol(p,'M',0,152,152,152)
    signSymbol(p,'→',872,152,152,152)
    p.fillStyle='#162c40';p.font='bold 74px Arial';p.fillText('Metro   Tunnelbana',181,231,663)
    p.fillStyle='#576e76';p.fillRect(0,304,1024,592)
    p.textAlign='center';p.textBaseline='alphabetic'
    function wordmark(x:number,y:number,scale:number){
      p.font='bold '+480*scale+'px Arial'
      for(const [i,t] of [...'itis'].entries()){
        const u=x+[215,385,575,795][i]*scale
        p.fillStyle='#353336';p.fillText(t,u+15*scale,y+27*scale)
        p.fillStyle=['#fda13a','#ed6c30','#dd3c4c','#be317a'][i];p.fillText(t,u,y)
      }
    }
    wordmark(0,774,1)
    p.fillStyle='#37454e';p.fillRect(0,896,1024,512)
    p.fillStyle='#faf9ee';p.beginPath();p.arc(512,1152,230,0,Math.PI*2);p.fill()
    wordmark(304,1213,.4)
    for(const [j,arrow] of (['↑','←'] as const).entries())
      exitBoard(p,1408+j*144,144,['D','Tallinnanaukio','Revalsplan'],arrow)
  })
  const b=new Batch(itisWorld,map)
  function front(z:number,min:number,max:number,y:number,h:number,top:number,n:number){
    b.quad([max,y,z],[min,y,z],[min,y+h,z],[max,y+h,z],
      0xffffff,undefined,1,(n-2)/height,1-(top+n-1)/height)
  }
  front(out-.314,x-2.118,x+2.118,13.499,.509,0,152)
  front(back-.085,x-1.45,x+1.45,13.429,.317,152,152)
  front(out-.284,x-1.72,x+1.72,14.567,2.121,304,592)
  front(out-.195,x+1.153,x+3.307,11.86,1.076,896,512)
  const y=13.319,z=out+.113,r=x+1.673
  b.quad([x-1.37,y,z],[x+1.37,y,z],[x+1.37,y+.371,z],[x-1.37,y+.371,z],
    0xffffff,undefined,1,142/height,145/height)
  b.quad([r,y,18.64],[r,y,21.37],[r,y+.371,21.37],[r,y+.371,18.64],
    0xffffff,undefined,1,142/height,1/height)
  const dispose=b.finish(group)
  return ()=>{dispose();map.dispose()}
}

function vestibuleShell(group:Group) {
  const b=new Batch(itisWorld),g=windowBatch()
  const z=itisVestibule.outer.p[1],x=itisVestibule.outer.p[0]
  const top=streetY+3.01,bottom=11.04,back=21.52
  const r=x+1.79,l=x-1.68
  mallEntrance(b,x,z)
  for(const t of [16.21,17.55,18.86,20.23]){
    b.box(x,top-.192,t,3.31,.04,.074,0x5c6061)
    for(const k of [-1,1]){
      b.box(x+k*.89,top-.242,t,.318,.053,.219,0xb7b8b2)
      b.box(x+k*.89,top-.255,t,.267,.015,.178,0xfff7df)
    }
  }
  const seenFromFront=x
  // Explicit street-side door, then a short turn at the mall junction.
  // Only the two confirmed apertures are walkable. Retain a visually
  // credible recessed mall reveal without exposing the unsupported interior.
  for(const k of [-1,1]){
    const a=seenFromFront+k*1.04,e=k<0?l:r
    g.add([a,bottom,z],[e,bottom,z],[e,top-.24,z],[a,top-.24,z],0x819eb0)
    b.box(a,bottom,z,.069,2.77,.08,0x454947)
    const w=seenFromFront+k*1.21
    b.box(w,bottom+.112,z+.032,.068,2.38,.053,0x767f77)
    b.box(seenFromFront+k*1.36,bottom+1.009,z+.038,.244,.041,.065,0x939e96)
  }
  b.box(x,13.305,z+.078,2.77,.4,.052,0x2d3033)
  b.box(r-.075,13.305,20.005,.071,.4,2.76,0x2d3033)
  b.box(x,bottom+2.42,z,r-l,.261,.122,0xb32c21)
  b.box(x,bottom+2.55,z-.056,2.93,.094,.035,0xffeee2)
  b.box((l+r)*.5,top-.16,(z+back)*.5,r-l,.151,back-z,0xafaaa0)
  b.box(r,bottom,(z+back)*.5,.115,top-bottom,back-z,0xb8b8b2)
  b.box(l,bottom,(z+18.45)*.5,.103,top-bottom,18.45-z,0xaaa79c)
  // Close the raised vestibule's below-sill sight gaps against the same
  // existing interior wall faces. Light striking the native ground six
  // metres below otherwise reads as turf inside both edges. These vertical
  // skirts add no walkable floor, touch neither glazing nor door leaves,
  // and stop with their own wall segments (before the real lobby turn).
  const skirt=(a:number,end:number)=>{
    b.quad([a,10.71,z],[a,10.71,end],[a,bottom,end],[a,bottom,z],0x77766b)
  }
  skirt(r-.115*.5,back)
  skirt(l+.103*.5,18.45)
  for(const [u,end] of [[r-.069,back],[l+.062,18.45]]){
    const v=(z+end)*.5
    b.box(u,bottom-.12,v,.055,.254,end-z,0x484c4e)
    b.box(u,bottom+.136,v,.056,.025,end-z,0xd4cab8)
    b.box(u,bottom+2.344,v,.062,.197,end-z,0x3e4547)
    const n=Math.ceil((end-z)/1.16)
    for(let i=0;i<=n;i++)b.box(u,bottom+.1,z+(end-z)*i/n,.073,2.351,.036,0x616668)
  }
  b.box((r+106.49)*.5,top-.16,20.04,r-106.49,.14,3.02,0xaeaaa0)
  for(let i=0;i<11;i++)b.box(106.59+i*.387,top-.181,20.04,.018,.026,3.02,0x7d817e)
  for(const u of [107.52,109.64]){
    b.box(u,top-.224,20.04,.171,.071,2.38,0x464b4f)
    b.box(u,top-.238,20.04,.124,.022,2.27,0xfff6de)
  }
  for(const zz of [18.52,21.56]){
    if(zz>20){
      const a=106.49,e=l,v=zz+.115
      b.quad([a,10.69,v],[e,10.69,v],[e,top,v],[a,top,v],0x81949a,[.22,.18,.96,.72])
      for(let i=0;i<4;i++){
        const u=a+(i+.5)*(e-a)/4
        b.box(u,bottom+.162,v-.036,.958,1.98,.039,i%2?0xa9aea8:0xbcb8af)
        b.box(u,bottom+1.692,v-.062,.881,.288,.021,0xdedbc8)
        b.box(u,bottom+2.199,v-.04,.914,.046,.054,0xf6ebdc)
      }
    }
    const t=zz
    b.quad([106.49,10.69,t],[l,10.69,t],[l,bottom,t],[106.49,bottom,t],0x5d6363)
    b.box((106.49+l)*.5,bottom,t,l-106.49,.075,.132,0x8f8b80)
    g.add([106.49,bottom+.075,t],[l,bottom+.075,t],[l,top-.24,t],[106.49,top-.24,t],0x8dabae)
    b.box((106.49+l)/2,top-.297,t,l-106.49,.143,.126,0x515e63)
    for(const h of [.16,.984,1.097])b.box((106.49+l)/2,bottom+h,t,l-106.49,.038,.077,0x758993)
    for(let w=106.74;w<l;w+=1.17)b.box(w,bottom+.061,t,.044,top-bottom-.23,.077,0x494b47)
  }
  // w52087497 continues ahead into Itis. Retain the glazed reveal instead
  // of inventing an interior or turning it into a second Metro doorway.
  // The actual Metro branch leaves to the viewer's right here (decreasing x).
  b.box((l+r)*.5,bottom+.07,back,r-l,.153,.143,0x7d7e76)
  b.quad([l,10.69,back-.069],[r,10.69,back-.069],[r,bottom+.07,back-.069],[l,bottom+.07,back-.069],0x505751)
  g.add([l,bottom+.208,back],[r,bottom+.208,back],[r,top-.19,back],[l,top-.19,back],0x769199)
  g.add([l,bottom+.208,back-.011],[r,bottom+.208,back-.011],
    [r,bottom+1.08,back-.011],[l,bottom+1.08,back-.011],0x344953)
  for(const k of [-1,1]){
    b.box(x+k*.545,bottom+.75,back,1.045,.038,.064,0x8c9795)
    b.box(x+k*1.364,bottom+.23,back,.496,1.996,.081,0x344953)
    b.box(x+k*1.364,bottom+.35,back-.045,.425,1.754,.027,k>0?0xb32750:0x7a4072)
    for(let n=0;n<4;n++)b.box(x+k*1.364,bottom+1.661-.075*n,back-.069,.32-.051*n,.023,.013,0xf5ebca)
  }
  for(const k of [-1,0,1])b.box(x+k*1.09,bottom+.17,back,.058,top-bottom-.27,.101,0x505751)
  b.box(x,bottom+2.45,back,r-l,.183,.123,0x3b4143)
  for(const h of [1.01,1.086,2.311])b.box(x,bottom+h,back,r-l,.042,.093,0x777e81)
  for(const k of [-1,1])b.box(x+k*.133,bottom+.838,back-.07,.043,.54,.041,0xcac9c1)
  const a=b.finish(group),d=g.finish(group),signs=vestibuleSigns(group,x,z,back)
  return ()=>{a();d();signs()}
}

export function streetPavers(){
  return typeof document==='undefined'?null:paint(512,512,c=>{
    c.fillStyle='#959594';c.fillRect(0,0,512,512)
    for(let i=-1;i<8;i++)for(let j=0;j<16;j++){
      const v=Math.floor(239+14*Math.sin(i*17+j*161))
      c.fillStyle='rgb('+v+','+v+','+v+')'
      c.fillRect(i*64+(j%2)*32,j*32,62,30)
    }
  })
}

function pavementEdges(b:Batch){
  const outer=new Map<number,[number,number]>()
  for(const [a,d,c] of streetFaces){
    for(const [i,j] of [[a,d],[d,c],[c,a]]){
      const key=Math.min(i,j)*streetVerts.length+Math.max(i,j)
      if(!outer.delete(key))outer.set(key,[i,j])
    }
  }
  for(const [i,j] of outer.values()){
    const a=streetVerts[i],c=streetVerts[j]
    b.quad(a,c,[c[0],10.19,c[2]],[a[0],10.19,a[2]],0x827a6e,[1,1,.46,.51])
  }
}

export function buildItisStreetProof(group:Group){
  const xyz:number[]=[],rgb:number[]=[],uv:number[]=[]
  const color=new Color()
  for(const [a,b,c,tint] of streetFaces){
    for(const i of [a,b,c]){
      xyz.push(...itisWorld(streetVerts[i]))
      const [x,,z]=streetVerts[i],variation=.94+.082*Math.cos(x*13+z*2.7)**2
      color.setHex(z< -8.7&&x<0?colors[4]:colors[tint])
      uv.push(x*.41,z*.41)
      rgb.push(color.r*variation,color.g*variation,color.b*variation)
    }
  }
  const geo=new BufferGeometry()
  geo.setAttribute('position',new Float32BufferAttribute(xyz,3))
  geo.setAttribute('color',new Float32BufferAttribute(rgb,3))
  geo.setAttribute('uv',new Float32BufferAttribute(uv,2))
  const map=streetPavers()
  const mat=new MeshBasicMaterial({side:DoubleSide,vertexColors:true,map})
  const mesh=new Mesh(geo,mat)
  group.add(mesh)
  const edges=new Batch(itisWorld)
  pavementEdges(edges)
  const vestibule=vestibuleShell(group),rim=edges.finish(group)
  return ()=>{mesh.removeFromParent();geo.dispose();mat.dispose();map?.dispose();vestibule();rim()}
}

/** Reserved for an isolated layered Ground assay. This is intentionally not
 * registered by any app bootstrap or visible map/Continue entry point. */
export function itisProofSurface(){
  const yaw=-28.5*Math.PI/180,u=Math.cos(yaw),v=Math.sin(yaw)
  const object={surface(x:number,z:number,y:number){
    const dx=x-7300,dz=z+4488
    const h=itisProofFoot([u*dx+v*dz,y,-v*dx+u*dz])
    if(h===undefined)return null
    return {x,y:h,z,id:6,kind:'bridge',blocked:false,object,source:'itis-raised-proof'}
  }}
  return object
}
