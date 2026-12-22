import type {Steps} from '../../../core/works.js'
import {Texture,type Group} from 'three'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {batchArtwork} from '../../parts/platforms/finishes.js'
import {galleryEdge} from './gallery.js'
import type {Gallery} from './layout.js'

// Level 1 retail passages and the terminal below have different ceiling and window systems.
export function ainoaFloor(room:Gallery){
  if(room.id.startsWith('bus ')||room.kind==='terminal'||room.id==='bay 7')return 'bus'
  if((room.id.startsWith('AINOA ')&&!room.id.endsWith('lift'))||
    ['east link','Tuulikki turn','E','F'].includes(room.id))return 'mall'
}

const charcoal=0x302f2e,oak=0xd4b194
const displays=[
  ['KOTI','#f4e3ce','#986738','#52372b','#c89154','#e7d2ab'],
  ['MUOTI','#e6d6c6','#b64d34','#243643','#bf9986','#726761'],
  ['KAHVILA','#875135','#452919','#cc9d68','#583326','#e8c582'],
  ['KIRJAT','#eee5d7','#526459','#a26145','#384352','#ac9868'],
] as const

// A single atlas for the recessed displays, fascia lettering and planted ceiling.
function* artwork(c:CanvasRenderingContext2D):Steps{
  let seed=573
  const random=()=>((seed=seed*16807%2147483647)/2147483647)
  const rect=(x:number,y:number,w:number,h:number,color:string|CanvasGradient)=>{
    c.fillStyle=color;c.fillRect(x,y,w,h)
  }
  for(const [i,[title,wall,...colors]] of displays.entries()){
    yield
    c.save()
    c.translate(i%2*512,Math.floor(i/2)*384)
    const shade=c.createLinearGradient(0,0,0,315)
    shade.addColorStop(0,'#49362d');shade.addColorStop(.24,wall);shade.addColorStop(.86,wall);shade.addColorStop(1,'#674d41')
    rect(0,0,512,320,shade)
    for(let x=0;x<512;x+=64){
      rect(x,0,2,320,'#0002')
      rect(x+19,24,28,4,'#fffbea')
    }
    for(let x=15;x<500;x+=122){
      rect(x,62,112,222,'#27190755')
      for(let y=274;y>95;y-=i===1?101:46){
        for(let u=x+4;u<x+103;){
          const w=i===3?4+random()*5:10+random()*11
          const h=i===1?61+random()*29:14+random()*24
          rect(u,y-h,w,h,colors[Math.floor(random()*4)])
          rect(u,y-h,2,h,'#fff4')
          rect(u,y-h*.78,w,3,'#fff8')
          u+=w+1
        }
        rect(x-2,y,116,6,'#54392a')
        rect(x,y+6,112,2,'#fff6dc')
      }
    }
    rect(0,320,512,64,i%2?'#f9f4ed':'#292526')
    c.fillStyle=i%2?'#342f2a':'#fffaf0'
    c.textAlign='center';c.font=i%2?'500 42px Arial':'bold 43px Georgia'
    c.fillText(title.split('').join(' '),256,367)
    c.restore()
  }
  rect(0,768,1024,256,'#26351d')
  for(let i=0;i<14000;i++){
    if(i%700===0)yield
    const x=random()*1024,y=780+random()*244
    const light=28+16*Math.sin(x*.04)*Math.cos(y*.07)+random()*20
    c.fillStyle='hsl('+(70+random()*45)+' 45% '+light+'%)'
    c.beginPath();c.ellipse(x,y,2+random()*3,2+random()*8,random()*Math.PI,0,Math.PI*2);c.fill()
  }
  rect(0,768,512,80,'#242528')
  rect(79,780,1,55,'#aaaaaa')
  c.font='bold 46px Arial';c.fillStyle='#caef65';c.fillText('1',26,824)
  c.fillStyle='white';c.font='38px Arial';c.fillText('A I N O A',105,822)
  c.font='bold 19px Arial';c.fillText('TAPIOLA',357,804)
  c.font='18px Arial';c.fillText('HAGALUND',357,826)
}

