// Dağıtım paketleri: sw.js (internetsiz liste) ve tek dosyalık oyun.
// Kullanım: node araclar/paketle.mjs [çıktı klasörü]   (tek dosya için esbuild gerekir: npm i esbuild ya da ESBUILD=/yol/esbuild)
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { deflateRawSync } from 'node:zlib';

const KOK = join(dirname(fileURLToPath(import.meta.url)), '..'), CIKTI = process.argv[2];
const gez = d => readdirSync(join(KOK, d), { withFileTypes: true }).flatMap(e => e.isDirectory() ? gez(join(d, e.name)) : [join(d, e.name).split(sep).join('/')]);
const hepsi = ['index.html', 'manifest.webmanifest', ...['src', 'vendor', 'data', 'modeller', 'ikon'].flatMap(gez)].filter(f => !/LICENSE$/.test(f)).sort();

// 0. Duyurular: açık oyunların izlediği dosya (internetsiz listeye girmez, hep ağdan okunur)
const { DUYURULAR } = await import(pathToFileURL(join(KOK, 'src/config/duyurular.js')).href);
writeFileSync(join(KOK, 'duyurular.json'), JSON.stringify(DUYURULAR, null, 1) + '\n');

// 1. Servis çalışanı
const liste = Object.fromEntries(hepsi.map(f => [f, createHash('sha256').update(readFileSync(join(KOK, f))).digest('hex').slice(0, 10)]));
writeFileSync(join(KOK, 'sw.js'), readFileSync(join(KOK, 'araclar/sw.taslak.js'), 'utf8').replace(/^\/\/ Ana ekrana.*\n/, '// Otomatik üretildi: araclar/paketle.mjs. Elle değiştirmeyin.\n').replace('{/*LISTE*/}', () => JSON.stringify(liste)));
console.log('sw.js', hepsi.length, 'dosya', (hepsi.reduce((a, f) => a + readFileSync(join(KOK, f)).length, 0) / 1e6).toFixed(1), 'MB');
if (CIKTI) {
  mkdirSync(CIKTI, { recursive: true });
  // 2. Tek dosya: kod tek betikte, veri ve modeller sayfaya gömülü; fetch gömülü dosyalara yönlenir
  const es = await import(process.env.ESBUILD ? pathToFileURL(join(process.env.ESBUILD, 'lib/main.js')).href : 'esbuild'), build = es.build || es.default.build;
  const esle = { name: 'three', setup(b) { b.onResolve({ filter: /^three$/ }, () => ({ path: join(KOK, 'vendor/three/three.module.js') })); b.onResolve({ filter: /^three\/addons\// }, a => ({ path: join(KOK, 'vendor/three/addons', a.path.slice(13)) })); } };
  const isci = (await build({ entryPoints: [join(KOK, 'src/is/isci.js')], bundle: true, minify: true, format: 'iife', target: 'es2022', write: false, charset: 'utf8', legalComments: 'none' })).outputFiles[0].contents;
  const js = (await build({ entryPoints: [join(KOK, 'src/main.js')], bundle: true, minify: true, format: 'esm', target: 'es2022', write: false, charset: 'utf8', legalComments: 'none', plugins: [esle], define: { 'import.meta.url': '"https://gomulu.invalid/src/a/b.js"' } })).outputFiles[0].text.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
  const goz = f => /^(data|modeller)\//.test(f) && f !== 'data/uydu.webp' || /^vendor\/three\/addons\/libs\/(draco|basis)\//.test(f); // büyük uydu resmi yerine küçüğü kullanılır
  const veri = [...hepsi.filter(goz), 'data/isci.js'].map(f => { const a = f === 'data/isci.js' ? Buffer.from(isci) : readFileSync(join(KOK, f)), z = deflateRawSync(a, { level: 9 }), s = z.length < a.length * .94; return `<script type="text/plain" data-ad="${f}"${s ? ' data-s' : ''}>${(s ? z : a).toString('base64')}</script>`; }).join('\n');
  const on = `window.__tek=true;(()=>{const F=new Map(),hazir=new Map();for(const e of document.querySelectorAll('script[data-ad]'))F.set(e.dataset.ad,e);const asil=window.fetch.bind(window);const coz=async ad=>{const e=F.get(ad),t=e.textContent;let b;if(Uint8Array.fromBase64)b=Uint8Array.fromBase64(t);else{const s=atob(t);b=new Uint8Array(s.length);for(let i=0;i<s.length;i++)b[i]=s.charCodeAt(i);}e.textContent='';if(e.dataset.s!==undefined)b=new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());return b;};window.fetch=(u,o)=>{const a=typeof u==='string'?u:u.url||String(u);if(!a.includes('gomulu.invalid'))return asil(u,o);let ad=decodeURI(a).replace(/^.*?(?=(?:data|modeller|vendor)\\/)/,'');if(ad==='data/uydu.webp')ad='data/uydu2.webp';if(!F.has(ad))return Promise.resolve(new Response('',{status:404}));if(!hazir.has(ad))hazir.set(ad,coz(ad));return hazir.get(ad).then(b=>new Response(b,{status:200,headers:{'content-type':/\\.js$/.test(ad)?'text/javascript':/wasm$/.test(ad)?'application/wasm':'application/octet-stream'}}));};})();`;
  const css = readFileSync(join(KOK, 'src/ui/arayuz.css'), 'utf8'), ikon = readFileSync(join(KOK, 'ikon/ikon-180.png')).toString('base64');
  let h = readFileSync(join(KOK, 'index.html'), 'utf8').replace(/<link rel="manifest".*\n/, '').replace(/<link rel="apple-touch-icon".*\n/, () => `<link rel="apple-touch-icon" href="data:image/png;base64,${ikon}">\n`).replace(/<link rel="icon".*\n/, () => `<link rel="icon" type="image/png" href="data:image/png;base64,${ikon}">\n`).replace(/<link rel="stylesheet".*\n/, () => `<style>\n${css}</style>\n`).replace(/<script type="importmap">.*\n/, '').replace(/<script>\s*\/\* Modüller[\s\S]*?<\/script>\n/, '');
  h = h.replace(/<script type="module" src="\.\/src\/main\.js"><\/script>/, () => `${veri}\n<script>${on}</script>\n<script type="module">${js}</script>`);
  writeFileSync(join(CIKTI, 'peron34-istanbul-ray.html'), h); console.log('tek dosya', (Buffer.byteLength(h) / 1048576).toFixed(2), 'MiB, betik', (js.length / 1e6).toFixed(2), 'MB');
}
if (!existsSync(join(KOK, 'sw.js'))) process.exit(1); void relative;
