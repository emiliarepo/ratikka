import type {Group} from 'three'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {batchArtwork,terrazzo} from '../../parts/platforms/finishes.js'
import {exitBoard,hallStrip,signSymbol,stationName} from '../../parts/platforms/wayfinding.js'
import type {concourseSigns} from '../../parts/access/concourse-signs.js'

type Canvas=CanvasRenderingContext2D
const charcoal=0x202529,steel=0x858889,white=0xfaffff
const sides=[-1,1]
export const hakaniemiTramStops=['D','Pysäkit 12–15','Hållplatser 12–15'] as const
const canvas=(f:(g:Canvas)=>void)=>typeof document!=='undefined'?batchArtwork(512,512,f):undefined
const project=([x,,z]:Point):[number,number]=>[x/4,(z+1)/4]

function lining(g:Canvas){
  g.fillStyle='#917a62';g.fillRect(0,0,512,512)
  for(let i=0;i<512;i++){
    g.fillStyle='rgba(80,57,38,'+(.055+.05*Math.sin(i*i))+')'
    g.fillRect(i,0,1,512)
    if(i%4===0){
      g.fillStyle='#61432977'
      for(let j=1;j<512;j+=4)g.fillRect(i,j,1,1)
    }
  }
  g.fillStyle='#6b5b4b'
  for(let i=0;i<512;i+=128)g.fillRect(i,0,.8,512)
  for(let j=0;j<512;j+=256)g.fillRect(0,j,512,.8)
  for(const x of [72,340])for(const y of [74,437]){
    const halo=g.createRadialGradient(x,y,0,x,y,70)
    halo.addColorStop(0,'#ffffff60');halo.addColorStop(1,'#ffffff00')
    g.fillStyle=halo;g.fillRect(x-70,y-70,140,140)
    for(const [r,c] of [[11,'#443933'],[9,'#b3b0aa'],[8,'white']] as const){
      g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill()
    }
  }
  for(const [r,c] of [[18,'#61544b'],[15,'#2a2523'],[11,'#705f51'],[9,'#443c36']] as const){
    g.beginPath();g.fillStyle=c;g.arc(223,227,r,0,Math.PI*2);g.fill()
  }
}

export function kioskSign(g:Canvas,y:number){
  g.save()
  g.translate(0,y)
  g.fillStyle='#ffdc20';g.fillRect(0,0,1024,144)
  g.fillStyle='#0c296d';g.fillRect(0,15,1024,114)
  for(const [radius,colour] of [[71,'#14347e'],[60,'#ffec61']] as const){
    g.fillStyle=colour;g.beginPath();g.arc(169,72,radius,0,Math.PI*2);g.fill()
  }
  g.textBaseline='middle';g.textAlign='center'
  g.scale(1.63,1)
  g.fillStyle='#203e8e';g.font='bold 112px Arial';g.fillText('R',104,79,64)
  g.fillStyle='#fffef4';g.font='bold 109px Arial';g.fillText('kioski',368,76)
  g.restore()
}

export function hakaniemiWindows(g:Canvas){
  const sky=g.createLinearGradient(0,0,0,512)
  sky.addColorStop(0,'#15222d');sky.addColorStop(.24,'#526169');sky.addColorStop(.61,'#303537');sky.addColorStop(.96,'#62605a')
  g.fillStyle=sky;g.fillRect(0,0,512,512)
  for(const [x,y,r,start,end,blue] of [
    [74,103,63,0,2,1],[203,48,35,0,2,0],[322,139,112,.51,1.56,0],[442,92,52,1,2.38,1],
    [78,284,97,1.49,2.62,0],[266,376,73,0,2,1],[415,422,51,0,2,0],[436,268,75,.48,1.62,1],
  ]){
    g.strokeStyle=blue?'#142d63':'#e0e0df'
    g.lineWidth=r*.62
    g.beginPath();g.arc(x,y,r,start*Math.PI,end*Math.PI);g.stroke()
  }
  for(const [y,color] of [[145,'#e55f5b5c'],[155,'#e3eaed63'],[161,'#096dbe77']] as const){
    g.fillStyle=color;g.fillRect(77,y,121,7);g.fillRect(391,y,49,6)
  }
  for(let i=0;i<6;i++){
    g.fillStyle='#efeaea29';g.fillRect(18+i*103,0,2,512)
    g.fillStyle='#f6ffff70';g.fillRect(i*103,64,69,2)
  }
}

