/** Smooth normals of a small moving mesh. Same arithmetic, order and rounding
 * as BufferGeometry.computeVertexNormals, without its vector objects. Every
 * tram in view flexes its bellows each frame. */
export function smoothNormals(index:ArrayLike<number>,p:Float32Array,n:Float32Array){
  n.fill(0)
  for(let i=0;i<index.length;i+=3){
    const a=index[i]*3,b=index[i+1]*3,c=index[i+2]*3
    const bx=p[b],by=p[b+1],bz=p[b+2]
    const ux=p[c]-bx,uy=p[c+1]-by,uz=p[c+2]-bz
    const vx=p[a]-bx,vy=p[a+1]-by,vz=p[a+2]-bz
    const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx
    n[a]+=x;n[a+1]+=y;n[a+2]+=z
    n[b]+=x;n[b+1]+=y;n[b+2]+=z
    n[c]+=x;n[c+1]+=y;n[c+2]+=z
  }
  for(let i=0;i<n.length;i+=3){
    const x=n[i],y=n[i+1],z=n[i+2],s=1/(Math.sqrt(x*x+y*y+z*z)||1)
    n[i]=x*s;n[i+1]=y*s;n[i+2]=z*s
  }
}
