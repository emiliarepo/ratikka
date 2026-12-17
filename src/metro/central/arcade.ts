import type {Batch,Point} from '../stations/frame.js'

type Walk={label:string;sample:(s:number,d?:number)=>{y:number};flights:{s:number;run:number}[]}

// The square-side flight is a void in a level floor, not a tunnel with
// a roof following the slope. Keep sill, transom and bronze window frames
// level to the pavement; block in distant shop lighting behind the glass.
function pavilion(layout:Walk,b:Batch,tiles:Batch,start:number,end:number,belt:boolean){
  const first=layout.flights[0],back=first.s+5.88
  const sill=(s:number)=>layout.sample(0).y-layout.sample(s).y
  const stone=0x9d8b7c,bronze=0x847361,black=0x282625
  const box=b.box.bind(b)
  const half=2.44
  const p=(s:number,y:number,d:number):Point=>[s,y+sill(s),d]
  const steps=Math.ceil((end-start)/.34)
  for(let i=0;i<steps;i++){
    const a=start+i*(end-start)/steps,c=start+(i+1)*(end-start)/steps
    if(!belt)tiles.quad([a,0,-half],[c,0,-half],[c,0,half],[a,0,half],0xc7c5c0,undefined,.31,3)
    else b.quad([a,-.27,-half],[a,-.27,half],[c,-.27,half],[c,-.27,-half],black)
    for(const k of [-1,1]){
      const d=k*half
      if(a<back){
        const r=Math.min(c,back)
        b.quad([a,-.27,d],[r,-.27,d],p(r,.33,d),p(a,.33,d),stone,[.3,.24,1.2,1.4])
        b.quad(p(a,.31,d),p(r,.31,d),p(r,3.04,d),p(a,3.04,d),k<0?0x403936:0x544d46,[.44,.38,.77,.88])
        b.quad(p(a,.29,d),p(r,.29,d),p(r,.34,d),p(a,.34,d),bronze)
        b.quad(p(a,1.27,d*.987),p(r,1.27,d*.987),p(r,1.37,d*.987),p(a,1.37,d*.987),bronze)
        b.quad(p(a,2.52,d*.99),p(r,2.52,d*.99),p(r,2.57,d*.99),p(a,2.57,d*.99),0x6a6865)
        if(i%4===0)box(a,sill(a),d*.986,.081,3.02,.087,bronze)
        if(i%5===1)b.quad(p(a,2.67,d*.99),p(r,2.67,d*.99),p(r,2.71,d*.99),p(a,2.71,d*.99),0xfff0cc)
        if(k===1)b.quad(p(a,3.03,-half),p(r,3.03,-half),p(r,3.03,half),p(a,3.03,half),0xb2aa9e,[.8,.82,1,.96])
      }
      if(c>back){
        const l=Math.max(a,back)
        b.quad([l,-.27,d],[c,-.27,d],[c,3.25,d],[l,3.25,d],stone,[.39,.38,1.07,1.1])
        if(k===1)b.quad([l,3.2,-half],[l,3.2,half],[c,3.2,half],[c,3.2,-half],0x8c8275)
        if(i%5===1)box(l,2.99,d*.52,.31,.06,.65,0xfffaeb)
      }
      if(belt){
        const edge=k*1.79
        b.quad([a,.096,edge],[c,.096,edge],[c,.168,edge],[a,.168,edge],0x29ffe5)
        b.quad([a,-.25,edge],[c,-.25,edge],[c,.1,edge],[a,.1,edge],black)
      }
    }
  }
  for(let x=start+.66;x<Math.min(end,back)-.25;x+=1.75)for(const d of [-1.57,0,1.57]){
    b.quad(p(x-.30,2.997,d-.46),p(x+.3,2.997,d-.46),p(x+.3,2.997,d+.46),p(x-.30,2.997,d+.46),black)
    b.quad(p(x-.275,2.992,d-.44),p(x+.275,2.992,d-.44),p(x+.275,2.992,d+.44),p(x-.275,2.992,d+.44),0xfffdfb)
  }
  if(belt){
    const y=sill(back)
    box(back,2.64,0,.13,y-2.37,2*half,stone)
    box(back,y+.28,0,.12,2.76,2*half,black)
    for(let i=-2;i<=2;i++){
      const d=i*.95
      b.quad([back-.073,y+.36,d-.44],[back-.073,y+.36,d+.44],
        [back-.073,y+2.94,d+.44],[back-.073,y+2.94,d-.44],0x72828c,[.17,.54,1.13,.77])
      box(back-.097,y+.3,d-.463,.077,2.74,.075,bronze)
      for(let j=0;j<3;j++){
        box(back-.099,y+1.24+j*.46,d,.05,.31,.82,0x423e38)
        box(back-.129,y+1.46+j*.46,d,.021,.065,.66,0xe2cb9b)
      }
      for(let j=0;j<7;j++)box(back-.135,y+.65,d+(j-3)*.125,.023,.34+.06*((i+j+3)%3),.084,
        [0xe8c095,0x783c21,0x677e8b][(j+4-i)%3])
    }
    box(back-.224,y+1.23,0,.11,.08,4.85,bronze)
    box(back-.338,y+1.08,0,.036,.061,4.85,0xb6b8bd)
    for(const k of [-1,1]){
      const d=half*k
      box(first.s+2.21,.06,d,.58,4.12,.28,stone)
      box(back-.33,y,k*1.31,.048,1.11,.048,0xccc6c0)
      box(end-.14,-.25,d*.89,.33,3.45,.64,stone)
    }
  }else{
    // The street preview and the walk use the same room. Park the bronze
    // leaves beside the opening: a solid backplate here masked the whole
    // pavilion from the square and closed the return view to the city.
    box(.045,2.52,0,.08,.51,half*2,0x302a24)
    box(.115,2.49,0,.068,.07,half*2,bronze)
    for(const k of [-1,1]){
      const d=k*2.087
      box(.068,.01,d,.08,2.51,.7,0x302a24)
      box(.12,.18,d,.06,2.23,.59,0x7d8f96)
      box(.16,.02,k*1.77,.08,2.46,.064,bronze)
      box(.16,1.12,d,.08,.062,.64,bronze)
    }
  }
}

