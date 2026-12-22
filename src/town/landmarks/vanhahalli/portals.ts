import {type Workshop,type Wall,cream,ivory,ochre,clay,umber,bronze,wood,shadow,granite,
        slate,brass,sides,pewter} from './workshop.js'

function lantern(g:Workshop,w:Wall,u:number,y:number,d:number,r:number){
  const sections=
    [[0,1.4],[.12,1.55],[.23,1.08],[.64,.72],[.72,1.05],[.79,.65],[.9,.05]]
  for(let i=1;i<sections.length;i++){
    const [a,c]=sections[i-1],[b,e]=sections[i]
    g.body.post(w.at(u,y+a,d),c*r,b-a,i%2?pewter:ochre,e*r,8)
  }
}

// Rhomboid leadwork clipped to the actual curve of the transom.
function lattice(g:Workshop,w:Wall,u:number,r:number,low:number,spring:number,rise:number,d:number,cols:number,rows:number){
  const {panel,line}=w,step=r*2/cols,dy=(spring+rise-low)/rows
  const top=(x:number)=>spring+rise*Math.sqrt(Math.max(0,1-((x-u)/r)**2))
  for(let i=0;i<=cols;i++){
    const a=u-r+i*step
    if(top(a)>low+.002)panel(a,.047,low,top(a),d,bronze)
    if(i===cols||g.mobile&&r<1)continue
    for(let j=0;j<rows;j++){
      const y=low+j*dy,b=a+step
      if(y+dy>Math.min(top(a),top(b))+.01)break
      line(a,y,b,y+dy,d+.013,.026,bronze,g.detail)
      line(a,y+dy,b,y,d+.013,.026,bronze,g.detail)
    }
  }
  for(let i=0;i<rows;i++){
    const y=low+dy*i,k=Math.max(0,(y-spring)/rise)
    panel(u,2*r*Math.sqrt(1-k*k),y,y+.048,d+.024,bronze)
  }
}

function doors(g:Workshop,w:Wall,u:number,r:number,top:number,d:number,count:number,high=false){
  const {panel,block,line}=w,step=r*2/count
  panel(u,2*r,1.89,top,d,shadow)
  for(let i=0;i<count;i++){
    const x=u-r+step*(i+.5)
    panel(x,step-.035,1.91,top-.045,d+.019,wood)
    panel(x,step-.19,2.24,2.95,d+.04,bronze)
    panel(x,step-.245,2.28,2.91,d+.05,ochre)
    const wide=high&&count===6
    const frame=wide?.041:.145
    panel(x,step-frame,3.04,top-.14,d+.042,shadow)
    panel(x,step-frame-.059,3.1,top-.2,d+.053,i%2?0x40525b:0x51616a,g.lit)
    if(!high){
      block(x,step-.07,3.798,3.932,d+.078,d+.037,wood)
      for(const a of sides)panel(x+(step*.5-.103)*a,.041,3.09,top-.179,d+.065,ochre)
    }
    const n=high?4:2
    for(let j=0;j<n;j++){
      const y=3.08+(top-3.23)*j/n,h=3.08+(top-3.23)*(j+1)/n
      panel(x,step-frame,y,y+.056,d+.073,wood)
      if(high){
        line(x-step/2+.1,y,x+step/2-.1,h,d+.062,.024,bronze,g.detail)
        line(x-step/2+.1,h,x+step/2-.1,y,d+.062,.024,bronze,g.detail)
      }
    }
    if(!wide||i===2||i===3)block(x+(i%2?-1:1)*(step*.5-.07),.038,3.11,3.45,d+.116,d+.02,brass,g.detail)
  }
  block(u,2*r+.1,top-.07,top+.036,d+.127,d-.008,cream)
}

