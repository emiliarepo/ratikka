import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {PerspectiveCamera,Vector3} from 'three'
import {streetScene,Neighbours} from '../web/view/street.js'

function digest(roots, rows) {
  const sha=createHash('sha256')
  sha.update(JSON.stringify(rows))
  for(const root of roots){
    sha.update(JSON.stringify(root.userData.lamps??null))
    root.traverse(mesh=>{
      if(!mesh.isMesh)return
      const {geometry,material}=mesh
      sha.update(JSON.stringify([mesh.name,mesh.castShadow,material.type,material.vertexColors]))
      for(const {array} of [...Object.values(geometry.attributes),geometry.index]){
        sha.update(Buffer.from(array.buffer,array.byteOffset,array.byteLength))
      }
    })
  }
  return sha.digest('hex')
}

test('street furniture, baked grade and neighbours match the original JS',()=>{
  const tile={key:'0_0',x:0,z:0,dim:194,factor:1,
    h:new Int16Array(193**2).fill(320),ground:new Uint8Array(194**2).fill(7),
    blocked:new Uint8Array(4657),walls:[],rails:[],
    props:[['light',7,3.2,17,1.3,1,'l'],['signal',15,3.2,31,.1,1,'s'],
      ['zebra',60,3.2,58,1.59,4,'z'],['seat',45,3.2,120,-.3,1,'b'],
      ['rack',70,3.2,80,-1.3,1,'r'],['bin',44,3.2,82,.2,1,'w']]}
  const roots=[streetScene(tile,0),streetScene(tile,1)]
  assert.equal(roots[0].userData.lamps.length,1)
  assert.equal(streetScene(tile,2),null)
  const ground={surface:(x,z)=>({x,y:3.2,z,kind:'walk',blocked:false})}
  const walks={version:1,loops:[
    {hot:true,points:[[8,10,31,0,1,1],[83,10,32],[83,81,33],[8,81,34]]}
  ]}
  const crowd=new Neighbours({ground},{},{platforms:[]},null,walks)
  const camera=new PerspectiveCamera()
  camera.position.set(45,4.7,31)
  const direction=new Vector3(1,0,0)
  const rows=[]
  for(let i=0;i<36;i++){
    const walker={x:22+i*.45,y:3.2,z:33,bearing:.6}
    crowd.update({clock:28800+i/30,traffic:[],mode:'walk',view:'follow',pace:1.6,walker,walking:true},
      {night:0,season:'summer'},camera,direction)
    rows.push(crowd.people)
  }
  assert.ok(rows.every(people=>people.some(a=>a.id===98231)&&people.length>2))
  assert.equal(digest(roots,rows),'bc65296e08a93b037b20bb21dda0508051bbed008dcf53aea77bda7b2b2479a4')
  crowd.life.dispose()
})
