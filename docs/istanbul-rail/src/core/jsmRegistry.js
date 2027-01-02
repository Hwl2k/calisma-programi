// Three.js çekirdeği ve jsm (three/addons) modüllerinin tek giriş kapısı.
// Başka hiçbir dosya three ya da three/addons yolunu doğrudan içe aktarmaz; sürüm ve semboller burada denetlenir.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { SimplexNoise } from 'three/addons/math/SimplexNoise.js';
import { MeshSurfaceSampler } from 'three/addons/math/MeshSurfaceSampler.js';
import WebGL from 'three/addons/capabilities/WebGL.js';

export const PINNED_REVISION = '188';

/** Modül yolu → bu projede kullanılan semboller. */
export const JSM = {
  'controls/OrbitControls.js': { OrbitControls },
  'loaders/GLTFLoader.js': { GLTFLoader },
  'exporters/GLTFExporter.js': { GLTFExporter },
  'loaders/DRACOLoader.js': { DRACOLoader },
  'loaders/KTX2Loader.js': { KTX2Loader },
  'libs/meshopt_decoder.module.js': { MeshoptDecoder },
  'environments/RoomEnvironment.js': { RoomEnvironment },
  'utils/BufferGeometryUtils.js': { mergeGeometries: BufferGeometryUtils.mergeGeometries, mergeVertices: BufferGeometryUtils.mergeVertices, toCreasedNormals: BufferGeometryUtils.toCreasedNormals },
  'geometries/RoundedBoxGeometry.js': { RoundedBoxGeometry },
  'postprocessing/EffectComposer.js': { EffectComposer },
  'postprocessing/RenderPass.js': { RenderPass },
  'postprocessing/UnrealBloomPass.js': { UnrealBloomPass },
  'postprocessing/OutputPass.js': { OutputPass },
  'postprocessing/SMAAPass.js': { SMAAPass },
  'objects/Sky.js': { Sky },
  'lines/LineSegments2.js': { LineSegments2 },
  'lines/LineSegmentsGeometry.js': { LineSegmentsGeometry },
  'lines/LineMaterial.js': { LineMaterial },
  'math/SimplexNoise.js': { SimplexNoise },
  'math/MeshSurfaceSampler.js': { MeshSurfaceSampler },
  'capabilities/WebGL.js': { WebGL }
};

const ADDON_BASE = new URL('../../vendor/three/addons/', import.meta.url).href;

/** Açılışta ve F3'te: her sembol gerçekten geldi mi, sürüm doğru mu, eski küresel THREE karışmış mı? */
export function jsmCheck() {
  const list = [];
  for (const [path, syms] of Object.entries(JSM)) for (const [name, v] of Object.entries(syms)) list.push({ path: 'three/addons/' + path, name, ok: v !== undefined && v !== null });
  return { revision: THREE.REVISION, pinned: PINNED_REVISION, versionOk: String(THREE.REVISION).startsWith(PINNED_REVISION), legacyGlobal: typeof globalThis.THREE !== 'undefined', list, missing: list.filter(e => !e.ok) };
}

let _gltf = null;
/** Draco, KTX2 ve Meshopt çözücüleri bağlı, tek GLTFLoader. Çözücü dosyaları ilk gereken modelde iner. */
export function gltfLoader(renderer) {
  if (_gltf) return _gltf;
  const draco = new DRACOLoader().setDecoderPath(ADDON_BASE + 'libs/draco/gltf/');
  const ktx2 = new KTX2Loader().setTranscoderPath(ADDON_BASE + 'libs/basis/');
  if (renderer) ktx2.detectSupport(renderer);
  _gltf = new GLTFLoader().setDRACOLoader(draco).setKTX2Loader(ktx2);
  _gltf.setMeshoptDecoder(MeshoptDecoder);
  return _gltf;
}

export const { mergeGeometries, mergeVertices, toCreasedNormals } = BufferGeometryUtils;
export {
  THREE, OrbitControls, GLTFLoader, GLTFExporter, DRACOLoader, KTX2Loader, MeshoptDecoder, RoomEnvironment, RoundedBoxGeometry,
  EffectComposer, RenderPass, UnrealBloomPass, OutputPass, SMAAPass, Sky, LineSegments2, LineSegmentsGeometry, LineMaterial,
  SimplexNoise, MeshSurfaceSampler, WebGL
};