function pier(w:Wall,u:number,width:number,top:number,d:number,back:number){
  const {block,panel}=w
  block(u,width,1.64,top,d,back,umber)
  block(u,width+.05,1.62,2.66,d+.034,back-.01,granite)
  for(let y=2.66;y<top-.25;y+=.77){
    panel(u,width-.028,y,Math.min(top,y+.69),d+.011,clay)
    block(u,width+.03,y+.016,y+.177,d+.052,back-.015,cream)
    panel(u,width+.02,y+.15,y+.18,d+.063,ivory)
  }
  block(u,width+.13,top-.25,top-.1,d+.095,back-.02,ochre)
  block(u,width+.27,top-.1,top+.065,d+.16,back-.04,cream)
}
function tympanum(g:Workshop,w:Wall,width:number,base:number,peak:number,d:number,tall:boolean){
  w.peak(0,base-.06,width,peak,d,ochre)
  w.peak(0,base+.1,width*.83,peak-.24,d+.018,umber)
  w.block(0,width,base-.22,base,d+.18,d-.24,cream)
  for(const s of sides){
    const x=s*width*.5
    g.body.beam(w.at(x,base,d+.04),w.at(0,peak,d+.04),.41,.2,cream)
    g.body.beam(w.at(x,base+.14,d+.04),w.at(0,peak+.14,d+.04),.46,.08,slate)
    w.line(x*.91,base-.02,0,peak-.14,d+.071,.046,ivory)
    const n=tall?14:7
    for(let i=1;i<n;i++){
      const y=peak-(peak-base)*i/n
      w.panel(x*i/n,.124,y-.23,y-.12,d+.06,cream,g.detail)
    }
  }
  if(!tall){
    // Gilt 1889 plaque. Keep the four digits legible without a canvas/font.
    const y=base+.286
    w.block(0,.962,y-.162,y+.162,d+.133,d+.013,brass)
    w.panel(0,.92,y-.14,y+.14,d+.145,0x263967)
    for(let i=0;i<4;i++){
      const u=(i-1.5)*.167
      if(i===0){
        w.panel(u,.034,y-.082,y+.092,d+.161,ivory)
        w.line(u-.046,y+.046,u,y+.086,d+.163,.026,ivory)
      }else{
        w.arch(u,y+.045,.035,.034,.022,d+.163,ivory,ivory,true,6)
        if(i<3)w.arch(u,y-.047,.039,.037,.021,d+.163,ivory,ivory,true,6)
        else w.line(u+.048,y+.041,u-.016,y-.099,d+.165,.026,ivory)
      }
    }
    for(const a of sides){
      w.arch(.505*a,y,.051,.056,.031,d+.148,brass,brass,true,6)
      w.line(0,y+.116,.142*a,y+.215,d+.153,.038,brass)
    }
    return
  }
  // Stylised blue shield and golden boat beneath the crown.
  const y=base+.47
  w.peak(0,base+.102,width*.75,peak-.39,d+.045,ochre)
  w.panel(0,.63,y-.25,y+.22,d+.08,0x274686)
  w.peak(0,y-.245,.64,y-.37,d+.08,0x274686)
  for(const a of sides){
    w.line(.173*a,y-.05,.251*a,y+.083,d+.098,.054,ivory)
    for(let j=0;j<3;j++){
      w.arch(a*(1.12+j*.405),y-.03-j*.053,.18-j*.031,.14-j*.028,.037,d+.073,cream,ivory,true,7)
      w.line(a*(1+j*.41),y+.24-j*.1,a*(1.48+j*.39),y+.148-j*.11,d+.082,.051,ivory)
    }
  }
  w.line(-.22,y-.05,.22,y-.05,d+.098,.086,ivory)
  for(const s of sides){
    w.arch(.69*s,y,.22,.15,.059,d+.075,cream,ivory,true,8)
    w.line(.33*s,y-.14,1.34*s,y-.14,d+.089,.044,cream)
  }
  w.block(0,.48,y+.2,y+.267,d+.11,d+.02,brass)
  for(let i=-2;i<=2;i++)w.peak(i*.102,y+.257,.117,y+.354,d+.111,brass)
}

