import {asset} from '../../core/city-url.js'
import * as THREE from 'three';
import { finite, record as isRecord } from '../../core/rc.js';
import type { Palette } from './livery.js';
import { roomFragment, roomUniforms, roomVertex, type Behind } from '../saloon/glass.js';

const saloonBehind: Behind = { seat: 0xe29b38, wall: 0xd4dcdd, heights: [1.62, 1.17, 2.37, 2.55] };

export type Materials = ReturnType<typeof finishes>['materials'];
export type AtlasRegion = readonly [u0: number, v0: number, u1: number, v1: number];

// Only load a supplied original. Neither the mark nor the identity guide is
// part of the repository. No replacement glyphs are drawn in an unbranded build.
let operator: { width: number; height: number; outline: Path2D } | null = null;
export async function loadOperatorMark(url = asset('vehicle-mark.json')) {
  const request = await fetch(url);
  if (!request.ok) return false;
  const record: unknown = await request.json();
  if (record === null) return false;
  if (!isRecord(record)) throw Error('Invalid vehicle decal');
  const { width, height, path } = record;
  if (!finite(width) || width <= 0 || !finite(height) || height <= 0 ||
      typeof path !== 'string' || !path.trim())
    throw Error('Invalid vehicle decal');
  if (Math.abs(width / height - 2.6834) > 0.002) throw Error('Invalid vehicle decal proportions');
  operator = { width, height, outline: new Path2D(path) };
  return true;
}

// The reflection on a pane, and in `diffuseColor.a` how much of it hides what is behind.
const reflection = (stable: boolean, opacity = 'opacity') => `
  vec3 eye = normalize(vViewPosition);
  vec3 ray = inverseTransformDirection(reflect(-eye,normal), viewMatrix);
  ${stable ? `
  // The X34's long panes made a view-dependent Phong contribution
  // switch visibly on a small camera move. Keep the wash in reflection
  // space and leave transmission stable as the camera moves.
  float edge = 1. - clamp(abs(dot(normal, eye)), 0., 1.);
  float grazing = edge*edge*edge;
  float horizon = smoothstep(-.17, .27, ray.y);
  vec3 reflected = mix(vec3(.026,.046,.069), vec3(.23,.36,.49), horizon);
  outgoingLight = vec3(.042,.061,.084) + daylight*reflected*(.16+.42*grazing);
  diffuseColor.a = ${opacity};
  if (!gl_FrontFacing) {
    outgoingLight = vec3(.064,.103,.119);
    diffuseColor.a = .105;
  }` : `
  float rim = pow(1.0-abs(dot(normal,eye)),3.);
  float az = atan(ray.x,ray.z);
  // Continuous multi-harmonic skyline profile so reflections glide smoothly
  // as the tram moves and turns instead of snapping on discrete azimuth steps.
  float roof = .105 + .032*sin(az*5.) + .022*cos(az*11. + 1.3) + .012*sin(az*19.);
  vec3 sky = mix(vec3(.015,.033,.052), vec3(.38,.57,.72), smoothstep(roof-.055,roof+.055,ray.y));
  sky *= 1.-.55*smoothstep(.15,.64,ray.y);
  outgoingLight = min(outgoingLight, vec3(1.1))*.16 + daylight*sky*(.15+rim*.52);
  diffuseColor.a = min(.91,${opacity}+rim*.52);
  if (!gl_FrontFacing) {
    outgoingLight = vec3(.064,.103,.119);
    diffuseColor.a = .105;
  }`}`;

