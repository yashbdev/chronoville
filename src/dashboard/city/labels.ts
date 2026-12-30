/** Names and speech bubbles: plain elements placed over the canvas each frame. */
import * as THREE from 'three';
import { PEOPLE, personById, type PersonId } from '../../data/people';
import { agentOf, kindOf, statusOf } from '../sim/engine';
import { placeById, polar } from './map';
import { placeName } from '../sim/growth';
import type { Simulation } from '../sim/simulation';
import type { CityScene, Pick } from './scene';
import { lineOf } from './speech';

/** Height of a speech bubble and the gap above it, in pixels. */
const BUBBLE = 40;
/** Room for rounding: a bubble lifted exactly one height can measure a hair less than that away. */
const SLACK = 0.01;

type Bubble = { x: number; y: number; half: number; text: string };

/** The height a bubble goes at, above those in its way; null where the same words already show. */
export function stack(shown: Bubble[], x: number, y: number, half: number, text: string) {
  const clash = () =>
    shown.find((o) => Math.abs(o.x - x) < o.half + half && Math.abs(o.y - y) < BUBBLE - SLACK);
  // Every step lifts it, past a bubble it cannot meet again, so this ends.
  for (let other = clash(); other; other = clash()) {
    if (other.text === text) return null;
    y = other.y - BUBBLE;
  }
  return y;
}

export function createLabels(layer: HTMLElement, onTalk: (id: string) => void) {
  const make = (className: string) => {
    const el = document.createElement('div');
    el.className = className;
    el.hidden = true;
    layer.append(el);
    return el;
  };
  const tag = make('cs-tag');
  const title = document.createElement('b');
  const detail = document.createElement('span');
  tag.append(title, detail);
  const bubbles = new Map<PersonId, HTMLElement>(PEOPLE.map((r) => [r.id, make('cs-bubble')]));
  for (const el of bubbles.values())
    el.addEventListener('click', () => el.dataset.talk && onTalk(el.dataset.talk));
  const at = new THREE.Vector3();
  const set = (el: HTMLElement, text: string) => {
    if (el.textContent !== text) el.textContent = text;
  };

  return {
    update(
      sim: Simulation,
      city: CityScene,
      picked: Pick,
      camera: THREE.Camera,
      w: number,
      h: number
    ) {
      const locate = (el: HTMLElement) => {
        at.project(camera);
        el.hidden = at.z > 1 || Math.abs(at.x) > 1.1 || Math.abs(at.y) > 1.1;
        return { x: ((at.x + 1) / 2) * w, y: ((1 - at.y) / 2) * h };
      };
      const move = (el: HTMLElement, x: number, y: number) => {
        el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
      };
      const pin = (el: HTMLElement) => {
        const { x, y } = locate(el);
        if (!el.hidden) move(el, x, y);
      };
      const who = picked?.kind === 'resident' ? agentOf(sim.state, picked.id) : undefined;
      if (!picked || (picked.kind === 'resident' && !who)) tag.hidden = true;
      else if (picked.kind === 'resident') {
        city.where(picked.id, at).y = 3;
        set(title, personById(picked.id).name);
        set(detail, statusOf(sim.state, who!));
        pin(tag);
      } else {
        const p = placeById(picked.id);
        const [x, z] = polar(p.angle, p.radius);
        at.set(x, (city.standing(p.id) || p.height) + 1.6, z);
        set(title, placeName(sim.state, p.id));
        set(detail, kindOf(sim.state, p.id));
        pin(tag);
      }
      // A crowd saying the same thing needs one bubble; different words are stacked.
      const shown: Bubble[] = [];
      for (const [id, el] of bubbles) {
        const { say, talk } = agentOf(sim.state, id) ?? {};
        const line = lineOf(sim, talk);
        const listening = !!line && line.who !== id;
        const text = !line ? say?.text : listening ? '•••' : line.text;
        if (!text) {
          el.hidden = true;
          continue;
        }
        el.classList.toggle('cs-bubble--talk', !!line);
        el.classList.toggle('cs-bubble--listen', listening);
        el.dataset.talk = line ? talk!.id : '';
        set(el, text);
        city.where(id, at).y = picked?.kind === 'resident' && picked.id === id ? 4.6 : 3;
        const spot = locate(el);
        if (el.hidden) continue;
        const half = line ? Math.min(105, text.length * 3.6 + 16) : text.length * 3.9 + 16;
        const y = stack(shown, spot.x, spot.y, half, text);
        el.hidden = y === null;
        if (y === null) continue;
        spot.y = y;
        shown.push({ ...spot, half, text });
        move(el, spot.x, spot.y);
      }
    },
    dispose() {
      layer.replaceChildren();
    },
  };
}
