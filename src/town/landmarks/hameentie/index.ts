import {Batch,group,paint,type Vertex} from '../../../render/mesh.js'

// Street-facing edges of the packed wall triangles, left to right from outside.
// Tower and podium have different setbacks. Keep the two Arena parcels separate.
type Wall=readonly [number,number,number,number]
export const walls={
  arena:[[228.28,-1136.77,250,-1152.81],[250,-1152.81,280.77,-1175.55]],
  elanto:[[712.36,-1499.33,716.8,-1495.74],[715.94,-1504.79,712.36,-1499.33],
    [718.79,-1502.84,715.94,-1504.79],[731.27,-1494.59,718.79,-1502.84],
    [716.8,-1495.74,707.49,-1484.19],[707.49,-1484.19,758.92,-1442.78],
    [758.92,-1442.78,784.77,-1422.02],[716.8,-1495.74,726.16,-1488.22]],
  kansa:[[992.12,-2054.36,980.43,-2011.98],[989.69,-2037.36,984.82,-2019.7]],
} as const satisfies Record<string,readonly Wall[]>

const bronze=0x493935,granite=0x82766c,cream=0xe6d6ba,black=0x29282a
const glass=[0x3e555f,0x59737d,0x465f70,0x394857,0x739098]
const letters={
  A:'00 24 40,11 31',R:'00 04 34 43 32 02,22 40',E:'40 00 04 44,02 32',
  N:'00 04 40 44',O:'10 01 03 14 34 43 41 30 10',L:'04 00 40',I:'10 30,20 24,14 34',
}

function face([x,z,a,b]:Wall,stone:Batch,lights:Batch){
  const w=Math.hypot(a-x,b-z),dx=(a-x)/w,dz=(b-z)/w
  const p=(u:number,y:number,d:number):Vertex=>[x+dx*u-dz*d,y,z+dz*u+dx*d]
  function pane(u:number,y:number,width:number,h:number,d:number,color:number,batch=stone){
    const l=u-width/2,r=u+width/2
    batch.quad(p(l,y,d),p(r,y,d),p(r,y+h,d),p(l,y+h,d),color)
  }
  function ledge(u:number,y:number,width:number,h:number,d:number,color:number){
    stone.axis({x,y:0,z,tx:dz,tz:-dx},u,y+h/2,-d/2,width,h,d,color)
  }
  function sign(word:'ARENA'|'NOLI',u:number,y:number,h:number){
    for(const [i,c] of [...word].entries()){
      const left=u+(i-(word.length-1)/2)*h-.36*h
      for(const path of letters[c as keyof typeof letters].split(',')){
        const points=path.split(' ').map(s=>p(left+Number(s[0])*h*.18,y+Number(s[1])*h*.25,.163))
        for(let j=1;j<points.length;j++)lights.beam(points[j-1],points[j],.09*h,.12*h,0xfff0cc)
      }
    }
  }
  function doors(u:number,y:number){
    pane(u,y,2.38,2.65,.084,black)
    for(const side of [-1,1]){
      pane(u+side*.57,y+.17,1.04,2.35,.098,0x40525b)
      pane(u+side*.57,y+1.81,1.04,.71,.109,0x66747a)
      ledge(u+side*.15,y+.84,.047,.72,.137,cream)
    }
    pane(u,y+2.7,2.24,.088,.12,0xffce81,lights)
  }
  return {w,p,pane,ledge,sign,doors}
}

