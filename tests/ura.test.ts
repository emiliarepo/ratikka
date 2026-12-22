// Compile with the application sources into a temporary directory, see docs/rails.md.
import {Batch, linePose} from '../src/render/mesh.js'
import {railFinish, railPair} from '../src/town/track/groove/index.js'
import {ShaderLib} from 'three'

function check(condition:boolean, message:string){
  if(!condition)throw Error(message)
}

const a=linePose(-74,5.75,-318,.52), b=linePose(-73.12,5.81,-317.5,.57)
const deck=new Batch(), street=new Batch(), next=new Batch()
railPair(deck,a,b,53.35,54,true)
railPair(street,a,b,53.35,54,false)
railPair(next,b,linePose(-72,5.83,-317,.68),54,55,false)
check(deck.c.every(c=>c>=0&&c<=1),'bridge RGB channels')
check(street.p.length===64*3&&street.i.length===32*3,'unchanged face budget')
check(street.p.every((p,i)=>p===deck.p[i]),'street vertices differ from original stripes')
check(street.i.every((p,i)=>p===deck.i[i]),'triangle order changed')
for(let i=0;i<street.c.length;i+=12){
  for(let k=0;k<3;k++){
    check(street.c[i+9+k]===next.c[i+k]&&street.c[i+6+k]===next.c[i+3+k],'mapping seam')
  }
}
for(const base of [0,96]){
  const widths=[[413,468],[468,500],[500,510],[510,559],[559,567],[567,612]]
  for(const [index,[l,r]] of widths.entries()){
    const i=base+12*index
    check(street.c[i]===l&&street.c[i+3]===r&&street.c[i+2]===-1,'profile width or tag')
  }
  check(street.c[base+74]===-2&&street.c[base+86]===-2,'wall tags')
}
const {material}=railFinish()
const mesh=street.mesh(material,'test')
if(!mesh)throw Error('missing mesh')
check(mesh.geometry.attributes.normal.array.every(Number.isFinite),'invalid normals')
check(material.depthTest&&material.depthWrite&&!material.polygonOffset&&!material.transparent,'depth state')
for(const hook of ['color_fragment','normal_fragment_maps']){
  check(ShaderLib.phong.fragmentShader.includes('#include <'+hook+'>'),'missing Three.js shader hook')
}
mesh.userData.dispose()
material.dispose()
