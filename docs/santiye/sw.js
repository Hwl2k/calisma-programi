// Oyunu telefona indirir; sonra internetsiz açılır. SURUM ve DOSYALAR hazirla.sh ile dolar.
const AD = 'santiye-b2a2b81c0d', DOSYALAR = ["./", "assets/arms.glb", "assets/barn.glb", "assets/cement.glb", "assets/city.glb", "assets/container.glb", "assets/crane.glb", "assets/dumper.glb", "assets/excavator.glb", "assets/g_asphalt_c.webp", "assets/g_asphalt_n.webp", "assets/g_dirt_c.webp", "assets/g_dirt_n.webp", "assets/g_gravel_c.webp", "assets/g_gravel_n.webp", "assets/g_lawn_c.webp", "assets/g_lawn_n.webp", "assets/g_mud_c.webp", "assets/g_mud_n.webp", "assets/jersey.glb", "assets/loader.glb", "assets/mixer.glb", "assets/pallets.glb", "assets/pickup.glb", "assets/pines.glb", "assets/potty.glb", "assets/rock.glb", "assets/roller.glb", "assets/scaffold.glb", "assets/sedan.glb", "assets/silo.glb", "assets/site.glb", "assets/tractor.glb", "assets/trees.glb", "assets/turbine.glb", "assets/workers.glb", "font/OFL.txt", "font/barlow-condensed-latin-600-normal.woff2", "font/barlow-condensed-latin-800-normal.woff2", "font/barlow-condensed-latin-ext-600-normal.woff2", "font/barlow-condensed-latin-ext-800-normal.woff2", "font/barlow-latin-400-normal.woff2", "font/barlow-latin-500-normal.woff2", "font/barlow-latin-600-normal.woff2", "font/barlow-latin-ext-400-normal.woff2", "font/barlow-latin-ext-500-normal.woff2", "font/barlow-latin-ext-600-normal.woff2", "font/font.css", "ikon-180.png", "ikon-192.png", "ikon-512.png", "js/audio.js", "js/cab.js", "js/env.js", "js/main.js", "js/missions.js", "js/region.js", "js/terrain.js", "js/ui.js", "js/vehicles.js", "js/world.js", "kur.css", "kur.js", "manifest.webmanifest", "style.css", "vendor/LICENSE-three.txt", "vendor/jsm/loaders/GLTFLoader.js", "vendor/jsm/math/SimplexNoise.js", "vendor/jsm/objects/Sky.js", "vendor/jsm/postprocessing/EffectComposer.js", "vendor/jsm/postprocessing/GTAOPass.js", "vendor/jsm/postprocessing/MaskPass.js", "vendor/jsm/postprocessing/OutputPass.js", "vendor/jsm/postprocessing/Pass.js", "vendor/jsm/postprocessing/RenderPass.js", "vendor/jsm/postprocessing/ShaderPass.js", "vendor/jsm/postprocessing/UnrealBloomPass.js", "vendor/jsm/shaders/CopyShader.js", "vendor/jsm/shaders/GTAOShader.js", "vendor/jsm/shaders/LuminosityHighPassShader.js", "vendor/jsm/shaders/OutputShader.js", "vendor/jsm/shaders/PoissonDenoiseShader.js", "vendor/jsm/utils/BufferGeometryUtils.js", "vendor/jsm/utils/SkeletonUtils.js", "vendor/three.module.min.js"];
self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(AD), sira = [...DOSYALAR];
  const isci = async () => { for (let f; (f = sira.shift());) { if (await c.match(f)) continue; const r = await fetch(f, { cache: 'no-cache' }); if (!r.ok) throw new Error(f + ' ' + r.status); await c.put(f, r); } };
  await Promise.all([isci(), isci(), isci(), isci()]); await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('santiye-') && k !== AD) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(AD), r = await c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true });
    return r || fetch(e.request);
  })());
});
