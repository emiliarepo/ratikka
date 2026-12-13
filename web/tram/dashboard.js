import * as THREE from 'three';

export function dashboard(parent, line, destination, variant) {
  const panel = document.createElement('canvas');
  panel.width = 1536;
  panel.height = 256;
  const c = panel.getContext('2d');
  const map = new THREE.CanvasTexture(panel);
  map.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({ map, toneMapped: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.132, 0.193), material);
  mesh.position.set(0, 1.336, -3.681);
  mesh.rotation.x = -0.612;
  parent.add(mesh);
  const rect = (x, y, w, h, fill) => {
    c.fillStyle = fill;
    c.fillRect(x, y, w, h);
  };
  const text = (s, x, y, px, color = '#e1f1f7', width = 420) => {
    c.font = '600 ' + px + 'px Arial, sans-serif';
    c.fillStyle = color;
    c.fillText(s, x, y, width);
  };
  const aqua = '#61dfce';
  rect(0, 0, 1536, 256, '#101722');
  for (const x of [9, 521, 1033]) {
    rect(x, 8, 494, 240, '#163044');
    rect(x, 8, 494, 40, '#28506a');
    for (let i = 0; i < 6; i++) rect(x + 11 + 80 * i, 205, 72, 30, i === 0 ? '#279e9c' : '#30596e');
  }
  text('HSL   /   HRT', 28, 38, 27);
  text(line, 32, 144, 82, aqua, 108);
  text(destination, 159, 137, 46, 'white', 318);
  text(variant === 'Artic' ? 'ARTIC' : 'ARTIC     /     X54', 538, 38, 26);
  text('km/h', 796, 162, 28);
  text('OVET     /     DÖRRAR', 1052, 38, 26);
  for (let i = 0; i < 5; i++) rect(1052 + i * 91, 97, 84, 60, '#648094');
  let previous;
  function refresh(speed, open, reverse) {
    const kph = Math.round(Math.abs(speed) * 3.6),
      key = kph * 4 + (open > 0.01 ? 2 : 0) + (reverse ? 1 : 0);
    if (key === previous) return;
    previous = key;
    rect(539, 55, 462, 77, '#163044');
    rect(539, 130, 243, 64, '#163044');
    for (let i = 0; i < 40; i++) rect(548 + 11 * i, 68, 8, 16, i * 2 < kph ? aqua : '#45697e');
    text(kph, 599, 180, 102, 'white', 177);
    text(reverse ? 'R' : 'D', 941, 166, 43, aqua);
    for (let i = 0; i < 5; i++)
      for (let j = 0; j < 2; j++) rect(1068 + i * 91 + j * 27, 108, 23, 38, open > 0.01 ? '#ffbf57' : aqua);
    map.needsUpdate = true;
  }
  return {
    refresh,
    dispose() {
      map.dispose();
      material.dispose();
    },
  };
}