// Asema-aukio enters a short glazed escalator room. The southern approach
// traverses an arcade BEFORE the first drop into the underground concourse.
export function asematunneli(layout:Walk,b:Batch,tiles:Batch,start:number,end:number,belt:boolean){
  const first=layout.flights[0]
  const atStreet=end<=first.s+first.run+.01
  if(layout.label==='A'&&atStreet)return pavilion(layout,b,tiles,start,end,belt)
  const shops=atStreet&&!belt&&end-start>40
  // The packed south entrance begins by Kaivopiha, not at the top
  // of the underground bank. Indicate the court before the lower soffit.
  const court=(s:number)=>shops&&s-start<19
  const n=Math.ceil((end-start)/(shops?1.32:.41))
  const width=(s:number)=>1.94+(shops?Math.min(3.24,.76*(s-start),.76*(end-s)):0)
  const roof=(s:number)=>shops?(court(s)?6.49:3.71):3.2
  const box=b.box.bind(b)
  const dark=0x2d3031,steel=0xa79983,warm=0xfffadc
  for(let i=0;i<n;i++){
    const a=start+i*(end-start)/n,c=start+(i+1)*(end-start)/n,m=(a+c)/2
    const l=width(a),r=width(c),h=roof(a),g=roof(c)
    if(!belt)tiles.quad([a,0,-l],[a,0,l],[c,0,r],[c,0,-r],shops?0x766f64:0xc2bdb2,
      [.76,.74,.91,.9],(l+r)/3,(c-a)/3,a/3)
    else b.quad([a,-.25,-l],[a,-.25,l],[c,-.25,r],[c,-.25,-r],dark)
    b.quad([a,h,-l],[a,h,l],[c,g,r],[c,g,-r],court(m)?0xb1cddb:0xa8a197,[.75,1,1.08,.82])
    if(shops){
      if(!court(a)){
        box(a,3.54,0,.32,.17,l*2,0x806e5b)
        for(const k of [-1,1])box(m,3.58,k*1.84,.93,.055,.16,warm)
      }
    }else if(i%4===1){
      for(const k of [-1,1]){
        const v=roof(m)-.066,d=k*.95
        b.quad([m-.22,v,d-.34],[m+.22,v,d-.34],[m+.22,v,d+.34],[m-.22,v,d+.34],0xfffcf4,[1.35,1.35,1.35,1.35])
      }
    }
    for(const k of [-1,1]){
      const strip=(lo:number,hi:number,c1:number,shades:number[])=>{
        const top=hi===0?h:hi
        b.quad([a,lo,l*k],[c,lo,r*k],[c,hi===0?g:top,r*k],[a,top,l*k],c1,shades)
      }
      const tint=shops?(court(m)?0xb59e80:[0xb3a47e,0x758993,0xb99772][Math.floor(i/5)%3]):0x95836e
      strip(-.25,.25,dark,[.41,.4,.7,.66])
      strip(.25,2.52,tint,[.27,.49,.95,.78])
      strip(2.52,2.94,dark,[.48,.5,.72,.69])
      strip(2.94,0,shops?0x948f81:steel,[.68,.7,.93,.95])
      if(court(c)){
        const panel=(start:number,finish:number,y:number,d:number):Point=>[start,y,k*(finish-d)]
        b.quad(panel(a,l,3.2,.038),panel(c,r,3.2,.038),panel(c,r,6.14,.038),panel(a,l,6.14,.038),0x6a828e,[.45,.32,1.13,1.16])
        box(a,2.98,k*l,.103,3.34,.113,dark)
      }else if(shops&&!court(a)){
        if(l>5&&r>5){
          box(m,2.58,k*(l-.071),1.18,.065,.08,warm)
          for(let j=0;j<3;j++)box(m,.54+j*.48,k*(l-.048),1.13,.061,.084,steel)
        }
      }
      if(shops||i%3===0)box(a,.23,k*(l-.02),.073,h-.24,.08,shops?dark:steel)
      if(belt){
        const p=(s:number,z:number,y:number):Point=>[s,y,k*(z-.085)]
        b.quad(p(a,l,1.23),p(c,r,1.23),p(c,r,1.3),p(a,l,1.3),steel)
        b.quad(p(a,l,.16),p(c,r,.16),p(c,r,.21),p(a,l,.21),0x49eaca)
      }
    }
  }
  for(const s of [start,end]){
    const top=roof(s)
    for(const k of [-1,1])box(s,0,k*1.88,.046,top,.16,steel)
    if(Math.abs(top-3.2)>.02)box(s,Math.min(top,3.2),0,.05,Math.abs(top-3.2),3.88,dark)
  }
}
