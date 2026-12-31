import Foundation
import Testing
@testable import EnlemCore

@Suite struct SignTextTests {
    @Test func turkceTabela() {
        let long = SignText("15 Temmuz Şehitler Köprüsü, Kadıköy yönündeki Barbaros Blv. istikametine doğru sağdan gidin")
        #expect(long.primary == "Barbaros Blv.")
        #expect(long.toward == "15 Temmuz Şehitler Köprüsü, Kadıköy")
        #expect(long.side == .right)
        #expect(!long.isFullTurn)

        let turn = SignText("Rıhtım Cd. istikametine doğru sola dönün")
        #expect(turn.primary == "Rıhtım Cd.")
        #expect(turn.side == .left && turn.isFullTurn)

        #expect(SignText("Kadıköy, Acıbadem yönüne doğru sağdan gidin").primary == "Kadıköy, Acıbadem")
        #expect(SignText("Hedef sağınızda").primary == "Hedef sağınızda")
    }

    @Test func yolAdindakiSagSolYaniltmaz() {
        #expect(SignText("Sağlık Cd. istikametine doğru sola dönün").side == .left)
        #expect(SignText("Turn left onto Right St").side == .left)
    }

    @Test func ingilizceTabela() {
        let s = SignText("Keep right onto Barbaros Blv. toward 15 Temmuz Şehitler Köprüsü")
        #expect(s.primary == "Barbaros Blv.")
        #expect(s.toward == "15 Temmuz Şehitler Köprüsü")
        #expect(SignText("At the roundabout, take the second exit onto Main St").isRoundabout)
    }

    /// Cümleler Apple'ın servisinden alındı.
    @Test func donelKavsakTabelasi() {
        let exit = SignText("Dönel kavşakta Yalıkavak, Gündoğan yönündeki Kapuz Cd. istikametine doğru ikinci çıkıştan çıkın")
        #expect(exit.primary == "Kapuz Cd." && exit.toward == "Yalıkavak, Gündoğan" && exit.exit == 2 && exit.isRoundabout)
        let turn = SignText("Dönel kavşakta, atatürk Yalıkavak Cd. istikametine doğru hafif sola dönün")
        #expect(turn.primary == "Atatürk Yalıkavak Cd." && turn.toward == nil && turn.exit == nil && turn.isRoundabout && turn.side == .left)
        #expect(SignText("Dönel kavşakta, inönü Cd. istikametine doğru sola dönün").primary == "İnönü Cd.")
        #expect(SignText("U dönüşü yapmak için dönel kavşağı kullanın").isRoundabout)
        #expect(SignText("At the roundabout, take the second exit onto Main St").exit == 2)
        // Yol adı "Rotary" olunca kavşak sanılmaz.
        #expect(!SignText("Rotary Cd. istikametine doğru sağa dönün").isRoundabout)
        #expect(SignText("İkinci Cd. istikametine doğru sağa dönün").exit == nil)
    }

    /// Cümleler Apple'ın servisinden alındı: aynı çıkışlar iki dilde.
    @Test(arguments: [
        ("Kurtköy, Pendik yönündeki çıkıştan çıkın", "Kurtköy, Pendik", nil, nil, nil),
        ("Take the exit toward Kurtköy, Pendik", "Kurtköy, Pendik", nil, nil, nil),
        ("Ankara yönündeki O4, E80 istikametine doğru K.7. çıkıştan çıkın", "O4, E80", "Ankara", "K.7", nil),
        ("Take exit K.7 onto O4, E80 toward Ankara", "O4, E80", "Ankara", "K.7", nil),
        ("İzmit (Kuzey), Otogar yönündeki D605 istikametine doğru K-241. çıkıştan çıkın", "D605", "İzmit (Kuzey), Otogar", "K-241", nil),
        ("Grand Central Parkway otoyolu için 22A-E. çıkıştan çıkın", "Grand Central Parkway", nil, "22A-E", nil),
        ("Take exit 22A-E to merge onto Grand Central Parkway", "Grand Central Parkway", nil, "22A-E", nil),
        ("Kuzey Marmara Otoyolu otoyolu için çıkıştan çıkın", "Kuzey Marmara Otoyolu", nil, nil, nil),
        ("Henley, High Wycombe yönüne doğru 8/9. çıkıştan çıkın", "Henley, High Wycombe", nil, "8/9", nil),
        ("I-278, RFK Bridge istikametine doğru soldan 17. çıkıştan çıkın", "I-278, RFK Bridge", nil, "17", SignText.Side.left),
        ("Take exit 17 on the left onto I-278, RFK Bridge", "I-278, RFK Bridge", nil, "17", SignText.Side.left)
    ] as [(String, String, String?, String?, SignText.Side?)])
    func otoyolCikisi(sentence: String, primary: String, toward: String?, code: String?, side: SignText.Side?) {
        let sign = SignText(sentence)
        #expect(sign.primary == primary && sign.toward == toward && sign.exitCode == code && sign.side == side)
        #expect(sign.isHighwayExit && !sign.isRoundabout && sign.exit == nil)
    }

