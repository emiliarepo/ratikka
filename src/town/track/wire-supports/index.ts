import {Batch,paint,xyz,type Point} from '../../../render/mesh.js'
import {localSurface,type Tile} from '../../ground/spatial.js'
import {finite,list,numbers} from '../../../core/rc.js'

type Line=[x:number,z:number,bx:number,bz:number]
type Detail=['fence',...Line,number[]]
  | ['front',...Line,number,number]
  | ['bays',...Line,y?:number]
  | ['drain'|'east'|'arcade'|'wash'|'portal'|'canopy'|'dock',...Line,number]

function detail(value:unknown):value is Detail {
  if(!list(value)||value.length<5||!numbers(value.slice(1,5)))return false
  const [kind,,,,,y,count]=value
  if(kind==='fence')return numbers(y)
  if(kind==='bays')return y===undefined||finite(y)
  if(kind==='front')return finite(y)&&finite(count)
  return finite(y)&&(kind==='drain'||kind==='east'||kind==='arcade'||kind==='wash'
    ||kind==='portal'||kind==='canopy'||kind==='dock')
}


const iron=0x293941, aluminium=0x959c9b, glass=0x385568, light=0xe6e1d0,
  clay=0x9a5944, ochre=0xe0a14d, green=0x00887e, blue=0x115e84