function arena(stone:Batch,lights:Batch){
  for(const [k,edge] of walls.arena.entries()){
    const {w,p,pane,ledge,sign,doors}=face(edge,stone,lights)
    const n=k?9:6,pitch=w/n
    const base=k?2.62:2.68
    // The packed collision polygon cuts the 2b corner diagonally. Beyond
    // its first bay the mesh itself extends into playable space.
    const street=k?pitch:w
    pane(street/2,base,street,8.07-base,.029,granite)
    pane(w/2,8.07,w,16.22,.029,0x914f40)
    // Only the two turret cheeks continue vertically beyond the main eaves.
    const cheek=k?7.53:9.19,mid=k?w-cheek/2:cheek/2
    pane(mid,24.29,cheek,4.81,.029,0x914f40)
    for(const side of [-1,1]){
      const cx=mid+side*cheek*.24
      for(let j=0;j<20;j++){
        const point=(t:number,r:number)=>p(cx+r*Math.cos(t*Math.PI/10),26.55+r*Math.sin(t*Math.PI/10),.063)
        stone.quad(point(j,.52),point(j,.75),point(j+1,.75),point(j+1,.52),cream)
      }
      pane(cx,26.03,1.04,1.04,.05,0x445861)
    }
    ledge(mid,28.76,cheek,.26,.23,cream)
    for(let j=0;j<18;j++)ledge(mid+cheek*((j+.5)/18-.5),28.52,.17,.24,.14,0xc69578)
    for(let j=0;j<45;j++)pane(w/2,8.21+j*.35,w,.018,.036,0x804438)
    ledge(w/2,7.88,w,.21,.19,cream)
    ledge(w/2,11.67,w,.12,.15,0xc58b71)
    ledge(w/2,24.07,w,.23,.24,0xb8ab96)
    for(let i=0;i<n;i++){
      const u=(i+.5)*pitch,door=k===0&&i===5
      if(!k||i===0){
        const floor=k?2.74-.11*u/w:2.96-.22*u/w
        // Elliptical transom and radial glazing bars over a deep stone reveal.
        const radius=pitch*.39,head=6.1
        pane(u,floor,2*radius,head-floor,.048,bronze)
        for(let j=0;j<12;j++){
          const arc=(t:number,s:number)=>p(u+radius*s*Math.cos(t*Math.PI/12),head+s*.91*Math.sin(t*Math.PI/12),.071)
          stone.quad(arc(j,1),arc(j,1.11),arc(j+1,1.11),arc(j+1,1),j%2?cream:0xc9b498)
          const x1=radius*Math.cos(j*Math.PI/12),x2=radius*Math.cos((j+1)*Math.PI/12)
          stone.quad(p(u+x2,head-.025,.071),p(u+x1,head-.025,.071),arc(j,1),arc(j+1,1),0x445861)
          if(j%3===0&&j>0)stone.beam(p(u,head,.094),arc(j,1),.044,.045,bronze)
        }
        for(const side of [-1,1])ledge(u+side*(radius+.082),floor,.16,head-floor,.108,0xbfae98)
        if(door){
          doors(u,floor)
          ledge(u,6.85,pitch*.97,.91,.128,0x7d2224)
          sign('ARENA',u,6.99,.61)
        }else{
          for(let j=-1;j<=1;j++){
            const cx=u+j*radius*.65
            pane(cx,floor+.37,radius*.61,head-floor-.45,.069,glass[(i+j+2)%5])
            pane(cx,5.42,radius*.61,.46,.085,0x9b8973,i%4===0?lights:stone)
            if((k?i===0:i===4)&&j===0){
              pane(cx,3.54,.99,1.61,.091,cream)
              pane(cx,3.62,.84,1.44,.102,i?0x305560:0x9c3732)
              for(let line=0;line<3;line++)pane(cx,4.8-line*.14,.64-.1*line,.052,.11,cream)
              pane(cx,3.81,.41,.61,.112,0xd1a66b)
            }
          }
          ledge(u,floor+.2,2*radius,.17,.13,0x534946)
        }
      }
      for(let row=0;row<5;row++){
        const y=8.85+row*3.13,h=row===4?1.39:1.88
        const count=row===4?2:1
        for(let j=0;j<count;j++){
          const cx=u+(j-.5*(count-1))*pitch/2,width=count===2?1.29:2.02
          pane(cx,y,width,h,.049,0x4a332d)
          pane(cx,y+.09,width-.18,h-.18,.065,glass[(i*3+j+row)%5],(i*3+j+row*2)%7===2?lights:stone)
          pane(cx,y+.07,.061,h-.14,.087,cream)
          pane(cx,y+h*.68,width-.14,.058,.094,cream)
          ledge(cx,y-.08,width+.15,.098,.144,0xc5ac90)
        }
      }
    }
  }
}