// The same generated atlas supplies destination blinds, fleet markings, and cab instruments.
export function finishes(
  line: string, destination: string, fleetNumber: number, low: boolean, palette: Pick<Palette, 'mark'>,
  stableGlazing = false, behind = saloonBehind,
) {
  const canvas = document.createElement('canvas');
  canvas.width = low ? 512 : 1024;
  canvas.height = low ? 256 : 512;
  const context = canvas.getContext('2d');
  if (!context) throw Error('Cannot draw tram markings without a 2D context');
  const c = context;
  if (low) c.scale(0.5, 0.5);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const text = (s: string | number, x: number, y: number, px: number, w: number, color = 'white') => {
    c.fillStyle = color;
    c.font = 'bold ' + px + 'px Arial, sans-serif';
    c.fillText(String(s), x, y, w);
  };
  const ink = '#133048';
  text(fleetNumber, 172, 270, 142, 320, ink);
  // The ink is a true area mask. Minified mips preserve fractional coverage,
  // even where a loop or the thin HRT strokes occupy less than one pixel.
  if (operator) {
    c.save();
    const scale = 460 / operator.width;
    c.translate(712 - 230, 279 - (operator.height * scale) / 2);
    c.scale(scale, scale);
    c.fillStyle = 'white';
    c.fill(operator.outline);
    c.restore();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  function setService(line: string, destination: string) {
    c.fillStyle = '#080e14';
    c.fillRect(0, 0, 1024, 176);
    text(line, 133, 91, 157, 225, '#fff5d9');
    text(destination, 633, 92, 124, 740, '#fff8e6');
    c.fillStyle = '#070c12';
    for (let x = 0; x < 1024; x += 6) c.fillRect(x, 0, 1, 176);
    for (let y = 0; y < 176; y += 6) c.fillRect(0, y, 1024, 1);
    c.fillStyle = '#0c2437';
    c.fillRect(0, 384, 1024, 128);
    text(line + '   ' + destination, 512, 447, 94, 966, '#e1fbff');
    map.needsUpdate = true;
  }
  setService(line, destination);
  const opts = { side: THREE.DoubleSide, vertexColors: true } satisfies THREE.MaterialParameters;
  const paint = new THREE.MeshPhongMaterial({ ...opts, shininess: 47, specular: 0x25292e });
  const basic = (options: THREE.MeshBasicMaterialParameters = {}) =>
    new THREE.MeshBasicMaterial({ ...opts, toneMapped: false, ...options });
  const glass = new THREE.MeshPhongMaterial({
    ...opts,
    transparent: true,
    opacity: 0.7,
    depthWrite: false,
    shininess: 110,
    specular: 0x687889,
  });
  glass.forceSinglePass = true;
  const daylight = { value: 1 };
  // Directional sky and distant roof silhouettes when the scene has no environment map.
  glass.onBeforeCompile = (shader) => {
    shader.uniforms.daylight = daylight;
    shader.fragmentShader =
      'uniform float daylight;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      ${reflection(stableGlazing)}
      #include <opaque_fragment>`,
      );
  };
  if (stableGlazing) glass.customProgramCacheKey = () => 'x34-stable-glazing';
  // Keep the furnished saloon readable after dusk without adding per-car lights.
  paint.onBeforeCompile = (shader) => {
    shader.uniforms.daylight = daylight;
    shader.uniforms.vehicleAtlas = { value: map };
    shader.uniforms.badgeInk = { value: new THREE.Color(palette.mark) };
    shader.uniforms.calm = { value: stableGlazing ? 1 : 0 };
    Object.assign(shader.uniforms, roomUniforms(behind));
    shader.vertexShader =
      roomVertex.head + 'attribute float surfaceId; varying float vSurface; varying vec3 carPosition;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      carPosition=position; vSurface=surfaceId;${roomVertex.body}`,
      );
    shader.fragmentShader =
      'varying vec3 carPosition; varying float vSurface; uniform float daylight; uniform sampler2D vehicleAtlas; uniform vec3 badgeInk; uniform float calm;\n' +
      roomFragment +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
        #include <color_fragment>
        // Apply the original at its native aspect ratio, before decals receive
        // lighting and shadows. Both sides read left to right from outside.
        vec2 graphic = vec2((.641-carPosition.z)*sign(carPosition.x), carPosition.y-.8305);
        vec2 uvMark = graphic * vec2(.5/.728,.375/.273) + vec2(712./1024.,233./512.);
        vec2 dxMark = dFdx(uvMark), dyMark = dFdy(uvMark);
        if (vSurface > .5 && vSurface < 1.5 && all(lessThan(abs(graphic), vec2(.364, .1365)))) {
          float coverage = textureGrad(vehicleAtlas, uvMark, dxMark, dyMark).a;
          diffuseColor.rgb = mix(diffuseColor.rgb, badgeInk, coverage);
        }
      `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      float cabin=(1.-smoothstep(2.55,2.65,abs(carPosition.z)))*(1.-smoothstep(1.09,1.165,abs(carPosition.x)))*step(.351,carPosition.y)*(1.-step(2.72,carPosition.y));
      outgoingLight+=diffuseColor.rgb*vec3(.64,.62,.56)*cabin*(1.-daylight);
      // Interior surface codes travel in the same byte as the exterior print mask.
      // Anchor grain to the car and fade the weave before it aliases at distance.
      if (vSurface > 5.5) {
        // The glass of a light model, with the saloon that would be behind it.
        vec3 outside = reflectedLight.indirectDiffuse/max(diffuseColor.rgb,vec3(.001));
        vec3 room = saloon(carPosition, outside, vec3(.64,.62,.56)*(1.-daylight));
        if (calm > .5) {${reflection(true, '.7')}
        } else {${reflection(false, '.7')}
          // The house fronts across the street, which the detailed model sees in its mirror. Further off it sees the haze.
          vec3 across = outside*vec3(.21,.21,.2);
          #ifdef USE_FOG
            across = mix(across, fogColor*vec3(.38,.43,.48), smoothstep(50.,95.,length(vViewPosition)));
          #endif
          if (gl_FrontFacing) outgoingLight += across*(1.-smoothstep(.35,.6,ray.y));
        }
        outgoingLight = mix(room, outgoingLight, diffuseColor.a);
        diffuseColor.a = 1.;
      } else if (vSurface > 1.5) {
        vec3 p = carPosition;
        float wash = .5+.5*cos(p.z*4.1 + p.x*1.7);
        float fill = .19 + .12*wash + .12*smoothstep(.72,1.58,p.y);
        vec3 eyeDir = normalize(vViewPosition);
        float grazing = 1.-abs(dot(normal, eyeDir));
        outgoingLight += diffuseColor.rgb * fill * vec3(1.,.96,.89);
        // The sun map covers 74 mm per texel, wider than a key. Model
        // diffuse cabin light on the desk, retaining a soft direct accent.
        if (vSurface > 2.5 && vSurface < 3.5) {
          outgoingLight -= .8*(reflectedLight.directDiffuse + reflectedLight.directSpecular);
          outgoingLight += diffuseColor.rgb * .035 * daylight;
        }
        if (vSurface < 3.5) {
          vec2 cloth = vec2(p.x,p.y+p.z)*172.;
          float footprint = length(fwidth(cloth));
          float clarity = 1.-smoothstep(.10,.38,footprint);
          vec2 thread = sin(6.28318*cloth);
          float grain = fract(52.982*fract(dot(floor(cloth*3.),vec2(.06711,.005837))))-.5;
          float weave = thread.x*thread.y*.12 + thread.y*.05 + grain*.28;
          weave += .055*sin(cloth.x*1.7 + 1.7*sin(cloth.y*.95));
          // Moulded plastic grain is three times finer than the fabric; fade before Nyquist.
          float detail = 1.-smoothstep(.08,.28,3.*footprint);
          outgoingLight *= 1.+(vSurface < 2.5 ? clarity*weave : detail*grain*.22);
          if (vSurface < 2.5) {
            // Double-stitched side panels, measured from the nearest seat centre.
            float u = min(abs(abs(p.x)-.495),abs(abs(p.x)-.926));
            float a = abs(u-.131);
            float seam = 1.-smoothstep(.001,.0035,a);
            float stitch = (1.-smoothstep(.0006,.0017,abs(a-.004))) *
              smoothstep(-.4,.15,sin(cloth.y*3.6));
            float edge = smoothstep(.13,.144,u);
            outgoingLight *= 1.+(1.-smoothstep(1.39,1.43,p.y))*
              (-.13*edge+clarity*(.32*stitch-.36*seam));
          }
          outgoingLight += diffuseColor.rgb*grazing*grazing*.25;
        } else if (vSurface < 4.5) {
          vec3 ray = reflect(-eyeDir,normal);
          float shine = smoothstep(.58,.98,abs(ray.y+.23*ray.x));
          outgoingLight *= .54 + .46*shine;
          outgoingLight += vec3(.42,.48,.52)*shine*shine;
        }
      }
      #include <opaque_fragment>`,
        );
  };
  const materials = {
    paint,
    glass,
    print: basic({ map, alphaTest: 0.36 }),
    glow: basic(),
    head: basic(),
    tail: basic(),
  };
  if (low) materials.glass = paint;
  return { materials, daylight, map, setService };
}
export const sign: AtlasRegion = [0, 0.658, 1, 1],
  fleet: AtlasRegion = [0.01, 0.31, 0.33, 0.64],
  inside: AtlasRegion = [0, 0, 1, 0.25];
