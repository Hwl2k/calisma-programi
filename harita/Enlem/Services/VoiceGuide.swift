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

    func say(_ text: String) {
        guard !isMuted, !text.isEmpty else { return }
        speaker.say(text)
    }

    func stop() {
        speaker.stop()
    }
}

/// Ses oturumunu açmak ve sesi yüklemek onlarca milisaniye sürebilir. Haritanın akışı
/// kesilmesin diye konuşma, ana iş parçacığının dışında kendi sırasında yürür.
private actor Speaker {
    private nonisolated let queue = DispatchSerialQueue(label: "Enlem.ses", qos: .userInitiated)
    nonisolated var unownedExecutor: UnownedSerialExecutor { queue.asUnownedSerialExecutor() }

    private let languageCode: String
    private lazy var voice = AVSpeechSynthesisVoice(language: languageCode)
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

    nonisolated func say(_ text: String) {
        queue.async { self.assumeIsolated { $0.speak(text) } }
    }

    nonisolated func stop() {
        queue.async { self.assumeIsolated { $0.silence() } }
    }

    private nonisolated func didFinish() {
        queue.async { self.assumeIsolated { $0.releaseIfIdle() } }
    }

    private func speak(_ text: String) {
        // Yeni uyarı eskisinden önemlidir; kuyrukta bekletme.
        if synthesizer.isSpeaking { synthesizer.stopSpeaking(at: .word) }
        let session = AVAudioSession.sharedInstance()
        try? session.setCategory(.playback, mode: .voicePrompt, options: [.duckOthers, .interruptSpokenAudioAndMixWithOthers])
        try? session.setActive(true)
        let utterance = AVSpeechUtterance(string: text)
        utterance.voice = voice
        utterance.prefersAssistiveTechnologySettings = true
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