function kansa(stone:Batch,lights:Batch){
  const {w,pane,ledge,sign,doors}=face(walls.kansa[0],stone,lights)
  pane(w/2,18.16,w,7.94,.027,black)
  const pitch=w/16
  for(let i=0;i<16;i++){
    const u=(i+.5)*pitch,y=19.29-1.09*(u/w)**1.35
    pane(u,y,pitch-.15,22.07-y,.046,glass[i%5])
    if(i===9)doors(u,y)
    else{
      pane(u,21.57,pitch-.21,.26,.073,0xc7ab83)
      pane(u,y+.45,pitch-.21,1.64,.061,0x45535a)
      pane(u,y+.31,pitch-.21,.12,.067,bronze)
      pane(u,y,.066,21.56-y,.078,bronze)
    }
    pane(u,22.45,pitch-.2,3.04,.052,glass[(i+2)%5])
    pane(u,22.51,pitch-.29,.86,.065,0xe5b979,lights)
    ledge(u,23.41,pitch-.2,.09,.102,bronze)
    if(i!==0)ledge(i*pitch,y,.115,25.6-y,.12,0x887968)
  }
  ledge(w/2,22.09,w,.32,.23,bronze)
  ledge(w/2,25.49,w,.58,.21,0x393736)
  ledge(9.5*pitch,21.52,4.35,.55,.126,black)
  sign('NOLI',9.5*pitch,21.585,.41)
  const tower=face(walls.kansa[1],stone,lights)
  const width=tower.w,step=(width-.6)/16
  tower.pane(width/2,26.15,width,28.09,.027,bronze)
  for(let i=0;i<16;i++){
    const u=.3+(i+.5)*step
    tower.pane(u,26.21,step-.085,1.34,.056,glass[i%5])
    for(let j=0;j<9;j++){
      const y=27.66+j*2.9
      tower.pane(u,y,step-.087,1.28,.071,[0xa89786,0xb7b2aa,0xb8a394][(i+j)%3])
      tower.pane(u,y+1.35,step-.095,1.48,.052,glass[(i+3*j)%5],(i*5+j*3)%13===2?lights:stone)
    }
    if(i)tower.ledge(.3+i*step,26.18,.065,27.68,.112,0x654942)
  }
  for(let j=0;j<10;j++)tower.ledge(width/2,27.56+j*2.9,width,.082,.14,0x383538)
  // Thin channel letters sit on a rail at the south end of the crown.
  const centre=width*.69
  tower.ledge(centre,54.24,9.3,.11,.21,black)
  for(const side of [-1,1])tower.ledge(centre+side*4.44,54.35,.075,2.52,.14,bronze)
  tower.ledge(centre,56.82,8.9,.05,.11,bronze)
  tower.sign('NOLI',centre,54.43,2.22)
  for(const u of [.14,width-.14])tower.ledge(u,26.13,.27,28.1,.17,0x585350)
}

// Elanto, Kaikukatu 2 (RATU 2003). Marit Henriksson's 2025 exterior
// and the July 2025 Hämeentie reverse view on Commons show the two dials.
// The northern wall bends just beyond the clock. Keep each panel on its facet.
function elanto(stone:Batch,lights:Batch){
  const [south,end,north,wing,front,side,tail,crown]=walls.elanto.map(edge=>face(edge,stone,lights))
  const brick=0x8c4d3e,copper=0x49625b,gold=0xd4b470
  const dials=[south,north]
  // Trace the pitched roof intersection below the south parapet.
  const ridge=[[0,31.29],[5.46,36.55],[8.22,37.89],[crown.w,31.42]]
  for(let i=1;i<ridge.length;i++){
    const [l,b]=ridge[i-1],[r,t]=ridge[i]
    stone.quad(crown.p(l,b,.045),crown.p(r,t,.045),crown.p(r,43.54,.045),crown.p(l,43.54,.045),brick)
  }
  crown.ledge(crown.w/2,42.15,crown.w,.38,.23,bronze)
  for(const x of [3.3,8.6])crown.pane(x,38.5,1.08,2.1,.1,glass[2])
  // Close the seams where offset cladding meets at an outside corner.
  for(const [a,b,top] of [[north,end,43.54],[end,south,43.54],[front,side,31.23]] as const){
    stone.quad(a.p(a.w,8,.037),b.p(0,8,.037),b.p(0,top,.037),a.p(a.w,top,.037),brick)
  }
  for(const wall of [south,end,north,wing]){
    const {w,pane,ledge}=wall
    pane(w/2,8,w,35.54,.037,brick)
    ledge(w/2,42.15,w,.38,.23,bronze)
    pane(w/2,42.53,w,.13,.11,0xb87a54)
    const u=w/2
    if(wall===wing){
      for(const x of [6.8,8.75])for(let i=0;i<5;i++)
        pane(x,21+i*4.05,1,1.94,.085,glass[i])
      continue
    }
    for(let i=0;i<6;i++){
      if(wall!==end&&(i===5||i===0))continue
      const y=wall===end?12.4+i*5.12:16.5+i*4.05
      pane(u,y,1.18,2.4,.077,bronze)
      pane(u,y+.12,.94,2.16,.112,glass[i%5])
      pane(u,y,1.26,.105,.15,cream)
    }
  }
  const u=south.w/2
  south.pane(u,9.45,3.54,10.06,.08,bronze)
  south.pane(u,9.6,2.94,9.51,.112,gold)
  for(let i=-1;i<=1;i++)for(let j=0;j<8;j++){
    const x=u+i*.94,y=9.74+j*1.16
    south.pane(x,y,.76,.98,.145,black)
    south.pane(x+(j%2?.13:-.13),y+.21,.38,.56,.178,0xb48b51,lights)
  }
  south.ledge(u,19.5,3.94,.23,.22,bronze)
  for(const {w,p,pane} of dials){
    const c=w/2
    pane(c,36.98,3.4,3.6,.083,copper)
    pane(c,40.58,3.44,.19,.16,bronze)
    const radial=(angle:number,r:number,d:number)=>p(c+r*Math.sin(angle),38.78+r*Math.cos(angle),d)
    for(let i=0;i<24;i++){
      const a=i*Math.PI/12,b=a+Math.PI/12
      lights.quad(radial(a,.07,.12),radial(a,1.43,.12),radial(b,1.43,.12),radial(b,.07,.12),0xffe6ae)
      if(i%2===0)stone.quad(radial(a-.054,1.06,.16),radial(a-.054,1.38,.16),
        radial(a+.054,1.38,.16),radial(a+.054,1.06,.16),copper)
    }
  }
  for(const wall of [front,side,tail]){
    const {w,pane,ledge}=wall,n=wall===front?3:wall===side?14:7
    pane(w/2,3,w,28.23,.038,brick)
    ledge(w/2,30.85,w,.36,.23,bronze)
    for(let i=0;i<n;i++){
      const x=w*(i+.5)/n
      const floor=wall===front?9.25:wall===side?9.25-4.1*x/w:5.15-1.6*x/w
      pane(x,floor,2.62,12.5-floor,.081,bronze)
      pane(x,floor+.15,2.27,12.12-floor,.12,glass[i%5])
      pane(x,13.43,1.24,1.42,.09,glass[(i+2)%5])
      if(wall===front||wall===side&&i<2){
        ledge(x,15.77,2.21,11.67,.156,bronze)
        for(let j=0;j<3;j++){
          const y=16+j*3.94
          pane(x,y,1.97,2.94,.19,glass[(i+j)%5])
          pane(x,y,.082,2.94,.23,cream)
          pane(x,y+2.25,1.97,.086,.22,copper)
        }
      }else for(let j=0;j<3;j++){
        const y=16.42+j*3.94
        pane(x,y,1.68,2.11,.083,glass[(i+j)%5])
        pane(x,y,.085,2.11,.13,cream)
      }
      if(wall===front||i%2===0)pane(x,28.22,.78,1.54,.092,bronze)
      else for(let j=0;j<12;j++){
        const rim=(k:number,r:number)=>wall.p(x+r*Math.cos(k*Math.PI/6),29+r*Math.sin(k*Math.PI/6),.097)
        stone.quad(rim(j,.38),rim(j,.61),rim(j+1,.61),rim(j+1,.38),gold)
      }
    }
  }
  return dials
}

