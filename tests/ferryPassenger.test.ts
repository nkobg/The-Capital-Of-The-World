import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { IstanbulGameEngine, type HudSnapshot } from '../src/engine/IstanbulGameEngine';
import { FerryTransport } from '../src/engine/ferryTransport';
import { MAP_CONFIG } from '../src/config/gameConfig';
import { travelBounds } from '../src/engine/worldTravel';

test('vehicle action boards both passengers, refuses a water exit and returns to foot on arrival', () => {
  const start = { x: 0, z: 40 }, end = { x: 0, z: 160 };
  const ferry = new FerryTransport([
    {id:'a',name:'A',shore:{x:0,z:0},berth:start,yaw:0},
    {id:'b',name:'B',shore:{x:0,z:200},berth:end,yaw:Math.PI},
  ], [start,end], (_x,z) => z > 0 && z < 200);
  const snapshots: HudSnapshot[] = [];
  const playerPos = new Vector3(), partnerPos = new Vector3();
  // Headless engine: exercise real input, HUD and ride integration without WebGL.
  const game = Object.assign(Object.create(IstanbulGameEngine.prototype), {
    playerPos, partnerPos, mode:'playing', dialogueQueue:[], completedMissionIds:new Set(),
    ambientLife:{ferryTransport:ferry, taxis:[], ribBoats:[], cats:[], simitCarts:[],
      update:(dt:number) => ferry.update(dt), getWaterExclusionHulls:()=>[]},
    currentCenter:MAP_CONFIG.center, limits:travelBounds(undefined,MAP_CONFIG.center),
    playerRig:{updateAnimation(){}}, partnerRig:{updateAnimation(){}},
    pipeline:{setWaterExclusionHulls(){}, updateAtmosphere(){}},
    camera:{position:new Vector3(),fov:55, updateProjectionMatrix(){},lookAt(){}},
    camPitch:0.2,camDistance:5,heldKeys:new Set(),beaconGroup:{visible:false},
    callbacks:{onHudUpdate:(hud:HudSnapshot)=>snapshots.push(hud),onStatusToast(){}},
  });
  game.handleToggleTaxi();
  assert.equal(snapshots.at(-1)?.inFerry,true);
  ferry.update(21);
  game.stepSimulation(0.04,21);
  assert.ok(playerPos.z > start.z && playerPos.z < end.z);
  assert.deepEqual(partnerPos,playerPos);
  game.handleToggleTaxi();
  assert.ok(ferry.isAboard);
  for(let i=0;i<1200 && ferry.state!=='docked';i++) ferry.update(0.05);
  game.handleToggleTaxi();
  assert.equal(snapshots.at(-1)?.inFerry,false);
  assert.equal(snapshots.at(-1)?.districtName,'B');
  assert.equal(playerPos.z,200);
});
