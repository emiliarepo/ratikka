import test from 'node:test'
import assert from 'node:assert/strict'
import {MeshBasicMaterial,Plane,Vector3} from 'three'
import {float,property,vec3} from 'three/tsl'
import type {NodeMaterial} from 'three/webgpu'
import {cutOpening,openingAt,openings,outside,parseOpenings} from '../web/render/gpu/openings.js'
import {valueOf} from './tsl-value.mjs'

test('Reads the language that stations write their openings in',()=>{
  const [first]=parseOpenings(`{vec2 a=worldPos.xz-vec2(1.,-2.e1),b=a; // a comment
    const uint gone[2]=uint[2](7u,4294967295u);
    bool in1=false;if((a.x>0.)!=(b.y>.5)) in1=!in1;else{in1=true;}
    if(in1&&(gone[1>>5]>>uint(3&31)&1u)==1u||a.x<-1.?b.x>2.:true)discard;}`)
  assert.equal(first.kind,'block')
  assert.deepEqual(first.kind==='block'&&first.body.map(s=>s.kind),['declare','declare','list','declare','if','if'])
  // Products bind before sums, sums before comparisons, and && before ||.
  const [test]=parseOpenings('if(a+b*c<d&&e||f)discard;')
  assert.deepEqual(test.kind==='if'&&test.test,{kind:'binary',op:'||',b:{kind:'name',name:'f'},a:{kind:'binary',op:'&&',b:{kind:'name',name:'e'},
    a:{kind:'binary',op:'<',b:{kind:'name',name:'d'},a:{kind:'binary',op:'+',a:{kind:'name',name:'a'},
      b:{kind:'binary',op:'*',a:{kind:'name',name:'b'},b:{kind:'name',name:'c'}}}}}})
})

test('Says where it cannot read an opening',()=>{
  for(const text of ['if(a>0.)','{discard;','float a=gust(1.);','for(;;)discard;','if(a>0.)discard'])
    assert.throws(()=>parseOpenings(text),/Cannot read an opening at/,text)
})

test('Tiles with the same openings share one mask, and so one shader',()=>{
  const read=openings(),cut='{if(worldPos.y>1.)discard;}'
  assert.equal(read(''),null)
  assert.equal(read(cut),read(cut))
  assert.notEqual(read(cut),read(cut+cut))
})

test('A station wall stays outside every room and goes behind all planes of one',()=>{
  const above=(x:number,y:number,at:number)=>new Plane(new Vector3(x,y,0),at)
  // One room below y=1 and left of x=0, another below y=-5.
  const rooms=[[above(0,1,-1),above(1,0,0)],[above(0,1,5)]]
  // Two more have many sides, as the outline of a station has. Long lists take another way in the shader.
  for(const [x,y] of [[2,2],[-2,-3]])rooms.push(Array.from({length:12},(_,i)=>i*Math.PI/6).map(turn=>above(Math.cos(turn),Math.sin(turn),-1-x*Math.cos(turn)-y*Math.sin(turn))))
  const keep=outside(rooms,vec3(property('float','x'),property('float','y'),float(0)))
  for(let x=-3;x<4;x+=.7)for(let y=-8;y<4;y+=.7){
    const inside=rooms.some(room=>room.every(p=>p.distanceToPoint(new Vector3(x,y,0))<0))
    assert.equal(!!valueOf(keep,{x,y})[0],!inside,`${x}, ${y}`)
  }
})

test('A second opening in a material keeps the first, and other masks have other shaders',()=>{
  const keep=outside([[new Plane(new Vector3(0,1,0),-1)]]),[a,b]=[new MeshBasicMaterial(),new MeshBasicMaterial()]
  for(const m of [a,b])cutOpening(m,keep)
  const mask=(m:MeshBasicMaterial)=>(m as unknown as NodeMaterial).maskNode
  assert.equal(mask(a),keep)
  assert.equal(a.customProgramCacheKey(),b.customProgramCacheKey())
  cutOpening(a,keep)
  assert.notEqual(mask(a),keep)
  assert.notEqual(a.customProgramCacheKey(),b.customProgramCacheKey())
})

test('What stands on the ground finds the same openings without a graphics card',()=>{
  const at=(text:string,known?:Parameters<typeof openingAt>[1])=>openingAt(text,known)
  assert.equal(at('')(0,0,0),false)
  // A bent room, a hole in a table of bits, and a name that is used again in a later part.
  const room=at(`{vec2 a=worldPos.xz-vec2(10.,-20.);float u=dot(a,vec2(.6,.8)),v=dot(a,vec2(-.8,.6));
    if(u>0.&&u<4.&&abs(v)<1.&&worldPos.y<3.)discard;}
    {const uint gone[2]=uint[2](6u,1u);int u=int(floor(worldPos.x));if(u>=0&&u<64&&((gone[u>>5]>>uint(u&31))&1u)==1u&&worldPos.y>5.)discard;}`)
  const place=(u:number,v:number):[number,number]=>[10+u*.6-v*.8,-20+u*.8+v*.6]
  for(const [u,y,v,open] of [[2,0,0,true],[2,0,.9,true],[2,0,1.1,false],[2,3.1,0,false],[-.1,0,0,false],[4.1,0,0,false]] as const){
    const [x,z]=place(u,v)
    assert.equal(room(x,y,z),open,`${u}, ${y}, ${v}`)
  }
  assert.deepEqual([0,1,2,3,31,32,33].filter(x=>room(x+.5,6,500)),[1,2,32])
  // Whole numbers divide to whole numbers, a branch can change a value, and one part may read the ground itself.
  assert.equal(at('{int n=7/2;bool on=false;if(n==3)on=!on;else on=false;float s=on?1.:-1.;s+=.5;if(s>1.&&mix(vec3(0.),vec3(2.),.5).y==1.)discard;}')(0,0,0),true)
  const lawn=at('{ivec2 p=ivec2(floor((worldPos.xz-rcOrigin.xy)*rcOrigin.z))+ivec2(1);if(texelFetch(rcLand,p,0).r==0.)discard;}',
    {rcOrigin:[100,200,2],rcLand:(x,z)=>x===3&&z===2?0:7})
  assert.deepEqual([lawn(101.2,0,200.6),lawn(101.6,0,200.6)],[true,false])
  // A cut that only shows from below is shut.
  assert.equal(at('if(cameraPosition.y<20.)discard;')(0,0,0),false)
  assert.throws(()=>at('if(rcLand.x>0.)discard;')(0,0,0),/does not know/)
})
