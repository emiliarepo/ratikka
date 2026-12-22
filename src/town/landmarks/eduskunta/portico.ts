import {Batch,type Point} from '../../../render/mesh.js'
import {entry,portico} from './ground.js'
import {arch,block,courses,light,metal,panel,rose,shade,triangle} from './stone.js'

const soffit=36.4,pitch=3.52,axis=-.93,back=-2.85
const shaft=0xd4c5bd,capital=0xe0d4c9,bronze=0x392f2d

function column(m:Batch,x:number,detail:boolean){
  const n=detail?16:10
  block(m,x,1.88,entry,19.65,axis-.94,axis+.94,light,'base')
  const base=4.28/(2*Math.PI)
  let y=19.65,r=.9
  function turn(h:number,radius:number,ink:number){
    m.post([x,y,axis],r,h-y,ink,radius,n)
    y=h;r=radius
  }
  turn(19.77,.9,rose)
  turn(19.88,.75,capital)
  turn(20,base,light)
  // Smooth drums with a slight diminution. Keep the seams out of the low preset.
  if(detail){
    for(let i=1;i<=11;i++){
      const radius=base-.083*i/11
      turn(20+14.52*i/11,radius,i%3===0?0xd1beb5:shaft)
      if(i<11)turn(y+.027,radius,shade)
    }
  }else turn(34.52,base-.083,shaft)
  turn(34.58,.66,light)
  turn(34.77,.66,rose)
  turn(34.8,.61,shade)
  turn(36.03,.79,shaft)
  turn(36.12,.85,capital)
  turn(36.17,.85,light)
  block(m,x,1.96,36.17,soffit,axis-.98,.04,light,'top')
  if(detail)for(let i=0;i<4;i++){
    const a=Math.PI*(.25+i*.5),c=Math.cos(a),s=Math.sin(a)
    const p=(u:number,h:number,d:number):Point=>[x+c*d-s*u,h,axis+s*d+c*u]
    // Sirén's stylised corner leaves and the rolled lip below the abacus.
    m.quad(p(-.11,34.8,.64),p(.11,34.8,.64),p(.23,35.52,.88),p(-.23,35.52,.88),capital)
    m.quad(p(-.07,35.32,.82),p(.07,35.32,.82),p(.08,35.91,1.02),p(-.08,35.91,1.02),light)
    m.beam(p(-.16,35.92,1.02),p(.16,35.92,1.02),.16,.14,capital)
  }
}

function oculus(m:Batch,glass:Batch,x:number,blind:boolean,detail:boolean){
  const y=39.27,n=detail?20:12
  const p=(i:number,r:number,z:number):Point=>[x+Math.cos(i*Math.PI*2/n)*r,y+Math.sin(i*Math.PI*2/n)*r,z]
  for(let i=0;i<n;i++){
    triangle(glass,[x,y,.17],p(i,.69,.17),p(i+1,.69,.17),blind?light:0x546476)
    m.quad(p(i,.69,.17),p(i+1,.69,.17),p(i+1,.74,.34),p(i,.74,.34),shade)
    m.quad(p(i,.74,.34),p(i+1,.74,.34),p(i+1,.91,.2),p(i,.91,.2),light)
    m.quad(p(i,.91,.2),p(i+1,.91,.2),p(i+1,.91,.09),p(i,.91,.09),shade)
  }
  if(blind)return
  panel(m,x,.061,y-.69,y+.69,.21,metal)
  panel(m,x,1.38,y-.03,y+.03,.22,metal)
  if(detail)for(const d of [-1,1]){
    panel(m,x+d*.34,.032,y-.58,y+.58,.21,metal)
    panel(m,x,1.16,y+d*.34-.016,y+d*.34+.016,.22,metal)
  }
}