export function end(g:Workshop,s:number){
  const w=g.wall(0,s*42.56,s>0?0:Math.PI)
  const {block,bondWall,panel,peak,arch,line,fan}=w
  bondWall(0,15.88,1.64,7.02)
  peak(0,6.99,16.16,10.273,.024,clay)
  panel(0,5.91,8.837,10.358,-.019,bronze)
  peak(0,10.34,6.19,11.38,-.019,bronze)
  block(0,15.89,1.61,2.62,.052,-.15,granite)
  for(let i=0;i<6;i++)block(0,15.91,2.68+i*.77,2.84+i*.77,.063,-.015,cream)
  for(const side of sides){
    line(side*7.77,7.21,side*2.15,9.3,.111,.2,cream)
    block(side*5.15,5.5,6.81,7.06,.143,-.06,cream)
    pier(w,side*7.61,.64,7.54,.169,-.22)
    pier(w,side*5.33,.5,7.64,.152,-.12)
    lantern(g,w,side*7.61,7.58,.05,.151)
    lantern(g,w,side*5.33,7.69,.06,.153)
    block(side*6.401,1.98,7.44,7.75,.125,-.02,cream)
    fan(side*6.401,7.71,.404,.337,.137,cream,g.body)
    arch(side*6.401,7.79,.138,.143,.05,.151,ochre,ivory,true,9)
    line(side*5.563,7.985,side*2.347,7.985,.081,.09,ochre)
    const x=side*6.38
    block(x,.92,3.05,4.97,.145,.024,cream)
    panel(x,.716,3.17,4.86,.158,umber)
    panel(x,.64,3.21,4.82,.169,cream)
    peak(x,4.94,1.25,5.34,.154,umber)
    for(const a of sides)line(x+.64*a,4.98,x,5.32,.19,.098,ivory)
    for(const [u,y,r] of [[3.71,7,.49],[6.38,6.99,.26]]){
      for(const a of sides)fan(side*u,y,r,a*r,.184,clay,g.body)
      arch(side*u,y,r-.06,r-.06,.24,.209,ochre,cream,true,12)
      arch(side*u,y,r+.16,r+.16,.06,.221,ivory,ivory,true,12)
      for(const a of sides)panel(side*u,.12,y+a*(r+.09)-.14,y+a*(r+.09)+.14,.239,cream)
    }
  }
  // The centre comes forward by the depth of the measured entrance recess.
  block(0,4.61,1.74,10.57,.355,-.16,clay)
  block(0,3.27,6.31,6.419,.509,.363,cream)
  for(const a of sides){
    pier(w,2.02*a,.61,10.52,.496,.302)
    block(2.02*a,.78,6.04,6.34,.598,.286,cream)
    block(2.02*a,.89,6.31,6.44,.625,.305,ivory)
  }
  for(const a of [-1,0,1]){
    const x=a*3.72,d=a?.087:.365,r=a?1.061:1.425,y=4.75
    doors(g,w,x,r,y,d,a?3:4)
    fan(x,y,r,.99,d+.032,0x47535b)
    arch(x,y,r,.99,.074,d+.062,bronze)
    arch(x,y,r+.074,1.064,.244,d+.116,cream,ochre)
    arch(x,y,r+.3,1.29,.061,d+.135,ivory)
    block(x,.21,5.776,6.174,d+.172,d+.015,ivory)
    for(const t of [.235,.765]){
      const angle=Math.PI*t
      line(x+(r+.045)*Math.cos(angle),y+1.031*Math.sin(angle),
           x+(r+.403)*Math.cos(angle),y+1.391*Math.sin(angle),d+.152,.128,ivory)
    }
    for(const side of sides){
      panel(x+side*r*.46,.055,y,y+.9,d+.08,wood)
      block(x+side*(r+.13),.234,2.32,y,d+.105,d-.019,cream)
    }
  }
  panel(0,3.035,6.41,9.36,.391,0x475665,g.lit)
  fan(0,9.36,1.518,.57,.391,0x62798a)
  lattice(g,w,0,1.518,6.41,9.36,.57,.425,5,6)
  arch(0,9.36,1.52,.57,.158,.469,cream,ochre)
  block(0,.25,9.98,10.49,.517,.362,ivory)
  tympanum(g,w,4.92,10.54,11.57,.41,false)
  lantern(g,w,0,11.69,.29,.198)
}