export function marketFinishes(){
  const floor=canvas(g=>{
    const {stone}=terrazzo()
    g.fillStyle='#bfb9ae';g.fillRect(0,0,512,512)
    g.globalAlpha=.19;g.drawImage(stone.image,0,0);stone.dispose()
    g.globalAlpha=1
    for(let i=0;i<512;i+=128){
      g.fillStyle='#635e563e';g.fillRect(0,i,512,1);g.fillRect(i,0,1,512)
    }
    for(const x of [72,340])for(const y of [74,437]){
      const shine=g.createRadialGradient(x,y,0,x,y,73)
      shine.addColorStop(0,'#f8ffff65');shine.addColorStop(.18,'#f8ffff38');shine.addColorStop(1,'#f8ffff00')
      g.fillStyle=shine;g.fillRect(x-73,y-73,146,146)
    }
  })
  const ceiling=canvas(lining),shop=canvas(hakaniemiWindows),rib=canvas(g=>{
    for(let i=0;i<512;i++){
      const n=Math.floor(182+Math.sin(i*Math.PI/8)*25)
      g.fillStyle='rgb('+n+','+n+','+(n-7)+')';g.fillRect(i,0,1,512)
    }
    g.fillStyle='#686866'
    for(let j=0;j<512;j+=128)g.fillRect(0,j,512,1)
    g.fillRect(0,0,1,512)
  })
  const slab=new Batch(p=>p,floor,undefined,project),roof=new Batch(p=>p,ceiling,undefined,project)
  const glass=new Batch(p=>p),bay=new Batch(p=>p,shop),tile=new Batch(p=>p,rib)
  return {slab,roof,glass,tile,bay,
    finish(group:Group){
      const releases=[slab,roof,bay,tile,glass].map(b=>b.finish(group,b===glass?.43:1))
      return ()=>{for(const r of releases)r();for(const t of [floor,ceiling,shop,rib])t?.dispose()}
    }}
}
type Finishes=ReturnType<typeof marketFinishes>

