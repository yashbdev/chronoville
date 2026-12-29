/** Development plots: an empty site, a building going up behind scaffolding, then the finished thing. */
import * as THREE from 'three';
import { Kit, buildStatic } from '../../city3d/architecture';
import { DECISION_IDS, type DecisionId } from '../../data/decisions';
import type { CityState } from '../sim/engine';
import { PLOTS, growthOf, type Built } from '../sim/growth';
import { SITES, placeById, polar, type PlaceId } from './map';
import { buildShade } from './block';
import { DEVELOPMENTS } from './buildings';
import { nameSign, ownHeight, ownKit } from './ownModels';
import type { Steps } from '../steps';
import { raise } from './raise';
import { signPlane } from './textures';

function plot(half: readonly [number, number]) {
  const k = new Kit();
  const [w, d] = half;
  k.box('wallShade', w * 2, 0.08, d * 2, 0, 0.1, 0);
  for (let x = -w; x <= w + 0.01; x += (w * 2) / 8) {
    for (const z of [-d, d]) k.box('trim', 0.12, 0.9, 0.12, x, 0.1, z);
  }
  for (const z of [-d, d]) k.box('awningCyan', w * 2, 0.1, 0.06, 0, 0.72, z);
  for (const x of [-w, w]) k.box('awningCyan', 0.06, 0.1, d * 2, x, 0.72, 0);
  k.box('rail', 0.12, 2, 0.12, -1.3, 0.1, d - 0.5).box('rail', 0.12, 2, 0.12, 1.3, 0.1, d - 0.5);
  k.rounded('trim', 3.7, 1.3, 0.14, 0, 1.6, d - 0.5).box('banner', 3.4, 1, 0.18, 0, 1.75, d - 0.5);
  k.add(signPlane('plot', 3.1), 'sign', 0, 2.38, d - 0.4).box(
    'cyan',
    2.4,
    0.1,
    0.2,
    0,
    1.98,
    d - 0.5
  );
  return buildStatic(k);
}

function scaffold(half: readonly [number, number], height: number) {
  const k = new Kit();
  const [w, d] = [half[0] + 0.5, half[1] + 0.5];
  for (let y = 0; y <= height; y += 2.4) {
    for (const z of [-d, d])
      k.box('rail', w * 2, 0.08, 0.08, 0, y, z).box('wood', w * 2, 0.05, 0.6, 0, y, z);
    for (const x of [-w, w]) k.box('rail', 0.08, 0.08, d * 2, x, y, 0);
  }
  for (const x of [-w, -w / 3, w / 3, w])
    for (const z of [-d, d]) k.box('rail', 0.1, height, 0.1, x, 0, z);
  return k;
}

function crane(height: number) {
  const mast = new Kit();
  for (const [x, z] of [
    [-0.35, -0.35],
    [0.35, -0.35],
    [-0.35, 0.35],
    [0.35, 0.35],
  ])
    mast.box('awningPink', 0.1, height, 0.1, x, 0, z);
  for (let y = 0.8; y < height; y += 1.2) mast.box('awningPink', 0.8, 0.07, 0.8, 0, y, 0);
  const group = buildStatic(mast);
  const jib = new Kit();
  jib.box('awningPink', 9, 0.24, 0.3, 3, 0, 0).box('trim', 1.2, 0.8, 0.9, -1.6, -0.3, 0);
  jib.rounded('trim', 0.9, 1, 0.9, 0.5, -1, 0).box('rail', 0.05, 3.4, 0.05, 6.4, -3.4, 0);
  jib.box('awningCyan', 1.2, 0.5, 0.8, 6.4, -3.9, 0);
  const arm = buildStatic(jib);
  arm.position.y = height;
  group.add(arm);
  return { group, arm };
}

type Work = {
  group: THREE.Group;
  height: number;
  show: (progress: number, time: number) => void;
  dispose: () => void;
};

