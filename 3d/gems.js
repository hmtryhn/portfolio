// Shared gem materials for every 3D viewer on the site.
// Change a stone's look here once; all viewers that import this file follow.
//
// The diamond shader is a port of the iJewel / WebGI DiamondMaterial
// (normal-distance cube capture + 5 ray bounces + dispersion), first built by
// Antigravity for the Tarik client preview (branch ag/glb-urunler, 3d/viewer.js).
// Diamond values are iJewel's own; Emerald/Ruby were tuned darker on 30 Nov 2026 (iJewel's
// emerald read turquoise on the site).
// Light: 3d/env-gem-002.exr (iJewel gem environment). Metals keep studio_1k.hdr.
import * as THREE from "three";
import { EXRLoader } from "three/addons/loaders/EXRLoader.js";

// WebGI DiamondMaterial parameters. Diamond and Emerald are the values iJewel
// exported in CUSHION_RING 005.glb; Ruby follows the same model.
// color = colour the stone lets through (absorption); boost = per-channel gain.
export const GEMS = {
  diamond: { name: "Diamond", color: 0xffffff, ior: 2.6,  delta: 0.01,  absorption: 1.0, reflectivity: 0.5,  env: 1.3, boost: [1, 1, 1] },
  emerald: { name: "Emerald", color: 0x1fc85a, ior: 1.58, delta: 0.0,   absorption: 3.2, reflectivity: 0.31, env: 1.0, boost: [-0.3, 1, 0.45] },
  ruby:    { name: "Ruby",    color: 0xff0a28, ior: 1.77, delta: 0.002, absorption: 3.2, reflectivity: 0.35, env: 1.1, boost: [1, 0.05, 0.18] },
};

export const GEM_NAME_RE = /gem|diamond|stone|ruby|sapphire|emerald|crystal/i;

