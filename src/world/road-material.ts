import * as THREE from 'three';
import { finiteRgb } from '../render/lens-pass.ts';
import type { PlanarReflection } from '../render/reflection.ts';
import { WAKE, WAKE_SHADER, WheelWake } from './wheel-wake.ts';
import { roadWetness, standingWater } from './road-water.ts';
import { surfaceMaps } from './surfaces.ts';

export const ROAD = {
  tileMetres: 6,
  tint: 0x84888d,
  environmentIntensity: 0.58,
  noiseFootprint: [0.21, 0.68],
  paintFootprint: [0.015, 0.065],
  rippleFootprint: [0.16, 0.85],
  puddleMip: [0.19, 0.88],
  asphaltMip: 3.1,
  puddleRoughness: [0.061, 0.145],
} as const;

const ROAD_NOISE = `float roadHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float roadNoise(vec2 p){
  vec2 cell = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(roadHash(cell), roadHash(cell + vec2(1.0, 0.0)), f.x), mix(roadHash(cell + vec2(0.0, 1.0)), roadHash(cell + vec2(1.0, 1.0)), f.x), f.y);
}
float filteredRoadNoise(vec2 p, float footprint){
  float detail = 1.0 - smoothstep(${ROAD.noiseFootprint.join(', ')}, footprint);
  if (detail <= 0.0) return 0.5;
  return mix(0.5, roadNoise(p), detail);
}`;

const ROAD_PARS = `${WAKE_SHADER}
uniform sampler2D tReflection;
uniform float uWetness;
uniform float uStandingWater;
uniform float uMirror;
uniform float uMirrorGain;
uniform float uLaneWidth;
uniform float uRoadEdge;
varying vec4 vReflectionCoord;
varying vec3 vRoadWorld;
${ROAD_NOISE}`;

const ASPHALT = `vec2 roadMetres = vMapUv * ${ROAD.tileMetres.toFixed(1)};
float acrossRoad = abs(roadMetres.x);
float lanePosition = mod(acrossRoad, uLaneWidth) - uLaneWidth * 0.5;
float shoulder = smoothstep(uRoadEdge - 0.54, uRoadEdge + 0.38, acrossRoad);
float wheelPath = (1.0 - smoothstep(0.17, 0.59, abs(abs(lanePosition) - 0.81))) * (1.0 - shoulder);
vec2 drainCell = roadMetres * vec2(0.83, 0.11);
float roadFootprint = length(fwidth(vRoadWorld.xz));
float drainage = filteredRoadNoise(drainCell, length(fwidth(drainCell)));
float aggregate = filteredRoadNoise(vRoadWorld.xz * 1.3 + 17.0, roadFootprint * 1.3);
float resurfacing = filteredRoadNoise(vRoadWorld.xz * 0.09 + 41.0, roadFootprint * 0.09);
float pooling = drainage * 0.74 + aggregate * 0.14 + resurfacing * 0.12 + shoulder * 0.07 - wheelPath * 0.14;
float basinLevel = pooling - mix(0.94, 0.46, uStandingWater);
float shore = max(0.025, fwidth(basinLevel));
float puddle = smoothstep(-shore, shore, basinLevel) * smoothstep(0.0, 0.08, uStandingWater);
float damp = uWetness * mix(0.56, 1.0, drainage);
float joinWidth = max(fwidth(acrossRoad), 0.035);
float joinCoverage = 1.0 - smoothstep(0.03, 0.11 + joinWidth, abs(acrossRoad - uRoadEdge + 0.34));
float pavingJoin = joinCoverage * (1.0 - smoothstep(0.12, 0.42, joinWidth)) * smoothstep(0.24, 0.62, drainage);
float binder = mix(0.84, 1.12, smoothstep(0.21, 0.79, resurfacing));
float distanceFilter = smoothstep(${ROAD.rippleFootprint.join(', ')}, roadFootprint);
#include <map_fragment>
diffuseColor.rgb *= binder * mix(1.04, 0.69, damp)
  * (1.0 - wheelPath * 0.07 - puddle * 0.15 - pavingJoin * 0.18)
  * mix(0.93, 1.09, aggregate);`;

const ROAD_REFLECTION = `if (uMirror > 0.0) {
  vec3 roadView = normalize(cameraPosition - vRoadWorld);
  float roadFresnel = 0.025 + 0.975 * pow(max(1.0 - roadView.y, 0.0), 5.0);
  vec2 roadRipple = (texture2D(normalMap, vNormalMapUv).xy * 2.0 - 1.0) * mix(0.033, 0.003, puddle) * (1.0 - distanceFilter);
  vec2 roadUv = vReflectionCoord.xy / max(vReflectionCoord.w, 0.0001) + roadRipple + tireSlope * ${WAKE.distortion};
  vec2 roadBorder = smoothstep(vec2(0.0), vec2(0.016), min(roadUv, 1.0 - roadUv));
  vec2 roadTexels = fwidth(roadUv) * vec2(textureSize(tReflection, 0));
  float footprintMip = log2(max(1.0, length(roadTexels)));
  float puddleMip = mix(${ROAD.puddleMip.join(', ')}, distanceFilter);
  float surfaceMip = mix(${ROAD.asphaltMip}, puddleMip, puddle);
  vec3 roadSample = textureLod(tReflection, roadUv, max(surfaceMip, footprintMip)).rgb;
  vec3 roadMirror = ${finiteRgb('roadSample')};
  if (vReflectionCoord.w > 0.0) {
    outgoingLight += roadMirror * roadFresnel * mix(0.25, 1.04, puddle) * damp * uMirror * uMirrorGain * roadBorder.x * roadBorder.y;
  }
}`;

