import * as T from 'three'

// Wall coordinates are metres right, up and out, as seen from the street.
// Keep batches independent of wall frames so even small ornaments share a draw.
export const stone=0xc5a08e, light=0xdfbdab, shade=0x997970, plinth=0x866963
export const brass=0xb59465, bronze=0x473b32, ink=0x282731, slate=0x505664
export const copper=0x77b09f, edge=0xb4d5ba, seam=0x365957, cream=0xf2dda8
export const {PI,sin,cos,sqrt}=Math
export const noise=i=>.5+.5*sin(78.23*sin(17.553*i+.3))

export function atelier(group){
  const parts=new Map(), tint=new T.Color()
  let ox=0,oz=0,u=1,v=0
  function wall(x,z,angle=0){ox=x;oz=z;u=cos(angle);v=sin(angle)}
  function point(x,y,z){return [ox+x*u-z*v,y,oz+x*v+z*u]}
  function batch(name){
    if(!parts.has(name))parts.set(name,{xyz:[],rgb:[],idx:[]})
    return parts.get(name)
  }
  function face(c,a,b,d,e=null,layer='stone'){
    const {xyz,rgb,idx}=batch(layer),i=xyz.length/3
    tint.setHex(c)
    for(const [x,y,z,k=1] of e?[a,b,d,e]:[a,b,d]){
      xyz.push(ox+x*u-z*v,y,oz+x*v+z*u)
      rgb.push(tint.r*k,tint.g*k,tint.b*k)
    }
    idx.push(i,i+1,i+2)
    if(e)idx.push(i,i+2,i+3)
  }
  function panel(x,w,y,h,z,c,layer,lo=1,hi=lo){
    const l=x-w/2,r=x+w/2
    face(c,[l,y,z,lo],[r,y,z,lo],[r,h,z,hi],[l,h,z,hi],layer)
  }
  // Returns to the wall on all four sides. The back is optional for freestanding parts.
  function block(x,w,y,h,z,t,c,closed=false){
    const l=x-w/2,r=x+w/2
    panel(x,w,y,h,z,c)
    face(c,[l,y,t,.56],[l,y,z],[l,h,z],[l,h,t,.56])
    face(c,[r,y,z],[r,y,t,.56],[r,h,t,.56],[r,h,z])
    face(c,[l,h,z],[r,h,z],[r,h,t],[l,h,t])
    face(c,[l,y,t,.58],[r,y,t,.58],[r,y,z,.82],[l,y,z,.82])
    if(closed)panel(x,w,y,h,t,c)
  }
  function bar(x,y,X,Y,w,z,c,layer){
    const r=w/(2*Math.hypot(X-x,Y-y)),a=(Y-y)*r,b=(x-X)*r
    face(c,[x+a,y+b,z],[X+a,Y+b,z],[X-a,Y-b,z],[x-a,y-b,z],layer)
  }
  function ring(x,y,r,R,z,t,c,n=32,start=0,end=2*PI,layer){
    const p=(a,k,d)=>[x+k*cos(a),y+k*sin(a),d]
    for(let i=0;i<n;i++){
      const a=start+(end-start)*i/n,b=start+(end-start)*(i+1)/n
      face(c,p(a,r,z),p(a,R,t),p(b,R,t),r?p(b,r,z):null,layer)
    }
  }
  // Horizontal elliptical sections, specified from the ground up.
  function loft(rows,c,n=12,layer,phase=PI/n){
    const p=([x,y,z,r,d=r],a)=>[x+r*cos(a),y,z+d*sin(a)]
    for(let j=1;j<rows.length;j++)for(let i=0;i<n;i++){
      const a=i*2*PI/n+phase,b=(i+1)*2*PI/n+phase
      const lower=rows[j-1],upper=rows[j]
      if(!upper[3])face(c,p(lower,a),p(upper,a),p(lower,b),null,layer)
      else face(c,p(lower,a),p(upper,a),p(upper,b),lower[3]?p(lower,b):null,layer)
    }
  }
  function finish(){
    const materials={}
    for(const [name,{xyz,rgb,idx}] of parts){
      const geo=new T.BufferGeometry()
      geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
      geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
      geo.setIndex(idx)
      geo.computeVertexNormals()
      const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
      const mesh=new T.Mesh(geo,mat)
      mesh.name='Asema · '+name
      mesh.castShadow=mesh.receiveShadow=name==='stone'
      group.add(mesh)
      materials[name]=mat
    }
    parts.clear()
    return materials
  }
  return {wall,point,face,panel,block,bar,ring,loft,finish}
}
