import {Batch,type Point} from '../../parts/platforms/frame.js'

const stone=0xb99f91,steel=0x9ca6a8,bronze=0x433e38
export function cornerSurfaces(c:CanvasRenderingContext2D){
  c.fillStyle='#beaa9f'
  c.fillRect(0,0,768,384)
  let seed=5
  const next=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  for(const shade of ['#65463e73','#fff2da9c','#372e2847','#8977684f']){
    c.fillStyle=shade
    for(let i=0;i<8700;i++)c.fillRect(next()*768,next()*383,1+next()*3,1+next()*3)
  }
  const glass=c.createLinearGradient(0,384,768,576)
  glass.addColorStop(0,'#67716e')
  glass.addColorStop(.52,'#d7e2db')
  glass.addColorStop(1,'#655f56')
  c.fillStyle=glass
  c.fillRect(0,384,768,192)
  c.fillStyle='#60686f7a'
  for(let x=14;x<768;x+=114)c.fillRect(x,406,88,83)
  c.fillStyle='#534d448c'
  c.fillRect(0,507,768,51)
  c.fillStyle='#d7242d'
  c.fillRect(0,384,768,44)
  c.fillRect(0,556,768,20)
  c.textAlign='center'
  c.save()
  c.scale(4,1)
  c.font='900 26px Arial'
  c.fillText('TOKMANNI',96,511,167)
  c.restore()
  c.font='900 143px Arial'
  for(const [x,y,colour] of [[389,739,'#402925'],[383,731,'#fcedd8'],[384,734,'#df1529']] as const){
    c.fillStyle=colour
    c.fillText('TOKMANNI',x,y,734)
  }
}

