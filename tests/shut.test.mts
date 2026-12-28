import test from 'node:test';
import assert from 'node:assert/strict';
import {BatchedMesh,BufferGeometry,Mesh,Vector3,type Material,type Object3D} from 'three';
import {createTram} from '../web/vehicles/artic/index.js';
import {createValmet} from '../web/vehicles/valmet/index.js';
import {createX34} from '../web/vehicles/x34/index.js';
import {joinCasters} from '../web/render/shadows.js';

const noop=()=>{};
Object.defineProperty(globalThis,'document',{configurable:true,value:{
  createElement:()=>({
    getContext:()=>new Proxy({createLinearGradient:()=>({addColorStop:noop})},{
      get:(target,key)=>Reflect.get(target,key)??noop,
    }),
  }),
}});
type Shape=Mesh<BufferGeometry,Material>;
const drawn=(car:Object3D)=>{
  const list:Shape[]=[];
  car.updateMatrixWorld(true);
  car.traverse(o=>{if(o instanceof Mesh&&o.layers.mask)list.push(o)});
  return list;
};
/** Every corner in the order of drawing, per material: place, normal and colour. */
function corners(shapes:Shape[]){
  const all=new Map<Material,number[]>(),v=new Vector3();
  for(const o of shapes){
    const {index,drawRange,attributes}=o.geometry,list=all.get(o.material)??[];
    all.set(o.material,list);
    assert.ok(index);
    for(let i=drawRange.start;i<Math.min(index.count,drawRange.start+drawRange.count);i++){
      const j=index.getX(i);
      v.fromBufferAttribute(attributes.position,j).applyMatrix4(o.matrixWorld);
      list.push(v.x,v.y,v.z);
      for(const key of ['normal','color','surfaceId','uv']){
        const a=attributes[key];
        for(let k=0;k<(a?.itemSize??0);k++)list.push(a.getComponent(j,k));
      }
    }
  }
  return all;
}
/** The same corners without regard to which triangle comes first. */
const sorted=(all:Map<Material,number[]>)=>new Map([...all].map(([m,list])=>[m,Float64Array.from(list).sort()]));
const glass=(shapes:Shape[])=>shapes.filter(o=>o.material.transparent);

test('opening Valmet doors and lifting the collector moves their shadow vertices',()=>{
  const car=createValmet();
  car.update({doors:0,wireHeight:5});
  const moving=drawn(car.group).filter(o=>o.castShadow&&(o.userData.door||o.parent?.name==='Collector'));
  const closed=moving.map(o=>o.geometry.attributes.position.array.slice());
  const cast=joinCasters(car.group)!;
  try{
    assert.ok(moving.some(o=>o.userData.door)&&moving.some(o=>o.parent?.name==='Collector'));
    car.update({doors:1,doorSide:1,wireHeight:5.5});
    car.group.updateMatrixWorld(true);
    cast.follow();
    for(const [i,o] of moving.entries()){
      assert.notDeepEqual(o.geometry.attributes.position.array,closed[i]);
      assert.ok(o.castShadow,'the moving surface still casts its own shadow');
    }
  }finally{cast.dispose();car.dispose()}
});

for(const [name,make] of [['X54',()=>createTram()],['X34',()=>createX34({number:441})]] as const){
  test(name+' draws shut doors with the body, and open ones apart',()=>{
    const car=make();
    try{
      const apart=drawn(car.group),before=sorted(corners(apart)),panes=glass(apart);
      for(let i=0;i<70;i++)car.update({doors:0});
      const joined=drawn(car.group);
      assert.ok(joined.length<apart.length*.75,joined.length+' of '+apart.length);
      assert.deepEqual(sorted(corners(joined)),before);
      assert.ok(panes.length>9);
      assert.ok(glass(joined).length<panes.length,'shut doors share the glass of the body');
      car.update({doors:1,doorSide:1});
      const open=drawn(car.group);
      assert.ok(open.length>joined.length);
      assert.notDeepEqual(sorted(corners(open)),before);
      car.update({doors:0});
      assert.deepEqual(drawn(car.group),joined);
      for(const o of apart){
        const {boundingSphere,index,drawRange:{start,count},attributes:{position}}=o.geometry,v=new Vector3();
        if(!boundingSphere||!index)continue;
        for(let i=start;i<Math.min(index.count,start+count);i++)
          assert.ok(v.fromBufferAttribute(position,index.getX(i)).distanceTo(boundingSphere.center)<boundingSphere.radius+1e-4);
      }
    }finally{car.dispose()}
  });
  test(name+' casts one shadow for each door, open or shut',()=>{
    const car=make();
    const corners=()=>{
      let n=0;
      car.group.traverse(o=>{if(o instanceof Mesh&&o.castShadow&&o.layers.mask){
        const {index,drawRange}=o.geometry as BufferGeometry;
        n+=Math.min(index!.count,drawRange.count);
      }});
      return n;
    };
    try{
      const all=corners();
      for(let i=0;i<70;i++)car.update({doors:0});
      assert.equal(corners(),all);
      const cast=joinCasters(car.group);
      assert.ok(cast);
      car.group.updateMatrixWorld(true);
      cast.follow();
      assert.ok(cast.mesh instanceof BatchedMesh);
      let sum=0;
      for(let i=0;i<cast.mesh.instanceCount;i++){
        assert.ok(cast.mesh.getVisibleAt(i));
        sum+=cast.mesh.getGeometryRangeAt(cast.mesh.getGeometryIdAt(i))!.count;
      }
      assert.equal(sum+corners(),all);
      cast.dispose();
    }finally{car.dispose()}
  });
}