// One shared vertex-colour batch per occupied near tile. Ground openings
// and soffits already exist in the compiled shells at every detail level.
function street(m:Batch,tile:Tile,level:number,[kind,x,z,bx,bz,y,count]:Detail){
  const len=Math.hypot(bx-x,bz-z),tx=(bx-x)/len,tz=(bz-z)/len
  const p={x,y:typeof y==='number'?y:0,z,tx,tz}
  const at=(s:number,d:number,h:number)=>xyz(p,d,h,s)
  const box=(s:number,d:number,h:number,w:number,t:number,a:number,c:number)=>m.axis(p,d,h,s,t,a,w,c)
  const panel=(s:number,d:number,h:number,w:number,a:number,c:number)=>m.quad(at(s-w/2,d,h-a/2),at(s+w/2,d,h-a/2),
    at(s+w/2,d,h+a/2),at(s-w/2,d,h+a/2),c)
  const near=level===0
  if(kind==='fence'){
    const n=y.length-1
    for(let i=0;i<n;i++){
      const a=i*len/n,b=(i+1)*len/n
      const strip=(lo:number,hi:number,c:number)=>m.quad(at(a,0,y[i]+lo),at(b,0,y[i+1]+lo),
        at(b,0,y[i+1]+hi),at(a,0,y[i]+hi),c)
      strip(.13,1.82,i%3===0?0x687d81:0x738a8d)
      strip(1.82,1.88,light)
      strip(.06,.19,iron)
      box(a,0,y[i]+.92,.066,.094,2,iron)
      if(!near)continue
      for(let j=1;j<5;j++){
        const f=j/5
        const s=a+(b-a)*f,h=y[i]*(1-f)+y[i+1]*f+.98
        panel(s,.014,h,.052,1.65,0x596f72)
        panel(s,-.014,h,.052,1.65,0x596f72)
      }
      box(a,0,y[i]+.07,.23,.55,.18,0x93918a)
      if(i%6===1){
        panel(a+.48,.02,y[i]+1.27,.53,.45,light)
        panel(a+.48,.03,y[i]+1.38,.49,.18,ochre)
        panel(a+.48,.03,y[i]+1.18,.38,.048,iron)
      }
    }
  }
  if(kind==='drain'&&near){
    box(.5,0,.026,.87,.43,.043,iron)
    for(let i=0;i<9;i++)box(.13+.09*i,0,.055,.038,.39,.022,aluminium)
  }
  if(kind==='east'){
    // Deep reveals facing Hermannin rantatie.
    for(let i=0;i<7;i++){
      const s=(i+.5)*len/7
      for(let j=0;j<6;j++){
        const bottom=.83+j*4.6,h=j===5?7.63:3.85
        panel(s,-.134,bottom+h/2,3.8,h,iron)
        panel(s,-.151,bottom+h/2,3.31,h-.38,[0x65818b,0x59707c,0x82919a][(j+2*i)%3])
        if(near){
          box(s,-.21,bottom+.04,3.8,.26,.12,aluminium)
          panel(s,-.18,bottom+h*.7,3.42,.09,iron)
          panel(s,-.18,bottom+h/2,.095,h-.38,iron)
        }
      }
      if(i){
        panel(s,-.16,-2.61,3.85,5.25,iron)
        panel(s,-.19,-2.56,3.54,4.92,0x49616c)
        panel(s,-.2,-1.62,3.6,.12,aluminium)
        panel(s,-.2,-2.56,.14,4.92,iron)
      }
    }
    box(.61,-.17,-3.12,.84,.19,.82,iron)
    // Tukkutorinkuja 3
    for(const h of [-2.88,-3.12,-3.36])panel(.61,-.276,h,.29,.059,light)
    panel(.48,-.278,-3.12,.06,.5,light)
  }
  if(kind==='arcade'){
    // Tukkutorinkuja. Glazing recessed under the brick arcade, narrow
    // ventilator bays, transoms, broad door leaves and the timber soffit.
    box(29,-1.92,-.075,58,3.8,.12,0x946749)
    box(29,.055,.02,58,.21,.23,iron)
    for(let i=0;i<38;i++){
      const s=(i+.5)*len/38
      panel(s,-3.88,-2.61,1.54,5.1,iron)
      panel(s,-3.85,-2.8,1.43,4.36,[glass,0x49606a,0x4c676f][i%3])
      panel(s,-3.84,-1.88,1.44,.078,aluminium)
      if(near){
        box(s,-1.98,-.145,.048,3.72,.1,0x72523c)
        if(i%4===0)box(s,-2,-.18,.15,1.32,.08,0xffedb5)
      }
    }
    for(const s of [56.4,57.7]){
      box(s,-3.7,-3.44,1.3,.16,3.3,iron)
      panel(s,-3.6,-3.37,1.18,2.96,glass)
      box(s+(s<57?.5:-.5),-3.48,-4.05,.05,.11,.82,light)
    }
    // Shallow arch over the first clear span.
    for(let j=0;j<20;j++){
      const a=3+j*.63,b=a+.63
      const h=(u:number)=>-4.9+4.21*Math.sqrt(Math.max(0,1-((u-9.3)/6.3)**2))
      m.quad(at(a,.055,.2),at(b,.055,.2),at(b,.055,h(b)),at(a,.055,h(a)),0xb8a894)
      m.quad(at(a,.055,h(a)),at(b,.055,h(b)),at(b,-1.12,h(b)),at(a,-1.12,h(a)),0x887462)
      m.beam(at(a,.07,h(a)),at(b,.07,h(b)),.13,.14,0xdec7ab)
    }
    // Wide square openings give way to pairs of vertical lights.
    for(let i=0;i<19;i++){
      const centre=(i+.5)*4.27
      for(let j=0;j<6;j++){
        const bottom=.83+j*4.6,h=j===5?7.63:3.85
        const pair=j>=2&&i>=4&&i<14&&i!==8
        const width=pair?1.38:3.58
        for(const offset of pair?[-1.02,1.02]:[0]){
          const s=centre+offset
          panel(s,.117,bottom+h/2,width,h,iron)
          panel(s,.147,bottom+h/2,width-.24,h-.27,
            [0x526d7a,0x74858b,0x536e76,0x758993][(3*i+j)%4])
          if(near){
            panel(s,.175,bottom+h*.73,width-.2,.096,iron)
            panel(s,.18,bottom+.12,width,.11,aluminium)
          }
        }
      }
    }
  }
  if(kind==='wash'||kind==='portal'){
    const wash=kind==='wash',w=wash?4.18:4.48,h=wash?3.5:4.22
    for(const s of [0,len]){
      for(const side of [-1,1]){
        box(s,side*(w/2+.1),-h/2,.67,.26,h,iron)
        box(s,side*(w/2+.1),-h+.6,.75,.32,1.38,ochre)
      }
      box(s,0,.24,.8,w+.78,.5,wash?blue:iron)
      box(s,0,.55,.87,w+.85,.15,wash?green:light)
      if(near)for(let i=-1;i<=1;i++)box(s,i*.84,.23,.84,.42,.08,light)
    }
    if(wash){
      for(const side of [-1,1]){
        box(len/2,side*2.03,-1.7,len,.11,3.39,0x697b7e)
        box(len/2,side*1.94,-.32,len,.09,.13,light)
      }
      box(2.75,-10.05,.26,.29,8,.78,green)
      for(let i=0;i<4;i++){
        const d=-7.19-i*1.89
        box(2.78,d,-1.73,.3,1.85,2.7,iron)
        box(2.6,d,-1.68,.08,1.69,2.44,glass)
        box(2.52,d,-.94,.09,1.76,.08,aluminium)
      }
      box(2.43,-10.05,-.21,1.21,8.35,.17,iron)
      for(const d of [-13,-11.1,-9.2,-7.3])box(2.53,d,.25,.19,1.16,.11,light)
    }else{
      for(const side of [-1,1]){
        box(len/2,side*2.17,-2,len,.11,4.18,0x877b72)
        box(len/2,side*2.09,-3.46,len,.11,.44,iron)
        box(len/2,side*2.09,-3.2,len,.11,.085,ochre)
      }
      for(let i=2;i<len;i+=4)box(i,0,-.08,.32,1.5,.12,0xffe6bc)
    }
  }
  if(kind==='canopy'){
    box(len/2,0,4.87,len,10.6,.52,light)
    box(len/2,0,5.18,len+.1,10.7,.3,blue)
    box(len/2,0,5.4,len+.12,10.72,.15,green)
    for(const s of [3.2,len-3.2]){
      box(s,0,2.31,.45,.52,4.75,aluminium)
      box(s,0,.05,1.3,6,.22,0xa8a397)
      for(const d of [-1.6,1.6]){
        box(s,d,1,.77,.91,1.8,light)
        box(s,d,1.34,.82,.95,.6,iron)
        box(s,d,1.87,.86,1,.23,green)
      }
    }
  }
  if(kind==='dock'){
    const n=Math.floor(len/5.5)
    box(len/2,-1.02,4.91,len,2.45,.29,iron)
    box(len/2,-2.26,4.94,len,.13,.28,0xb85f40)
    for(let i=0;i<n;i++){
      const s=(i+.5)*len/n
      box(s,-.17,2,4.15,.42,4.32,iron)
      panel(s,-.4,2.19,3.61,3.52,0xa4a4a0)
      panel(s,-.42,2.67,3.39,.48,glass)
      panel(s,-.43,4.22,.75,.49,0x244d62)
      if(near)for(let k=0;k<=i;k++)panel(s+(k-i*.5)*.084,-.44,4.22,.046,.23,light)
      if(near)for(let j=1;j<=7;j++)panel(s,-.43,.44+j*.43,3.6,.032,0x777d7c)
      for(const d of [-1.92,1.92])box(s+d,-.71,.56,.14,.17,1.35,ochre)
    }
  }
  if(kind==='front'){
    // Modular screened entrances and a continuous projecting lintel on
    // the residential street wall. Keep the existing apartments above.
    box(len/2,.23,3.69,len,.62,.22,iron)
    box(len/2,.06,.17,len,.22,.59,0x686661)
    const n=Math.round(len/2.1)
    for(let j=0;j<n;j++){
      const s=(j+.5)*len/n
      panel(s,.079,1.94,len/n+.01,3.22,iron)
      panel(s,.09,1.95,len/n-.12,3.07,j%5===1?0x626963:glass)
      panel(s,.11,2.78,len/n,.07,aluminium)
    }
    for(let j=0;j<count;j++){
      const s=(j+.5)*len/count
      box(s,.76,3.27,4.55,1.67,.17,0x584438)
      box(s,.21,1.42,2.4,.28,2.88,iron)
      for(const d of [-.57,.57]){
        panel(s+d,.37,1.47,1.03,2.4,0x647b80)
        if(near)box(s+d*.31,.42,1.14,.043,.1,.76,light)
      }
      for(const d of [-1.73,1.73]){
        box(s+d,.22,1.48,.9,.42,3.4,clay)
        if(near)for(let i=-2;i<=2;i++)box(s+d+i*.17,.46,1.58,.086,.16,3.18,0xbe8a5c)
      }
    }
  }
  if(kind==='bays'&&near){
    const n=Math.floor(len/2.52)
    for(let j=0;j<=n;j++){
      const s=len*j/n
      for(let k=0;k<5;k++){
        const point=(d:number):Point=>{
          const [a,,b]=at(s,d,0)
          return [a,localSurface(tile,a,b).y+.029,b]
        }
        m.beam(point(k),point(k+1),.093,.017,light)
      }
    }
  }
}

export function createVerkko(){
  const mat=paint()
  return {
    makeTile(tile:Tile,level:number){
      if(level===2||!list(tile.verkko))return null
      const m=new Batch()
      for(const row of tile.verkko)if(detail(row))street(m,tile,level,row)
      return m.mesh(mat,'Hermannin rantatie',false)
    },
    update(){},
    dispose(){mat.dispose()}
  }
}
