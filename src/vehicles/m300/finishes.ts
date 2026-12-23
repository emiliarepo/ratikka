import * as T from 'three'
import type {Vector3Tuple as Point} from 'three'
import type {Batch} from '../artic/geometry.js'
import type {MetroStock} from '../metro-stock.js'

const sides=[-1,1],white=0xfaffff

export function printSide({strip}:Batch,side:number,y:number,z:number,w:number,h:number,uv:[number,number,number,number],distance=1.6){
  const row=(dy:number):Point[]=>sides.map(dir=>[side*distance,y+dy,z-side*dir*w/2])
  strip(white,row(-h/2),row(h/2),'print',uv)
}

export function bicycle(kit:Batch,side:number,z:number){
  const dot=(u:number,v:number)=>{
    const row=(s:number):Point[]=>Array.from({length:5},(_,k)=>{
      const t=k*Math.PI/4
      return [side*1.6,1.715+v+s*.018*Math.sin(t),z+u+.018*Math.cos(t)]
    })
    kit.strip(white,row(-1),row(1))
  }
  for(const a of [-.40,.40]){
    for(let n=0;n<18;n++)dot(a+.25*Math.cos(n*Math.PI/9),.25*Math.sin(n*Math.PI/9))
  }
  for(let n=0;n<7;n++){
    const f=n/7
    dot(-.40+.40*f,0)
    dot(.4-.19*f,.52*f)
    dot(-.4+.59*f,.31*f)
    dot(-.21*f,.56*f)
    dot(.22-.42*f,.31)
  }
  for(let n=0;n<4;n++){dot(-.31+.062*n,.54);dot(.15+.06*n,.52)}
}

export function signUV(i:number):[number,number,number,number]{
  return [(320+i*112)/768,.50,(432+i*112)/768,312/512]
}

