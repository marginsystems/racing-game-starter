import * as THREE from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { smoothstep } from '../../sim/math.ts';
import { warmNightPhoto } from './night-photo.ts';
import { createShadowLight, type Sky } from './sky.ts';
import { photoEnvironment, skyEnvironment } from './sky-environment.ts';
import { loadVisibleSkyPhoto, SKY_PHOTO } from './sky-photo.ts';
import type { TimeOfDay } from './time-of-day.ts';

export const CITY_SKY = {
  environmentUrl: 'hdr/city_night_512.hdr',
  photoEnvironmentIntensity: 0.035,
  domeRadius: 1450,
  environmentSigma: 0.015,
  shadowHalfExtent: 70,
  shadowDistance: 220,
  photoFadeSeconds: 0.64,
  photoHorizon: [-0.075, 0.075],
  photoSpill: 0.24,
  discEdge: 1.12,
} as const;

export const photoShare = (started: number, seconds: number): number => smoothstep(0, CITY_SKY.photoFadeSeconds, seconds - started);

const glsl = (value: number): string => (Number.isInteger(value) ? value.toFixed(1) : String(value));

const SKY_VERTEX = `varying vec3 vDirection;
void main(){
  vDirection = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const SKY_FRAGMENT = `uniform vec3 uSun; uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uGlow; uniform vec3 uCloud; uniform vec3 uDisc; uniform vec3 uHalo;
