// Shared gem materials for every 3D viewer on the site.
// Change a stone's look here once; all viewers that import this file follow.
// Needs three.js r163+ (dispersion). Viewers load three@0.170.0.
//
// Why not plain glass: real-time transmission shows the light background
// through the stone, so it looks milky. Stones here reflect a dark studio
// with a few hard light panels instead, which gives the black/white facet
// contrast and sparkle of a cut stone. Coloured stones add a deep body colour.
import * as THREE from "three";

export const GEMS = {
  diamond: { name: "Diamond", body: 0xffffff, metalness: 1.0, env: 1.6, transmission: 0,    attenuation: null,            dispersion: 0 },
  emerald: { name: "Emerald", body: 0x0f9a52, metalness: 0.55, env: 1.5, transmission: 0.35, attenuation: [0x04502a, 0.8], dispersion: 0.4 },
  ruby:    { name: "Ruby",    body: 0xd4102e, metalness: 0.55, env: 1.5, transmission: 0.35, attenuation: [0x6e0012, 0.8], dispersion: 0.5 },
};

let gemEnvTex = null;
function gemStudio() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x050506);
  const panel = (w, h, pos, look, k = 1) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k, k), side: THREE.DoubleSide }));
    m.position.set(...pos); m.lookAt(...look); scene.add(m);
  };
  // hard key lights from several directions -> many small sparkles
  panel(6, 2, [0, 9, 0], [0, 0, 0], 4);
  panel(2, 6, [9, 2, 3], [0, 0, 0], 3);
  panel(2, 6, [-9, 2, -3], [0, 0, 0], 3);
  panel(5, 1, [3, 3, 9], [0, 0, 0], 2.5);
  panel(5, 1, [-3, 4, -9], [0, 0, 0], 2.5);
  panel(1.2, 1.2, [6, 7, -6], [0, 0, 0], 5);
  panel(1.2, 1.2, [-6, 6, 6], [0, 0, 0], 5);
  panel(8, 0.6, [0, -6, 6], [0, 0, 0], 1.2);
  return scene;
}
export function gemEnvironment(renderer) {
  if (!gemEnvTex) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    gemEnvTex = pmrem.fromScene(gemStudio(), 0).texture;
    pmrem.dispose();
  }
  return gemEnvTex;
}

export function gemMaterial(renderer, kind = "diamond") {
  const m = new THREE.MeshPhysicalMaterial({
    roughness: 0, ior: 2.42, specularIntensity: 1, clearcoat: 1, clearcoatRoughness: 0,
    thickness: 2, envMap: gemEnvironment(renderer), flatShading: true, side: THREE.FrontSide,
  });
  setGem(m, kind);
  return m;
}

export function setGem(m, kind) {
  const g = GEMS[kind];
  m.color.set(g.body);
  m.metalness = g.metalness;
  m.envMapIntensity = g.env;
  m.transmission = g.transmission;
  m.dispersion = g.dispersion;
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
