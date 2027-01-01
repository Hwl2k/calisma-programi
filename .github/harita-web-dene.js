// Sayfayı telefonda gibi dolaşır, ekran görüntülerini alır. node gez.js <çıktı klasörü> [--sahte <maplibre dist klasörü>]
const { chromium, devices } = require('playwright'), fs = require('fs'), path = require('path')
const kok = path.resolve(process.argv[2]), cikti = process.argv[3], sahte = process.argv[4] === '--sahte'
const TUR = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', webmanifest: 'application/json' }
const A = [29.011, 41.079], B = [29.029, 40.9903]
const nokta = i => ({ longitude: A[0] + (B[0] - A[0]) * i / 200 + Math.sin(i / 9) * .004, latitude: A[1] + (B[1] - A[1]) * i / 200 })
function yanit(u) {
  if (u.pathname.includes('/calculateRoute/')) {
    const s = { lengthInMeters: 11800, travelTimeInSeconds: 1900 + (u.searchParams.get('departAt') ? new Date(u.searchParams.get('departAt')).getTime() / 1.8e6 % 5 * 150 : 0), noTrafficTravelTimeInSeconds: 1300 }
    if (u.searchParams.get('routeRepresentation')) return { routes: [{ summary: s }] }
    const r = k => ({ summary: { ...s, travelTimeInSeconds: 1900 + k * 400 }, legs: [{ points: [...Array(201)].map((_, i) => { const p = nokta(i); p.longitude += k * Math.sin(i / 64) * .012; return p }) }],
      sections: [{ sectionType: 'TRAFFIC', startPointIndex: 30, endPointIndex: 60, magnitudeOfDelay: 3 }],
      guidance: { instructions: ['DEPART', 'TURN_RIGHT', 'KEEP_LEFT', 'ARRIVE'].map((m, i) => ({ routeOffsetInMeters: i * 3900, travelTimeInSeconds: i * 630, maneuver: m, message: ['Büyükdere Caddesi üzerinden ilerleyin', 'Barbaros Bulvarı yönünde sağa dönün', 'Solda kalın, O-1', 'Varış noktasına ulaştınız'][i] })) } })
    return { routes: [r(0), r(1)] }
  }
  if (u.pathname.includes('reverseGeocode')) return { addresses: [{ address: { streetName: 'Barbaros Blv.', freeformAddress: 'Barbaros Blv., Beşiktaş' } }] }
  if (u.pathname.includes('/search/')) return { results: [0, 1, 2].map(i => ({ poi: { name: ['Kadıköy İskelesi', 'Kadıköy Rıhtım <b>', 'Kadıköy Meydanı'][i] }, address: { freeformAddress: 'Caferağa, Kadıköy, İstanbul' }, position: { lat: B[1] + i * .003, lon: B[0] + i * .002 } })) }
}
;(async () => {
  fs.mkdirSync(cikti, { recursive: true })
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  const c = await b.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined, locale: 'tr-TR', timezoneId: 'Europe/Istanbul', geolocation: { longitude: A[0], latitude: A[1] }, permissions: ['geolocation'] })
  if (sahte) await c.addInitScript(() => localStorage.setItem('enlem-anahtar', 'SAHTE'))
  const p = await c.newPage(), hatalar = []
  p.on('pageerror', e => hatalar.push(String(e)))
  p.on('console', m => m.type() === 'error' && hatalar.push(m.text()))
  await p.route('**/*', r => {
    const u = new URL(r.request().url())
    if (u.hostname === 'enlem.test') {
      const f = path.join(kok, u.pathname === '/' ? 'index.html' : u.pathname)
      return fs.existsSync(f) ? r.fulfill({ contentType: TUR[f.split('.').pop()] || 'text/plain', body: fs.readFileSync(f) }) : r.fulfill({ status: 204, body: '' })
    }
    if (!sahte) return r.continue()
    if (u.hostname === 'tiles.openfreemap.org') return r.fulfill({ json: { version: 8, sources: {}, layers: [{ id: 'z', type: 'background', paint: { 'background-color': u.pathname.includes('dark') ? '#22292c' : '#e8eeea' } }] } })
    const y = yanit(u)
    return y ? r.fulfill({ json: y, headers: { 'access-control-allow-origin': '*' } }) : r.fulfill({ status: 204, body: '' })
  })
  const cek = async (ad, ms) => { await p.waitForTimeout(ms || 2500); await p.screenshot({ path: path.join(cikti, ad + '.jpg'), type: 'jpeg', quality: 70, scale: 'css' }) }
  const bas = s => p.locator(s).first().click({ timeout: 20000 })
  try {
    await p.goto('https://enlem.test/'); await cek('1-ana', sahte ? 2000 : 8000)
    await bas('.arama [data-is=ara]'); await p.fill('#q', 'Kadıköy İskelesi'); await p.waitForSelector('[data-is=sec]', { timeout: 20000 }); await cek('2-arama', 800)
    await bas('[data-is=sec]'); await cek('3-yer'); await bas('[data-is=ev]'); await bas('[data-is=git]')
    await p.waitForSelector('.rota', { timeout: 20000 }); await cek('4-rota', 5000)
    await bas('[data-is=onizle]'); await cek('5-yol', 9000)
    console.log('kare/sn', await p.evaluate(() => new Promise(r => { let n = 0; const t = performance.now(); const f = () => { n++; performance.now() - t < 2000 ? requestAnimationFrame(f) : r(n / 2) }; f() })))
    await bas('[data-is=bitir]'); await cek('6-ana-ev', 3500)
    await bas('[data-is=kategori]'); await p.waitForSelector('[data-is=sec]', { timeout: 20000 }); await cek('7-yakinda', 4000); await bas('[data-is=kapat]')
    await bas('.arama [data-is=ayarlar]'); await bas('[data-is=tema][data-n="1"]'); await cek('8-ayarlar', 800); await bas('[data-is=kapat]'); await cek('9-beyaz', 5000); await bas('#panel [data-is=ev]'); await p.waitForSelector('.rota', { timeout: 20000 }); await cek('10-rota-beyaz', 4000)
  } catch (e) { hatalar.push(String(e)); await cek('hata', 100) }
  console.log(hatalar.length ? 'HATALAR\n' + [...new Set(hatalar)].join('\n') : 'hatasız')
  await b.close(); process.exit(hatalar.length ? 1 : 0)
})()
