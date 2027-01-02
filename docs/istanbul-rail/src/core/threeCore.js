// Three.js'in yalnız hesap yapan çekirdeği. İşçi çekirdekler import haritasını göremediği için dosya yolu doğrudandır;
// three.module.js de aynı dosyayı yükler, yani ana çekirdekte ikinci bir kopya oluşmaz.
import * as THREE from '../../vendor/three/three.core.js';
export { THREE };
export const triangulate = o => THREE.ShapeUtils.triangulateShape(o.map(p => new THREE.Vector2(p[0], p[1])), []);
