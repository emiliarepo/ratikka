import {Color,Vector4} from 'three'

/** What shows through the windows of the light model, which has no saloon of its own. */
export interface Behind {
  /** Colour of the headrests, and of the walls below and above the windows. */
  seat:number,wall:number
  /** Height of the headrests, of the lower and the upper edge of the windows, and how far
   * from the middle of a body its lamps reach, in metres. */
  heights:readonly [seat:number,sill:number,lintel:number,lamps:number]
}
/** Surface code of a window pane in the paint of a light model. */
export const PANE=6

export const roomUniforms=({seat,wall,heights}:Behind)=>({
  roomSeat:{value:new Color(seat)},roomWall:{value:new Color(wall)},roomHeights:{value:new Vector4(...heights)}
})

export const roomVertex={
  head:'varying vec3 carRay;\n',
  // The model is only moved and turned, so its inverse needs no matrix of its own.
  body:'\ncarRay=position+modelViewMatrix[3].xyz*mat3(modelViewMatrix);'
}
/** The saloon that a ray from the eye meets behind the pane at `p`, all in metres of the car body.
 * `sky` is the light that falls in from outside and `lamp` the light of the saloon. */
export const roomFragment=`
  varying vec3 carRay;
  uniform vec3 roomSeat,roomWall;
  uniform vec4 roomHeights;
  vec4 roomRow(vec3 p,vec3 d,float x,float far,vec3 light){
    float t=(x-p.x)/d.x;
    vec3 q=p+d*t;
    float n=floor(q.z/.8),u=abs(q.z-.8*n-.4),soft=.008+fwidth(p.z);
    float back=1.-smoothstep(.18-soft,.18+soft,u);
    float top=1.-smoothstep(-.03-soft,.03+soft,q.y+1.4*u*u-roomHeights.x);
    float taken=step(.36,fract(sin(n*12.99+x*7.)*43758.5));
    vec3 ink=mix(vec3(.10,.12,.14),roomSeat,smoothstep(-.5,-.34,q.y-roomHeights.x));
    return vec4(ink*light,back*top*taken*step(0.,t)*step(t,far));
  }
  vec3 saloon(vec3 p,vec3 sky,vec3 lamp){
    vec3 d=normalize(carRay);
    d+=vec3(1e-4)*(step(0.,d)*2.-1.);
    float side=d.x>0.?1.08:-1.08,over=d.y>0.?roomHeights.z+.2:.36;
    float across=max(0.,(side-p.x)/d.x),up=max(0.,(over-p.y)/d.y),far=min(across,up);
    vec3 q=p+d*far;
    float lit=1.-smoothstep(roomHeights.w,roomHeights.w+.1,abs(q.z));
    vec3 light=sky+lamp*lit,room;
    if(up<across){
      float tube=1.-smoothstep(.05,.09,abs(abs(q.x)-.53));
      room=d.y>0.?roomWall*light+lamp*lit*tube:vec3(.09,.11,.14)*light;
    }else{
      // The windows on the other side show the street, and a little of the lamps.
      float pane=smoothstep(roomHeights.y-.03,roomHeights.y+.03,q.y)*(1.-smoothstep(roomHeights.z-.03,roomHeights.z+.03,q.y));
      pane*=smoothstep(.02,.035,abs(fract(q.z/1.5)-.5)*1.5);
      room=mix(roomWall*light,sky*.18+vec3(.007,.011,.013),pane);
    }
    vec3 seats=light+.3*(.4+lamp);
    vec4 row=roomRow(p,d,side>0.?.7:-.7,far,seats);
    room=mix(room,row.rgb,row.a);
    row=roomRow(p,d,side>0.?-.7:.7,far,seats);
    return mix(room,row.rgb,row.a);
  }
`