export function transept(g:Workshop,s:number){
  const w=g.wall(9.12*s,-.13,s*Math.PI/2)
  const {panel,bondWall,block,fan,arch,line}=w
  bondWall(0,10.88,1.62,12.41)
  for(let j=0;j<13;j++)panel(0,10.9,2.68+.77*j,2.82+.77*j,.021,cream)
  for(const side of sides){
    pier(w,4.75*side,1.34,12.38,.114,-.216)
    pier(w,2.106*side,.5,6.88,.159,-.035)
    doors(g,w,3.17*side,.745,6.36,.044,2,true)
    block(2.11*side,.74,6.43,6.85,.238,-.043,cream)
    block(side*4.74,1.57,6.84,7.11,.219,-.051,cream)
    block(side*4.74,1.67,7.1,7.22,.28,-.056,ivory)
    lantern(g,w,side*2.105,6.91,.083,.167)
  }
  doors(g,w,0,1.825,6.66,.052,6,true)
  block(0,8.52,6.7,7.02,.124,-.07,ochre)
  block(0,8.49,6.98,7.102,.199,-.07,cream)
  fan(0,7.11,3.81,3.984,.048,0x637886)
  lattice(g,w,0,3.81,7.12,7.12,3.984,.081,12,6)
  arch(0,7.11,3.81,3.984,.088,.137,shadow)
  arch(0,7.11,3.898,4.072,.39,.188,cream,umber,false,23)
  arch(0,7.11,4.288,4.462,.1,.203,ivory,ivory,false,23)
  for(const side of sides){
    block(side*1.94,.27,7.08,10.63,.151,.034,cream)
    block(side*1.94,.42,10.5,10.66,.179,.015,ochre)
    // Stucco in the spandrels above the red and buff archivolt.
    const u=side*3.48
    panel(u,1.19,10.71,11.82,.047,cream)
    arch(u,11.29,.29,.29,.088,.068,ivory,ochre,true,9)
    for(const a of sides)line(u+a*.42,10.97,u-a*.42,11.62,.076,.073,ivory)
  }
  block(0,.37,11.08,11.94,.236,.07,ivory)
  block(0,11.04,11.79,12.05,.182,-.056,cream)
  tympanum(g,w,11.23,12.44,14.51,.121,true)
  // Rectangular fleche base and its smaller scrolled side returns.
  block(0,1.71,14.035,15.59,-.163,-1.34,clay)
  panel(0,1.71,14.035,15.59,-1.34,clay)
  for(const a of sides){
    block(.693*a,.165,14.33,15.512,-.088,-.581,cream)
    block(1.09*a,.51,14.045,14.79,-.193,-1.08,umber)
    panel(1.09*a,.51,14.045,14.79,-1.08,umber)
    block(1.09*a,.59,14.702,14.858,-.131,-1.13,ochre)
    lantern(g,w,1.089*a,14.858,-.568,.146)
    arch(.868*a,15.037,.205,.226,.083,-.059,cream,ochre,true,9)
  }
  block(0,.847,14.751,15.43,-.11,-.195,ochre)
  panel(0,.657,14.777,15.29,-.079,umber)
  block(0,1.968,15.41,15.618,-.043,-1.416,cream)
  block(0,2.053,15.617,15.73,-.009,-1.46,slate)
  fan(0,15.701,1.03,.389,.012,ochre,g.body)
  arch(0,15.714,1.007,.373,.068,.036,pewter)
  arch(0,15.817,.129,.124,.05,.083,ivory,ochre,true,8)
  g.body.post(w.at(0,15.661,-.692),.198,1.557,slate,.012,8)
}
