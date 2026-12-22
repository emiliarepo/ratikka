import {workshop,type Workshop,type Wall,cream,ochre,clay,umber,bronze,wood,shadow,granite,
        slate,seam,sides,ivory} from './workshop.js'
import {fittings} from './street.js'
import {end,transept} from './portals.js'

export const replacedIds=['b741324','b831827']

// Small dark slatted enclosure seen on the quay. Registry footprint b831827.
// The register has no surveyed height and the old extrusion was 3.8 m high.
function enclosure(g:Workshop){
  const x=10.765,z=9.63
  for(const s of sides){
    for(const end of [true,false]){
      const w=end?g.wall(x,z+1.453*s,s>0?0:Math.PI):g.wall(x+1.179*s,z,s*Math.PI/2)
      const width=end?2.36:2.91,n=end?18:22
      w.panel(0,width,1.81,3.584,0,shadow)
      w.panel(0,width,2.01,2.186,.026,granite)
      for(let j=0;j<n;j++)
        w.panel(width*((j+.5)/n-.5),width/n-.024,2.16,3.549,.034,j%3===0?0x675447:0x544943)
      for(const a of sides)w.block(a*(width*.5-.045),.092,2.008,3.586,.058,-.031,slate)
      w.block(0,width+.21,3.523,3.643,.12,-.073,seam)
    }
  }
  g.body.quad([x-1.28,3.631,z-1.57],[x-1.28,3.631,z+1.57],
              [x+1.28,3.631,z+1.57],[x+1.28,3.631,z-1.57],slate)
}

function windows(g:Workshop,w:Wall,u:number,width:number,y:number,h:number,bay:number,upper:boolean){
  w.panel(u,width,y,h,.013,bronze)
  for(let i=0;i<2;i++){
    const x=u+(i-.5)*width/2
    const light=!upper&&(bay+i)%5!==0
    const pane=light?[0x697f88,0x718992,0x83969a][(bay+i)%3]:[0x475c67,0x576979,0x5d7179][(bay+i)%3]
    w.panel(x,width/2-.117,y+.074,h-.078,.037,pane,light?g.lit:g.body)
    w.panel(x,.043,y+.068,h-.064,.061,wood,g.detail)
    if(!g.mobile)for(const a of sides)w.panel(x+a*width/8,.021,y+.07,h-.065,.062,bronze,g.detail)
    if(upper&&bay%4===2&&i===1){
      // Tilted ventilation light over the aisle roof.
      const k=width*.22
      g.body.quad(w.at(x-k,y+.083,.31),w.at(x+k,y+.083,.31),
                  w.at(x+k,y+.49,.082),w.at(x-k,y+.49,.082),slate)
      w.panel(x,k*2,y+.05,y+.46,.055,shadow)
    }
  }
  for(const a of [1/3,2/3])w.panel(u,width,y+(h-y)*a,y+(h-y)*a+.039,.071,bronze,g.detail)
  w.panel(u,.06,y,h,.078,wood)
}

