import {Sphere,type InstancedMesh,type Plane} from 'three'

/** Metres by which the shader of a repeated shape may move its corners out of the shape's own sphere. */
const spread=new WeakMap<InstancedMesh,number>()
/** The copies of this shape stand all over the street, so Three always draws it. A view that is narrow may ask where they are. */
export function spreadOut(mesh:InstancedMesh,room:number){spread.set(mesh,room)}

const ball=new Sphere()
/** Whether no copy of a shape reaches into a view with these sides. */
export function noneWithin(mesh:InstancedMesh,sides:readonly Plane[]){
  const room=spread.get(mesh)
  if(room===undefined||mesh.morphTexture)return false
  const {geometry,count,instanceMatrix:{array:m}}=mesh,e=mesh.matrixWorld.elements
  // Its owner may have moved the whole group.
  if(e[0]!==1||e[5]!==1||e[10]!==1||e[12]||e[13]||e[14])return false
  if(!geometry.boundingSphere)geometry.computeBoundingSphere()
  const {center:{x,y,z},radius}=ball.copy(geometry.boundingSphere!)
  if(!(radius>=0))return false
  for(let i=0,o=0;i<count;i++,o+=16){
    const cx=m[o]*x+m[o+4]*y+m[o+8]*z+m[o+12],cy=m[o+1]*x+m[o+5]*y+m[o+9]*z+m[o+13],cz=m[o+2]*x+m[o+6]*y+m[o+10]*z+m[o+14]
    const wide=Math.sqrt(Math.max(m[o]*m[o]+m[o+1]*m[o+1]+m[o+2]*m[o+2],m[o+4]*m[o+4]+m[o+5]*m[o+5]+m[o+6]*m[o+6],m[o+8]*m[o+8]+m[o+9]*m[o+9]+m[o+10]*m[o+10]))
    const r=-(radius*wide+room)
    let within=true
    for(let s=0;s<sides.length&&within;s++){
      const {normal:n,constant}=sides[s]
      // A copy without a place is not a number and counts as within.
      if(n.x*cx+n.y*cy+n.z*cz+constant<r)within=false
    }
    if(within)return false
  }
  return true
}
