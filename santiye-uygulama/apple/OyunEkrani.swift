import SwiftUI
import WebKit

/// Oyunun dosyalarını uygulamanın içinden "santiye://oyun/..." adresiyle verir.
/// file:// adresinde JavaScript modülleri ve fetch çalışmadığı için gerekli.
final class DosyaSunucu: NSObject, WKURLSchemeHandler {
    private let kok = Bundle.module.resourceURL!.appendingPathComponent("Oyun").standardizedFileURL
    private let kuyruk = DispatchQueue(label: "santiye.dosya", qos: .userInitiated)
    private var acik = Set<ObjectIdentifier>()   // yalnızca ana iş parçacığında kullanılır

    private static let turler = [
        "html": "text/html; charset=utf-8", "js": "text/javascript; charset=utf-8",
        "css": "text/css; charset=utf-8", "webp": "image/webp", "png": "image/png",
        "glb": "model/gltf-binary", "woff2": "font/woff2", "md": "text/plain; charset=utf-8", "txt": "text/plain; charset=utf-8"
    ]

    func webView(_ webView: WKWebView, start gorev: WKURLSchemeTask) {
        let kimlik = ObjectIdentifier(gorev)
        acik.insert(kimlik)
        let adres = gorev.request.url!
        let yol = adres.path.isEmpty || adres.path == "/" ? "/index.html" : adres.path
        let dosya = kok.appendingPathComponent(yol).standardizedFileURL
        let izinli = dosya.path.hasPrefix(kok.path + "/")
        kuyruk.async {
            let veri = izinli ? try? Data(contentsOf: dosya, options: .mappedIfSafe) : nil
            DispatchQueue.main.async {
                // Durdurulmuş göreve cevap vermek uygulamayı çökertir.
                guard self.acik.remove(kimlik) != nil else { return }
                let tur = Self.turler[dosya.pathExtension.lowercased()] ?? "application/octet-stream"
                let cevap = HTTPURLResponse(
                    url: adres, statusCode: veri == nil ? 404 : 200, httpVersion: "HTTP/1.1",
                    headerFields: ["Content-Type": tur, "Content-Length": String(veri?.count ?? 0)])!
                gorev.didReceive(cevap)
                gorev.didReceive(veri ?? Data())
                gorev.didFinish()
            }
        }
    }

    func webView(_ webView: WKWebView, stop gorev: WKURLSchemeTask) {
        acik.remove(ObjectIdentifier(gorev))
    }
}

struct OyunEkrani: UIViewRepresentable {
    final class Yonetici: NSObject, WKNavigationDelegate {
        // Bellek dolup sayfa kapanırsa siyah ekranda kalmasın, yeniden açılsın.
        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
            webView.load(URLRequest(url: OyunEkrani.adres))
        }

        // Dış bağlantılar (model kredileri) Safari'de açılır.
        func webView(_ webView: WKWebView, decidePolicyFor eylem: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            if let u = eylem.request.url, u.scheme == "https" || u.scheme == "http" {
                UIApplication.shared.open(u)
                decisionHandler(.cancel)
            } else {
                decisionHandler(.allow)
            }
        }
    }

    static let adres = URL(string: "santiye://oyun/index.html")!

    func makeCoordinator() -> Yonetici { Yonetici() }

    func makeUIView(context: Context) -> WKWebView {
        let ayar = WKWebViewConfiguration()
        ayar.setURLSchemeHandler(DosyaSunucu(), forURLScheme: "santiye")
        ayar.allowsInlineMediaPlayback = true
        ayar.mediaTypesRequiringUserActionForPlayback = []
        let web = WKWebView(frame: .zero, configuration: ayar)
        web.navigationDelegate = context.coordinator
        web.isOpaque = false
        web.backgroundColor = .black
        web.scrollView.backgroundColor = .black
        web.scrollView.isScrollEnabled = false
        web.scrollView.bounces = false
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.allowsLinkPreview = false
        web.load(URLRequest(url: Self.adres))
        return web
    }

    func updateUIView(_ web: WKWebView, context: Context) {}
}