export function finishes(near: boolean,stock:MetroStock = 'M300') {
  const canvas = typeof document === 'undefined' ? undefined : document.createElement('canvas');
  if (canvas) {
    canvas.width = 768;
    canvas.height = 512;
  }
  const map = canvas ? new T.CanvasTexture(canvas) : new T.Texture();
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const attrs = { side: T.DoubleSide, vertexColors: true };
  const paint = new T.MeshPhongMaterial({ ...attrs, shininess: 42, specular: 0x303338 });
  /** How much the lamps of a platform light the train, from 0 to 1. The walls beside it have a fixed brightness. */
  const lamps = { value: 0 };
  const lit = (shader: T.WebGLProgramParametersWithUniforms) => {
    shader.uniforms.stationLamps = lamps;
    shader.fragmentShader = 'uniform float stationLamps;\n' + shader.fragmentShader.replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
      float lampward = dot(normal, (viewMatrix * vec4(0., 1., 0., 0.)).xyz);
      reflectedLight.indirectDiffuse = max(reflectedLight.indirectDiffuse, diffuseColor.rgb * stationLamps * (.45 + .14 * lampward));`,
    );
  };
  paint.onBeforeCompile = lit;
  const glass = near
    ? new T.MeshPhongMaterial({
        ...attrs,
        transparent: true,
        opacity: 0.26,
        depthWrite: false,
        shininess: 95,
        specular: 0x9daeae,
      })
    : paint;
  glass.forceSinglePass = true;
  if (near) glass.onBeforeCompile = (shader) => {
    lit(shader);
    shader.vertexShader = 'varying vec3 paneView;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      vec3 eye = -modelViewMatrix[3].xyz * mat3(modelViewMatrix);
      bool outside = abs(position.x) > 1.49 && eye.x * sign(position.x) > 1.6
        || abs(position.z) > 10.25 && eye.z * sign(position.z) > 10.78;
      paneView = outside ? eye - position : vec3(0.);
      `,
    );
    shader.fragmentShader = 'varying vec3 paneView;\n' + shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      if (dot(paneView,paneView) > .001) {
        float rise = normalize(paneView).y;
        float grazing = 1. - abs(dot(normal,normalize(vViewPosition)));
        outgoingLight *= .5 + smoothstep(-.06,.02,-rise);
        outgoingLight += vec3(.022, .032, .046) * (1.-smoothstep(.0,.038,abs(rise+.061)));
        diffuseColor.a = .67 + .28 * grazing;
      }
      #include <opaque_fragment>
      `,
    );
  };
  const glow = new T.MeshBasicMaterial(attrs);
  const lining = 'varying vec3 liningPoint; varying float mirroredStrip; varying vec3 reflected;\n';
  glow.onBeforeCompile = (shader) => {
    shader.vertexShader = lining + shader.vertexShader.replace(
      '#include <color_vertex>',
      `
   #include <color_vertex>
   liningPoint = position;
   vec3 localEye = -modelViewMatrix[3].xyz * mat3(modelViewMatrix);
   reflected = reflect(normalize(position-localEye), normal);
   float path = 2.09 / max(.3, localEye.y - 1.1);
   mirroredStrip = position.x + (position.x - localEye.x) * path;
   float ambient = .81 + .13 * normal.y + .08 * normal.x;
   float pool = .92 + .08 * cos(position.z * 1.8);
   vColor.rgb *= position.y > 3.15 || position.y < 1.65 && abs(position.z) > 10.67
    ? 1. : ambient * pool * (.76 + .24 * smoothstep(1.1, 2.45, position.y));
  `,
    );
    shader.fragmentShader = lining + shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      float x = abs(liningPoint.x), y = liningPoint.y;
      float lamp = .94 + .06 * cos(liningPoint.z * 1.9);
      if (abs(y - 1.10) < .002) {
        float openFloor = 1. - smoothstep(.26, .8, x);
        float highlight = 1. - smoothstep(.01, .59, abs(abs(mirroredStrip)-1.01));
        outgoingLight *= .33 + .51 * openFloor;
        outgoingLight += vec3(.092, .083, .066) * openFloor * highlight * lamp;
      } else if (abs(y - 3.251) < .002 && x < .58) {
        outgoingLight *= .48 + .26 * x;
        outgoingLight += vec3(.36, .34, .3) * lamp * (1. - smoothstep(0., .076, abs(x - .46)));
      } else if (y > 1.15 && y < 3.175 && abs(liningPoint.z) < 10.67) {
        outgoingLight *= lamp * (.7 + .30 * smoothstep(1.15, 2.25, y));
        float seat = smoothstep(.34,.52,outgoingLight.r - outgoingLight.g);
        float steel = smoothstep(.18,.36,outgoingLight.g) * step(outgoingLight.r,outgoingLight.b);
        float stripX = liningPoint.x + reflected.x * (3.19-y) / max(.035,reflected.y);
        float light = 1. - smoothstep(.02,.23,abs(abs(stripX)-1.01));
        float edge = 1. - smoothstep(.015,.22,abs(reflected.z-.54));
        outgoingLight += (lamp * light * .33 + edge * .19) * (seat + steel);
        outgoingLight *= 1. - steel * .37 * smoothstep(.25,.68,abs(reflected.x));
      }
      #include <opaque_fragment>
      `,
    );
  };
  const materials = { paint, glass, glow, print: new T.MeshBasicMaterial({ ...attrs, map, alphaTest: .39 }) };
  function setDestination(line: string, fi: string, sv: string) {
    const c = canvas?.getContext('2d');
    if (!c) return;
    c.fillStyle = stock==='M100'?'#0c1722':'#11191e';
    c.fillRect(0,0,768,256);
    c.textBaseline='middle';
    c.fillStyle='#f8fdff';
    c.shadowColor=stock==='M100'?'#9cbcff':'#d0e7ff';
    c.shadowBlur=stock==='M300'?3:18;
    c.font='bold 171px Arial';
    c.fillText(line,11,101,149);
    c.font='bold 102px Arial';
    for(const [i,name] of [fi,sv].entries()){
      const width=Math.min(570,name.length*47);
      c.fillText(name.toUpperCase(),180,54+91*i,width);
    }
    c.shadowBlur=0;
    c.fillStyle='rgba(16, 32, 54, .72)';
    const grid=stock==='M100'?9:6;
    const gap=stock==='M100'?2.4:1.55;
    for(let i=grid;i<768;i+=grid)c.fillRect(i,0,gap,200);
    for(let i=grid;i<200;i+=grid)c.fillRect(0,i,768,gap);
    c.clearRect(0,200,768,56);
    c.fillStyle='white';
    c.strokeStyle='white';
    c.lineWidth=2;
    c.beginPath();
    c.arc(35,228,17,0,Math.PI*2);
    c.stroke();
    for(let k=0;k<8;k++){
      c.beginPath();
      c.arc(35+21*Math.cos(k*Math.PI/4),228+21*Math.sin(k*Math.PI/4),4,0,Math.PI*2);
      c.stroke();
    }
    c.fillRect(77,205,2,47);
    c.font='bold 25px Arial';
    c.fillText('HSL',99,217);
    c.fillText('HRT',99,240);
    c.font = 'bold 49px Arial';
    c.textAlign='center';
    for (let i=0;i<4;i++){
      const label=stock==='M300'?'309-'+'ABCD'[i]:String((stock === 'M100' ? 147 : 205)+i);
      c.fillText(label,376+112*i,230,102);
    }
    c.textAlign='left';
    c.fillStyle='#a5a9aa';
    c.font='italic bold 34px Arial';
    c.fillText('CAF',244,229,66);
    c.fillStyle='#094198';
    c.fillRect(182,202,52,52);
    c.fillStyle='#ffcb31';
    c.fillRect(197,218,22,4);
    for(const x of [198,206,214])c.fillRect(x,213,3,7);
    c.fillStyle='#fafafa';
    c.fillRect(193,232,30,5);
    for(let i=0;i<5;i++){
      c.beginPath();
      c.arc(188+10*i,242,5,0,Math.PI*2);
      c.fill();
    }
    c.fillRect(183,242,50,12);
    c.fillStyle = '#10100d';
    c.fillRect(0, 256, 768, 128);
    c.fillStyle = '#ffb51f';
    c.font = 'bold 84px monospace';
    c.textAlign = 'center';
    c.fillText(fi === 'Ei liikenteessä' ? fi.toUpperCase() : line + ' ' + fi.toUpperCase(), 384, 325, 719);
    c.textAlign = 'left';
    c.fillStyle = '#f2f2eb';
    c.fillRect(0, 384, 768, 128);
    c.fillStyle = '#12569a';
    c.fillRect(0, 384, 768, 24);
    c.fillRect(0, 404, 112, 108);
    c.fillRect(656, 404, 112, 108);
    c.fillStyle = '#fff';
    c.font = 'bold 35px Arial';
    c.fillText('112', 24, 462);
    c.fillText('HSL', 674, 462);
    c.fillStyle = '#1f4a71';
    c.font = 'bold 22px Arial';
    c.fillText('Hätätilanteessa', 137, 439);
    c.fillText('I en nödsituation', 393, 439);
    c.font = '18px Arial';
    c.fillText('Ota yhteys kuljettajaan', 137, 477);
    c.fillText('Kontakta föraren', 393, 477);
    if (stock!=='M300') {
      c.fillStyle='#114979';
      c.fillRect(0,384,112,128);
      c.fillStyle='#ecf7ff';
      c.fillRect(0,414,96,98);
      c.fillStyle='white';
      c.font='bold 15px Arial';
      c.fillText('HSL   HRT',8,400);
      c.fillStyle='#f14b11';
      c.fillRect(23,420,48,38);
      c.fillStyle='white';
      c.textAlign='center';
      c.font='bold 31px Arial';
      c.fillText(line,47,442,44);
      c.fillStyle='#14364b';
      c.font='bold 14px Arial';
      c.fillText(fi,47,477,88);
      c.font='13px Arial';
      c.fillText(sv,47,496,88);
      c.textAlign='left';
    }
    map.needsUpdate = true;
  }
  return { materials, map, setDestination, lamps };
}
export type Materials = ReturnType<typeof finishes>['materials'];