export function ainoaGallery(solid:Batch,glass:Batch,walkable:(p:Point)=>boolean){
  const map=typeof document==='undefined'?new Texture():batchArtwork(1024,1024,artwork)
  const detail=new Batch(p=>p,map)
  function wall(room:Gallery,a:Point,b:Point){
    const floor=ainoaFloor(room)
    if(!floor)return false
    const {length,p}=galleryEdge(a,b)
    const terminal=floor==='bus'
    const panel=(l:number,r:number,y:number,h:number,d:number,c:number,light?:number[])=>
      solid.quad(p(l,y,d),p(r,y,d),p(r,h,d),p(l,h,d),c,light)
    const shelf=(l:number,r:number,h:number,back:number,front:number,c:number)=>
      solid.quad(p(l,h,back),p(r,h,back),p(r,h,front),p(l,h,front),c)
    const end=(s:number,back:number,front:number,y:number,h:number,c:number)=>
      solid.quad(p(s,y,back),p(s,y,front),p(s,h,front),p(s,h,back),c)
    if(length<3.8){
      panel(0,length,0,3.47,0,terminal?charcoal:0xe4d6c9,[.49,.53,1,.92])
      return true
    }
    // Bus doors line the kerb side. The opposite side is dark cladding.
    if(terminal&&(room.id==='bus north'||room.id==='bus south')&&
      (b[0]>a[0])===(room.id==='bus north')){
      const count=Math.ceil(length/1.26)
      for(let j=0;j<count;j++){
        const s=j*length/count,t=(j+1)*length/count
        panel(s,t-.018,0,3.47,0,0x414446,[.37,.42,.88,.94])
        panel(t-.018,t,0,3.47,0,0x1b1b1b)
      }
      return true
    }
    const bays=Math.max(1,Math.round(length/(terminal?3.5:7.6))),width=length/bays
    const offset=Math.round(Math.abs(a[0]+a[2]))
    for(let i=0;i<bays;i++){
      const l=i*width,r=l+width,x=l+width/2
      if(terminal){
        const door=i%4===1
        panel(l,r,0,.12,0,charcoal)
        panel(l,r,.12,2.77,0,door?0x536061:0x39464a,[.4,.51,1.22,.84])
        panel(l,r,2.77,3.47,0,0x293137,[.45,.49,.93,.8])
        for(const s of [l,x])panel(s,s+.049,0,3.47,.022,0x161b1f)
        panel(l,r,1.06,1.095,.035,0xafb3b0)
        if(door){
          for(const s of [x-.96,x+.96])panel(s-.045,s+.045,0,2.49,.051,charcoal)
          panel(x-1,x+1,2.49,2.69,.051,charcoal)
          panel(x-.3,x+.3,2.55,2.62,.067,0xdbeaf4)
        }
        glass.quad(p(l,.18,.012),p(l+.26,.18,.012),p(r,2.76,.012),p(r-.63,2.76,.012),0xb3c3cf)
        continue
      }

      // Keep the glazing at the walk boundary. Return the reveals away from the aisle.
      const k=(i+offset+Math.floor(i/4))%displays.length,u=k%2*.5,v=1-Math.floor(k/2)*.375
      const depth=[l+.2,x,r-.2].some(s=>walkable(p(s,0,-.96)))?-.16:-.92
      const frame=k%2?0xd4c4ae:charcoal
      panel(l,r,0,.16,0,frame)
      panel(l,r,2.69,3.47,0,frame,[.92,.98,.69,.65])
      shelf(l,r,.16,depth,0,0xf6e8d9)
      shelf(l,r,2.69,depth,0,0xd4c5ae)
      for(const s of [l+.024,r-.024])end(s,depth,0,.16,2.69,0xb7a695)
      detail.quad(p(l,.16,depth),p(r,.16,depth),p(r,2.69,depth),p(l,2.69,depth),0xffffff,
        undefined,u+.497,.303,v-.307,u+.003)
      detail.quad(p(x-1.42,2.72,.016),p(x+1.42,2.72,.016),p(x+1.42,3.09,.016),p(x-1.42,3.09,.016),
        0xffffff,undefined,u+.497,.058,v-.373,u+.003)
      for(const side of [-1,1]){
        const mid=x+side*width*.247,w=width*.145
        if(k===1){
          // Hanging garments, with a second rail visible through the gaps.
          panel(mid-w,mid+w,2.1,2.13,depth*.54,charcoal)
          for(const s of [mid-w,mid+w])panel(s-.014,s+.014,.16,2.1,depth*.54,charcoal)
          for(let j=0;j<5;j++){
            const s=mid+w*(j-2)*.38,half=w*.173
            const tint=[0x963c2b,0xeccba2,0x3c4653,0xf5ebdf,0x937763][(j+i)%5]
            const at=(d:number,y:number)=>p(s+d*half,y,depth*.53)
            panel(s-.01,s+.01,1.98,2.1,depth*.54,charcoal)
            solid.quad(at(-1,1.85),at(1,1.85),at(.3,2),at(-.3,2),tint)
            const hem=.54+(j%3)*.17
            solid.quad(at(-.87,hem),at(.87,hem),at(1,1.85),at(-1,1.85),tint,[.62,.45,1.1,1])
          }
          continue
        }
        const h=side===1?.64:.83
        const front=depth*.24
        panel(mid-w,mid+w,.16,h,front,k===2?0x815439:oak,[.49,.56,.98,.9])
        shelf(mid-w,mid+w,h,depth*.88,front,0xffefcf)
        for(const s of [mid-w,mid+w])end(s,depth*.88,front,.16,h,0x92755b)
        for(let j=0;j<6;j++){
          const s=mid+w*(j-2.5)*.32,half=w*.13
          const top=h+.16+.09*((j+k)%4)
          const tint=[0xf1dfc4,0xab704f,0x666456,0xe5b67c][(j+k)%4]
          panel(s-half,s+half,h,top,depth*.48,tint,[.6,.68,1.3,1])
          end(s-half,depth*.74,depth*.48,h,top,0x95745d)
          end(s+half,depth*.74,depth*.48,h,top,0x95745d)
          shelf(s-half,s+half,top,depth*.74,depth*.48,0xffefd9)
        }
      }
      const panes=Math.ceil(width/1.65)
      for(let j=0;j<panes;j++){
        const s=l+width*j/panes
        panel(s,s+(j===0?.092:.022),.14,2.69,.029,frame)
      }
      glass.quad(p(l,.16),p(r,.16),p(r,2.69),p(l,2.69),0xbfcacf,[.54,.8,1.4,1])
      if(i&&i%2===1){
        // Half of the flared oak column is visible against the shop division.
        for(let j=-3;j<=3;j++){
          const angle=j*.45
          const fin=(radius:number,h:number,w:number)=>p(l+Math.sin(angle)*radius+w,h,Math.cos(angle)*radius)
          const profile=[[.18,.21],[.168,2.25],[.205,2.5],[.31,2.71],[.52,2.9],[.95,3.14]]
          for(let n=1;n<profile.length;n++){
            const [d,y]=profile[n-1],[e,h]=profile[n]
            solid.quad(fin(d,y,-.021),fin(d,y,.021),fin(e,h,.021),fin(e,h,-.021),oak)
            for(const w of [-.021,.021])solid.quad(fin(0,y,w),fin(d,y,w),fin(e,h,w),fin(0,h,w),0xb28a6b)
          }
        }
      }
    }
    const trim=terminal?.72:1.04,h=terminal?2.77:3.14
    solid.quad(p(0,h),p(length,h),p(length-trim,h,trim),p(trim,h,trim),oak,[.62,.76,1,.9])
    panel(trim,length-trim,h,h+.085,trim,0xa07d60)
    shelf(.16,length-.16,h-.019,.072,.118,0xfffdf4)
    return true
  }
  function ceiling(room:Gallery,a:Point,b:Point){
    const {p,length}=galleryEdge(a,b)
    const w=room.half*.33
    for(let i=0;i<Math.floor((length-4)/4);i++){
      const s=2+i*4
      if(![-w,w].every(d=>[s,s+2,s+4].every(x=>walkable(p(x,0,d)))))continue
      if(i%5<2&&room.half>2.7){
        solid.quad(p(s,3.415,-w-.12),p(s+4,3.415,-w-.12),p(s+4,3.415,w+.12),p(s,3.415,w+.12),charcoal)
        detail.quad(p(s,3.38,-w),p(s+4,3.38,-w),p(s+4,3.38,w),p(s,3.38,w),0xffffff,
          [.42,.59,.63,.53],.995,.155,.005,.005)
      }
      if(i%6===2&&length>32){
        const x=s+1.23
        for(const k of [-1,1]){
          const [u,y,v]=p(x,2.86,k*.83)
          solid.box(u,y,v,.027,.6,.027,charcoal)
          const face=(d:number,h:number)=>p(x+k*.043,h,k*d)
          detail.quad(face(1.25,2.48),face(-1.25,2.48),face(-1.25,2.87),face(1.25,2.87),
            0xffffff,undefined,.497,.074,.174,.003)
          solid.quad(face(1.25,2.48),face(1.25,2.87),p(x-k*.043,2.87,k*1.25),p(x-k*.043,2.48,k*1.25),charcoal)
        }
        solid.quad(p(x-.043,2.48,-1.25),p(x+.043,2.48,-1.25),p(x+.043,2.48,1.25),p(x-.043,2.48,1.25),charcoal)
      }
      for(const d of [-w*.69,w*.69]){
        const [x,y,z]=p(s+2,3.13,d)
        solid.box(x,y,z,.012,.335,.012,charcoal)
        const bulb=(j:number,r:number,h:number):Point=>[x+Math.cos(j*Math.PI/3)*r,y+h,z+Math.sin(j*Math.PI/3)*r]
        for(let j=0;j<6;j++){
          solid.quad(bulb(j,.076,-.065),bulb(j+1,.076,-.065),bulb(j+1,.023,0),bulb(j,.023,0),0xfff8d5)
          solid.quad(bulb(j,.076,-.065),bulb(j+1,.076,-.065),bulb(j+1,0,-.144),bulb(j,0,-.144),0xfffdf4)
        }
      }
    }
  }
  return {wall,ceiling,finish(group:Group){
    const release=detail.finish(group)
    return ()=>{release();map.dispose()}
  }}
}
