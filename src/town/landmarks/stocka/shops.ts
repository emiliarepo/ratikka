import {Wall,brass,bronze,ink,ivory,stone,shade} from './site.js'
import {sign} from './clock.js'

const textile=[0xcd6648,0x67989b,0xdda350,0x3e5962,0xa54447,0xede0c4]

function doors(w:Wall,x:number,width:number,y:number,n:number){
  const step=width/n
  w.box(x,width+.23,3.8,y+3.67,-.13,-.82,bronze)
  w.panel(x,width,y+2.85,y+3.49,-.1,0x6a4835)
  for(const s of [-1,1])w.panel(x+s*width*.26,width*.43,y+3.03,y+3.095,-.08,brass)
  w.panel(x,width,y+2.65,y+2.82,-.075,brass)
  w.panel(x,width-.05,y+2.6,y+2.65,-.06,ivory,w.glow)
  for(let i=0;i<n;i++){
    const u=x-width/2+(i+.5)*step
    w.panel(u,step-.04,y-.2,y+2.58,-.081,brass)
    w.panel(u,step-.14,y+.14,y+2.5,-.062,0x445860)
    w.panel(u,step-.17,y+1.79,y+2.44,-.049,0x976a46,w.glow)
    w.panel(u,step-.17,y+.95,y+1.72,-.05,0x634737,w.glow)
    for(let j=0;j<4;j++){
      w.panel(u+(j-1.5)*.181,.123,y+1.01,y+1.23+((i+j)%3)*.094,-.036,
        [0xa86d50,0x835b40,0xc79565,0x536463][(i+j)%4],w.glow)
    }
    w.panel(u,step-.22,y+1.01,y+1.055,-.019,0xd1aa75,w.glow)
    w.panel(u,step-.19,y+2.3,y+2.36,-.03,ivory,w.glow)
    w.panel(u,step-.14,y+.81,y+.89,-.026,brass)
    w.box(u+(i%2?-1:1)*(step/2-.16),.05,y+.68,y+1.34,.064,-.09,brass)
  }
}

function windowDisplay(w:Wall,x:number,width:number,y:number,top:number,k:number){
  const warm=k%3===0,decor=textile[k%6]
  w.panel(x,width,y,top,-.87,warm?0x89523e:0x34474a,w.glow)
  w.panel(x,width*.63,y+.18,top-.24,-.82,warm?0xf0af6c:0x86a297,w.glow)
  w.panel(x,width*.57,y+.29,top-.34,-.78,warm?0x975339:0x516869,w.glow)
  w.box(x,width,3.9,y+.29,-.014,-.92,stone)
  w.box(x,width,y+.29,y+.39,-.01,-.92,brass)
  w.box(x,width,top-.13,top,-.025,-.91,bronze)
  w.panel(x,width*.76,top-.21,top-.13,-.38,ivory,w.glow)
  for(const s of [-1,1]){
    w.jamb(x+s*width/2,y,top,-.015,-.92,bronze)
    w.panel(x+s*(width/2-.055),.11,y+.3,top,0,brass)
    const u=x+s*width*.225
    const base=y+(s===1?.71:.55)
    w.box(u,width*.32,y+.39,base,-.19,-.74,0xc3ac88,w.glow)
    if((k+(s===1?1:0))%3===0){
      // A stepped stack of ribboned parcels.
      for(let j=0;j<3;j++){
        const b=base+j*.32,v=u+(j%2?.1:-.09),size=.89-j*.18
        w.box(v,size,b,b+.32,-.23,-.67,textile[(k+j)%6],w.glow)
        w.panel(v,.08,b,b+.32,-.21,ivory,w.glow)
        w.panel(v,size,b+.22,b+.26,-.2,brass,w.glow)
      }
    }else{
      // Dress on a brass stand, with a folded collar and flared skirt.
      const cloth=s===1?decor:textile[(k+3)%6]
      const at=(a:number,b:number,d=-.41)=>w.point(u+a,base+b,d)
      w.panel(u,.048,base,base+1.91,-.52,brass)
      w.glow.quad(at(-.48,.29),at(.48,.29),at(.19,1.12),at(-.19,1.12),cloth)
      w.glow.quad(at(-.19,1.12),at(.19,1.12),at(.33,1.66),at(-.33,1.66),cloth)
      w.glow.quad(at(-.16,1.68,-.38),at(.16,1.68,-.38),at(.04,1.45,-.38),at(-.02,1.45,-.38),ivory)
      w.panel(u,.425,base+1.08,base+1.15,-.39,brass)
      w.panel(u,.31,base+1.89,base+1.94,-.4,ivory,w.glow)
    }
  }
  w.panel(x,.063,y+.38,top,-.016,bronze)
  // Narrow opaque sky streaks keep the shop readable without alpha sorting.
  for(const [offset,size] of [[-.35,.05],[.26,.14]]){
    const u=x+offset*width
    w.glow.quad(w.point(u,y+.54,-.055),w.point(u+size,y+.54,-.055),
      w.point(u+.42+size,top-.29,-.055),w.point(u+.42,top-.29,-.055),0x6e8283)
  }
}