    @Test(arguments: [
        ("İstanbul Çevre Yolu otoyoluna katılın", "İstanbul Çevre Yolu", nil, nil),
        ("Ankara, Şile yönündeki O.4 otoyolu için sağdan gidin", "O.4", "Ankara, Şile", SignText.Side.right),
        ("Otogar, Atatürk yönündeki İstanbul Çevre Yolu Bağlantısı otoyolunda soldan gidin", "İstanbul Çevre Yolu Bağlantısı", "Otogar, Atatürk", .left),
        ("Çamlıca Girişi-K13 otoyolunda soldan gidin", "Çamlıca Girişi-K13", nil, .left),
        ("Keep left on Istanbul Cevre Yolu Baglantisi toward Otogar, Atatürk", "Istanbul Cevre Yolu Baglantisi", "Otogar, Atatürk", .left),
        ("Keep left to merge onto M62 toward Liverpool, Warrington", "M62", "Liverpool, Warrington", .left),
        ("Take a slight right turn onto Grosvenor Gardens", "Grosvenor Gardens", nil, .right),
        ("Exit the ferry", "Exit the ferry", nil, nil)
    ] as [(String, String, String?, SignText.Side?)])
    func otoyoldaTabela(sentence: String, primary: String, toward: String?, side: SignText.Side?) {
        let sign = SignText(sentence)
        #expect(sign.primary == primary && sign.toward == toward && sign.side == side && !sign.isHighwayExit && sign.exitCode == nil)
    }

    @Test func servisinKucukHarfiDuzeltilir() {
        #expect(SignText.tidy("Dönel kavşakta, akbük, Söke yönündeki Cumhuriyet Cd. istikametine doğru tam sağa dönün")
            == "Dönel kavşakta, Akbük, Söke yönündeki Cumhuriyet Cd. istikametine doğru tam sağa dönün")
        #expect(SignText.tidy("Dönel kavşakta, sola dönün") == "Dönel kavşakta, sola dönün")
        #expect(SignText.tidy("Rıhtım Cd. istikametine doğru sola dönün") == "Rıhtım Cd. istikametine doğru sola dönün")
    }

    @Test func taninmayanCumleOlduguGibi() {
        let s = SignText("Feribota binin")
        #expect(s.primary == "Feribota binin" && s.toward == nil && s.side == nil)
    }
}

@Suite struct RouteStepTests {
    private let path = Fixtures.cityRoute().path

    /// Apple'ın verdiği düzen: ilk adım boş, talimat adımın sonunda uygulanır.
    private var raw: [RawStep] {
        [
            RawStep(instruction: "", length: 0, end: path.coordinate(at: 0)),
            RawStep(instruction: "Moda Cd. istikametine doğru sağa dönün", length: 1000, end: path.coordinate(at: 1000)),
            RawStep(instruction: "Rıhtım Cd. istikametine doğru sola dönün", length: 800, end: path.coordinate(at: 1800)),
            RawStep(instruction: "Hedef sağınızda", length: 600, end: path.coordinate(at: 2400))
        ]
    }

    @Test func talimatAdiminSonundaUygulanir() {
        let steps = RouteStep.steps(from: raw, along: path)
        #expect(steps.map { ($0.offset / 10).rounded() * 10 } == [1000, 1800, 2400])
        #expect(steps.map(\.maneuver.kind) == [.turn, .turn, .arrive])
        #expect(abs(steps[0].maneuver.angle - 90) < 3)
        #expect(abs(steps[1].maneuver.angle + 90) < 3)
    }