export function marketShops(q:Batch,{bay,glass}:Finishes,y:number){
  const box=q.box.bind(q)
  const h=y+3.05,columns=[[215,-1081.2],[223,-1081.2],[215.6,-1073.4],[223.8,-1073.4],[235.35,-1073.46]]
  for(const [a,b,z,side] of [[215.1,236.18,-1072.6,-1],[239.82,265,-1072.6,-1],[227,265,-1080.9,1]]){
    const count=Math.ceil((b-a)/1.36),w=(b-a)/count
    const p=(u:number,v:number,d:number):Point=>[u,y+v,z+side*d]
    const pane=(l:number,r:number,t:number,h:number,d:number,c:number,light=[1,1,1,1],batch=q)=>
      batch.quad(p(l,t,d),p(r,t,d),p(r,h,d),p(l,h,d),c,light)
    pane(a,b,0,3.05,-1.62,0x444547,[.26,.21,1,.81])
    for(const v of [0,2.89])q.quad(p(a,v,0),p(b,v,0),p(b,v,-1.62),p(a,v,-1.62),0x6a6259)
    for(const x of [a+.016,b-.016])q.quad(p(x,0,0),p(x,2.96,0),p(x,2.96,-1.62),p(x,0,-1.62),charcoal)
    for(let i=0;i<count;i++){
      const x=a+w*i,l=x+w,m=x+w*.5
      const cafe=side===1&&i<6,kiosk=side===-1&&x<223.6
      const retail=kiosk||cafe||side===1&&i>=12&&i<=19||side===-1&&x>253&&x<260
      if(cafe){
        pane(x,l,.17,2.66,-1.45,0x604c40,[.24,.33,.79,.53])
        pane(x,l,0,.87,-.46,0x70462c)
        for(let j=0;j<7;j++){
          const base=.055+.116*j
          pane(x,l,base,base+.107,.153,j%3===0?0x91694c:0x856044,[.58,.74,1.08,.94])
        }
        box(m,y+.848,z+.148,w,.063,.133,charcoal)
        box(m,y+.908,z+.131,w,.028,.102,0x816b5e)
        for(let j=0;j<4;j++)box(x+j*w/4,y+.924,z+.124,.026,1.967,.036,charcoal)
        for(let j=0;j<5;j++)box(m,y+1.14+j*.363,z+.126,w,.033,.039,charcoal)
        box(m,y+.732,z-side*.43,w,.078,.26,charcoal)
        for(let k=0;k<4;k++)box(x+(k+.5)*w/4,y+.81,z-side*.52,.082,.128,.021,k%2?0x734834:0xf9dd9a)
        box(m,y+1.861,z-side*.71,.312,.127,.312,0x5e493d)
        box(m,y+1.846,z-side*.71,.289,.036,.289,0xffd690)
        box(m,y+1.987,z-side*.71,.158,.066,.158,0x3b342e)
        box(m,y+2.052,z-side*.71,.02,.848,.02,steel)
      }else if(retail){
        const palette=[0xefb95d,0xcac1ab,0xb64439,0x677c8e,0x658465,0xa77b65,0x336079]
        const door=kiosk&&(i===2||i===3||i===4)
        const depth=door?-1.49:(i%4)*.31-1.26
        for(let row=0;row<5;row++){
          const base=.25+row*.35
          if(!door||row<2)pane(x,l,base-.034,base,depth+.07,steel)
          for(let j=0;j<7;j++){
            const start=x+j*w/7,c=palette[(row*4+j*3+i)%7],top=base+.23+.06*((i+j+row)%2)
            if(!door||row<2){
              pane(start+.018,start+w/7-.02,base,top,depth,c,[.37,.47,1.19,1.05])
              pane(start+.022,start+w/7-.026,base+.072,base+.116,depth+.005,0xcdc6b7)
            }
          }
        }
        pane(x+.06,l-.06,2.09,2.176,-1.22,0xfffedf)
        if(kiosk){
          pane(x,l,2.236,2.719,.18,0x202935)
          pane(x,l,2.29,2.61,.192,0xffda19,[.94,.97,.63,.61])
          pane(x,l,2.614,2.69,.195,0x403629)
          if(!door){
            pane(x,l,.109,.275,.154,0x154e83)
            pane(x,l,.106,.129,.159,0x386694)
          }
          if(i===0||i===5){
            const left=m-.385,right=m+.385
            pane(left,right,.595,2.011,.168,0x161e26)
            pane(left+.039,right-.039,.634,1.976,.181,0x1b2b40,[.62,.76,1.54,1.61])
            for(let k=0;k<4;k++){
              const a=m-.245+k*.119
              pane(a,a+.114,.965,1.417-.063*(k%2),.189,k%2?0xa64b31:0xf5c680)
              pane(a,a+.114,1.09,1.13,.192,0xffffed)
            }
            for(const h of [1.476,1.562,1.648])pane(m-.219,m+.219,h,h+.044,.188,white)
            pane(m-.16,m+.16,.755,.833,.189,0xf5d737)
          }
          pane(x+.02,l-.02,2.255,2.282,.192,0xfffcd2)
        }
        if(door){
          pane(x+.21,l-.21,.93,1.48,-1.47,0x354968)
          pane(x+.24,l-.25,.98,1.42,-1.459,i===3?0xffcb49:0xce6952)
          for(let j=0;j<9;j++)pane(x+.11+j*.126,x+.16+j*.126,1.18,1.225,.17,white)
          box(x+.136,y+.52,z+side*.189,.031,1.33,.047,steel)
        }
      }else{
        const u=(x-215)/4.59
        bay.quad(p(x,.12,.02),p(l,.12,.02),p(l,2.93,.02),p(x,2.93,.02),0xffffff,
          [.42,.51,1.08,.76],u+w/4.59,1,0,u)
        if(i%8===1){
          pane(x+.38,l-.38,1.07,1.8,.047,0xe2dfd9)
          pane(x+.42,l-.42,1.62,1.76,.051,0x2d4d69)
          for(let k=0;k<6;k++)pane(x+.46,l-.48,1.22+k*.052,1.235+k*.052,.055,0x616668)
        }
      }
      if(retail){
        pane(x,l,0,2.9,.05,0x497587,[.02,.06,.47,.23],glass)
        pane(x+.067,l-.045,1.93,1.97,.055,0xadc3d4,[.37,.42,.81,.63],glass)
      }
      if(i===0&&cafe){
        for(let j=0;j<9;j++){
          const p=(u:number,h:number,r:number):Point=>[x-r*Math.cos(u*Math.PI/18),y+h,z+r*Math.sin(u*Math.PI/18)]
          for(const [h,t,r,c] of [[.01,.851,.159,0x816047],[.851,.93,.196,charcoal],[.93,2.87,.129,0x262525],[2.87,3.02,.244,charcoal]])
            q.quad(p(j,h,r),p(j+1,h,r),p(j+1,t,r),p(j,t,r),c,[.44,.67,1.11,1.23])
        }
      }
      box(x,y,z+side*.079,.058,3.04,.115,charcoal)
      pane(x,x+.016,.05,2.9,.143,steel)
      box(m,y,z+side*.079,w,.108,.103,steel)
      box(m,y+2.87,z+side*.071,w,.165,.22,charcoal)
    }
    box((a+b)/2,y+2.194,z+side*.124,b-a,.033,.034,0x5c605f)
    for(const [start,end] of [[.11,.42],[.42,.97]]){
      const color=0x9f9884,l=.12+start*.9,r=.12+end*.9
      glass.quad(p(a,.002,start),p(b,.002,start),p(b,.002,end),p(a,.002,end),color,[l,l,r,r])
    }
  }
  for(const [x,z,width,depth] of [[238,-1073.91,3.64,2.59],[197.13,-1064.03,5.97,1.12]]){
    box(x,y+.001,z,width,.002,depth,0x35383c)
    for(let i=1;i<width/.57;i++)box(x-width/2+i*.57,y+.003,z,.013,.001,depth,0x525458)
  }
  for(const x of [230.6,238.4,246.2,254,261.8])columns.push([x,-1080.38])
  for(const [x,z] of columns){
    for(let i=0;i<20;i++){
      const p=(j:number,t:number):Point=>[x+.34*Math.cos(j*Math.PI/10),y+t,z+.34*Math.sin(j*Math.PI/10)]
      const tone=(j:number)=>.42+.47*Math.cos(j*Math.PI/10+.7)**2+.75*Math.cos(j*Math.PI/5)**8
      q.quad(p(i,0),p(i+1,0),p(i+1,1.06),p(i,1.06),0x968e82,[tone(i)*.56,tone(i+1)*.56,tone(i+1),tone(i)])
      q.quad(p(i,1.06),p(i+1,1.06),p(i+1,3.05),p(i,3.05),0xdedbd4,[tone(i)*.94,tone(i+1)*.94,tone(i+1),tone(i)])
    }
  }
  for(const z of [-1076.88,-1076.51])box(240,y+.004,z,49,.005,.034,0x4b504f)
  box(240,y+.004,-1076.7,49,.006,.31,0x3b3836)
  box(238,y+.004,-1074.6,.33,.007,3.8,0x3b3836)
  box(219.5,y+.003,-1080.61,.31,.004,7.83,0x3b3836)
  for(const z of [-1081.79,-1078.18]){
    box(219.5,y+.003,z+.48,.67,.006,.42,0xb8b2a7)
    for(let i=0;i<9;i++)for(let j=0;j<5;j++)
      box(219.22+i*.07,y+.009,z+.338+j*.07,.026,.004,.026,steel)
  }
  for(const x of [215,223.7,232.4,241.1,249.8,258.5]){
    const z=x<227?-1079.3:-1076.75,w=x<227?13.38:8.33
    box(x,h-.087,z,.22,.077,w,charcoal)
    q.quad([x-.026,h-.089,z-w/2],[x+.026,h-.089,z-w/2],[x+.026,h-.089,z+w/2],[x-.026,h-.089,z+w/2],white)
  }
  const wall=(d:number,t:number,w:number,r:number,z:number,c:number)=>{
    const at=(u:number,h:number):Point=>[210.4-.775*u+.632*z,y+h,-1082+.632*u+.775*z]
    q.quad(at(d,t),at(d+w,t),at(d+w,t+r),at(d,t+r),c)
  }
  wall(0,.106,21,.037,.021,steel)
  for(let j=0;j<2;j++){
    const d=1.73+j*13.8
    wall(d,.564,.846,1.229,.042,steel)
    wall(d+.028,.59,.79,1.174,.051,0xedece8)
    wall(d+.63,1.04,.028,.16,.064,charcoal)
    wall(d+.094,1.544,.43,.105,.065,0xb3392f)
    wall(d+.956,1.318,.311,.336,.046,0xbc342c)
    wall(d+1.062,1.37,.092,.181,.053,white)
    wall(d+1.031,1.546,.1,.036,.053,white)
  }
  for(let i=0;i<9;i++){
    box(211.13+i*1.869,y,-1085.96,.044,3.05,.094,steel)
    box(264.956,y,-1080.47+i*.926,.094,3.05,.044,steel)
  }
  for(let i=0;i<2;i++){
    const x=i?264.946:218.7,z=i?-1076.77:-1085.94,len=i?8.23:16.49
    for(const t of [.22,2.26]){
      box(x,y+t,z,i?.025:len,.086,i?len:.025,0xe7bd2a)
      for(let j=.1;j<len-.143;j+=.31){
        const p=(u:number,v:number):Point=>[i?x-.017:x+u-len/2,y+t+v,i?z+u-len/2:z+.017]
        q.quad(p(j,0),p(j+.118,0),p(j+.2,.086),p(j+.082,.086),charcoal)
      }
    }
  }
  for(const z of [-1085.86,-1080.8]){
    const x=z<-1081?218.7:230.11
    box(x,h-.16,z,6.01,.087,.19,charcoal)
    box(x,h-.18,z,5.88,.03,.17,white)
  }
  box(201.25,y+.002,-1058.66,.25,.006,8.52,charcoal)
  for(const z of [-1064.15,-1064.23,-1064.31])box(197.64,y+.001,z,5.93,.009,.038,steel)
  box(201.25,y+.001,-1064.78,.25,.006,4.08,charcoal)
  box(198.29,y+.001,-1066.63,5.93,.006,.25,charcoal)
  for(const x of [195.45,199.2])box(x,y+.001,-1065.61,.25,.006,2.08,charcoal)
  for(const [x,z] of [[201.25,-1066.61],[238,-1076.66],[219.5,-1076.7],[213.77,-1076.67]]){
    box(x,y+.009,z,.54,.007,.54,0x767471)
    for(let i=0;i<7;i++)box(x-.21+i*.07,y+.016,z,.022,.005,.435,0xb5b3ad)
  }
  const p=(x:number,z:number):Point=>[x,y+.006,z]
  q.quad(p(201.125,-1066.82),p(201.375,-1066.82),p(213.83,-1076.54),p(213.55,-1076.84),charcoal)
  box(214.65,y+.001,-1076.7,2.04,.006,.31,charcoal)
  for(const [x,z] of columns){
    const l=(a:number,r:number):Point=>[x+r*Math.cos(a),y+.002,z+r*Math.sin(a)]
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8,b=a+Math.PI/8
      glass.quad(l(a,.32),l(b,.32),l(b,.78),l(a,.78),0x726856,[.01,.01,1.77,1.77])
    }
  }
}

