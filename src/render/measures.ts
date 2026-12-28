import {Box3,BufferAttribute,BufferGeometry,Sphere,type InterleavedBufferAttribute} from 'three'

// Three reads every corner of a shape through several small calls. A start measures millions of corners, so for the usual
// kind of list the same sums are done here on the numbers themselves. The results are the same to the last bit.

const box=Box3.prototype.setFromBufferAttribute
const sphere=BufferGeometry.prototype.computeBoundingSphere
const normals=BufferGeometry.prototype.computeVertexNormals

/** The numbers of an ordinary list of points, three for each. */
function plain(list:BufferAttribute|InterleavedBufferAttribute|undefined){
  return list instanceof BufferAttribute&&list.itemSize===3&&!list.normalized&&list.array instanceof Float32Array?list.array:undefined
}

/** Add the normals of these triangles to their corners. */
export function addNormals(p:Float32Array,n:Float32Array,index:ArrayLike<number>|undefined,from:number,to:number){
  for(let i=from;i<to;i+=3){
    const a=3*(index?index[i]:i),b=3*(index?index[i+1]:i+1),c=3*(index?index[i+2]:i+2)
    const bx=p[b],by=p[b+1],bz=p[b+2]
    const cx=p[c]-bx,cy=p[c+1]-by,cz=p[c+2]-bz,ax=p[a]-bx,ay=p[a+1]-by,az=p[a+2]-bz
    const x=cy*az-cz*ay,y=cz*ax-cx*az,z=cx*ay-cy*ax
    if(index){
      n[a]+=x;n[a+1]+=y;n[a+2]+=z
      n[b]+=x;n[b+1]+=y;n[b+2]+=z
      n[c]+=x;n[c+1]+=y;n[c+2]+=z
    }else{
      n[a]=n[b]=n[c]=x
      n[a+1]=n[b+1]=n[c+1]=y
      n[a+2]=n[b+2]=n[c+2]=z
    }
  }
}

/** Give these normals the length of one. */
export function unitNormals(n:Float32Array,from:number,to:number){
  for(let i=from;i<to;i+=3){
    const x=n[i],y=n[i+1],z=n[i+2],scale=1/(Math.sqrt(x*x+y*y+z*z)||1)
    n[i]=x*scale
    n[i+1]=y*scale
    n[i+2]=z*scale
  }
}

Box3.prototype.setFromBufferAttribute=function(list){
  const p=plain(list)
  if(!p)return box.call(this,list)
  let ax=Infinity,ay=Infinity,az=Infinity,bx=-Infinity,by=-Infinity,bz=-Infinity
  for(let i=0,end=list.count*3;i<end;i+=3){
    const x=p[i],y=p[i+1],z=p[i+2]
    ax=Math.min(ax,x);ay=Math.min(ay,y);az=Math.min(az,z)
    bx=Math.max(bx,x);by=Math.max(by,y);bz=Math.max(bz,z)
  }
  this.min.set(ax,ay,az)
  this.max.set(bx,by,bz)
  return this
}

const around=new Box3()
BufferGeometry.prototype.computeBoundingSphere=function(){
  const list=this.attributes.position,p=plain(list)
  if(!p||this.morphAttributes.position)return sphere.call(this)
  const {center}=this.boundingSphere??=new Sphere()
  around.setFromBufferAttribute(list).getCenter(center)
  const {x,y,z}=center
  let far=0
  for(let i=0,end=list.count*3;i<end;i+=3){
    const dx=x-p[i],dy=y-p[i+1],dz=z-p[i+2]
    far=Math.max(far,dx*dx+dy*dy+dz*dz)
  }
  // Three also says what is wrong with such a shape.
  if(Number.isNaN(far))return sphere.call(this)
  this.boundingSphere.radius=Math.sqrt(far)
}

BufferGeometry.prototype.computeVertexNormals=function(){
  const list=this.attributes.position,p=plain(list),index=this.index
  if(!p||this.attributes.normal||p.length!==list.count*3||!index&&list.count%3)return normals.call(this)
  const n=new Float32Array(p.length)
  addNormals(p,n,index?.array,0,index?.count??list.count)
  unitNormals(n,0,n.length)
  const normal=new BufferAttribute(n,3)
  normal.needsUpdate=true
  this.setAttribute('normal',normal)
}