export function createHameentie(){
  const root=group('Hämeentie'),solid=paint(),lit=paint()
  const sites=([
    ['Arena',254,-1156,arena],['Kansa',987,-2031,kansa],['Elanto',714,-1498,elanto]
  ] as const).map(([name,x,z,build])=>{
    const node=group(name),stone=new Batch(),lights=new Batch()
    const dials=build(stone,lights)
    stone.add(node,solid,'Façade')
    lights.add(node,lit,'Entrance lights')
    root.add(node)
    node.visible=false
    function clockHands(minute:number){
      const hands=new Batch()
      if(dials)for(const {w,p} of dials)for(const period of [60,720]){
        const a=minute*2*Math.PI/period,s=Math.sin(a),c=Math.cos(a)
        const point=(r:number,t:number)=>p(w/2+r*s+t*c,38.78+r*c-t*s,period===60?.23:.196)
        const length=period===60?1.27:.84
        hands.quad(point(-.15,-.075),point(-.15,.075),point(length,.075),point(length,-.075),black)
      }
      return hands
    }
    const geometry=dials?clockHands(0).add(node,solid,'Clock hands')?.geometry:null
    let last=0
    return {node,x,z,update(hour:number){
      const minute=Math.floor(hour*60)
      if(!geometry||minute===last)return
      last=minute
      const positions=geometry.getAttribute('position')
      positions.array.set(clockHands(minute).p)
      positions.needsUpdate=true
      geometry.computeBoundingSphere()
    }}
  })
  return {group:root,update({night,hour=0}:{night:number,hour?:number},{x,z}:{x:number,z:number}){
    for(const site of sites){
      site.node.visible=(x-site.x)**2+(z-site.z)**2<205**2
      if(site.node.visible)site.update(hour)
    }
    lit.emissive.setHex(0xffcc88).multiplyScalar(night*.76)
  },dispose(){
    root.removeFromParent()
    root.userData.dispose()
    solid.dispose()
    lit.dispose()
  }}
}