export function marketEntrances(q:Batch,{glass}:Finishes,signs:ReturnType<typeof concourseSigns>,dY:number,eY:number){
  const box=q.box.bind(q)
  const jamb=202.149
  box(jamb,eY+2.439,-1047.28,.116,.61,3.978,charcoal)
  signs.face([jamb-.061,-1047.28],[1,0],eY+2.538,3.55,.391,['E','Siltasaarenkatu','Broholmsgatan','↑'])
  for(const [a,b] of [[-1051.9,-1049.24],[-1045.32,-1044.65]]){
    box(jamb,eY,(a+b)/2,.124,3.05,b-a,0x39464d)
    for(let z=a;z<b;z+=.52)box(jamb-.07,eY,z,.057,3.05,.053,charcoal)
    for(const h of [.11,.89,2.42])box(jamb-.07,eY+h,(a+b)/2,.044,.049,b-a,steel)
    box(202.679,eY,b< -1048?b:a,1.11,2.44,.062,charcoal)
  }
  for(const z of [-1049.24,-1045.32])box(202.66,eY+2.406,z,1.1,.068,.123,steel)
  box(202.66,eY+2.447,-1047.28,1.11,.056,3.901,charcoal)
  box(202.59,eY+2.428,-1047.28,.074,.026,3.82,white)
  for(const x of [202.45,202.52,202.59,202.66,202.73,202.8])box(x,eY+.011,-1047.28,.044,.006,2.09,steel)
  signs.face([201.23,-1051.939],[0,-1],eY+2.37,1.23,.312,'lift')
  box(201.23,eY+2.33,-1052,1.29,.40,.093,charcoal)
  box(199.26,eY+.003,-1047.28,7.68,.005,.26,charcoal)
  for(const x of [195.54,201.23])box(x,eY+.003,-1049.58,.26,.0049,4.36,charcoal)
  for(const z of [-1051.2,-1051.28,-1051.36])box(197.09,eY+.007,z,5.71,.003,.038,steel)
  const pole=240.17
  box(pole,dY-.12,-1058.85,.092,4.55,.092,steel)
  box(pole,dY-.14,-1058.85,.166,.39,.166,charcoal)
  box(238,dY+3.018,-1058.878,3.6,.431,.031,0x40525e)
  for(const x of [236.194,237.435,238.565,239.806])
    box(x,dY+3.011,-1058.84,.047,.455,.072,charcoal)
  box(238,dY+3.448,-1058.813,3.85,.136,.11,charcoal)
  for(const h of [1.01,2.46,3.386])box(238,dY+h,-1070.115,3.58,.042,.093,steel)
  box(pole,dY+4.16,-1058.85,.68,1.05,.68,0xd32721)
  for(const [x,z] of [[0,1],[0,-1],[-1,0],[1,0]])
    signs.face([pole-.342*x,-1058.85-.342*z],[x,z],dY+4.51,.676,.68,'metro')
  for(const x of [236.18,239.82]){
    for(let i=0;i<8;i++){
      const a=-1059-i*1.4,b=a-1.4
      box(x,dY+.295,a,.088,3.2,.063,charcoal)
      glass.quad([x,dY+.29,a],[x,dY+.29,b],[x,dY+3.51,b],[x,dY+3.51,a],0x426577,[.16,.22,.93,.87])
      box(x,dY+1.91,(a+b)/2,.072,.054,1.41,charcoal)
    }
    for(const h of [.28,2.43,3.41])box(x,dY+h,-1064.6,.096,.088,11.21,charcoal)
    for(const h of [.86,1.23])box(x,dY+h,-1064.6,.046,.026,11.15,0x939998)
    box(x,dY+.3,-1070.2,.117,3.18,.117,charcoal)
  }
  for(const side of sides){
    const x=238+side*.99
    box(x,dY+3.41,-1064.6,.131,.08,11.1,charcoal)
    q.quad([x-.041,dY+3.328,-1059.35],[x+.041,dY+3.328,-1059.35],[x+.041,dY+3.328,-1069.6],[x-.041,dY+3.328,-1069.6],white)
    for(const h of [1.01,2.36])box(x,dY+h,-1070.115,1.98,.061,.14,charcoal)
  }
  box(238,dY+.02,-1070.115,.071,3.42,.14,charcoal)
  for(const streetD of [true,false]){
    const y=streetD?dY:eY
    const at=(u:number,h:number,s:number):Point=>streetD?[238+u,y+h,-1059+s]:[203.22+s,y+h,-1047.28-u]
    function trim(u:number,h:number,s:number,w:number,r:number,d:number,tint:number){
      box(...at(u,h,s),streetD?w:d,r,streetD?d:w,tint)
    }
    for(const sign of sides){
      const a=sign*1.095,b=sign*1.69
      for(const u of [a,b])trim(u,.02,.094,.084,2.46,.136,charcoal)
      glass.quad(at(a,.07,.092),at(b,.07,.092),at(b,2.39,.092),at(a,2.39,.092),0x526576)
      const edge=sign*1.073
      for(const h of [.026,.94,2.31])trim(edge,h,-.38,.074,.071,.96,charcoal)
      trim(edge,.026,-.84,.074,2.33,.075,charcoal)
      trim(edge-sign*.042,.78,-.684,.057,.59,.056,steel)
      glass.quad(at(edge,.06,.085),at(edge,.06,-.83),at(edge,2.32,-.83),at(edge,2.32,.085),0x486778)
      trim(sign*.556,2.335,-.017,1.12,.115,.15,charcoal)
      trim(sign*.556,2.326,-.07,1.04,.022,.041,white)
      for(let j=1;j<5;j++)trim(edge,1.32,-j*.156,.036,.038,.038,white)
    }
    for(const side of sides){
      trim(side*1.351,.014,.19,.432,.126,.055,steel)
      trim(side*1.351,.977,.169,.458,.049,.041,steel)
      for(let j=0;j<4;j++)trim(side*(1.151+j*.119),1.324,.168,.044,.042,.018,white)
      trim(side*1.209,.77,.186,.101,.233,.056,0x727d7b)
      trim(side*1.209,.87,.219,.069,.069,.016,0xe68c34)
      if(streetD)trim(side*1.779,.004,.094,.084,3.409,.158,charcoal)
    }
    trim(0,0,-.44,2.15,.011,1.15,0x525354)
    for(let i=0;i<26;i++)trim(0,.01,-.98+i*.044,2.08,.005,.009,steel)
  }
  for(let i=0;i<5;i++){
    box(203.36,eY-.04,-1051.75+i*.525,.06,2.514,.067,charcoal)
    box(203.35,eY+.12,-1051.53+i*.525,.06,2.25,.408,0x40525e)
  }
  box(203.44,eY+2.982,-1047.28,.725,.076,4.17,charcoal)
  box(203.69,eY+2.948,-1047.28,.076,.035,3.68,white)
}

