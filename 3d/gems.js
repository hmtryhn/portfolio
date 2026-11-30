// Shared gem materials for every 3D viewer on the site.
// Change a stone's look here once; all viewers that import this file follow.
// Needs three.js r163+ (dispersion). Viewers load three@0.170.0.
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

export const GEMS = {
  diamond: { name: "Diamond", dot: "#f4f6f8", color: 0xffffff, ior: 2.42, dispersion: 6, attenuation: null, thickness: 2.0, env: 3.2 },
  emerald: { name: "Emerald", dot: "#1f8a55", color: 0x2fae6a, ior: 1.58, dispersion: 0.6, attenuation: [0x0b6b3a, 1.4], thickness: 2.5, env: 2.4 },
  ruby:    { name: "Ruby",    dot: "#b3122e", color: 0xe0243f, ior: 1.77, dispersion: 0.8, attenuation: [0x8e0a1f, 1.2], thickness: 2.5, env: 2.4 },
};

// A crisp studio room (sharp light panels) gives facets their sparkle;
// the soft metal HDR alone makes stones look like glass.
let gemEnvTex = null;
export function gemEnvironment(renderer) {
  if (!gemEnvTex) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    gemEnvTex = pmrem.fromScene(new RoomEnvironment(), 0.02).texture;
    pmrem.dispose();
  }
  return gemEnvTex;
}

export function gemMaterial(renderer, kind = "diamond") {
  const m = new THREE.MeshPhysicalMaterial({
    metalness: 0, roughness: 0, transmission: 1, specularIntensity: 1, specularColor: 0xffffff,
    envMap: gemEnvironment(renderer), side: THREE.DoubleSide,
  });
  setGem(m, kind);
  return m;
}

export function setGem(m, kind) {
  const g = GEMS[kind];
  m.color.set(g.color);
  m.ior = g.ior;
  m.dispersion = g.dispersion;
  m.thickness = g.thickness;
  m.envMapIntensity = g.env;
  if (g.attenuation) { m.attenuationColor.set(g.attenuation[0]); m.attenuationDistance = g.attenuation[1]; }
  else { m.attenuationColor.set(0xffffff); m.attenuationDistance = Infinity; }
  m.needsUpdate = true;
}

// Largest stone in a model = centre stone.
export function findCentreStone(meshes) {
  let best = null, bestSize = -1;
  for (const o of meshes) {
    const s = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()).length();
    if (s > bestSize) { bestSize = s; best = o; }
  }
  return best;
}