export function arcade(w:Wall,count:number,entry:number,seed:number){
  const L=w.length,bay=(L-1.6)/count,top=Math.max(w.a[2],w.b[2])+3.66
  w.panel(L/2,L,3.74,11.1,-.97,shade)
  w.box(L/2,L,top,11.05,.006,-.91,bronze)
  for(let i=0;i<count;i++){
    const x=.8+(i+.5)*bay,y=w.ground(x)
    if(i===entry)doors(w,x,bay-.71,y,count===1?6:4)
    else windowDisplay(w,x,bay-.68,y,top,seed+i)
  }
  for(let i=0;i<=count;i++){
    const x=.8+i*bay,width=i===0||i===count?1.14:.69
    w.box(x,width,3.72,top+.15,.044,-.94,stone)
    w.panel(x,width*.72,w.ground(x)+.37,top-.11,.06,0x786052)
    w.panel(x,width*.86,w.ground(x)+.23,w.ground(x)+.36,.065,bronze)
  }
  // Slim cantilevered shop cornice with a lit soffit and suspension rods.
  w.box(L/2,L-.48,top-.05,top+.18,1.23,-.24,bronze)
  w.panel(L/2,L-.54,top+.05,top+.093,1.246,brass)
  for(let i=0;i<count;i++){
    const x=.8+(i+.5)*bay
    w.glow.quad(w.point(x-bay*.4,top-.081,.31),w.point(x+bay*.4,top-.081,.31),
      w.point(x+bay*.4,top-.081,.83),w.point(x-bay*.4,top-.081,.83),0xffda94)
    w.shell.beam(w.point(x,top+.18,1.15),w.point(x,top+1.3,-.05),.038,.038,bronze)
  }
}

export function entrance(w:Wall){
  const x=w.length/2
  w.panel(x,w.length,3.77,11,-.94,bronze)
  doors(w,x,7.44,4.84,6)
  for(const s of [-1,1]){
    const u=x+s*7.37
    w.box(u,4.13,3.75,10,-.18,-.96,shade)
    doors(w,u,2.1,w.ground(u),2)
    // Faceted bronze drums either side of the lobby.
    for(let i=0;i<10;i++){
      const p=(j:number,y:number)=>w.point(x+s*(4.59+.97*Math.sin((j-5)*.29)),y,-.72+.93*Math.cos((j-5)*.29))
      for(const [lo,hi,c] of [[3.8,5.1,stone],[5.1,7.56,i%2?0x664737:0x593f34],[7.56,7.61,brass],[7.61,9.3,bronze]]){
        w.shell.quad(p(i,lo),p(i+1,lo),p(i+1,hi),p(i,hi),c)
      }
      w.shell.beam(p(i,5.13),p(i+1,7.55),.024,.024,brass)
    }
    w.box(x+5.88*s,.68,3.75,9.4,.15,-.73,stone)
  }
  w.box(x,w.length,9.26,11,.05,-.96,shade)
  w.panel(x,7.23,7.69,8.35,-.056,0x523c30)
  sign(w,x,8.03,.01,.34)
  w.box(x,13.2,9.17,9.69,3.56,-.31,bronze)
  w.box(x,13.34,9.63,9.73,3.63,-.26,ink)
  w.panel(x,13.14,9.22,9.28,3.58,brass)
  for(let i=-9;i<=9;i++){
    const u=x+i*.67
    w.panel(u,.139,9.35,9.5,3.59,stone)
    for(let j=0;j<5;j++){
      const d=j*.663+.046
      w.glow.quad(w.point(u-.317,9.128,d),w.point(u+.317,9.128,d),
        w.point(u+.317,9.128,d+.626),w.point(u-.317,9.128,d+.626),j===4?0xffdda2:ivory)
    }
  }
  for(let i=-4;i<=4;i++)w.box(x+i*1.394,.056,9.71,9.92,3.48,3.36,bronze)
  sign(w,x,10.52,3.47,1.34)
}