export function marketBoards(group:Group,q:Batch,y:number,dY:number,eY:number){
  const labels=['D','E','lift','shops','work','notice','cafe','kiosk','street-D','street-E','to-D','to-E','escape'] as const
  type Label=typeof labels[number]
  const atlas=typeof document==='undefined'?undefined:batchArtwork(1024,144*labels.length,c=>{
    labels.forEach((s,i)=>{
      const t=144*(labels.length-i-1)
      if(s==='escape')signSymbol(c,'escapeUp',0,t,1024,144)
      else if(s==='notice'){
        c.fillStyle='#ffde33';c.fillRect(0,t,1024,144)
        c.fillStyle='#1f2020';c.textAlign='center';c.textBaseline='middle'
        c.save();c.scale(4,1);c.font='bold 30px Arial'
        c.fillText('Ei kulkua metroon',128,t+26,239)
        c.font='23px Arial';c.fillText('Ingen passage',128,t+56);c.fillText('till metron',128,t+82)
        c.font='bold 29px Arial';c.fillText('Metro A / B',128,t+118);c.restore()
      }else if(s==='work'){
        c.fillStyle='#ffde33';c.fillRect(0,t,1024,144)
        c.fillStyle='#1f2020';c.textAlign='center';c.textBaseline='middle'
        c.font='bold 59px Arial'
        c.fillText('Ei kulkua metroon  ·  Metro A / B',512,t+42,963)
        c.font='46px Arial';c.fillText('Ingen passage till metron',512,t+106)
      }else if(s==='kiosk')kioskSign(c,t)
      else if(s==='cafe'){
        c.fillStyle='#181614';c.fillRect(0,t,1024,144)
        c.fillStyle='#cadac7';c.textAlign='center';c.textBaseline='middle'
        c.font='bold 92px Georgia'
        c.fillText('ESPRESSO HOUSE',512,t+79,967)
      }else if(s==='shops'){
        stationName(c,t,72,'Hakaniemi','Hagnäs')
        exitBoard(c,t+72,72,[...hakaniemiTramStops,['tram']],'←',0,512,66)
        exitBoard(c,t+72,72,['E','Siltasaarenkatu','Broholmsgatan'],'→',512,512,66,true)
      }else if(s==='lift'){
        exitBoard(c,t,144,['E','Siltasaarenkatu','Broholmsgatan'],'↑',0,1024,144,true)
      }else if(s==='to-D'||s==='to-E'){
        if(s==='to-D')exitBoard(c,t,144,[...hakaniemiTramStops,['tram']],'→')
        else exitBoard(c,t,144,['E','Siltasaarenkatu','Broholmsgatan'],'←',0,1024,144,true)
      }else if(s==='D'||s==='E'){
        stationName(c,t,72,'Hakaniemi','Hagnäs')
        if(s==='D')exitBoard(c,t+72,72,[...hakaniemiTramStops,['tram']],'↑')
        else exitBoard(c,t+72,72,['E','Siltasaarenkatu','Broholmsgatan'],'↑',0,1024,72,true)
      }else{
        c.textBaseline='alphabetic'
        hallStrip(c,t,144,'Hakaniemi','Hagnäs',s.slice(-1))
        signSymbol(c,s==='street-D'?'↓':'access',802,t+72,71)
      }
    })
  })
  const b=new Batch(p=>p,atlas)
  const face=(s:Label,x:number,base:number,z:number,w:number,h:number,dx:number,dz:number)=>{
    const at=(d:number,t:number):Point=>[x+dx*d,base+t,z+dz*d]
    const offset=(labels.indexOf(s)+.008)/labels.length
    q.quad(at(-w*.51,-.024),at(w*.51,-.024),at(w*.51,h+.024),at(-w*.51,h+.024),charcoal)
    const p=(u:number,v:number):Point=>[x+dx*u*w+dz*-.008,base+v,z+dz*u*w+dx*.008]
    b.quad(p(-.5,0),p(.5,0),p(.5,h),p(-.5,h),white,undefined,1,.984/labels.length,offset)
  }
  face('street-D',238,dY+2.475,-1058.865,3.57,.51,1,0)
  face('street-E',203.378,eY+2.507,-1047.28,3.78,.464,0,-1)
  face('notice',236.61,dY+1.03,-1058.804,.61,.41,1,0)
  face('notice',203.405,eY+1.04,-1049.95,1.12,.52,0,-1)
  face('D',238,y+2.41,-1072.72,3.62,.579,-1,0)
  face('E',197.12,y+2.403,-1063.63,5.96,.572,-1,0)
  face('to-E',238,y+2.436,-1072.708,3.54,.522,1,0)
  face('to-D',197.12,y+2.44,-1063.62,3.37,.497,1,0)
  face('lift',201.23,y+2.31,-1054.454,1.49,.304,-1,0)
  q.box(219.5,y+2.346,-1079.97,7.47,.621,.156,charcoal)
  for(const x of [216.19,222.81])q.box(x,y+2.946,-1079.97,.043,.104,.043,steel)
  face('shops',219.5,y+2.371,-1080.052,7.36,.573,-1,0)
  face('work',219.5,y+2.385,-1079.889,3.82,.548,1,0)
  face('kiosk',219.5,y+2.237,-1072.899,2.09,.47,-1,0)
  face('cafe',231,y+.294,-1080.687,3.22,.393,1,0)
  for(const [x,z,dx,dz] of [[209.49,-1073.42,.63,.777],[229.87,-1076.7,0,1]]){
    q.box(x,y+2.945,z,.04,.109,.04,charcoal)
    face('escape',x,y+2.71,z,.416,.228,dx,dz)
    face('escape',x,y+2.71,z,.416,.228,-dx,-dz)
  }
  face('work',218.7,y+1.37,-1085.9,3.43,.67,1,0)
  face('work',264.92,y+1.37,-1076.77,3.43,.67,0,1)
  const dispose=b.finish(group)
  return ()=>{dispose();atlas?.dispose()}
}