uniform float uTime; uniform float uDiscRadians; uniform float uHaloFalloff; uniform float uGlowFollowsSun; uniform float uPhotoShare;
uniform sampler2D uPhoto;
varying vec3 vDirection;
float skyHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float skyNoise(vec2 p){
  vec2 cell = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(skyHash(cell), skyHash(cell + vec2(1.0, 0.0)), f.x), mix(skyHash(cell + vec2(0.0, 1.0)), skyHash(cell + vec2(1.0, 1.0)), f.x), f.y);
}
vec3 nightPhoto(vec3 dir){
  vec2 uv = vec2(atan(dir.z, dir.x) * 0.15915494 + 0.5, asin(clamp(dir.y, -1.0, 1.0)) * 0.31830989 + 0.5);
  vec2 east = dFdx(uv), north = dFdy(uv);
  east.x = fract(east.x + 0.5) - 0.5;
  north.x = fract(north.x + 0.5) - 0.5;
  vec3 encoded = texture2DGradEXT(uPhoto, uv, east, north).rgb;
  return (exp2(encoded * ${glsl(SKY_PHOTO.encodeStops)}) - 1.0) / ${glsl(SKY_PHOTO.encodeGain)} * ${glsl(SKY_PHOTO.nightExposure)};
}
void main(){
  vec3 dir = normalize(vDirection);
  float low = max(1.0 - clamp(dir.y, 0.0, 1.0), 0.0);
  float angle = acos(clamp(dot(dir, uSun), -1.0, 1.0));
  float facing = mix(1.0, 0.16 + 0.84 * smoothstep(-0.7, 1.0, dot(dir, uSun)), uGlowFollowsSun);
  vec3 band = uGlow * pow(max(low, 0.0), 12.0);
  vec3 colour = mix(uZenith, uHorizon, pow(max(low, 0.0), 3.0)) + band * facing;
  vec2 drift = dir.xz / max(dir.y + 0.35, 0.05) * 1.6 + vec2(uTime * 0.004, 0.0);
  float cells = skyNoise(drift) * 0.6 + skyNoise(drift * 2.3 + 7.0) * 0.4;
  float cloud = smoothstep(0.5, 0.85, cells) * smoothstep(-0.02, 0.25, dir.y);
  colour += uHalo * exp(-angle * uHaloFalloff) * (1.0 - cloud * 0.5);
  colour += uCloud * cloud * (0.5 + 1.5 * exp(-angle * 3.0));
  float disc = 1.0 - smoothstep(uDiscRadians, uDiscRadians * ${glsl(CITY_SKY.discEdge)}, angle);
  colour += uDisc * disc * (1.0 - cloud * 0.7);
  if(uPhotoShare > 0.0) {
    float aboveHorizon = smoothstep(${CITY_SKY.photoHorizon.map(glsl).join(', ')}, dir.y);
    vec3 backdrop = mix(uHorizon * ${glsl(CITY_SKY.photoSpill)}, nightPhoto(dir), aboveHorizon) + band * ${glsl(CITY_SKY.photoSpill)};
    colour = mix(colour, backdrop, uPhotoShare);
  }
  gl_FragColor = vec4(colour, 1.0);
}`;

async function loadNightEnvironment(): Promise<THREE.DataTexture | null> {
  try {
    const photo = await new HDRLoader().loadAsync(CITY_SKY.environmentUrl);
    photo.mapping = THREE.EquirectangularReflectionMapping;
    warmNightPhoto(photo);
    return photo;
  } catch (error) {
    console.warn('Could not load the night photo.', error);
    return null;
  }
}

export function createCitySky(scene: THREE.Scene, renderer: THREE.WebGLRenderer, time: TimeOfDay, initiallyActive: boolean): Sky {
  const uniforms = {
    uSun: { value: new THREE.Vector3(...time.sun.direction).normalize() },
    uZenith: { value: new THREE.Vector3(...time.zenith) },
    uHorizon: { value: new THREE.Vector3(...time.horizon) },
    uGlow: { value: new THREE.Vector3(...time.glow) },
    uCloud: { value: new THREE.Vector3(...time.cloud) },
    uDisc: { value: new THREE.Vector3(...time.sun.disc) },
    uHalo: { value: new THREE.Vector3(...time.sun.halo) },
    uTime: { value: 0 },
    uDiscRadians: { value: time.sun.discRadians },
    uHaloFalloff: { value: time.sun.haloFalloff },
    uGlowFollowsSun: { value: time.glowFollowsSun },
    uPhotoShare: { value: 0 },
    uPhoto: { value: new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1) as THREE.Texture },
  };
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader: SKY_VERTEX, fragmentShader: SKY_FRAGMENT, side: THREE.BackSide, depthWrite: false, fog: false });
  const geometry = new THREE.SphereGeometry(1, 48, 24);
  const dome = new THREE.Mesh(geometry, material);
  dome.scale.setScalar(CITY_SKY.domeRadius);
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  scene.add(dome);

  const skyOnly = new THREE.Scene();
  const probe = new THREE.Mesh(geometry, material);
  probe.scale.setScalar(100);
  skyOnly.add(probe);
  let environment = skyEnvironment(renderer, skyOnly, CITY_SKY.environmentSigma, 1, 400);
  let environmentIntensity = time.environmentIntensity;
  let active = initiallyActive, photoReady = false, photoStarted: number | null = null;
  const background = new THREE.Color(0x000000);
  const fog = new THREE.FogExp2(time.fog.colour, time.fog.density);
  const sun = createShadowLight(scene, {
    direction: time.sun.direction, colour: time.sun.colour, intensity: time.sun.intensity,
    halfExtent: CITY_SKY.shadowHalfExtent, distance: CITY_SKY.shadowDistance,
  });
  const fill = new THREE.HemisphereLight(time.fill.sky, time.fill.ground, time.fill.intensity);
  scene.add(fill);

  function setActive(next: boolean): void {
    active = next;
    dome.visible = sun.light.visible = fill.visible = next;
    if (!next) return;
    scene.background = background;
    scene.fog = fog;
    scene.environment = environment;
    scene.environmentIntensity = environmentIntensity;
  }
  setActive(initiallyActive);

  if (time.nightPhotos) {
    void loadNightEnvironment().then((photo) => {
      if (!photo) return;
      const previous = environment;
      environment = photoEnvironment(renderer, photo);
      environmentIntensity = CITY_SKY.photoEnvironmentIntensity;
      if (active) setActive(true);
      previous.dispose();
      photo.dispose();
    });
    void loadVisibleSkyPhoto(SKY_PHOTO.night).then((photo) => {
      if (!photo) return;
      uniforms.uPhoto.value = photo;
      photoReady = true;
    });
  }

  return {
    dome,
    look: time.look,
    exposure: time.exposure,
    lampDay: time.daylight,
    follow: sun.follow,
    update(camera, seconds) {
      dome.position.setFromMatrixPosition(camera.matrixWorld);
      uniforms.uTime.value = seconds;
      if (!photoReady || uniforms.uPhotoShare.value >= 1) return;
      photoStarted ??= seconds;
      uniforms.uPhotoShare.value = photoShare(photoStarted, seconds);
    },
    setShadowMapSize: sun.setMapSize,
    setActive,
  };
}