    @Test func otoyolAyrimindaTarafCumledenGelir() {
        // Dümdüz çizgide "sağdan gidin": geometri 0°, ok yine de sağı göstermeli.
        let line = RoutePath(Fixtures.line(from: Fixtures.start, bearing: 0, length: 3000))
        let steps = RouteStep.steps(from: [
            RawStep(instruction: "Kadıköy, Acıbadem yönüne doğru sağdan gidin", length: 1500, end: line.coordinate(at: 1500)),
            RawStep(instruction: "Hedefe ulaştınız", length: 1500, end: line.coordinate(at: 3000))
        ], along: line)
        #expect(steps[0].maneuver.kind == .slight)
        #expect(steps[0].maneuver.angle > 0)
    }

    /// Servis çıkışın tarafını ancak alışılmışın tersindeyse söyler.
    @Test(arguments: [
        (41.0, 29.0, "Kadıköy, Göztepe yönündeki çıkıştan çıkın", false), (41.0, 29.0, "Take exit K.11 on the left toward İzmir", true),
        (35.2, 33.4, "Girne yönündeki çıkıştan çıkın", true), (51.6, -1.0, "Take exit 8 onto M40, A40 toward Oxford", true),
        (40.7, -73.9, "Take exit 13S onto Van Wyck Expwy", false), (51.0, 2.3, "Take the exit toward Lille", false)
    ])
    func cikisOkununTarafi(latitude: Double, longitude: Double, sentence: String, isLeft: Bool) {
        let line = RoutePath(Fixtures.line(from: Coordinate(latitude: latitude, longitude: longitude), bearing: 0, length: 3000))
        let steps = RouteStep.steps(from: [
            RawStep(instruction: sentence, length: 1500, end: line.coordinate(at: 1500)),
            RawStep(instruction: "Arrive", length: 1500, end: line.coordinate(at: 3000))
        ], along: line)
        #expect(steps[0].maneuver.kind == .slight && steps[0].maneuver.isLeft == isLeft)
    }

    /// Güneyden girilen dönel kavşak; `exit`, çıkış yolunun pusula yönüdür.
    private func roundabout(exit: Double, radius: Double, clockwise: Bool = false) -> RoutePath {
        let center = Fixtures.start
        let turn: Double = clockwise ? 1 : -1
        let sweep = Heading.normalized(turn * (exit - 180))
        let ring = stride(from: 0, through: sweep == 0 ? 360 : sweep, by: 10).map { center.offset(meters: radius, bearing: 180 + turn * $0) }
        let entry = Fixtures.line(from: center.offset(meters: radius + 200, bearing: 180), bearing: 0, length: 200)
        let leave = Fixtures.line(from: center.offset(meters: radius, bearing: exit), bearing: exit, length: 300)
        return RoutePath(entry + ring + leave)
    }

    @Test(arguments: [14.0, 24, 40])
    func donelKavsaktaAciCikistanOkunur(radius: Double) {
        for (exit, angle) in [(90.0, 90.0), (0, 0), (270, -90)] {
            for clockwise in [false, true] {
                let path = roundabout(exit: exit, radius: radius, clockwise: clockwise)
                let steps = RouteStep.steps(from: [
                    RawStep(instruction: "At the roundabout, take the exit onto Main St", length: 200, end: path.coordinate(at: 200)),
                    RawStep(instruction: "Arrive", length: path.length - 200, end: path.coordinate(at: path.length))
                ], along: path)
                #expect(steps[0].maneuver.kind == .roundabout)
                #expect(abs(steps[0].maneuver.angle - angle) < 12, "çıkış \(exit), yarıçap \(radius)")
                #expect(steps[0].maneuver.isClockwise == clockwise)
            }
        }
    }

    @Test func ortakYolOrani() {
        #expect(path.overlap(with: path) == 1)
        let shortcut = RoutePath(Fixtures.line(from: Fixtures.start, bearing: 45, length: 2000))
        #expect(path.overlap(with: shortcut) < 0.3)
        // Dönüşten sonrası aynı: yalnızca kalan yol karşılaştırılır.
        let tail = RoutePath((0...140).map { path.coordinate(at: 1000 + Double($0) * 10) })
        #expect(path.overlap(with: tail, from: 1010) == 1)
        #expect(path.overlap(with: tail) < 0.7)
    }
}
