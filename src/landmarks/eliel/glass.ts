// A continuous reflection across the public faces. The differences between
// the panes come from the room and blind behind each one, in local space.
import * as T from 'three'

export function glazing(dusk: T.IUniform<number>){
  const mat=new T.MeshPhongMaterial({side:T.DoubleSide,vertexColors:true,
    specular:0x263031,shininess:47})
  mat.customProgramCacheKey=()=> 'eliel-office-1'
  mat.onBeforeCompile=shader=>{
    shader.uniforms.evening=dusk
    shader.vertexShader=`
      varying vec3 eWorld;
      varying vec2 ePane;
    `+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      eWorld=(modelMatrix*vec4(position,1.)).xyz;
      ePane=uv;
    `)
    shader.fragmentShader=`
     varying vec3 eWorld;
     varying vec2 ePane;
     uniform float evening;
    `+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 vToEye=normalize(cameraPosition-eWorld);
      vec3 nWorld=inverseTransformDirection(normal,viewMatrix);
      vec3 reflected=reflect(-vToEye,nWorld);
      float rim=pow(1.-clamp(dot(nWorld,vToEye),0.,1.),3.);
      float phi=atan(reflected.z,reflected.x);
      float blocks=floor(phi*9.);
      float top=.09+.16*fract(sin(blocks*5.4)*917.51)-.003*eWorld.y;
      float angleY=reflected.y;
      float sky=smoothstep(top-.019,top+.011,angleY);
      float horizon=1.-smoothstep(.0,.54,abs(angleY));
      vec3 elielMirror=mix(vec3(.020,.050,.064),vec3(.155,.285,.37)+vec3(.17,.14,.12)*horizon,sky);
      float mullion=fract(phi*31.3);
      float band=fract(5.*angleY-.038*eWorld.y);
      float grid=smoothstep(.04,.08,min(mullion,band))*(1.-smoothstep(.72,.79,band));
      elielMirror+=mix(vec3(.033,.030,.023),vec3(.19,.109,.04),evening)*(1.-sky)*grid;
      float variant=floor(ePane.x*.5);
      float pane=fract(ePane.x*.5)*2.;
      float y=ePane.y;
      float hash=fract(sin(variant*84.2)*4242.8);
      float blind=1.-smoothstep(.63+.27*hash,.69+.26*hash,y);
      float interior=mix(.65,1.,blind)*(.64+.36*hash);
      float cut=smoothstep(.03,.11,min(min(pane,1.-pane),min(y,1.-y)));
      float slot=smoothstep(.03,.3,y);
      float lit=step(.51,hash);
      bool curtain=abs(nWorld.z)>.85&&eWorld.z>-281.5&&eWorld.y>11.4;
      bool lobby=eWorld.y<10.88;
      float sunblind=.77+.23*step(.23,hash);
      float sideDepth=clamp(dot(vToEye,vec3(.998,0.,-.052))*.065,-.076,.076);
      float rib=(pane+sideDepth)*19.;
      float phase=1.-smoothstep(.1,.75,fwidth(rib));
      float fabric=1.+(.071*sin(rib*6.283)+.042*sin(rib*12.566+.42))*phase;
      float openWidth=step(.81,hash)*.21+smoothstep(.73,.97,hash)*.053;
      float drape=smoothstep(openWidth,openWidth+.021,abs(pane-.46+sideDepth*.5));
      float rail=smoothstep(.22,.235,y)*(1.-smoothstep(.784,.81,y));
      vec3 room=vec3(.52,.265,.092)*lit*evening*(.5+.5*slot);
      float paneGlow=(.22+rim*.30)+.11*smoothstep(.02,.4,angleY);
      outgoingLight=(outgoingLight*interior+room)*(.69+.31*cut)+elielMirror*paneGlow*(1.-.91*evening);
      if(curtain){
        vec3 fold=vec3(.39,.54,.48)*sunblind*fabric*mix(1.,.33,evening);
        float diffuseDay=.56+.44*clamp(dot(nWorld,normalize(vec3(.26,.65,.6))),0.,1.);
        fold+=lit*evening*vec3(.53,.302,.128);
        vec3 reveal=mix(vec3(.007,.026,.043),fold,drape);
        outgoingLight=mix(outgoingLight*.66,reveal*diffuseDay*cut,rail*.68);
        outgoingLight+=elielMirror*vec3(.07,.135,.21)*(.75+.25*grid);
      }else if(lobby){
        float p=(pane+sideDepth*.77)+.12*sin(variant*5.3);
        float mull=step(.087,abs(p-.38));
        float sale=step(.37,hash);
        float interiorGrid=step(.71,y)*(.73+.27*step(.17,abs(p-.72)));
        float bulbs=(1.-smoothstep(.015,.081,abs(y-.795)))*(1.-smoothstep(.006,.129,abs(p-.44)));
        vec3 sun=vec3(.086,.042,.016);
        outgoingLight=outgoingLight*.71+sun*(mull+lit)*(.6*interiorGrid+.33*step(y,.305)*sale)
          +vec3(.74,.50,.246)*bulbs*lit;
        outgoingLight+=vec3(.07,.074,.059)*grid*(1.-evening)*.4;
      }
      #include <opaque_fragment>
    `)
  }
  return mat
}

export function signage(){
  const canvas=document.createElement('canvas')
  canvas.width=1024;canvas.height=256
  const p=canvas.getContext('2d')
  if(!p)throw new TypeError('Canvas 2D context unavailable')
  p.fillStyle='#fffcf1'
  p.textBaseline='middle'
  p.textAlign='left'
  p.save()
  p.font='bold 112px Arial,sans-serif'
  const first=p.measureText('ELIELIN').width
  p.font='112px Arial,sans-serif'
  p.scale(1000/(first+p.measureText('AUKIO 5').width),1)
  p.fillText('AUKIO 5',10+first,68)
  p.font='bold 112px Arial,sans-serif'
  p.fillText('ELIELIN',10,68)
  p.restore()
  p.font='bold 88px Arial,sans-serif'
  p.textAlign='center'
  p.fillText('CAFÉ',135,188)
  p.font='54px Arial,sans-serif'
  p.fillText('Elielinaukio 5 B',525,189)
  p.font='bold 84px Arial,sans-serif'
  p.fillText('5',956,190)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  const mat=new T.MeshBasicMaterial({side:T.DoubleSide,map,alphaTest:.32,toneMapped:false})
  return mat
}
