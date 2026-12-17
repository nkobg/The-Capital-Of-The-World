import * as THREE from 'three';
import type { FerryDock } from './ferryTransport';
import { FERRY_HULL } from './boatNavigation';

/** Visible quay-to-berth boarding access; only deployed while the ferry is alongside. */
export function createFerryGangway(dock: FerryDock, groundY: number): THREE.Group {
  const group = new THREE.Group();
  group.name = `ferry-gangway-${dock.id}`;
  // Meet the near end of the deck, not the centre of the cabin through 24m of hull.
  const end = {
    x: dock.berth.x - Math.sin(dock.yaw) * (FERRY_HULL.halfLength - 2),
    z: dock.berth.z - Math.cos(dock.yaw) * (FERRY_HULL.halfLength - 2),
  };
  const length = Math.hypot(end.x - dock.shore.x, end.z - dock.shore.z);
  const deckY = 2.5;
  const rise = deckY - groundY;
  const material = new THREE.MeshStandardMaterial({ color: '#d9a72e', roughness: 0.7 });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.18, Math.hypot(length, rise)), material);
  deck.position.set((dock.shore.x + end.x) / 2, (groundY + deckY) / 2, (dock.shore.z + end.z) / 2);
  deck.rotation.set(-Math.atan2(rise, length), dock.yaw, 0, 'YXZ');
  deck.castShadow = true;
  deck.receiveShadow = true;
  group.add(deck);
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.9, Math.hypot(length, rise)), material);
    rail.position.copy(deck.position);
    rail.position.x += Math.cos(dock.yaw) * side * 1.12;
    rail.position.z -= Math.sin(dock.yaw) * side * 1.12;
    rail.position.y += 0.55;
    rail.rotation.copy(deck.rotation);
    group.add(rail);
  }
  return group;
}