function bay(m:Batch,glass:Batch,warm:Batch,i:number,detail:boolean){
  const x=i*pitch,door=i%3===0&&Math.abs(i)<=3
  const z=back+.08
  const frame=(base:number,top:number,w:number,lit:boolean)=>{
    panel(m,x,w+.19,base-.09,top+.09,z,0x362f32)
    panel(lit?warm:glass,x,w,base,top,z+.025,lit?0x4c5052:0x4c5c6a)
    panel(m,x,.066,base,top,z+.052,metal)
    const bars=detail?Math.ceil((top-base)/1.07):2
    for(let j=1;j<bars;j++){
      const v=base+(top-base)*j/bars
      panel(m,x,w,v-.026,v+.026,z+.07,metal)
    }
    for(const s of [-1,1])block(m,x+s*(w/2+.084),.12,base-.13,top+.125,z-.05,z+.19,shade)
    block(m,x,w+.33,base-.18,base-.09,z-.04,z+.24,rose)
  }
  frame(33.83,36.02,1.12,i%3===0)
  frame(25.2,30.77,1.06,i%4!==1&&i%3!==0)
  const r=door ? .82 : .68
  const y=22.54
  arch(m,x,y,z,r,r+.22,.15,detail?10:6)
  if(door){
    panel(m,x,r*2,entry,y,z,bronze)
    for(const s of [-1,1]){
      const u=x+s*.41
      panel(warm,u,.72,entry+.68,y-.11,z+.037,0x50443e)
      panel(m,u,.72,20.55,20.65,z+.06,bronze)
      block(m,x+s*.1,.05,20.27,20.83,z+.082,z+.16,0xcdab69)
    }
    for(const s of [-1,1])block(m,x+s*.93,.22,entry,y,z-.02,z+.15,rose,'base')
  }else frame(20.64,y-.09,1.18,i%2===0)
  if(detail)for(const s of [-1,0,1])
    panel(m,x+s*.32,.042,y,y+Math.sqrt(r*r-s*s*.1024),z+.04,metal)
}

export function colonnade(m:Batch,glass:Batch,warm:Batch,detail:boolean){
  // The deep rear wall is darker even with the mobile shadow pass disabled.
  panel(m,0,portico*2,entry,soffit,back,0x98837d)
  block(m,0,portico*2+.08,24.73,24.9,back-.08,back+.3,shade)
  for(let i=-7;i<=7;i++)bay(m,glass,warm,i,detail)
  for(let i=0;i<14;i++)column(m,(i-6.5)*pitch,detail)

  for(const s of [-1,1]){
    const x=s*portico
    m.quad([x,entry,back],[x,soffit,back],[x,soffit,.04],[x,entry,.04],shade)
    const a=s*31.12
    courses(m,Math.min(x,a),Math.max(x,a),18.5,soffit,.04,detail)
    const u=s*28.36
    block(m,u,5.55,34.82,36.24,.043,.19,light)
    if(detail)for(let j=-3;j<=3;j++){
      panel(m,u+j*.69,.36,35.06,36.01,.22,rose)
      panel(m,u+j*.69,.24,35.13,35.95,.25,light)
    }
    m.quad([a,18.5,-4.1],[a,45.19,-4.1],[a,45.19,.04],[a,18.5,.04],rose)
  }
  m.quad([-portico,soffit,back],[portico,soffit,back],[portico,soffit,.04],[-portico,soffit,.04],shade)
  block(m,0,62.52,soffit,37.42,.04,.33,light,'top')
  block(m,0,62.96,37.42,37.82,.01,.58,rose,'top')
  block(m,0,63.14,37.82,37.97,0,.7,light)
  panel(m,0,62.24,37.97,40.58,.1,rose)
  for(const x of [-31.12,31.12])
    m.quad([x,37.97,.04],[x,40.58,.04],[x,40.58,.1],[x,37.97,.1],shade)
  for(let i=-8;i<=8;i++)oculus(m,glass,i*3.59,Math.abs(i)===8,detail)
  for(let i=-8;i<8;i++){
    const x=(i+.5)*3.59
    block(m,x,.44,38.07,40.41,.1,.24,light,'back')
    if(detail)for(const h of [38.32,40.14])panel(m,x,.17,h-.11,h+.11,.255,metal)
  }
  block(m,0,62.47,40.58,40.77,.04,.24,light)
  courses(m,-31.12,31.12,40.77,45.19,.04,detail)
  block(m,0,62.24,45.19,45.4,-4.1,.04,metal,'back')
}
