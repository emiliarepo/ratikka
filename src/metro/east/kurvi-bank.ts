import {BoxGeometry, InstancedMesh, Matrix4, MeshBasicMaterial, Vector3} from 'three'

const ink=0x23272e

export function clockHands(pos:{x:number;y:number;z:number;bearing:number}){
  const hands=new InstancedMesh(new BoxGeometry(),new MeshBasicMaterial({color:ink}),2)
  hands.position.set(pos.x,pos.y+2.88,pos.z)
  hands.rotation.y=-pos.bearing
  const transform=new Matrix4(),scale=new Vector3()
  let minute=-1
  function hand(index:number,length:number,width:number,angle:number){
    const t=-Math.PI*2*angle
    transform.makeRotationZ(t).scale(scale.set(width,length,.016))
    transform.setPosition(-length*.5*Math.sin(t),length*.5*Math.cos(t),index*.012)
    hands.setMatrixAt(index,transform)
  }
  return {hands,update(seconds:number){
    const now=Math.floor(seconds/60)
    if(now===minute)return
    minute=now
    hand(0,.15,.029,minute/720)
    hand(1,.223,.019,minute/60)
    hands.instanceMatrix.needsUpdate=true
  },dispose(){
    hands.dispose()
    hands.material.dispose()
    hands.geometry.dispose()
  }}
}
