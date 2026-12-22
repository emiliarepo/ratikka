import type {WalkPoint} from '../../buildings/vuorikatu.js'
import {radius} from '../../buildings/walls.js'

// Local frame of the older tank. The plaza and the waterworks yard are
// stacked at the same edge of the one-metre terrain grid.
export const first={x:-1501.768,z:-4106.644,dx:.886302,dz:.463108}
export const second={x:-1620.501,z:-4134.273,dx:.886480,dz:.462766}
export const low=40.32, yard=45.61, landing=(low+yard)/2
export const east=58.4, divider=55.25, inner=52.2
export const turn=-33.12, top=-39.7, bottom=-41.25, back=-30.2
export const tip=-42.3, risers=17
// w1023640834 along the back of H0622. Leave space behind the platform
// and use the crossfall of ysi.square at the mapped line.
export const rear={left:-16.4,right:72.7,z:-108.87}
export function coping(x:number){
  return 40.37+.003*(first.x+x*first.dx-rear.z*first.dz+1424)+
    .002*(first.z+x*first.dz+rear.z*first.dx+4110)
}
export const steps=[
  {x0:divider,x1:east,start:bottom,end:turn,from:low,to:landing},
  {x0:inner,x1:divider,start:turn,end:top,from:landing,to:yard},
]
export type Flight=typeof steps[number]
export function tread(f:Flight,index:number){
  return f.from+(f.to-f.from)*(index+1)/risers
}

// Rectangles have disjoint interiors. The natural ground takes over on
// the inner edges. On the outside a coping and rail mark the vertical cut.
export const terraces=[
  [-28,43.7,-53.6,-34,yard,yard],
  [43.7,inner,-45.5,-34,yard,yard],
  [inner,divider,tip,top,yard,yard],
  [36,inner,-34,back,yard,yard],
  [36,east,back,25,yard,yard],
  [20,east,25,56.3,yard,44.47],
] as const
export const parapets=[
  [-28,-39,-28,-53.6,yard,yard],
  [-28,-53.6,43.7,-53.6,yard,yard],
  [43.7,-53.6,43.7,-45.5,yard,yard],
  [43.7,-45.5,inner,-45.5,yard,yard],
  [inner,-45.5,inner,tip,yard,yard],
  [inner,tip,divider,tip,yard,yard],
  [divider,tip,divider,top,yard,yard],
  [east,back,east,25,yard,yard],
  [east,25,east,56.3,yard,44.47],
  [east,56.3,20,56.3,44.47,44.47],
  [20,56.3,20,48,44.47,44.77],
] as const

export function ilmalaSurface<T extends WalkPoint>(p:T){
  if(p.blocked||p.x< -1556||p.x> -1384||p.z< -4215||p.z> -4027)return p
  const dx=p.x-first.x,dz=p.z-first.z
  const x=first.dx*dx+first.dz*dz,z=first.dx*dz-first.dz*dx
  const guard=radius+.09
  if(z< -54.1){
    if(x>=rear.left-guard&&x<=rear.right+guard&&Math.abs(z-rear.z)<guard+.04)
      return {...p,blocked:true}
    return p
  }
  for(const [a,b,c,d] of parapets){
    if(x>=Math.min(a,c)-guard&&x<=Math.max(a,c)+guard&&
       z>=Math.min(b,d)-guard&&z<=Math.max(b,d)+guard)return {...p,blocked:true}
  }
  if(z>=tip&&z<=back+guard){
    if((Math.abs(x-divider)<guard&&z<=turn)||
       (Math.abs(x-inner)<guard&&z>=top)||
       (Math.abs(x-east)<guard&&z>=bottom)||
       (x>=inner&&x<=east&&Math.abs(z-back)<guard))return {...p,blocked:true}
    if(x>=inner&&x<=east&&z>=turn&&z<back)return {...p,y:landing}
    for(const f of steps){
      if(x<f.x0||x>f.x1)continue
      const t=(z-f.start)/(f.end-f.start)
      if(t>=0&&t<1)return {...p,y:tread(f,Math.floor(t*risers))}
    }
  }
  for(const [a,b,c,d,y0,y1] of terraces){
    if(x>=a&&x<=b&&z>=c&&z<=d){
      const y=y0+(y1-y0)*(z-c)/(d-c)
      return y>p.y?{...p,y}:p
    }
  }
  return p
}