function aisle(g:Workshop,s:number,lo:number,hi:number){
  const length=hi-lo,mid=(lo+hi)/2,step=length/12
  const w=g.wall(7.928*s,mid,s*Math.PI/2),top=g.wall(2.94*s,mid,s*Math.PI/2)
  w.block(0,length,1.58,2.63,.036,-.17,granite)
  w.block(0,length,2.6,2.72,.079,-.04,ochre)
  w.bondWall(0,length,2.702,4.963,0,12)
  w.block(0,length,4.928,5.044,.088,-.023,umber)
  w.block(0,length,6.51,6.77,.096,-.085,wood)
  w.block(0,length,6.758,6.93,.253,-.092,ochre)
  w.block(0,length,6.907,7.045,.312,-.122,slate)
  top.block(0,length,8.764,8.982,.141,-.11,slate)
  top.block(0,length,10.117,10.27,.152,-.128,bronze)
  top.block(0,length,10.25,10.361,.213,-.167,slate)
  for(let i=0;i<12;i++){
    const u=(i-5.5)*step,l=u-step/2
    windows(g,w,u,step,5.039,6.534,i,false)
    windows(g,top,u,step,8.976,10.13,i,true)
    w.block(l,.09,2.696,6.821,.094,-.036,bronze)
    w.panel(l,.034,2.732,6.526,.101,ochre,g.detail)
    w.block(l,.207,6.63,6.92,.291,.037,bronze)
    w.peak(l,6.91,.236,7.176,.321,ochre)
    top.block(l,.113,8.87,10.363,.144,-.056,bronze)
    if(i===3||i===9){
      g.body.post(w.at(l,1.77,.143),.067,4.94,bronze,.067,6)
      for(let j=0;j<3;j++)w.block(l,.166,2.89+j*1.6,2.94+j*1.6,.221,.04,ochre,g.detail)
    }
    if(i%2===0)w.block(u,.32,6.491,6.574,.175,.094,ivory,g.lit)
  }
  // Standing seams follow the fall of both roof pitches.
  for(const [a,b,y,h] of [[8.215,2.887,7.04,8.917],[3.139,0,10.356,11.377]]){
    const p=(x:number,height:number,z:number,dy=0):[number,number,number]=>[s*x,height+dy,z]
    g.body.quad(p(a,y,lo),p(a,y,hi),p(b,h,hi),p(b,h,lo),slate)
    const n=g.mobile?24:48
    for(let i=0;i<n;i++){
      const z=lo+(i+.5)*length/n
      g.detail.quad(p(a,y,z-.015,.018),p(a,y,z+.015,.018),p(b,h,z+.015,.018),p(b,h,z-.015,.018),seam)
    }
  }
  if(s>0)g.body.beam([0,11.38,lo],[0,11.38,hi],.174,.135,seam)
}

function crossing(g:Workshop,s:number){
  const z=-.13+s*5.45,w=g.wall(0,z,s>0?0:Math.PI)
  w.bondWall(0,18.26,1.59,12.436)
  w.block(0,18.28,1.57,2.639,.048,-.172,granite)
  for(let j=0;j<13;j++)w.panel(0,18.26,2.69+.77*j,2.82+.77*j,.025,cream)
  for(const side of sides){
    for(let i=0;i<2;i++){
      const u=side*(4.166+i*2.775)
      w.panel(u,1.14,9.483,10.974,.049,clay)
      w.fan(u,10.973,.568,.282,.051,clay,g.body)
      w.arch(u,10.974,.569,.282,.108,.073,cream)
      for(const a of sides)w.panel(u+a*.619,.105,9.528,10.975,.063,ochre)
    }
  }
  w.block(0,18.59,12.174,12.435,.162,-.15,cream)
  w.block(0,18.657,12.42,12.52,.279,-.19,slate)
  g.body.quad(w.at(-9.33,12.52,.269),w.at(9.33,12.52,.269),
              w.at(9.33,14.517,-5.45),w.at(-9.33,14.517,-5.45),slate)
  for(let i=-11;i<=11;i++){
    const x=i*.8
    g.detail.quad(w.at(x-.021,12.541,.269),w.at(x+.021,12.541,.269),
                  w.at(x+.021,14.538,-5.45),w.at(x-.021,14.538,-5.45),seam)
  }
  if(s>0)w.block(0,18.68,14.501,14.632,-5.377,-5.523,bronze)
}

// Local x runs towards the harbour and z along the hall towards
// Pohjoinen Makasiinikatu. Elevations are absolute N2000 metres.
export function createVanhaHalli({mobile=false,street=[]}:{mobile?:boolean;street?:unknown}={}){
  const g=workshop(mobile)
  for(const s of sides){
    aisle(g,s,-42.56,-5.58)
    aisle(g,s,5.32,42.56)
    crossing(g,s)
    end(g,s)
    transept(g,s)
  }
  enclosure(g)
  fittings(g,street)
  return g.finish()
}
