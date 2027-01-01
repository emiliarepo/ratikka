/* The way of the light, in the words of the graphics card. A ray leaves from what the game itself has drawn, and goes on among the triangles
 * of the city, from wall to street to sky. */
import {LAMP,MOST,NEXT,ROOM} from '../optics/rooms.js'
import {MOST as CROWD,PACK} from '../gpu/lamplight.js'
import {NAMES} from '../optics/tree.js'
import {SHOWN} from '../overcast.js'
import {ACROSS,ALONG,LEVEL,NEAR,POWER,THROWN,TURNS,WIDEST} from '../gpu/street-pool.js'

/** What all steps know. The numbers stand in this order in `Uniforms` of index.ts. */
export const HEAD=`
struct Now {
  seen:mat4x4f,      // from the picture to the world
  eye:vec4f,         // w: near plane share of the depth
  sun:vec4f,         // the way to it, w: what is left of it behind cloud
  beam:vec4f,        // its light, w: 1 if it shines
  size:vec2f, row:f32, rows:f32,
  sample:f32, corner:f32, bounces:f32, lamps:f32,
  square:vec2f, ways:f32, dark:f32,
  shade:mat4x4f,     // from the world to the map of the sun
  haze:vec4f,        // colour of the haze, w: how thick it is
  snow:f32, rain:f32, count:f32, reversed:f32,
  gain:vec4f,        // x: how much a camera would open here, y: the light that usually falls here, z: how far the shade is lifted towards it, w: how far the game opens it
  ground:vec4f,      // where the picture of the ground begins, metres of one of its squares, w: 1 if there is one
  rooms:vec4f,       // x: the row of the lamps where those of rooms begin, y: how many rooms there are, z: how far a closed sky covers the blue, w: how pale it is around the sun
  deep:vec4f,        // x: 1 for an eye so far below the street that no sky shows there, y: the height where its rays end
}
@group(0) @binding(0) var<uniform> now:Now;
const PI=3.14159265;
fn lum(c:vec3f)->f32{return dot(c,vec3f(.2126,.7152,.0722));}
`
/** Random numbers that fill their room evenly: each pixel starts elsewhere and every sample steps on by a share that never repeats. */
const CHANCE=`
var<private> seed:u32;
var<private> order:u32;
fn mixed(v:u32)->u32{let s=v*747796405u+2891336453u;let w=((s>>((s>>28u)+4u))^s)*277803737u;return (w>>22u)^w;}
const STEP=array<f32,8>(.6180340,.7548777,.5698403,.8191725,.6710436,.5497005,.8566749,.7338919);
fn chance()->f32{
  let k=order;order++;
  let own=mixed(seed+k*7919u);
  if(k<8u){return fract(f32(own>>8u)/16777216.+now.sample*STEP[k]);}
  return f32(mixed(own+u32(now.sample)*26699u)>>8u)/16777216.;
}
`
/** The tree of boxes, see optics/tree.ts for its rows. */
/** Steps before a ray is given up as lost, which lights what it came from. One that ends sooner than it needs to takes away the shade of whoever stands there. */
export const STEPS=1600
const TREE=`
@group(0) @binding(1) var<storage,read> rows:array<vec4f>;
@group(0) @binding(2) var<storage,read> shapes:array<vec4f>;
struct Hit {far:f32, at:i32}
fn enter(low:vec3f,high:vec3f,start:vec3f,turned:vec3f,best:f32)->f32{
  let a=(low-start)*turned;let b=(high-start)*turned;let near=min(a,b);let far=max(a,b);
  let t=max(max(near.x,near.y),max(near.z,0.));
  return select(1e9,t,t<=min(min(far.x,far.y),min(far.z,best)));
}
fn strike(start:vec3f,way:vec3f,reach:f32,any:bool)->Hit{
  let safe=select(way,vec3f(1e-7),abs(way)<vec3f(1e-7));let turned=1./safe;
  var hit=Hit(reach,-1);var stack:array<f32,64>;var deep=0;var at=0.;
  let luck=chance();
  for(var n=0;n<${STEPS};n++){
    var back=false;
    if(at<0.){
      let name=-at;let first=floor((name-1.)/${NAMES}.);let many=i32(name-first*${NAMES}.);
      for(var i=0;i<many;i++){
        let k=i32(first)+i;let a=shapes[k*3];let u=shapes[k*3+1].xyz;let v=shapes[k*3+2].xyz;
        let h=cross(way,v);let det=dot(u,h);
        if(det<=1e-9){continue;}
        let s=start-a.xyz;let f=1./det;let b=f*dot(s,h);
        if(b<0.||b>1.){continue;}
        let q=cross(s,u);let c=f*dot(way,q);
        if(c<0.||b+c>1.){continue;}
        let t=f*dot(v,q);
        if(t<=.002||t>=hit.far){continue;}
        // A crown lets a part of the light through.
        if(a.w<-1.5&&fract(luck+f32(k)*.618034)>select(.55,.8,a.w<-2.5)){continue;}
        hit=Hit(t,k);
        if(any){return hit;}
      }
      back=true;
    }else{
      let r=i32(at)*4;let a=rows[r];let b=rows[r+1];
      let one=enter(a.xyz,b.xyz,start,turned,hit.far);let two=enter(rows[r+2].xyz,rows[r+3].xyz,start,turned,hit.far);
      if(min(one,two)>=1e8){back=true;}
      else{
        let first=one<=two;
        if(max(one,two)<1e8&&deep<64){stack[deep]=select(a.w,b.w,first);deep++;}
        at=select(b.w,a.w,first);
      }
    }
    if(back){
      if(deep<=0){break;}
      deep--;at=stack[deep];
    }
  }
  return hit;
}
`
const LAMPS=`
@group(0) @binding(3) var<storage,read> lamps:array<vec4f>;
/** One lamp of all that reach a place, the way to it, and what it sends there on average. A window has the size SHEET. */
struct Lamp {way:vec3f, far:f32, light:vec3f, size:f32}
const SHEET=.3;
/** How bright a window is for the street, as a share of its number in the list. Whoever asks it for light and whoever sees it in a mirror needs the same. */
const PANE=.11;
fn dimmed(place:vec4f,light:vec4f,p:vec3f)->vec3f{
  let to=place.xyz-p;let d=dot(to,to);let reach=floor(place.w)/16.;let left=1.-d/(reach*reach);
  if(left<=0.){return vec3f(0);}
  let l=to/sqrt(max(d,1e-4));var shape=(smoothstep(-.2,.52,l.y)*.9+.1);var near=1.;var power=PLAIN;
  if(light.w<0.){
    // The lantern of a street, as in gpu/street-pool.ts.
    let own=-light.w-1.;let turn=floor(own)*PI/${TURNS}.;let side=(l.x*sin(turn)+l.z*cos(turn))/sqrt(max(1.-l.y*l.y,1e-4));
    let short=smoothstep(${ACROSS},l.y);let long=smoothstep(${ALONG},l.y)*(1.+${THROWN-1}*smoothstep(${WIDEST},l.y));
    let fade=left*(2.-left);
    return light.rgb*(mix(short,long,mix(.5,side*side,fract(own)/.9))*fade*fade*${POWER*LEVEL}/(d+${NEAR}));
  }
  if(light.w>0.){
    let pane=light.w>8.;let turn=light.w-select(4.,12.,pane);let ahead=-(l.x*sin(turn)+l.z*cos(turn));
    if(pane){return vec3f(0);}
    let steep=max(l.y-.03,0.)/.055;let dipped=(smoothstep(0.,.08,l.y)*.97+.03)/(steep*steep+1.);
    let aside=ahead/sqrt(max(1.-l.y*l.y,.01));let off=(1.-aside)*2.;
    let side=(exp(off/-.035)*.95+.05/(off*off*120.+1.))*smoothstep(.72,.93,aside);
    shape=side*dipped*90.;near=8.;power=2.8;
  }
  // A tail lamp shines away from its own car, which else is red all over.
  let own=select(1.,smoothstep(.2,1.5,d),light.r>4.*light.g);
  return light.rgb*(left*left*shape*power*own/(d+near));
}
/** The room that a place lies in, or -1. See optics/rooms.ts for its rows. */
fn roomOf(p:vec3f)->i32{
  for(var i=0;i<i32(now.rooms.y);i++){
    let a=lamps[i32(now.rooms.x)+i*${ROOM}];let b=lamps[i32(now.rooms.x)+i*${ROOM}+1];let q=p.xz-a.xy;
    if(abs(q.x*a.z-q.y*a.w)<b.x&&abs(q.x*a.w+q.y*a.z)<b.y&&p.y>b.z&&p.y<b.w){return i;}
  }
  return -1;
}
/** One lamp or window of a room. */
fn roomLampAt(p:vec3f,n:vec3f,room:i32)->Lamp{
  var best=Lamp(vec3f(0,1,0),0.,vec3f(0),0.);let base=i32(now.rooms.x);let own=lamps[base+room*${ROOM}+2];
  let u=chance();let v=chance();var pick=chance();var sum=0.;let high=v*2.-1.;let ball=vec3f(cos(u*2.*PI)*sqrt(1.-high*high),high,sin(u*2.*PI)*sqrt(1.-high*high));
  for(var i=0;i<min(i32(own.y),${MOST});i++){
    let row=base+i32(own.x)+i*${LAMP};let place=lamps[row];let ink=lamps[row+1];let kind=ink.w%4.;var at=place.xyz;var e=ink.rgb;
    if(kind>.5){
      let a=lamps[row+2].xyz;let b=lamps[row+3].xyz;at+=a*(u*2.-1.)+b*(v*2.-1.);
      let q=at-p;let d=max(dot(q,q),.05);e*=max(-dot(cross(a,b),q),0.)/sqrt(d)*4./PI/d;
    }else{at+=ball*place.w;let q=at-p;e/=max(dot(q,q),.09);}
    let q=at-p;let far=length(q);let l=q/max(far,1e-3);
    if(kind>1.5){e*=skyAt(l)*PI;}
    let worth=lum(e)*max(dot(l,n),0.)*select(1.,${NEXT},ink.w>3.5);
    if(worth<=0.){continue;}
    sum+=worth;let share=worth/sum;
    if(pick<share){best=Lamp(l,far,e/worth,select(.2,SHEET,kind>1.5));pick=pick/share;}else{pick=(pick-share)/(1.-share);}
  }
  best.light*=sum;
  return best;
}
fn lampAt(p:vec3f,n:vec3f)->Lamp{
  let room=roomOf(p+n*.1);
  if(room>=0){return roomLampAt(p,n,room);}
  return streetLampAt(p,n);
}
fn streetLampAt(p:vec3f,n:vec3f)->Lamp{
  var best=Lamp(vec3f(0,1,0),0.,vec3f(0),0.);
  let cell=floor(p.xz/8.)-now.square;
  if(now.lamps<.5||any(cell<vec2f(0))||any(cell>=vec2f(48))){return best;}
  let first=i32(cell.y*48.+cell.x)*${CROWD/PACK};let u=chance();let v=chance();let w=chance();
  var sum=0.;var pick=w;
  for(var i=0;i<${CROWD};i++){
    let four=lamps[first+i/8];let both=four[(i/2)%4];let id=select(floor(both/1024.),both%1024.,i%2==0);
    if(id>=1023.){break;}
    let o=i32(id)*2+i32(now.ways);let place=lamps[o];let light=lamps[o+1];
    var at=place.xyz;var e=vec3f(0);var size=.12;
    if(light.w>8.){
      // A window is a bright sheet. Any point of it may send the light.
      let pane=lamps[i32(now.dark)+i32(id)];let turn=light.w-12.;let front=vec3f(sin(turn),0,cos(turn));
      let to=place.xyz-p;
      if(dot(to,front)<-.02){
        at+=vec3f(front.z,0,-front.x)*pane.x*(u*2.-1.)+vec3f(0,pane.y*(v*2.-1.),0);
        let q=at-p;let d=max(dot(q,q),.02);
        e=light.rgb*pane.z*max(-dot(q,front),0.)/sqrt(d)/d*pane.x*pane.y*4.*PANE;size=SHEET;
      }
    }else{e=dimmed(place,light,p);at+=(vec3f(u,v,fract(u*7.+v*5.))-.5)*.24;}
    let q=at-p;let far=length(q);let l=q/max(far,1e-3);
    let worth=lum(e)*max(dot(l,n),0.02*step(0.,dot(l,n)));
    if(worth<=0.){continue;}
    sum+=worth;
    let share=worth/sum;
    if(pick<share){best=Lamp(l,far,e/worth,size);pick=pick/share;}else{pick=(pick-share)/(1.-share);}
  }
  best.light*=sum;
  return best;
}
`
/** The light of a window that a mirrored ray meets: the pane that the end of the ray lies on. */
const PANES=`
fn paneAt(p:vec3f)->vec3f{
  let cell=floor(p.xz/8.)-now.square;var sum=vec3f(0);
  if(now.lamps<.5||any(cell<vec2f(0))||any(cell>=vec2f(48))){return sum;}
  let first=i32(cell.y*48.+cell.x)*${CROWD/PACK};
  for(var i=0;i<${CROWD};i++){
    let four=lamps[first+i/8];let both=four[(i/2)%4];let id=select(floor(both/1024.),both%1024.,i%2==0);
    if(id>=1023.){break;}
    let light=lamps[i32(id)*2+i32(now.ways)+1];
    if(light.w<=8.){continue;}
    let place=lamps[i32(id)*2+i32(now.ways)].xyz;let pane=lamps[i32(now.dark)+i32(id)];let turn=light.w-12.;
    let to=p-place;let out=to.x*sin(turn)+to.z*cos(turn);let side=to.x*cos(turn)-to.z*sin(turn);
    if(abs(out)<.35&&abs(side)<pane.x&&abs(to.y)<pane.y){sum+=light.rgb*pane.z*PANE;}
  }
  return sum;
}
`
export const TRACE=HEAD+CHANCE+TREE+LAMPS.replaceAll('PLAIN','2.8*64./67.5')+PANES+`
@group(0) @binding(4) var<storage,read_write> dull:array<vec4f>;    // light that a surface scatters, and the sum of its squares
@group(0) @binding(5) var<storage,read_write> shiny:array<vec4f>;   // light that it mirrors
@group(0) @binding(6) var<storage,read_write> paint:array<vec4f>;   // colour, and metres
@group(0) @binding(7) var<storage,read_write> glow:array<vec4f>;    // light of its own, and the sum of squares of what it mirrors
@group(0) @binding(8) var<storage,read_write> faces:array<vec4f>;   // the way it faces, and its roughness
@group(1) @binding(0) var colours:texture_multisampled_2d<f32>;
@group(1) @binding(1) var ways:texture_multisampled_2d<f32>;
@group(1) @binding(2) var glows:texture_multisampled_2d<f32>;
@group(1) @binding(3) var depths:texture_depth_multisampled_2d;
@group(1) @binding(4) var sky:texture_2d<f32>;
@group(1) @binding(5) var soft:sampler;
@group(1) @binding(6) var sunMap:texture_depth_2d;
@group(1) @binding(7) var streets:texture_2d<f32>;   // colours of the ground, and of the walls beside them
const PLACES=array<vec2f,4>(vec2f(.375,.125),vec2f(.875,.375),vec2f(.125,.625),vec2f(.625,.875));

fn skyAt(d:vec3f)->vec3f{
  let u=atan2(d.z,d.x)/(2.*PI)+.5;let v=asin(clamp(d.y,-1.,1.))/PI+.5;
  return textureSampleLevel(sky,soft,vec2f(u,1.-v),0.).rgb;
}
/** The share of a closed sky that a mirror shows, as shownAt in overcast.ts has it for the dome. The light in the street is that of the whole sky. */
fn lidAt(d:vec3f)->f32{
  return mix(1.,mix(${SHOWN[0]},${SHOWN[1]},smoothstep(.03,.85,d.y))*(1.-now.rooms.w*.8*exp(max(0.,1.-dot(d,now.sun.xyz))*-4.)),now.rooms.z);
}
fn sides(n:vec3f)->mat3x3f{
  let s=select(-1.,1.,n.z>=0.);let a=-1./(s+n.z);let b=n.x*n.y*a;
  return mat3x3f(vec3f(1.+s*n.x*n.x*a,s*b,-s*n.x),vec3f(b,s+n.y*n.y*a,-n.y),n);
}
fn around(n:vec3f)->vec3f{
  let u=chance();let a=chance()*2.*PI;let r=sqrt(u);
  return normalize(sides(n)*vec3f(r*cos(a),r*sin(a),sqrt(max(1.-u,0.))));
}
/** The share of the sun that arrives. The map of the game knows leaves, people and vehicles, and the triangles know the houses beyond it. */
fn sunAt(p:vec3f,n:vec3f)->vec3f{
  // No map of the sun knows the walls of a room.
  if(roomOf(p)>=0){return vec3f(0);}
  if(now.beam.w<.5){return vec3f(0);}
  let u=sqrt(chance())*.00465;let a=chance()*2.*PI;
  let to=normalize(sides(now.sun.xyz)*vec3f(u*cos(a),u*sin(a),1.));
  if(dot(n,to)<=0.){return vec3f(0);}
  let q=now.shade*vec4f(p+n*.05,1);let e=min(q.xyz,1.-q.xyz);
  if(min(e.x,min(e.y,e.z))>0.){
    let size=vec2f(textureDimensions(sunMap));
    let d=textureLoad(sunMap,vec2i((vec2f(q.x,1.-q.y)*size)+vec2f(chance(),chance())-.5),0);
    if(select((q.z>d+.00002),(q.z<d-.00002),(now.reversed>.5))){return vec3f(0);}
  }
  if(strike(p+n*.01,to,2000.,true).at>=0){return vec3f(0);}
  return now.beam.rgb*now.sun.w;
}
fn fresnel(f0:vec3f,c:f32)->vec3f{return f0+(1.-f0)*pow(clamp(1.-c,0.,1.),5.);}
/** How much a rough mirror sends from l to v, times the angle. */
fn sheen(n:vec3f,v:vec3f,l:vec3f,alpha:f32,f0:vec3f)->vec3f{
  let h=normalize(v+l);let nl=max(dot(n,l),0.);let nv=max(dot(n,v),1e-3);let nh=max(dot(n,h),0.);
  let a=alpha*alpha;let b=nh*nh*(a-1.)+1.;let d=a/(PI*b*b);
  let g=.5/(nl*sqrt(nv*nv*(1.-a)+a)+nv*sqrt(nl*nl*(1.-a)+a)+1e-5);
  return fresnel(f0,max(dot(v,h),0.))*(d*g*nl);
}
/** A face of a rough mirror that the eye can see. */
fn facet(v:vec3f,alpha:f32)->vec3f{
  let s=normalize(vec3f(alpha*v.x,alpha*v.y,v.z));let l=s.x*s.x+s.y*s.y;
  let t=select(vec3f(1,0,0),vec3f(-s.y,s.x,0)/sqrt(max(l,1e-9)),l>1e-7);let b=cross(s,t);
  let r=sqrt(chance());let a=2.*PI*chance();let x=r*cos(a);var y=r*sin(a);let k=.5*(1.+s.z);
  y=(1.-k)*sqrt(max(1.-x*x,0.))+k*y;
  let h=x*t+y*b+sqrt(max(1.-x*x-y*y,0.))*s;
  return normalize(vec3f(alpha*h.x,alpha*h.y,max(h.z,1e-4)));
}
/** What stands where a ray ends. */
struct Place {n:vec3f, albedo:vec3f}
fn placeAt(k:i32,way:vec3f,p:vec3f)->Place{
  let a=shapes[k*3];var n=normalize(cross(shapes[k*3+1].xyz,shapes[k*3+2].xyz));
  if(dot(n,way)>0.){n=-n;}
  var c=vec3f(.19,.185,.175);
  if(a.w>=0.){let b=floor(a.w/65536.);let g=floor((a.w-b*65536.)/256.);c=vec3f(a.w-b*65536.-g*256.,g,b)/255.;c=c*c*.9;}
  else if(a.w<-1.5){c=vec3f(.05,.085,.025);}
  else if(now.ground.w>.5){
    let across=f32(textureDimensions(streets).y);let q=clamp((p.xz-now.ground.xy)/now.ground.z,vec2f(0),vec2f(across-1.));
    c=textureLoad(streets,vec2i(vec2f(q.x+select(0.,across,abs(n.y)<.5),q.y)),0).rgb;c*=c;
  }
  if(roomOf(p+n*.1)>=0){return Place(n,c);}
  c*=1.-now.rain*max(n.y,0.)*.4;
  return Place(n,mix(c,vec3f(.78,.8,.84),now.snow*smoothstep(.3,.8,n.y)));
}
/** Light of the sun and the lamps that a dull place gets. */
fn lit(p:vec3f,n:vec3f)->vec3f{
  var e=sunAt(p,n);
  if(e.r+e.g+e.b>0.){e*=max(dot(n,now.sun.xyz),0.);}
  let lamp=lampAt(p,n);
  if(lamp.far>0.){
    let c=max(dot(n,lamp.way),0.);
    if(c>0.&&strike(p+n*.01,lamp.way,lamp.far-.35,true).at<0){e+=lamp.light*c;}
  }
  return e/PI;
}
/** The light for a ray from p that meets nothing. Far below the street that is a hole among the triangles, as the bed of a track, and no sky: a floor of stone
 * mirrored a blue one there. It gets the mean of its hall. */
fn beyond(p:vec3f,way:vec3f,mirrored:bool)->vec3f{
  if(now.deep.x>.5){
    let room=roomOf(p);
    if(room<0){return vec3f(0);}
    return lamps[i32(now.rooms.x)+room*${ROOM}+3].rgb/PI;
  }
  return skyAt(way)*select(1.,lidAt(way),mirrored);
}
/** All the light that comes to a place against the way of a ray. */
fn follow(start:vec3f,first:vec3f,mirrored:bool,pane:f32)->vec3f{
  var p=start;var way=first;var left=vec3f(1);var sum=vec3f(0);
  for(var i=0;i<i32(now.bounces);i++){
    let hit=strike(p,way,1500.,false);
    if(hit.at<0||p.y+way.y*hit.far>now.deep.y){sum+=left*beyond(p,way,mirrored&&i==0);break;}
    let there=placeAt(hit.at,way,p+way*hit.far);p+=way*hit.far+there.n*.004;
    // Scattered light has already asked the windows themselves.
    if(mirrored&&i==0){sum+=held(paneAt(p),pane);}
    left*=there.albedo;
    sum+=left*lit(p,there.n);
    let q=clamp(max(left.r,max(left.g,left.b))*1.6,.02,1.);
    if(i>0){if(chance()>q){break;}left/=q;}
    way=around(there.n);
  }
  return sum;
}
fn clean(c:vec3f)->vec3f{return select(vec3f(0),min(c,vec3f(4e3)),c>=vec3f(0));}
fn held(c:vec3f,most:f32)->vec3f{return c*min(1.,most/max(lum(c),1e-4));}

@compute @workgroup_size(8,8) fn main(@builtin(global_invocation_id) id:vec3u){
  let at=vec2u(id.x,id.y+u32(now.row));let size=vec2u(now.size);
  if(at.x>=size.x||at.y>=size.y||id.y>=u32(now.rows)){return;}
  let i=at.y*size.x+at.x;seed=mixed(i+mixed(at.y));order=0u;
  if(now.sample<.5){dull[i]=vec4f(0);shiny[i]=vec4f(0);paint[i]=vec4f(0);glow[i]=vec4f(0);faces[i]=vec4f(0);}
  let k=i32(now.corner);let d=textureLoad(depths,at,k);let own=textureLoad(glows,at,k).rgb;let way=textureLoad(ways,at,k).xyz;
  let there=select((d<1.),(d>0.),(now.reversed>.5));
  glow[i]+=vec4f(min(own,vec3f(64)),0);
  let ndc=vec2f((f32(at.x)+PLACES[k].x)/now.size.x*2.-1.,1.-(f32(at.y)+PLACES[k].y)/now.size.y*2.);
  let h=now.seen*vec4f(ndc,d,1);let p=h.xyz/h.w;
  if(!there||abs(way.z)<.005){paint[i]+=vec4f(0,0,0,select(0.,distance(p,now.eye.xyz),there));return;}
  let albedo=min(textureLoad(colours,at,k).rgb,vec3f(.95));
  // Glass before a room has its own distance, and the depth is that of the room.
  let sheet=abs(way.z)>=63.;let ahead=abs(way.z)-64.;
  var finish=select(abs(way.z),.01,sheet);let leaf=finish>=31.;finish-=select(0.,32.,leaf);
  let steps=floor(finish/2.);let metal=clamp(steps/7.,0.,1.);let rough=clamp(finish-steps*2.,.02,1.);
  let to=p-now.eye.xyz;let far=length(to);let v=-to/far;
  var n=normalize(vec3f(way.xy,sign(way.z)*sqrt(max(1.-dot(way.xy,way.xy),0.))));
  // A sheet that was drawn the wrong way round still shows this side.
  if(dot(n,v)<-.3){n=-n;}
  if(dot(n,v)<.02){n=normalize(n+v*(.02-dot(n,v)));}
  let q=p+v*far*.0004+n*(.004+far*.0006);
  let front=select(q,now.eye.xyz-v*min(ahead,far)+n*.05,sheet);
  let glass=rough<.0205;
  // Lamps in paint and glass are held as in lamplight.ts, and a shop window in them is no brighter than the window itself. On the front and the
  // doors of a tram they burnt as brightly as on the wet road.
  let upright=glass||n.y<.5;
  let base=albedo*(1.-metal);let f0=mix(vec3f(select(.04,.1,glass)),albedo,metal);let alpha=max(rough*rough,.0009);
  paint[i]+=vec4f(base,far);faces[i]+=vec4f(n,rough);
  // Sun and lamps straight from here.
  var e=vec3f(0);var s=vec3f(0);
  let sun=sunAt(q,n);
  if(lum(sun)>0.){e+=sun*max(dot(n,now.sun.xyz),0.)/PI;s+=sun*sheen(n,v,now.sun.xyz,max(alpha,.003),f0);}
  if(leaf&&dot(n,now.sun.xyz)<0.){e+=sunAt(p-n*(.004+far*.0006),-n)*max(-dot(n,now.sun.xyz),0.)/PI*.7;}
  let lamp=lampAt(q,n);
  if(lamp.far>0.){
    let c=max(dot(n,lamp.way),0.);
    if(c>0.&&strike(q,lamp.way,lamp.far-.35,true).at<0){
      e+=lamp.light*c/PI;
      // The mirrored ray below meets the windows by itself. Asked here as well, they turned wet stone white.
      if(lamp.size<SHEET){let shine=lamp.light*sheen(n,v,lamp.way,clamp(alpha+lamp.size/lamp.far*.5,.002,1.),f0);s+=select(held(shine,12.),shine/(1.+3.*max(shine.r,max(shine.g,shine.b))),upright);}
    }
  }
  // Then one ray for all that comes from around, either scattered or mirrored.
  let f=fresnel(f0,dot(n,v));let shine=lum(f)*(1.-rough*.5);let part=clamp(shine/(shine+lum(base)+1e-4),.08,.92);
  // What is smooth shows every grain of its mirror, so there both rays go each time.
  // A shop window is as bright as all its lamps together. In glass it would burn a white patch.
  let glossy=rough<.3;let mirrors=chance()<part;let share=select(part,1.,glossy);let rest=select(1.-part,1.,glossy);
  if(mirrors||glossy){
    let m=sides(n);let face=m*facet(normalize(transpose(m)*v),alpha);let r=reflect(-v,face);let c=dot(n,r);
    if(c>0.){
      let a=alpha*alpha;let g=2.*c/(c+sqrt(a+(1.-a)*c*c));
      s+=held(follow(front,r,true,select(16.,1.,upright)),select(16.,4.,upright))*fresnel(f0,max(dot(v,face),0.))*g/share;
    }
  }
  if(!mirrors||glossy){
    var side=n;
    if(leaf&&chance()<.4){side=-n;}
    e+=held(follow(select(q,p-n*(.004+far*.0006),dot(side,n)<0.),around(side),false,0.),24.)/rest;
  }
  // The air between lies over all of it.
  let air=exp(-far*far*now.haze.w*now.haze.w);glow[i]=vec4f(glow[i].rgb-min(own,vec3f(64))*(1.-air)+now.haze.rgb*(1.-air),glow[i].w);
  // Only what is smooth turns into a mirror at a flat angle. Taken from rough plaster too, a long ceiling lost half of its light.
  let lost=f0+(max(vec3f(1.-rough),f0)-f0)*pow(1.-clamp(dot(n,v),0.,1.),5.);
  e=clean(e*(1.-lum(lost)*(1.-metal)))*air;s=clean(s)*air;
  dull[i]+=vec4f(e*base,lum(e)*lum(e));shiny[i]+=vec4f(s,0);glow[i].w+=lum(s)*lum(s);
}
`
/** Evens out what is still grainy, less with every sample. Light that a surface scatters is told apart from its colour, so no texture is lost. */
export const SETTLE=HEAD+`
@group(0) @binding(1) var<storage,read> dull:array<vec4f>;
@group(0) @binding(2) var<storage,read> shiny:array<vec4f>;
@group(0) @binding(3) var<storage,read> paint:array<vec4f>;
@group(0) @binding(4) var<storage,read> glow:array<vec4f>;
@group(0) @binding(5) var<storage,read> faces:array<vec4f>;
@group(1) @binding(0) var lightIn:texture_2d<f32>;
@group(1) @binding(1) var shineIn:texture_2d<f32>;
@group(1) @binding(2) var lightOut:texture_storage_2d<rgba16float,write>;
@group(1) @binding(3) var shineOut:texture_storage_2d<rgba16float,write>;
struct Step {wide:f32, a:f32, b:f32, c:f32}
@group(1) @binding(4) var<uniform> step_:Step;
fn index(p:vec2i)->u32{return u32(p.y)*u32(now.size.x)+u32(p.x);}

@compute @workgroup_size(8,8) fn begin(@builtin(global_invocation_id) id:vec3u){
  if(any(vec2f(id.xy)>=now.size)){return;}
  let i=index(vec2i(id.xy));let n=now.count;let c=paint[i].rgb;
  let e=dull[i].rgb/max(c,vec3f(1e-3*n));let s=shiny[i].rgb/n;
  // The spread of the mean says how far a point may be off.
  let el=lum(e);let sl=lum(s);
  let ev=max(dull[i].w/n-el*el,0.)/max(n-1.,1.);let sv=max(glow[i].w/n-sl*sl,0.)/max(n-1.,1.);
  textureStore(lightOut,id.xy,vec4f(min(e,vec3f(6e4)),min(select(ev,el*el,n<4.),6e4)));textureStore(shineOut,id.xy,vec4f(min(s,vec3f(6e4)),min(select(sv,sl*sl,n<4.),6e4)));
}
fn spread(map:texture_2d<f32>,p:vec2i)->f32{
  var sum=0.;var all=0.;let last=vec2i(now.size)-1;
  for(var y=-1;y<=1;y++){for(var x=-1;x<=1;x++){let w=f32((2-abs(x))*(2-abs(y)));sum+=w*textureLoad(map,clamp(p+vec2i(x,y),vec2i(0),last),0).w;all+=w;}}
  return sum/all;
}
@compute @workgroup_size(8,8) fn even(@builtin(global_invocation_id) id:vec3u){
  if(any(vec2f(id.xy)>=now.size)){return;}
  let p=vec2i(id.xy);let i=index(p);let n=now.count;let e=textureLoad(lightIn,p,0);let s=textureLoad(shineIn,p,0);
  if(dot(faces[i].xyz,faces[i].xyz)<.01){textureStore(lightOut,p,e);textureStore(shineOut,p,s);return;}
  let normal=normalize(faces[i].xyz);let rough=faces[i].w/n;let far=paint[i].w/n;
  let es=2.2*sqrt(spread(lightIn,p))+1e-4;let ss=2.*sqrt(spread(shineIn,p))+1e-4;let el=lum(e.rgb);let sl=lum(s.rgb);
  let kernel=array<f32,3>(1.,.6667,.1667);var ea=e;var ew=1.;var sa=s;var sw=1.;let last=vec2i(now.size)-1;let jump=i32(step_.wide);
  let pixel=far*step_.a;
  for(var y=-2;y<=2;y++){for(var x=-2;x<=2;x++){
    if(x==0&&y==0){continue;}
    let q=p+vec2i(x,y)*jump;
    if(any(q<vec2i(0))||any(q>last)){continue;}
    let k=index(q);let own=faces[k];
    if(dot(own.xyz,own.xyz)<.01){continue;}
    let c=max(dot(normal,normalize(own.xyz)),0.);let away=abs(paint[k].w/n-far)/(pixel*length(vec2f(f32(x),f32(y)))*f32(jump)*6.+far*.002+1e-3);
    let near=kernel[abs(x)]*kernel[abs(y)]*exp(-away);
    let f=textureLoad(lightIn,q,0);let g=textureLoad(shineIn,q,0);
    let w=near*pow(c,48.)*exp(-abs(lum(f.rgb)-el)/es);
    ea+=vec4f(f.rgb*w,f.w*w*w);ew+=w;
    let r=near*pow(c,mix(220.,48.,rough))*exp(-abs(lum(g.rgb)-sl)/ss)*exp(-abs(own.w/n-rough)*12.)*smoothstep(.0,.12,rough);
    sa+=vec4f(g.rgb*r,g.w*r*r);sw+=r;
  }}
  textureStore(lightOut,p,vec4f(ea.rgb/ew,ea.w/(ew*ew)));textureStore(shineOut,p,vec4f(sa.rgb/sw,sa.w/(sw*sw)));
}
@compute @workgroup_size(8,8) fn finish(@builtin(global_invocation_id) id:vec3u){
  if(any(vec2f(id.xy)>=now.size)){return;}
  let p=vec2i(id.xy);let i=index(p);let n=now.count;let far=select(paint[i].w/n,6e4,paint[i].w<=0.);
  let c=textureLoad(lightIn,p,0).rgb*paint[i].rgb/n+textureLoad(shineIn,p,0).rgb;
  // A camera develops the shade of a sunny street lighter than it is. Only the light is evened, so walls and stones keep their contrast.
  // What shines by itself or shows a picture of its own, as water does, lies in no shade. Lifted too, a lake was twice as bright as its shore.
  let falls=lum(textureLoad(lightIn,p,0).rgb);let lift=select(1.,pow(clamp(falls/now.gain.y,.05,20.),-now.gain.z),paint[i].w>0.&&now.gain.y>0.);
  // What the game has drawn itself, water above all, holds the light of its own street, so it is developed as there. Opened as far as the traced shore,
  // a lake mirrored its trees brighter than they are.
  let drawn=select(clamp(1.-length(faces[i].xyz)/n,0.,1.),0.,paint[i].w<=0.);
  textureStore(lightOut,p,vec4f(min(c*lift*now.gain.x+glow[i].rgb/n*mix(now.gain.x,min(now.gain.x,now.gain.w),drawn),vec3f(6e4)),min(far,6e4)));
}
/** What a light meter reads at points spread over the picture: its light, the light that falls there, the colour of the paint and the metres. */
@group(1) @binding(5) var<storage,read_write> points:array<vec4f>;
@compute @workgroup_size(8,8) fn meter(@builtin(global_invocation_id) id:vec3u){
  let p=vec2i((vec2f(id.xy)+.5)/32.*now.size);let i=index(p);let n=now.count;let seen=textureLoad(lightIn,p,0);
  let falls=lum(dull[i].rgb/max(paint[i].rgb,vec3f(1e-3*n)));
  points[id.y*32u+id.x]=vec4f((lum(dull[i].rgb)+lum(shiny[i].rgb)+lum(glow[i].rgb))/n,falls,lum(paint[i].rgb)/n,select(-1.,seen.w,paint[i].w>0.));
}
`