export interface RoadSurface {
  readonly material: THREE.MeshStandardMaterial;
  readonly wetness: THREE.IUniform<number>;
  readonly wake: WheelWake;
  updateRain(rain: number, seconds: number, mostWater: number): void;
}

export function createRoadSurface(reflection: PlanarReflection, laneWidth: number, edge: number, mirrorGain = 1): RoadSurface {
  const wetness: THREE.IUniform<number> = { value: 1 };
  const wake = new WheelWake();
  const retained = { value: 0 };
  let initialRain = true;
  const material = new THREE.MeshStandardMaterial({
    ...surfaceMaps('asphalt'),
    color: ROAD.tint,
    roughness: 1,
    metalness: 0,
    envMapIntensity: ROAD.environmentIntensity,
  });
  material.customProgramCacheKey = () => 'pbr-wet-road';
  material.onBeforeCompile = (shader) => {
    shader.uniforms['tReflection'] = { value: reflection.target.texture };
    shader.uniforms['uReflectionMatrix'] = { value: reflection.textureMatrix };
    shader.uniforms['uWaves'] = { value: wake.waves };
    shader.uniforms['uWetness'] = wetness;
    shader.uniforms['uStandingWater'] = retained;
    shader.uniforms['uMirror'] = reflection.strength;
    shader.uniforms['uMirrorGain'] = { value: mirrorGain };
    shader.uniforms['uLaneWidth'] = { value: laneWidth };
    shader.uniforms['uRoadEdge'] = { value: edge };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform mat4 uReflectionMatrix;\nvarying vec4 vReflectionCoord;\nvarying vec3 vRoadWorld;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvec4 roadWorld = modelMatrix * vec4(transformed, 1.0);\nvRoadWorld = roadWorld.xyz;\nvReflectionCoord = uReflectionMatrix * roadWorld;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${ROAD_PARS}`)
      .replace('#include <map_fragment>', ASPHALT)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nfloat wetRoughness = mix(${ROAD.puddleRoughness.join(', ')}, distanceFilter);
roughnessFactor = clamp(mix(roughnessFactor * mix(1.0, 0.72, damp) + shoulder * 0.1, wetRoughness, puddle), ${ROAD.puddleRoughness[0]}, 1.0);`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, nonPerturbedNormal, max(puddle * 0.9, distanceFilter)));\nvec2 tireSlope = wakeSlope(vRoadWorld.xz, puddle, roadFootprint);\nnormal = normalize(normal + mat3(viewMatrix) * vec3(tireSlope.x, 0.0, tireSlope.y));')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
vec3 glint = reflectedLight.directSpecular;
float peak = max(glint.r, max(glint.g, glint.b));
reflectedLight.directSpecular /= 1.0 + max(0.0, peak - 0.42) * smoothstep(0.0, 0.65, puddle) * 2.2;`)
      .replace('#include <opaque_fragment>', `${ROAD_REFLECTION}\n#include <opaque_fragment>`);
  };
  return { material, wetness, wake, updateRain(rain, seconds, mostWater) {
    wake.step(seconds);
    const amount = Math.max(0, Math.min(1, rain));
    wetness.value = roadWetness(amount);
    retained.value = initialRain ? amount : standingWater(retained.value, amount, seconds, mostWater);
    initialRain = false;
  } };
}

export function roadPaint(colour: number, roughness: number): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({
    color: colour, roughness, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vPaintWorld;\nvarying float vPaintAcross;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vec4 paintPosition = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  paintPosition = instanceMatrix * paintPosition;
#endif
vPaintWorld = (modelMatrix * paintPosition).xz;
vPaintAcross = uv.x;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vPaintWorld;\nvarying float vPaintAcross;\n${ROAD_NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float paintFootprint = length(fwidth(vPaintWorld));
float nearPaint = 1.0 - smoothstep(${ROAD.paintFootprint.join(', ')}, paintFootprint);
float flecks = filteredRoadNoise(vPaintWorld * 37.0, paintFootprint * 37.0);
float paintWeather = filteredRoadNoise(vPaintWorld * 3.6, paintFootprint * 3.6);
float edgeDistance = min(vPaintAcross, 1.0 - vPaintAcross);
float chipped = smoothstep(0.56, 0.82, flecks * 0.66 + paintWeather * 0.34 - edgeDistance * 0.32);
diffuseColor.rgb = mix(diffuseColor.rgb * (0.8 + 0.2 * paintWeather), vec3(0.078, 0.079, 0.081), chipped * nearPaint * 0.85);`);
  };
  return material;
}
