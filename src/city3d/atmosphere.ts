/** Sky dome, stars, drifting clouds and flocks of birds. */
import * as THREE from 'three';
import { random } from './landscape';

export function buildSky() {
  const uniforms = { top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() } };
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(520, 32, 20),
    new THREE.ShaderMaterial({
      uniforms,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `uniform vec3 top; uniform vec3 horizon; varying vec3 vDir;
        void main() {
          gl_FragColor = vec4(mix(horizon, top, smoothstep(-0.12, 0.45, vDir.y)), 1.0);
          #include <colorspace_fragment>
        }`,
    })
  );
  const rnd = random(19);
  const positions: number[] = [];
  for (let i = 0; i < 500; i++) {
    const a = rnd() * Math.PI * 2;
    const y = 0.05 + rnd() * 0.95;
    const r = Math.sqrt(1 - y * y);
    positions.push(Math.cos(a) * r * 500, y * 500, Math.sin(a) * r * 500);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const stars = new THREE.Points(
    geometry,
    new THREE.PointsMaterial({
      color: '#ffffff',
      size: 1.6,
      sizeAttenuation: false,
      transparent: true,
      fog: false,
      depthWrite: false,
    })
  );
  const group = new THREE.Group();
  group.add(dome, stars);
  return { group, uniforms, stars: stars.material };
}

function puffTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const rnd = random(31);
  for (let i = 0; i < 26; i++) {
    const x = 34 + rnd() * 60;
    const y = 48 + rnd() * 34;
    const r = 14 + rnd() * 20;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, 'rgba(255,255,255,0.55)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** A sea of cloud under the island and a few banks around it, slowly circling. */
export function buildClouds(small: boolean) {
  const mat = new THREE.SpriteMaterial({
    map: puffTexture(),
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
  });
  const rnd = random(77);
  const group = new THREE.Group();
  const bank = (
    count: number,
    from: number,
    to: number,
    y: number,
    spread: number,
    size: number
  ) => {
    for (let i = 0; i < count; i++) {
      const a = rnd() * Math.PI * 2;
      const r = from + rnd() * (to - from);
      const s = new THREE.Sprite(mat);
      const k = size * (0.6 + rnd() * 0.8);
      s.scale.set(k * 1.8, k, 1);
      s.position.set(Math.sin(a) * r, y + (rnd() - 0.5) * spread, Math.cos(a) * r);
      group.add(s);
    }
  };
  bank(small ? 50 : 90, 25, 190, -36, 8, 30);
  bank(small ? 14 : 26, 62, 130, -8, 10, 18);
  bank(small ? 8 : 14, 120, 190, 40, 22, 26);
  return { group, material: mat };
}

function wing(side: number) {
  const g = new THREE.BufferGeometry();
  g.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([0, 0, 0.18, side, 0.05, -0.1, 0, 0, -0.18], 3)
  );
  g.computeVertexNormals();
  return g;
}

/** Three flocks circling the city, drawn with two instanced meshes. */
export function buildBirds() {
  const flocks = [
    { size: 7, radius: 29, height: 22, speed: 0.13, start: 0 },
    { size: 5, radius: 39, height: 16, speed: -0.1, start: 2.4 },
    { size: 4, radius: 15, height: 34, speed: 0.17, start: 4.1 },
  ];
  const count = flocks.reduce((n, f) => n + f.size, 0);
  const mat = new THREE.MeshBasicMaterial({ color: '#2b2656', side: THREE.DoubleSide });
  const group = new THREE.Group();
  const wings = [-1, 1].map((side) => {
    const mesh = new THREE.InstancedMesh(wing(side), mat, count);
    mesh.frustumCulled = false;
    group.add(mesh);
    return mesh;
  });
  const dummy = new THREE.Object3D();
  dummy.rotation.order = 'YXZ';

  return {
    group,
    update(t: number) {
      let i = 0;
      flocks.forEach((f, fi) => {
        const direction = Math.sign(f.speed);
        for (let b = 0; b < f.size; b++, i++) {
          const rank = Math.ceil(b / 2);
          const a = f.start + t * f.speed - direction * rank * 0.055;
          const r = f.radius + (b % 2 ? 1 : -1) * rank * 0.8;
          const flap = Math.sin(t * (8 + (b % 3)) + b * 1.7) * 0.7;
          wings.forEach((mesh, w) => {
            dummy.position.set(
              Math.sin(a) * r,
              f.height + Math.sin(t * 0.9 + fi + b * 0.3) * 0.5,
              Math.cos(a) * r
            );
            dummy.rotation.set(0, a + (direction * Math.PI) / 2, (w ? 1 : -1) * flap);
            dummy.scale.setScalar(1.15);
            dummy.updateMatrix();
            mesh.setMatrixAt(i, dummy.matrix);
          });
        }
      });
      for (const mesh of wings) mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
