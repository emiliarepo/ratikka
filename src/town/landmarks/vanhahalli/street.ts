import {finite,list} from '../../../core/rc.js'
import {type Wall,type Workshop,bronze,ivory,slate,granite,sides} from './workshop.js'

// The cantilever over the road is OSM w255909295. The northbound lane
// boards face south. Arrow directions and colour groups follow the photo.
function gantry(g:Workshop,w:Wall,y:number){
  const steel=0x535655,blue=0x204788
  g.body.post(w.at(0,y-.126),.109,6.26,steel,.091,10)
  g.body.post(w.at(0,y+6.11),.069,4.11,slate,.056,8)
  for(const a of [5.4,5.83])g.body.beam(w.at(-7.582,y+a),w.at(0,y+a),.075,.07,steel)
  for(let i=0;i<18;i++){
    const u=-7.58+i*.421
    g.body.beam(w.at(u,y+(i%2?5.4:5.83)),w.at(u+.421,y+(i%2?5.83:5.4)),.048,.052,steel)
  }
  g.body.wire(w.at(0,y+7.82),w.at(-4.42,y+5.88),.021,steel)
  function arrow(x:number,h:number,side:number){
    w.line(x,h-.202,x,h+.013,.163,.07,ivory)
    w.line(x,h,x+side*.151,h+.144,.163,.069,ivory)
    w.line(x+side*.146,h+.171,x+side*.146,h+.018,.164,.053,ivory)
    w.line(x+side*.156,h+.154,x,h+.154,.164,.055,ivory)
  }
  for(const [x,width] of [[-5.64,2.38],[-2.526,2.25]]){
    w.block(x,width,y+5.278,y+5.967,.117,-.071,0x9ca4a7)
    w.panel(x,width-.008,y+5.278,y+5.967,-.071,0x939593)
    w.panel(x,width-.042,y+5.301,y+5.945,.135,blue)
    arrow(x-width/2+.299,y+5.64,x< -4?-1:1)
  }
  w.block(-6.527,.61,y+5.961,y+6.519,.123,-.063,blue)
  w.panel(-6.527,.61,y+5.961,y+6.519,-.063,0x939593)
  arrow(-6.527,y+6.241,1)
  w.panel(-5.914,.615,y+5.305,y+5.936,.143,ivory)
  for(const a of sides){
    w.fan(-5.914,y+5.624,.208,a*.208,.149,0xb7352d,g.body)
    w.fan(-5.914,y+5.624,.163,a*.163,.157,0xf2bc3a,g.body)
  }
  w.panel(-5.914,.246,y+5.58,y+5.667,.171,slate)
  for(const [x,color] of [[-5.018,0xf8b92f],[-2.676,0xb8282f],[-1.956,0x166c4e]]){
    w.panel(x,.612,y+5.342,y+5.584,.157,color)
    w.panel(x,.618,y+5.664,y+5.889,.157,x< -4?0xb43734:ivory)
  }
}

export function fittings(g:Workshop,rows:unknown){
  if(!list(rows))throw Error('Missing Eteläranta street list')
  const c=Math.cos(.0535),s=Math.sin(.0535)
  for(const item of rows){
    if(!list(item)||item.length!==5)throw Error('Bad Eteläranta fixture')
    const [kind,x,y,z,id]=item
    if(!finite(x)||!finite(y)||!finite(z)||typeof id!=='string'||x<366||x>390||z<368||z>459||y<1||y>3)
      throw Error('Bad Eteläranta position')
    const a=(x-378.15)*c-(z-413.9)*s,b=(x-378.15)*s+(z-413.9)*c
    if(kind==='gantry'){
      gantry(g,g.wall(a,b,.00707),y)
      continue
    }
    const w=g.wall(a,b,z>414?0:Math.PI)
    if(kind==='tub'){
      g.body.post(w.at(0,y-.064),.179,.712,granite,.251,8)
      g.body.post(w.at(0,y+.61),.259,.16,0x47612e,.191,8)
      g.body.post(w.at(0,y+.77),.194,.068,0xa33747,.005,8)
      continue
    }
    if(kind==='flowers'){
      const point=w.at(0,y-.084)
      g.body.post(point,.315,.624,0x514b44,.42,10)
      g.body.post(w.at(0,y+.493),.445,.1,bronze,.434,10)
      g.body.post(w.at(0,y+.58),.415,.43,0x465929,.193,10)
      g.body.post(w.at(0,y+1),.2,.087,0x728640,.002,10)
      // Drooping leaves and clumps of pelargoniums.
      const count=g.mobile?24:48
      for(let j=0;j<count;j++){
        const a=j*2.4,f=j/count,r=.437-.29*f,dx=Math.sin(a),dz=Math.cos(a)
        const h=y+.68+.42*f
        const tip=w.at(dx*r,h,dz*r)
        const leaf=w.at(dx*(r+.048),h-.177,dz*(r+.048))
        const l=w.at(dx*r+dz*.086,h-.045,dz*r-dx*.086)
        const q=w.at(dx*r-dz*.086,h-.045,dz*r+dx*.086)
        g.body.quad(tip,l,leaf,q,[0x658237,0x7f9742,0x3b6734][j%3])
        const blossom=[0xb72e53,0xe54465,0xee917d,0xc6204c,0xffdda1][j%5]
        g.detail.quad(w.at(dx*r,h+.062,dz*r),l,tip,q,blossom)
      }
    }else if(kind==='cycle'||kind==='crossing'){
      g.body.post(w.at(0,y-.12),.046,kind==='cycle'?2.985:3.71,0x7a8181,.042,8)
      if(kind==='crossing'){
        w.block(0,.614,y+2.964,y+3.578,.072,-.082,ivory)
        w.panel(0,.588,y+2.977,y+3.565,.079,0x145495)
        w.peak(0,y+3.013,.528,y+3.514,.087,ivory)
        for(const a of sides){
          w.line(0,y+3.164,.096*a,y+3.052,.096,.041,slate)
          w.line(0,y+3.285,.074*a,y+3.2,.096,.038,slate)
        }
        w.panel(0,.047,y+3.16,y+3.323,.096,slate)
      }
      const h=y+2.573,blue=0x1b5794
      for(let j=0;j<32;j++){
        const point=(i:number,d:number)=>w.at(.302*Math.cos(i*Math.PI/16),h+.302*Math.sin(i*Math.PI/16),d)
        g.body.quad(point(j,-.068),point(j,.066),point(j+1,.066),point(j+1,-.068),slate)
      }
      for(const a of sides){
        w.fan(0,h,.302,.302*a,-.068,slate,g.body)
        w.fan(0,h,.303,.303*a,.066,ivory,g.body)
        w.fan(0,h,.283,.283*a,.079,blue,g.body)
        w.arch(a*.124,h-.045,.074,.074,.016,.093,ivory,ivory,true,10)
        w.line(a*.124,h-.045,a*.058,h+.066,.096,.018,ivory)
        w.line(a*.124,h-.045,0,h-.045,.096,.018,ivory)
      }
      w.line(-.067,h+.049,.078,h+.049,.103,.015,ivory)
      w.line(-.091,h+.077,-.029,h+.077,.103,.023,ivory)
      w.line(.02,h-.045,-.06,h+.078,.095,.013,ivory)
      w.line(.124,h-.045,.045,h+.121,.095,.016,ivory)
    }else throw Error('Unknown Eteläranta fixture')
  }
}
