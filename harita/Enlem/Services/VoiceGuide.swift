import AVFoundation

/// Sesli yönlendirme. Müzik çalarken kısar, konuşma bitince eski düzeyine döndürür.
final class VoiceGuide {
    private let speaker: Speaker

    var isMuted = false {
        didSet { if isMuted { stop() } }
    }

    init(languageCode: String) {
        speaker = Speaker(languageCode: languageCode)
    }

    /// `calmly`: sırasını bekler ve yarıda kesilmez; karşılama ve öneri cümleleri içindir.
    func say(_ text: String, calmly: Bool = false) {
        guard !isMuted, !text.isEmpty else { return }
        speaker.say(text, calmly: calmly)
    }

    func stop() {
        speaker.stop()
    }
}

/// Telefonda yüklü seslerin en doğalı. Kullanıcı Ayarlar'dan gelişmiş bir ses indirince kendiliğinden o kullanılır.
nonisolated struct VoiceChoice: Equatable, Sendable {
    let name: String
    let isNatural: Bool

    static func best(for language: String) -> AVSpeechSynthesisVoice? {
        let natural = AVSpeechSynthesisVoice.speechVoices()
            .filter { $0.language == language && $0.quality != .default && !$0.voiceTraits.contains(.isNoveltyVoice) }
            .max { $0.quality.rawValue < $1.quality.rawValue }
        return natural ?? AVSpeechSynthesisVoice(language: language)
    }

    /// Ses listesi ilk istenişinde yavaş gelebilir; arka planda okunur.
    @concurrent
    static func current(for language: String) async -> VoiceChoice? {
        best(for: language).map { VoiceChoice(name: $0.name, isNatural: $0.quality != .default) }
    }
}

/// Ses oturumunu açmak ve sesi yüklemek onlarca milisaniye sürebilir. Haritanın akışı
/// kesilmesin diye konuşma, ana iş parçacığının dışında kendi sırasında yürür.
private actor Speaker {
    private nonisolated let queue = DispatchSerialQueue(label: "Walt.ses", qos: .userInitiated)
    nonisolated var unownedExecutor: UnownedSerialExecutor { queue.asUnownedSerialExecutor() }

    private let languageCode: String
    private lazy var voice = VoiceChoice.best(for: languageCode)
    /// Söylenen cümle yarıda kesilmez.
    private var isCalm = false
    private lazy var observer = SpeechObserver { [weak self] in self?.didFinish() }
    private lazy var synthesizer = {
        let synthesizer = AVSpeechSynthesizer()
        synthesizer.delegate = observer
        return synthesizer
    }()

    init(languageCode: String) {
        self.languageCode = languageCode
    }

    // Sıraya koymak, uyarıların söylendiği düzeni korur.

    nonisolated func say(_ text: String, calmly: Bool) {
        queue.async { self.assumeIsolated { $0.speak(text, calmly: calmly) } }
    }

    nonisolated func stop() {
        queue.async { self.assumeIsolated { $0.silence() } }
    }

    private nonisolated func didFinish() {
        queue.async { self.assumeIsolated { $0.releaseIfIdle() } }
    }

    private func speak(_ text: String, calmly: Bool) {
        // Yeni dönüş uyarısı eskisinden önemlidir; kuyrukta bekletme.
        if synthesizer.isSpeaking, !calmly, !isCalm { synthesizer.stopSpeaking(at: .word) }
        let session = AVAudioSession.sharedInstance()
        try? session.setCategory(.playback, mode: .voicePrompt, options: [.duckOthers, .interruptSpokenAudioAndMixWithOthers])
        try? session.setActive(true)
        isCalm = calmly
        let utterance = AVSpeechUtterance(string: text)
        // Müzik kısılırken ilk hece yutulmasın.
        utterance.preUtteranceDelay = 0.12
        utterance.voice = voice
        // Sakin ve anlaşılır: varsayılandan biraz yavaş, karşılama cümlelerinde daha da yumuşak.
        utterance.rate = AVSpeechUtteranceDefaultSpeechRate * (calmly ? 0.94 : 0.97)
        utterance.pitchMultiplier = calmly ? 1.03 : 1
        synthesizer.speak(utterance)
    }

    private func silence() {
        guard synthesizer.isSpeaking else { return }
        synthesizer.stopSpeaking(at: .immediate)
        release()
    }

    private func releaseIfIdle() {
        if !synthesizer.isSpeaking { release() }
    }

    private func release() {
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }
}

private nonisolated final class SpeechObserver: NSObject, AVSpeechSynthesizerDelegate {
    private let onFinish: @Sendable () -> Void

    init(onFinish: @escaping @Sendable () -> Void) {
        self.onFinish = onFinish
    }

    func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        onFinish()
    }
}
