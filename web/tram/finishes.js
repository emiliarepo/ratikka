import * as THREE from 'three';

// Only load a supplied original. Neither the mark nor the identity guide is
// part of the repository. No replacement glyphs are drawn in an unbranded build.
let operator = null;
export async function loadOperatorMark(url = new URL('../city/vehicle-mark.json', import.meta.url)) {
  const request = await fetch(url);
  if (!request.ok) return false;
  const { width, height, path } = await request.json();
  if (Math.abs(width / height - 2.6834) > 0.002) throw Error('Invalid vehicle decal proportions');
  operator = { width, height, outline: new Path2D(path) };
  return true;
}

// The same generated atlas supplies destination blinds, fleet markings, and cab instruments.
export function finishes(line, destination, fleetNumber, low, palette) {
  const canvas = document.createElement('canvas');
  canvas.width = low ? 512 : 1024;
  canvas.height = low ? 256 : 512;
  const c = canvas.getContext('2d');
  if (low) c.scale(0.5, 0.5);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const text = (s, x, y, px, w, color = 'white') => {
    c.fillStyle = color;
    c.font = 'bold ' + px + 'px Arial, sans-serif';
    c.fillText(s, x, y, w);
  };
  c.fillStyle = '#080e14';
  c.fillRect(0, 0, 1024, 176);
  text(line, 133, 91, 157, 225, '#fff5d9');
  text(destination, 633, 92, 124, 740, '#fff8e6');
  c.fillStyle = '#070c12';
  for (let x = 0; x < 1024; x += 6) c.fillRect(x, 0, 1, 176);
  for (let y = 0; y < 176; y += 6) c.fillRect(0, y, 1024, 1);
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
  c.fillStyle = '#0c2437';
  c.fillRect(0, 384, 1024, 128);
  text(line + '   ' + destination, 512, 447, 94, 966, '#e1fbff');
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const opts = { side: THREE.DoubleSide, vertexColors: true };
  const paint = new THREE.MeshPhongMaterial({ ...opts, shininess: 47, specular: 0x25292e });
  const basic = (options = {}) => new THREE.MeshBasicMaterial({ ...opts, toneMapped: false, ...options });
  const glass = new THREE.MeshPhongMaterial({
    ...opts,
    transparent: true,
    opacity: 0.70,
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
      vec3 eye = normalize(vViewPosition);
      vec3 ray = inverseTransformDirection(reflect(-eye,normal), viewMatrix);
      float rim = pow(1.0-abs(dot(normal,eye)),3.);
      float az = atan(ray.x,ray.z);
      float roof = .075 + .09*fract(sin(floor(az*12.))*715.);
      vec3 sky = mix(vec3(.015,.033,.052), vec3(.38,.57,.72),smoothstep(roof-.018,roof+.018,ray.y));
      sky *= 1.-.55*smoothstep(.15,.64,ray.y);
      outgoingLight = outgoingLight*.22 + daylight*sky*(.15+rim*.52);
      diffuseColor.a = min(.91,opacity+rim*.52);
      if (!gl_FrontFacing) {
        outgoingLight = vec3(.064,.103,.119);
        diffuseColor.a = .105;
      }
      #include <opaque_fragment>`,
      );
  };
  // Keep the furnished saloon readable after dusk without adding per-car lights.
  paint.onBeforeCompile = (shader) => {
    shader.uniforms.daylight = daylight;
    shader.uniforms.vehicleAtlas = { value: map };
    shader.uniforms.badgeInk = { value: new THREE.Color(palette.mark) };
    shader.vertexShader =
      'attribute float liveryPanel; varying float vLivery; varying vec3 carPosition;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      carPosition=position; vLivery=liveryPanel;`,
      );
    shader.fragmentShader =
      'varying vec3 carPosition; varying float vLivery; uniform float daylight; uniform sampler2D vehicleAtlas; uniform vec3 badgeInk;\n' +
      shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        // Apply the original at its native aspect ratio, before decals receive
        // lighting and shadows. Both sides read left to right from outside.
        vec2 graphic = vec2((.641-carPosition.z)*sign(carPosition.x), carPosition.y-.8305);
        vec2 uvMark = graphic * vec2(.5/.728,.375/.273) + vec2(712./1024.,233./512.);
        vec2 dxMark = dFdx(uvMark), dyMark = dFdy(uvMark);
        if (vLivery > .5 && all(lessThan(abs(graphic), vec2(.364, .1365)))) {
          float coverage = textureGrad(vehicleAtlas, uvMark, dxMark, dyMark).a;
          diffuseColor.rgb = mix(diffuseColor.rgb, badgeInk, coverage);
        }
      `).replace(
        '#include <opaque_fragment>',
        `
      float cabin=(1.-smoothstep(2.55,2.65,abs(carPosition.z)))*(1.-smoothstep(1.09,1.165,abs(carPosition.x)))*step(.351,carPosition.y)*(1.-step(2.72,carPosition.y));
      outgoingLight+=diffuseColor.rgb*vec3(.64,.62,.56)*cabin*(1.-daylight);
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
  return { materials, daylight, map };
}
export const sign = [0, 0.658, 1, 1],
  fleet = [0.01, 0.31, 0.33, 0.64],
  inside = [0, 0, 1, 0.25];