/** `art` and `sign` carry their own light, `q` and `surfaces` stand in that of the street. */
export function vilhonkatuCorner(art:Batch,sign:Batch,q:Batch,surfaces:Batch,fine:boolean){
  for(const east of [false,true]){
    const p=(u:number,y:number,d:number):Point=>east?[74.24-.03945*u+d,y,-255.54-u]:[74.24+u,y,-255.54-.05547*u+d]
    const panel=(a:number,b:number,y:number,h:number,d:number,c:number,top=1,bottom=.71)=>
      q.quad(p(a,y,d),p(b,y,d),p(b,y+h,d),p(a,y+h,d),c,[bottom,bottom,top,top])
    const course=(a:number,b:number,y:number,h:number,d:number,c:number,back=.009)=>{
      panel(a,b,y,h,d,c)
      for(const u of [a,b])q.quad(p(u,y,back),p(u,y,d),p(u,y+h,d),p(u,y+h,back),c,[.38,.49,.79,.64])
      for(const z of [y,y+h])q.quad(p(a,z,d),p(b,z,d),p(b,z,back),p(a,z,back),c,z===y?[.46,.46,.24,.24]:undefined)
    }
    const [left,right,lo,hi]=east?[0,11.38,3.765,6.135]:[-11.97,0,-4.25,-1.91]
    const [bayA,bayB]=east?[0,6.69]:[-6.84,0]
    const centre=east?4.95:-3.08
    const base=east?6.13:6.035
    const masonry=(a:number,b:number,y:number,h:number,d:number)=>{
      panel(a,b,y,h,d-.023,0x52403c)
      const n=fine?Math.ceil((b-a)/1.52):1
      for(let j=0;j<n;j++){
        const l=a+j*(b-a)/n+.008,r=a+(j+1)*(b-a)/n-.008
        if(r<=l)continue
        const light=.84+.1*Math.sin(y*18+j)
        surfaces.quad(p(l,y+.018,d),p(r,y+.018,d),p(r,y+h-.014,d),p(l,y+h-.014,d),
          0xffffff,[light-.085,light-.085,light,light],1,.499,.5)
        q.quad(p(l,y+h-.014,d),p(r,y+h-.014,d),p(r,y+h-.006,d-.023),p(l,y+h-.006,d-.023),0xd9c4b8)
      }
    }
    for(const [a,b] of [[left,lo],[hi,right]]){
      if(b-a<.08)continue
      course(a,b,5.86,.57,.102,0x504845)
      for(let i=0;i<5;i++)masonry(a,b,6.43+i*.542,.542,.086)
    }
    const win=east?8.21:-8.32
    course(win-1.026,win+1.026,6.62,2.52,.157,bronze)
    panel(win-.934,win+.934,6.71,2.34,.165,0x33403e)
    surfaces.quad(p(win-.89,6.83,.17),p(win+.89,6.83,.17),p(win+.89,8.85,.17),p(win-.89,8.85,.17),
      0xffffff,[.46,.46,1.08,1.08],1,.249,.25)
    course(win-1.12,win+1.12,6.64,.083,.32,0xc0ad9d)
    course(left,right,9.138,.19,.145,0xd7bba3)
    masonry(left,right,9.321,.454,.077)
    course(bayA,bayB,9.322,.32,.298,0x896e5e)
    course(bayA,bayB,9.59,.195,.393,0xc7ab96)
    masonry(left,right,9.77,.76,.178)
    course(left,right,10.513,.109,.266,0xdfc9b3)
    const plaster=0xefe1c9
    course(left,right,10.622,4.174,.134,plaster)
    course(left,right,14.79,.075,.22,0xffefd6)
    const window=(x:number,w:number)=>{
      course(x-w/2-.078,x+w/2+.078,10.679,2.357,.168,0xa29682)
      course(x-w/2,x+w/2,10.718,2.331,.195,0x392c2b)
      for(const k of [-1,1]){
        const v=x+k*w*.24
        panel(v-w*.211,v+w*.211,10.791,1.58,.202,0x56697a,.9,.42)
        panel(v-w*.211,v+w*.211,12.436,.52,.201,0x607a8d,1.13,.53)
        if(fine){
          for(let j=-1;j<2;j++)panel(v+.112*j,v+.112*j+.015,12.436,.53,.205,0x252326)
          panel(v-w*.21,v+w*.21,12.705,.025,.206,0x292124)
          panel(v-w*.211,v-w*.18,10.791,1.58,.211,0xc3b29a)
        }
      }
      course(x-w/2-.064,x+w/2+.064,10.679,.052,.273,0xe4dec6)
    }
    for(const k of [1,-1])window((east?1:-1)*1.51+k*.542,.99)
    const niche=(east?1:-1)*4.84
    course(niche-.319,niche+.319,10.652,2.31,.153,0x8e7b5d)
    panel(niche-.28,niche+.278,10.69,2.21,.159,0x977d5b,.29,1.21)
    for(const [w,y,h,d] of [[2.93,13.43,.17,.22],[3.18,13.60,.135,.32],[3.27,13.735,.10,.39],
      [2.78,13.835,.13,.255],[2.25,14.13,.117,.17],[2.43,14.247,.086,.28]])
      course(niche-w/2,niche+w/2,y,h,d,plaster)
    for(const k of [-1,1])window((east?1:-1)*8.57+k*.68,1.19)
    if(fine){
      const u=east?10.61:-10.69
      for(const y of [11.77,14.55])course(u-.04,u+.04,y,.058,1.175,steel)
      for(const s of [-1,1]){
        const a=u+s*.032
        q.quad(p(a,11.86,.37),p(a,11.86,1.14),p(a,14.55,1.14),p(a,14.55,.37),0xc12929)
      }
    }
    const shop=(bayA+bayB)/2
    sign.quad(p(shop-1.67,9.73,.42),p(shop+1.67,9.73,.42),p(shop+1.67,10.51,.42),p(shop-1.67,10.51,.42),
      0xffffff,undefined,1,.249)
    if(fine){
      const u=east?6.6:-6.73
      for(const [w,d,c] of [[.135,.24,0x62584f],[.086,.266,0x8c8275],[.023,.285,0xd8c8b7]])
        course(u-w/2,u+w/2,5.99,4.87,d,c,.188)
      for(const y of [6.22,7.44,8.86,10.62])course(u-.093,u+.093,y,.045,.30,steel)
    }
    const edge=east?bayB-.19:bayA+.16
    for(const [d,h,c] of [[.78,.11,0x393533],[.84,.041,steel],[.857,.019,bronze]]){
      course(Math.min(0,edge),Math.max(0,edge),9.14+(d-.78)*1.78,h,d,c,-.03)
    }
    for(let u=Math.min(0,edge)+.68;u<Math.max(0,edge);u+=1.38){
      art.quad(p(u-.156,9.136,.5),p(u+.156,9.136,.5),p(u+.156,9.136,.31),p(u-.156,9.136,.31),0xfff0cf)
    }
    const jambs=(a:number,b:number)=>{
      course(a,b,base-.034,2.52,.118,bronze)
      panel(a+.044,b-.044,base+.14,2.28,.133,0x40535a,.97,.36)
      panel(a+.066,b-.057,base+1.97,.34,.142,0x8e9da0,.89,.53)
      panel(a+.067,b-.062,base+.68,.83,.143,0x7d8481,.47,.74)
      course(a,b,base+2.35,.055,.15,steel,.108)
      course(a,b,base+.078,.113,.154,steel,.108)
      course(a,b,base+.898,.027,.154,steel,.108)
    }
    jambs(lo-.58,lo)
    jambs(hi,hi+.58)
    const offset=east?.16:.18
    course(centre-1.81,centre+1.81,base+2.42,.58,offset,0x242829,-.07)
    for(const u of [lo,hi]){
      const d=u===lo?-1:1
      const rim=(a:number,b:number,y:number,h:number,s:number,c:number)=>
        course(u+(d<0?-b:a),u+(d<0?-a:b),y,h,s,c,-.19)
      rim(0,.097,base-.12,2.6,.109,bronze)
      rim(.01,.052,base,2.48,.126,steel)
      rim(.008,.113,base+.14,.25,.132,0x626260)
      rim(0,.112,base+2.21,.07,.131,0xd1c9ba)
    }
  }
  q.box(74.258,5.86,-255.529,.177,.57,.173,0x514741)
  for(let i=0;i<5;i++)q.box(74.248,6.446+i*.542,-255.53,.174,.512,.175,0xbca597)
  q.box(74.63,9.14,-255.14,.907,.14,.903,0x534841)
  q.box(74.262,10.622,-255.504,.237,4.186,.235,0xdfd2ba)
  q.box(74.32,9.3,-255.46,.45,.48,.44,stone)
  q.box(74.297,9.77,-255.483,.256,.75,.25,0xad9282)
}
