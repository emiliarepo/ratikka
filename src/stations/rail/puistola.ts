import type {Sky} from '../../render/weather.js'
import {BufferAttribute,CanvasTexture,DoubleSide,Mesh,PlaneGeometry,MeshBasicMaterial,SRGBColorSpace,type Group} from 'three'
import {Batch,group,paint,xyz,type LinePose} from '../../render/mesh.js'
import type {Canopy} from './canopy.js'
import {StationBatch,glowing} from './station-batch.js'

// The replacement roof has long coloured strips between much narrower steel ribs.
// Use one layout for glazing and the daylight pattern on the original platform faces.
export function puistola(roof:Canopy,root:Group,m:Batch,floor:Batch,level:(x:number,z:number,y:number)=>number,sky?:Sky){
  const [a,b]=roof.axis,[x,y,z]=a,len=Math.hypot(b[0]-x,b[2]-z)
  const p:LinePose={x,y,z,tx:(b[0]-x)/len,tz:(b[2]-z)/len}
  const groupRoot=group('Puistola · Parkstad'),glass=new Batch()
  root.add(groupRoot)
  const blue=0x203960,steel=0x687785,half=roof.width/2
  const bays=Math.round(len/6.4),step=len/bays,cols=24,w=roof.width/cols
  const pane=['#ffaf17','#ffc72f','#f35823','#e63719','#50ccf4','#ffdd50']
  const rows=['001115300022114440055223','222300115544421000330001','440002211553300111000222','111155002222300044400011']
  const cloth=document.createElement('canvas')
  cloth.width=512;cloth.height=4096
  const ctx=cloth.getContext('2d')!
  const scale=cloth.width/16,along=cloth.height/256
  ctx.translate(cloth.width/2,cloth.height/2)
  ctx.scale(scale,along)
  ctx.fillStyle='#867977';ctx.fillRect(-8,-128,16,256)
  for(let i=-24;i<24;i++)for(let j=-384;j<384;j++){
    const light=Math.abs(i+.5)>14
    ctx.fillStyle=light?'#d8d6ca':['#b79c90','#bda79b','#ae928a','#b29890'][((i*73+j*41)^(j>>2))&3]
    ctx.fillRect(i/3,j/3,.313,.306)
  }
  // The pane mask stores direct-light transmission, independent of the brick texture.
  const mask=document.createElement('canvas')
  mask.width=cols*16;mask.height=bays*3*64
  const filter=mask.getContext('2d')!
  filter.fillStyle='black';filter.fillRect(0,0,mask.width,mask.height)
  const top=3.88
  for(let i=0;i<=cols;i++)m.axis(p,i*w-half,top,len/2,.045,.12,len,steel)
  for(let j=0;j<bays*3;j++){
    const s=j*step/3
    for(let i=0;i<cols;i++){
      const r=i*w-half,color=pane[Number(rows[(j+Math.floor(j/3))%4][i])]
      glass.quad(xyz(p,r,top,s),xyz(p,r+w,top,s),xyz(p,r+w,top,s+step/3),xyz(p,r,top,s+step/3),color)
      filter.fillStyle=color;filter.fillRect(i*16+1,j*64+2,14,60)
    }
    m.axis(p,0,top-.055,s,roof.width,.09,.07,steel)
  }
  const posts:number[]=[]
  for(let j=0;j<=bays;j++){
    const s=.45+(len-.9)*j/bays
    posts.push(s)
    m.axis(p,0,top-.21,s,roof.width,.23,.15,blue)
    for(const side of [-1,1]){
      const r=side*1.78,[u,,v]=xyz(p,r,0,s),h=level(u,v,y)-y
      m.axis(p,r,(top-.3+h)/2,s,.16,top-.3-h,.18,blue)
      m.axis(p,r,h+.11,s,.31,.22,.33,0x939498)
      m.axis(p,r,top-.33,s,.34,.12,.31,steel)
    }
  }
  for(const side of [-1,1]){
    m.axis(p,side*half,top-.1,len/2,.12,.34,len,blue)
    m.axis(p,side*1.78,top-.25,len/2,.17,.22,len,blue)
    m.axis(p,side*1.6,top-.34,len/2,.11,.08,len,glowing)
  }
  // Keep the outside boarding lanes clear. The paired seats face the trains.
  const screens=new Batch(),shelters:number[]=[]
  for(const bay of [2,6,10,14]){
    if(bay>=bays)continue
    const s=(posts[bay]+posts[bay+1])/2
    const [u,,v]=xyz(p,0,0,s),h=level(u,v,y)-y
    shelters.push(s)
    for(const end of [-1,1]){
      const along=s+end*1.72
      for(const r of [-.79,.79]){
        m.axis(p,r,h+1.16,along,.065,2.32,.07,blue)
        m.axis(p,r,h+.08,along,.13,.16,.14,steel)
      }
      screens.axis(p,0,h+1.31,along,1.52,1.88,.018,0x82adb9)
      for(const height of [.33,1.14,1.9,2.28])
        m.axis(p,0,h+height,along,1.58,.055,.05,blue)
      m.axis(p,0,h+.25,along,1.53,.3,.04,blue)
      for(let j=-5;j<=5;j++)m.axis(p,j*.13,h+1.38,along,.052,.045,.026,0xe3edeb)
    }
    screens.axis(p,0,h+1.35,s,.02,1.8,3.4,0x9dbdc4)
    m.axis(p,0,h+2.28,s,.075,.08,3.5,blue)
    for(const side of [-1,1]){
      for(let j=0;j<5;j++){
        m.axis(p,side*(.21+j*.087),h+.46,s,.077,.055,2.94,0x995831)
        m.axis(p,side*.14,h+.61+j*.085,s,.053,.075,2.94,0xb36a40)
      }
      for(const offset of [-1.4,-.48,.48,1.4]){
        m.axis(p,side*.42,h+.215,s+offset,.115,.43,.075,steel)
        m.axis(p,side*.42,h+.58,s+offset,.045,.22,.046,blue)
        m.axis(p,side*.39,h+.69,s+offset,.39,.046,.046,blue)
      }
    }
  }
  const screenMat=new MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.32,depthWrite:false})
  screens.add(groupRoot,screenMat,'Tuulensuojat')
  const panes=new MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.83,side:DoubleSide,depthWrite:false})
  const roofMesh=glass.add(groupRoot,panes,'Värilasi')
  if(sky&&roofMesh)roofMesh.onBeforeRender=()=>{
    const lit=.032+(1-sky.u.night.value)*(.35+.62*sky.u.sunBright.value)
    panes.color.setScalar(lit)
  }
  const map=new CanvasTexture(cloth)
  map.colorSpace=SRGBColorSpace
  map.anisotropy=4
  const paving=paint({map})
  const transmission=new CanvasTexture(mask)
  transmission.flipY=false
  transmission.colorSpace=SRGBColorSpace
  if(sky){
    paving.customProgramCacheKey=()=> 'puistola-direct-glass'
    paving.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{paneMap:{value:transmission},sunDir:sky.u.sunDir,
        daylight:sky.u.sunBright,roofAxis:{value:[p.tx,p.tz]},roofSize:{value:[roof.width,len]},
        roofHeight:{value:y+top}})
      shader.vertexShader='varying float deckHeight;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n deckHeight=position.y;')
      shader.fragmentShader=`
        varying float deckHeight;
        uniform sampler2D paneMap;
        uniform vec3 sunDir;
        uniform vec2 roofAxis,roofSize;
        uniform float daylight,roofHeight;
      `+shader.fragmentShader.replace('#include <lights_fragment_end>',`
        #include <lights_fragment_end>
        vec2 deck=(vMapUv-.5)*vec2(16.,-256.);
        vec2 ray=sunDir.xz*(roofHeight-deckHeight)/max(.001,sunDir.y);
        vec2 pane=.5+(deck+vec2(dot(ray,vec2(-roofAxis.y,roofAxis.x)),dot(ray,roofAxis)))/roofSize;
        vec3 tint=texture2D(paneMap,pane).rgb;
        if(all(greaterThanEqual(pane,vec2(0.)))&&all(lessThanEqual(pane,vec2(1.))))
          reflectedLight.directDiffuse*=mix(vec3(1.),tint,smoothstep(.08,.38,daylight)*smoothstep(.0,.08,sunDir.y));
      `)
    }
  }
  const mesh=floor.add(groupRoot,paving,'Laiturikiveys')
  if(mesh){
    const g=mesh.geometry,pos=g.attributes.position,uv=new BufferAttribute(new Float32Array(pos.count*2),2)
    for(let i=0;i<pos.count;i++){
      const dx=pos.getX(i)-x,dz=pos.getZ(i)-z
      uv.setXY(i,.5+(dz*p.tx-dx*p.tz)/16,.5-(dx*p.tx+dz*p.tz-len/2)/256)
    }
    g.setAttribute('uv',uv)
  }
  const signs=['3','4','Puistola   Parkstad'].map((label,i)=>{
    const canvas=document.createElement('canvas')
    canvas.width=i===2?768:160;canvas.height=160
    const c=canvas.getContext('2d')!
    c.fillStyle='#102854';c.fillRect(0,0,canvas.width,160)
    c.fillStyle='white';c.font='bold 124px Arial';c.textAlign='center'
    c.fillText(label,canvas.width/2,125,canvas.width-35)
    const texture=new CanvasTexture(canvas)
    texture.colorSpace=SRGBColorSpace
    const ink=new MeshBasicMaterial({map:texture}),width=i===2?2.45:.61
    const panel=new PlaneGeometry(width,.58),r=[2.92,-2.92,0][i]
    for(const s of [step,len/2,len-step]){
      m.axis(p,r,2.92,s,width,.59,.09,blue)
      if(m instanceof StationBatch)m.names.push(xyz(p,r,2.92,s))
      for(const side of [-1,1]){
        m.axis(p,r+side*width*.34,3.37,s,.035,.37,.035,steel)
        const face=new Mesh(panel,ink)
        face.rotation.y=Math.atan2(side*p.tx,side*p.tz)
        face.position.set(...xyz(p,r,2.92,s+side*.05))
        groupRoot.add(face)
      }
    }
    return ()=>{texture.dispose();ink.dispose();panel.dispose()}
  })
  const cleanup=groupRoot.userData.dispose
  groupRoot.userData.dispose=()=>{cleanup();for(const release of signs)release();screenMat.dispose();panes.dispose();map.dispose();transmission.dispose();paving.dispose()}
  return (u:number,v:number)=>{
    const r=Math.abs((v-z)*p.tx-(u-x)*p.tz),along=(u-x)*p.tx+(v-z)*p.tz
    return (Math.abs(r-1.78)<.39&&posts.some(s=>Math.abs(along-s)<.41))||
      (r<1.09&&shelters.some(s=>Math.abs(along-s)<2.03))
  }
}