export function createGemSystem(renderer, envUrl = "env-gem-002.exr") {
  const mats = [];
  let envTex = null;
  new EXRLoader().load(envUrl, (tex) => {
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
    envTex = tex;
    for (const m of mats) m.uniforms.envMap.value = envTex;
  });

  const normalCaptureMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      radius: { value: 1.0 },
      offsetMatrixInv: { value: new THREE.Matrix4() },
      offsetCenter: { value: new THREE.Vector3() },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vecPosition;
      uniform mat4 offsetMatrixInv;
      uniform vec3 offsetCenter;
      void main() {
        vNormal = normalize((offsetMatrixInv * vec4(normal, 0.0)).xyz);
        vec3 transformed = position - offsetCenter;
        vec4 offsetPos = offsetMatrixInv * vec4(transformed, 1.0);
        vecPosition = (modelMatrix * offsetPos).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * offsetPos;
      }
    `,
    fragmentShader: `
      varying vec3 vNormal;
      varying vec3 vecPosition;
      uniform float radius;
      void main() {
        vec3 color = normalize(vNormal) * 0.5 + 0.5;
        gl_FragColor = vec4(color.x, color.y, color.z, length(vecPosition) / radius);
      }
    `,
  });

  const gemCaptureCache = new WeakMap();

  function captureWebGINormalCube(geom) {
    let cached = gemCaptureCache.get(geom);
    if (cached) return cached;

    const offsets = (geom.userData && geom.userData.normalsCaptureOffsets) || {};
    const center = offsets.center ? new THREE.Vector3().fromArray(offsets.center) : new THREE.Vector3(0, 0, -1.3547);
    const centerOffset = offsets.centerOffset ? new THREE.Vector3().fromArray(offsets.centerOffset) : new THREE.Vector3(0, 0, 0.2595);
    const radius = typeof offsets.radius === "number" ? offsets.radius : 1.0;
    const offsetMatrix = offsets.offsetMatrix ? new THREE.Matrix4().fromArray(offsets.offsetMatrix) : new THREE.Matrix4().makeScale(5.2195, 5.2195, -5.2195);
    const offsetMatrixInv = offsets.offsetMatrixInv ? new THREE.Matrix4().fromArray(offsets.offsetMatrixInv) : offsetMatrix.clone().invert();

    const cubeRT = new THREE.WebGLCubeRenderTarget(512, {
      format: THREE.RGBAFormat,
      type: THREE.HalfFloatType,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      generateMipmaps: false,
    });
    const cubeCam = new THREE.CubeCamera(1e-4, 100, cubeRT);
    const capScene = new THREE.Scene();
    const capMesh = new THREE.Mesh(geom, normalCaptureMat);
    capMesh.frustumCulled = false;
    capScene.add(capMesh);
    capScene.add(cubeCam);

    normalCaptureMat.uniforms.offsetCenter.value.copy(center);
    normalCaptureMat.uniforms.offsetMatrixInv.value.copy(offsetMatrixInv);
    normalCaptureMat.uniforms.radius.value = radius;

    const oldAutoClear = renderer.autoClear;
    const oldToneMapping = renderer.toneMapping;
    const oldColorSpace = renderer.outputColorSpace;
    const oldClearColor = renderer.getClearColor(new THREE.Color());
    const oldClearAlpha = renderer.getClearAlpha();

    renderer.toneMapping = THREE.NoToneMapping;
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    renderer.setClearColor(new THREE.Color(0, 0, 0), 1);
    cubeCam.update(renderer, capScene);

    renderer.setClearColor(oldClearColor, oldClearAlpha);
    renderer.toneMapping = oldToneMapping;
    renderer.outputColorSpace = oldColorSpace;
    renderer.autoClear = oldAutoClear;

    cached = {
      cubeTex: cubeRT.texture,
      center,
      centerOffset,
      radius,
      offsetMatrix,
      offsetMatrixInv,
    };
    gemCaptureCache.set(geom, cached);
    return cached;
  }


  function baseMaterial(geom) {
    const cap = captureWebGINormalCube(geom);
    const mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: {
        tCubeMapNormals: { value: cap.cubeTex },
        envMap: { value: envTex },
        radius: { value: cap.radius },
        centerOffset: { value: cap.centerOffset.clone() },
        modelOffsetMatrix: { value: new THREE.Matrix4() },
        modelOffsetMatrixInv: { value: new THREE.Matrix4() },
        envMapIntensity: { value: 1.3 },
        refractiveIndex: { value: 2.6 },
        rIndexDelta: { value: 0.01 },
        squashFactor: { value: 0.98 },
        geometryFactor: { value: 0.5 },
        color: { value: new THREE.Color(0xffffff) },
        colorCorrection: { value: new THREE.Vector3(1, 1, 1) },
        boostFactors: { value: new THREE.Vector3(1, 1, 1) },
        gammaFactor: { value: 1.0 },
        absorptionFactor: { value: 1.0 },
        envMapRotation: { value: 0.0 },
        envMapRotationQuat: { value: new THREE.Vector4(0, 0, 0, 1) },
        reflectivity: { value: 0.5 },
      },
      vertexShader: `
        varying vec3 vWorldPosition;
        varying vec3 vWorldNormal;
        varying vec3 vViewPosition;
        varying vec3 vNormal;
        void main() {
          vWorldNormal = (modelMatrix * vec4(normal, 0.0)).xyz;
          vNormal = normalize(normalMatrix * normal);
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          vViewPosition = -mvPosition.xyz;
          vec4 worldPosition = modelMatrix * vec4(position, 1.0);
          vWorldPosition = worldPosition.xyz;
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        precision highp float;
        varying vec3 vWorldNormal;
        varying vec3 vWorldPosition;
        varying vec3 vViewPosition;
        varying vec3 vNormal;

        uniform float radius;
        uniform vec3 centerOffset;
        uniform mat4 modelOffsetMatrixInv;
        uniform mat4 modelOffsetMatrix;
        uniform samplerCube tCubeMapNormals;
        uniform sampler2D envMap;
        uniform float envMapIntensity;
        uniform float refractiveIndex;
        uniform float rIndexDelta;
        uniform float squashFactor;
        uniform float geometryFactor;
        uniform vec3 color;
        uniform vec3 colorCorrection;
        uniform vec3 boostFactors;
        uniform float gammaFactor;
        uniform float absorptionFactor;
        uniform float envMapRotation;
        uniform vec4 envMapRotationQuat;
        uniform float reflectivity;

        #define PI 3.1428
        #define RAY_BOUNCES 5
        #define CENTER_OFFSET (centerOffset)
        #define MODEL_OFFSET_MATRIX modelOffsetMatrix
        #define INV_MODEL_OFFSET_MATRIX modelOffsetMatrixInv

        vec3 BRDF_Specular_GGX_Environment(const in vec3 viewDir, const in vec3 normal, const in vec3 specularColor, const in float roughness) {
          float dotNV = abs(dot(normal, viewDir));
          const vec4 c0 = vec4(-1.0, -0.0275, -0.572, 0.022);
          const vec4 c1 = vec4(1.0, 0.0425, 1.04, -0.04);
          vec4 r = roughness * c0 + c1;
          float a004 = min(r.x * r.x, exp2(-9.28 * dotNV)) * r.x + r.y;
          vec2 AB = vec2(-1.04, 1.04) * a004 + r.zw;
          return specularColor * AB.x + AB.y;
        }

        vec2 cartesianToPolar(vec3 n) {
          vec2 uv;
          uv.x = atan(n.z, n.x) / (PI * 2.0) + 0.5;
          uv.y = asin(clamp(n.y, -1.0, 1.0)) / PI + 0.5;
          return uv;
        }

        vec4 sampleEnvMap(vec3 direction, float roughness) {
          float cs = cos(envMapRotation);
          float sn = sin(envMapRotation);
          float temp = cs * direction.x + sn * direction.z;
          direction.z = -sn * direction.x + cs * direction.z;
          direction.x = temp;
          direction.x *= -1.0;
          direction.y *= -1.0;
          direction.z *= -1.0;
          vec3 t = 2.0 * cross(envMapRotationQuat.xyz, direction);
          direction += envMapRotationQuat.w * t + cross(envMapRotationQuat.xyz, t);
          return texture2D(envMap, cartesianToPolar(normalize(direction)));
        }

        vec4 SampleSpecularReflection(vec3 direction, float roughness) {
          direction = (viewMatrix * vec4(direction, 0.0)).xyz;
          return envMapIntensity * sampleEnvMap(direction, roughness);
        }

        vec4 SampleSpecularContribution(vec3 direction, float roughness) {
          direction = mat3(MODEL_OFFSET_MATRIX) * direction;
          direction = (viewMatrix * vec4(direction, 0.0)).xyz;
          direction = normalize(direction);
          direction.x *= -1.0;
          direction.z *= -1.0;
          return envMapIntensity * sampleEnvMap(direction, roughness);
        }

        vec3 intersectSphere(vec3 origin, vec3 direction) {
          origin -= CENTER_OFFSET;
          direction.y /= squashFactor;
          float A = dot(direction, direction);
          float B = 2.0 * dot(origin, direction);
          float C = dot(origin, origin) - radius * radius;
          float disc = B * B - 4.0 * A * C;
          if (disc > 0.0) {
            disc = sqrt(disc);
            float t1 = (-B + disc) * geometryFactor / A;
            float t2 = (-B - disc) * geometryFactor / A;
            float t = (t1 > t2) ? t1 : t2;
            direction.y *= squashFactor;
            return vec3(origin + CENTER_OFFSET + direction * t);
          }
          return vec3(0.0);
        }

        vec3 linePlaneIntersect(in vec3 pointOnLine, in vec3 lineDirection, in vec3 pointOnPlane, in vec3 planeNormal) {
          return lineDirection * (dot(planeNormal, pointOnPlane - pointOnLine) / dot(planeNormal, lineDirection)) + pointOnLine;
        }

        vec4 getNormalDistance(vec3 d) {
          return textureCube(tCubeMapNormals, d);
        }

        vec3 getSurfaceNormal(vec4 surfaceInfos) {
          vec3 surfaceNormal = surfaceInfos.rgb;
          surfaceNormal = surfaceNormal * 2.0 - 1.0;
          return -normalize(surfaceNormal);
        }

        vec3 intersect(vec3 rayOrigin, vec3 rayDirection, inout vec3 hitNormal) {
          vec3 sphereHitPoint = intersectSphere(rayOrigin, rayDirection);
          vec3 direction1 = normalize(sphereHitPoint - CENTER_OFFSET);
          vec4 normalDistanceData1 = getNormalDistance(direction1);
          float distance1 = normalDistanceData1.a * radius;
          vec3 pointOnPlane1 = CENTER_OFFSET + direction1 * distance1;
          vec3 planeNormal1 = getSurfaceNormal(normalDistanceData1);
          vec3 hitPoint1 = linePlaneIntersect(rayOrigin, rayDirection, pointOnPlane1, planeNormal1);

          vec3 direction2 = normalize(hitPoint1 - CENTER_OFFSET);
          vec4 normalDistanceData2 = getNormalDistance(direction2);
          float distance2 = normalDistanceData2.a * radius;
          vec3 pointOnPlane2 = CENTER_OFFSET + direction2 * distance2;
          vec3 planeNormal2 = getSurfaceNormal(normalDistanceData2);
          hitNormal = planeNormal2;
          vec3 hitPoint = linePlaneIntersect(rayOrigin, rayDirection, pointOnPlane2, planeNormal2);
          return hitPoint;
        }

        vec3 getRefractionColor(vec3 origin, vec3 direction, vec3 normal) {
          vec3 outColor = vec3(0.0);
          const float n1 = 1.0;
          const float epsilon = 1e-4;
          float f0 = (2.4 - n1) / (2.4 + n1);
          f0 *= f0;
          vec3 attenuationFactor = vec3(1.0);
          vec3 newDirection = refract(direction, normal, n1 / refractiveIndex);
          vec3 brdfRefracted = BRDF_Specular_GGX_Environment(newDirection, -normal, vec3(f0), 0.0);
          attenuationFactor *= (vec3(1.0) - brdfRefracted);
          mat4 invModelOffsetMatrix = INV_MODEL_OFFSET_MATRIX;
          newDirection = normalize((invModelOffsetMatrix * vec4(newDirection, 0.0)).xyz);
          origin = (invModelOffsetMatrix * vec4(origin, 1.0)).xyz;

          for (int i = 0; i < RAY_BOUNCES; i++) {
            vec3 hitNormal;
            vec3 intersectedPos = intersect(origin, newDirection, hitNormal);
            vec3 dist = intersectedPos - origin;
            vec3 d = normalize(intersectedPos - CENTER_OFFSET);
            vec3 mappedNormal = getNormalDistance(d).rgb;
            mappedNormal = 2.0 * mappedNormal - 1.0;
            mappedNormal = -normalize(mappedNormal);
            float r = length(dist) / radius * absorptionFactor;
            attenuationFactor *= exp(-r * (1.0 - color));
            origin = intersectedPos;
            vec3 oldDir = newDirection;
            newDirection = refract(newDirection, mappedNormal, refractiveIndex / n1);

            if (dot(newDirection, newDirection) < epsilon) {
              newDirection = reflect(oldDir, mappedNormal);
              if (i == RAY_BOUNCES - 1) {
                vec3 brdfReflected = BRDF_Specular_GGX_Environment(-oldDir, mappedNormal, vec3(f0), 0.0);
                outColor += SampleSpecularContribution(oldDir, 0.0).rgb * attenuationFactor * colorCorrection * boostFactors * (vec3(1.0) - min(vec3(1.0), brdfReflected));
              }
            } else {
              vec3 brdfRefracted2 = vec3(1.0) - min(vec3(1.0), BRDF_Specular_GGX_Environment(newDirection, -mappedNormal, vec3(f0), 0.0));
              vec3 dir0 = newDirection;
              vec3 dir1 = refract(oldDir, mappedNormal, (refractiveIndex + rIndexDelta) / n1);
              vec3 dir2 = refract(oldDir, mappedNormal, (refractiveIndex - rIndexDelta) / n1);
              vec3 specRefColor = vec3(
                SampleSpecularContribution(dir1, 0.0).r,
                SampleSpecularContribution(dir0, 0.0).g,
                SampleSpecularContribution(dir2, 0.0).b
              ) * brdfRefracted2 * attenuationFactor * colorCorrection * boostFactors;
              outColor += specRefColor;
              newDirection = reflect(oldDir, mappedNormal);
              vec3 brdfReflected = BRDF_Specular_GGX_Environment(newDirection, mappedNormal, vec3(f0), 0.0);
              attenuationFactor *= brdfReflected * boostFactors;
            }
          }
          return outColor;
        }

        void main() {
          vec3 normalizedNormal = normalize(vWorldNormal);
          vec3 viewVector = normalize(vWorldPosition - cameraPosition);
          const float n1 = 1.0;
          float f0 = (2.4 - n1) / (2.4 + n1);
          f0 *= f0;
          vec3 reflectedDirection = reflect(viewVector, normalizedNormal);
          vec3 brdfReflected = BRDF_Specular_GGX_Environment(reflectedDirection, normalizedNormal, vec3(f0), 0.0);
          vec3 reflectionColor = SampleSpecularReflection(reflectedDirection, 0.0).rgb * brdfReflected * reflectivity * 2.0;
          vec3 refractionColor = getRefractionColor(vWorldPosition, viewVector, normalizedNormal);
          gl_FragColor = vec4(refractionColor.rgb + reflectionColor.rgb, 1.0);
          gl_FragColor.rgb = pow(max(gl_FragColor.rgb, 0.0), vec3(gammaFactor));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    mat.userData._cap = cap;
    return mat;
  }

  function setKind(mat, kind) {
    const g = GEMS[kind] || GEMS.diamond;
    const u = mat.uniforms;
    u.color.value.set(g.color);
    u.refractiveIndex.value = g.ior;
    u.rIndexDelta.value = g.delta;
    u.absorptionFactor.value = g.absorption;
    u.reflectivity.value = g.reflectivity;
    u.envMapIntensity.value = g.env;
    u.boostFactors.value.set(...g.boost);
    mat.userData.kind = kind;
  }

  // Give a stone mesh its own gem material (one per mesh, so each gets its own transform).
  const capByGeom = new Map();
  function apply(mesh, kind = "diamond") {
    let proto = capByGeom.get(mesh.geometry);
    if (!proto) { proto = baseMaterial(mesh.geometry); capByGeom.set(mesh.geometry, proto); }
    const mat = proto.clone();
    mat.uniforms = THREE.UniformsUtils.clone(proto.uniforms);
    mat.uniforms.tCubeMapNormals.value = proto.userData._cap.cubeTex;
    mat.uniforms.envMap.value = envTex;
    const cap = proto.userData._cap;
    mats.push(mat);
    setKind(mat, kind);
    mesh.material = mat;
    mesh.onBeforeRender = function () {
      mat.uniforms.modelOffsetMatrix.value.copy(cap.offsetMatrix).premultiply(mesh.matrixWorld);
      mat.uniforms.modelOffsetMatrixInv.value.copy(mat.uniforms.modelOffsetMatrix.value).invert();
    };
    return mat;
  }

  return { apply, setKind };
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
