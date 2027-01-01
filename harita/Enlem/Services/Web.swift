import EnlemCore
import Foundation
import OSLog
import Security

/// Açık servislere giden istekler. Hesap, çerez ve kimlik gönderilmez.
enum Web {
    enum Failure: LocalizedError {
        case noRoute, noTransit, offline, busy, badKey

        init(_ error: any Error) {
            self = switch error {
            case let error as Failure: error
            case ServiceError.noRoute: .noRoute
            default: .offline
            }
        }

        var errorDescription: String? {
            switch self {
            case .noRoute: String(localized: "No route found between these points.")
            case .noTransit: String(localized: "There are no timetables for this trip right now. Try driving, walking or cycling.")
            case .offline: String(localized: "Can't reach the directions service. Check your connection and try again.")
            case .busy: String(localized: "Too many requests. Try again in a minute.")
            case .badKey: String(localized: "TomTom didn't accept this key.")
            }
        }
    }

    private static let session: URLSession = {
        let setup = URLSessionConfiguration.ephemeral
        setup.timeoutIntervalForRequest = 15
        setup.httpCookieStorage = nil
        return URLSession(configuration: setup)
    }()

    static func data(from url: URL) async throws -> Data {
        let (data, response) = try await session.data(from: url)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        if status != 200 { Logger(subsystem: "Enlem", category: "servis").info("SERVİS \(url.host() ?? "", privacy: .public) \(status)") }
        switch status {
        case 200..<300: return data
        case 400, 404: throw Failure.noRoute
        case 401, 403: throw Failure.badKey
        case 429: throw Failure.busy
        default: throw Failure.offline
        }
    }

    /// Yanıtı arka planda çözer; uzun rotada on binlerce nokta vardır.
    @concurrent
    static func load<Value: Sendable>(_ url: URL, _ parse: @Sendable (Data) throws -> Value) async throws -> Value {
        try parse(await data(from: url))
    }
}

/// TomTom anahtarı telefonun anahtar zincirinde durur.
enum KeyVault {
    private static let query: [CFString: Any] = [
        kSecClass: kSecClassGenericPassword, kSecAttrService: "traffic", kSecAttrAccount: "tomtom"
    ]

    static func read() -> String? {
        var result: CFTypeRef?
        let request = query.merging([kSecReturnData: true]) { $1 }
        guard SecItemCopyMatching(request as CFDictionary, &result) == errSecSuccess, let data = result as? Data else { return nil }
        return String(data: data, encoding: .utf8)
    }

    static func write(_ key: String?) {
        SecItemDelete(query as CFDictionary)
        guard let key else { return }
        let item = query.merging([kSecValueData: Data(key.utf8), kSecAttrAccessible: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly]) { $1 }
        SecItemAdd(item as CFDictionary, nil)
    }
}