/** One building on a plot. An empty plot is only part of it where the plot has none yet. */
function* createWork(plotId: PlaceId, make: () => Kit, height: number, bare: boolean): Steps<Work> {
  const site = placeById(plotId);
  const [x, z] = polar(site.angle, site.radius);
  const group = new THREE.Group();
  group.position.set(x, 0.1, z);
  group.rotation.y = (site.angle * Math.PI) / 180 + Math.PI;

  const empty = bare ? plot(site.half) : null;
  yield;
  const model = make();
  yield;
  const done = yield* raise(model);
  const shade = buildShade(site.half);
  shade.position.y = 0.065;
  // While it rises, the building is cut off at the height reached so far.
  const plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
  const rising = new THREE.Group();
  // Only seen while something is being built, so it is left out of the preparations.
  rising.userData.rare = true;
  const clipped: THREE.Material[] = [];
  const cut = (source: THREE.Group, height: THREE.Plane) =>
    source.children.forEach((o) => {
      const mesh = o as THREE.Mesh;
      const m = (mesh.material as THREE.MeshStandardMaterial).clone();
      m.clippingPlanes = [height];
      m.clipShadows = true;
      m.side = THREE.DoubleSide;
      clipped.push(m);
      const copy = new THREE.Mesh(mesh.geometry, m);
      copy.castShadow = copy.receiveShadow = true;
      rising.add(copy);
    });
  cut(done, plane);
  const above = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
  cut(buildStatic(scaffold(site.half, height)), above);
  const lift = crane(height + 5);
  lift.group.position.set(site.half[0] + 1.4, 0, -site.half[1] + 0.4);
  rising.add(lift.group);
  if (empty) group.add(empty);
  group.add(rising, done, shade);

  return {
    group,
    height,
    show(progress: number, time: number) {
      if (empty) empty.visible = progress === 0;
      done.visible = progress >= 1;
      shade.visible = progress > 0;
      rising.visible = progress > 0 && progress < 1;
      if (!rising.visible) return;
      plane.constant = 0.4 + (height + 2) * progress;
      above.constant = plane.constant + 2.6;
      lift.arm.rotation.y = 2.4 + Math.sin(time * 0.35) * 1.1;
    },
    dispose() {
      clipped.forEach((m) => m.dispose());
    },
  };
}

export function* createWorks(): Steps<Map<DecisionId, Work>> {
  const works = new Map<DecisionId, Work>();
  for (const id of DECISION_IDS) {
    const site = SITES[id];
    works.set(id, yield* createWork(site, DEVELOPMENTS[id], placeById(site).height, true));
    yield;
  }
  return works;
}

/** Work on the visitor's own buildings per frame, in milliseconds. */
const SLICE = 5;

type Own = { key: string; work: Work; sign: ReturnType<typeof nameSign> };
/**
 * The visitor's own buildings. Nobody pays for them until there is one: each is modelled when it is
 * first needed, a little per frame, and given up again when another world or timeline has none.
 */
export function createOwnWorks(parent: THREE.Group) {
  const ready = new Map<PlaceId, Own>();
  const making = new Map<PlaceId, { key: string; steps: Steps<Own> }>();
  const drop = (plotId: PlaceId) => {
    const own = ready.get(plotId);
    if (!own) return;
    ready.delete(plotId);
    own.work.group.removeFromParent();
    // The materials are the city's own, so only the shapes go.
    own.work.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    own.work.dispose();
    own.sign.dispose();
  };
  function* build(key: string, b: Built): Steps<Own> {
    const work = yield* createWork(
      b.plot,
      () => ownKit(b.plot, b.model),
      ownHeight(b.model),
      false
    );
    const sign = nameSign(b.plot, b.model, b.name);
    return { key, work, sign };
  }
  return {
    /** The height of what the visitor has standing on a plot, or 0. */
    height: (plotId: PlaceId) => ready.get(plotId)?.work.height ?? 0,
    update(state: CityState, fraction: number, time: number) {
      const end = performance.now() + SLICE;
      for (const plotId of PLOTS) {
        const b = state.built?.[plotId];
        const key = b ? `${b.model} ${b.name}` : '';
        const own = ready.get(plotId);
        if (own && own.key !== key) drop(plotId);
        if (making.has(plotId) && making.get(plotId)!.key !== key) making.delete(plotId);
        if (!b) continue;
        if (!ready.has(plotId) && !making.has(plotId))
          making.set(plotId, { key, steps: build(key, b) });
        const job = making.get(plotId);
        while (job && making.has(plotId) && performance.now() < end) {
          const { done, value } = job.steps.next();
          if (!done) continue;
          const made = value as Own;
          making.delete(plotId);
          made.work.group.add(made.sign.mesh);
          ready.set(plotId, made);
          parent.add(made.work.group);
        }
        const mine = ready.get(plotId);
        if (!mine) continue;
        const progress = growthOf(state, plotId, fraction);
        // A sliver from the very first moment, so that the scaffolding is up as soon as work starts.
        mine.work.show(Math.max(0.001, progress), time);
        mine.sign.mesh.visible = progress >= 1;
        mine.sign.light();
      }
    },
    dispose() {
      [...ready.keys()].forEach(drop);
      making.clear();
    },
  };
}
