import AVFoundation

/// Sesli yönlendirme. Müzik çalarken kısar, konuşma bitince eski düzeyine döndürür.
final class VoiceGuide: NSObject {
    private let synthesizer = AVSpeechSynthesizer()
    private let voice: AVSpeechSynthesisVoice?

    var isMuted = false {
        didSet { if isMuted { stop() } }
    }

    init(languageCode: String) {
        voice = AVSpeechSynthesisVoice(language: languageCode)
        super.init()
        synthesizer.delegate = self
    }

    func prepare() {
        try? AVAudioSession.sharedInstance().setCategory(
            .playback, mode: .voicePrompt, options: [.duckOthers, .interruptSpokenAudioAndMixWithOthers]
        )
    }

    func say(_ text: String) {
        guard !isMuted, !text.isEmpty else { return }
        // Yeni uyarı eskisinden önemlidir; kuyrukta bekletme.
        if synthesizer.isSpeaking { synthesizer.stopSpeaking(at: .word) }
        try? AVAudioSession.sharedInstance().setActive(true)
        let utterance = AVSpeechUtterance(string: text)
        utterance.voice = voice
        utterance.prefersAssistiveTechnologySettings = true
        synthesizer.speak(utterance)
    }

    func stop() {
        synthesizer.stopSpeaking(at: .immediate)
        release()
    }

    private func release() {
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }
}

extension VoiceGuide: AVSpeechSynthesizerDelegate {
    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        Task { @MainActor in
            if !self.synthesizer.isSpeaking { self.release() }
        }
    }
}