// The seated camera rides in the leading car. Only its fixed batches need these variants.
export function saloonLighting(body: T.Group, materials: Materials) {
  const lining = materials.glow.clone();
  const panes = materials.glass.clone();
  const tunnel = new T.Vector2();
  lining.onBeforeCompile = (shader, renderer) => {
    materials.glow.onBeforeCompile(shader, renderer);
    shader.uniforms.tunnel = { value: tunnel };
    shader.vertexShader = 'uniform vec2 tunnel;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      // Bore fixtures alternate sides every 18 m. Fade well before the next bay.
      float s = tunnel.x - position.z;
      float lamp = floor(s / 18. + .5);
      float side = 1. - 2. * mod(lamp, 2.);
      float spill = 1. - smoothstep(0., 6., abs(s - lamp * 18.));
      spill *= smoothstep(-1.6, 1.6, side * position.x);
      if (position.y > 1.3 && position.y < 3.15 && position.z > -8.1 && position.z < 10.6)
        vColor.rgb += tunnel.y * spill * (vColor.rgb + .13) * vec3(.38, .24, .12);
      `,
    );
  };
  panes.onBeforeCompile = (shader) => {
    shader.uniforms.tunnel = { value: tunnel };
    shader.vertexShader = 'varying vec2 reflection;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      // Inverse rigid transform of the eye into car space.
      vec3 eye = -modelViewMatrix[3].xyz * mat3(modelViewMatrix);
      // Project the mirrored ceiling strips (|x| = 1.01, y = 3.19) onto the pane.
      float gap = abs(position.x - eye.x);
      vec2 height = (3.19 - eye.y) * gap / (gap + vec2(.521, 2.541));
      reflection = abs(position.x) > 1.52 && position.z > -8.1 ? position.y - eye.y - height : vec2(1.);
      `,
    );
    shader.fragmentShader = 'uniform vec2 tunnel; varying vec2 reflection;\n' + shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      vec2 strip = 1. - smoothstep(vec2(.025, .004), vec2(.085, .018), abs(reflection));
      outgoingLight += tunnel.y * dot(strip, vec2(.14, .10)) * vec3(.9, .97, 1.);
      #include <opaque_fragment>
      `,
    );
  };
  const fixed = body.children.filter((child): child is T.Mesh => child instanceof T.Mesh);
  return {
    update(s: number, darkness: number) {
      const changed = Boolean(tunnel.y) !== Boolean(darkness);
      tunnel.set(s, darkness);
      if (!changed) return;
      for (const mesh of fixed) {
        if (mesh.material === materials.glow || mesh.material === lining)
          mesh.material = darkness ? lining : materials.glow;
        if (mesh.material === materials.glass || mesh.material === panes)
          mesh.material = darkness ? panes : materials.glass;
      }
    },
    dispose() {
      lining.dispose();
      panes.dispose();
    },
  };
}
