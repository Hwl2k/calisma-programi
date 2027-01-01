import EnlemCore
import SwiftUI

/// Tema, ses, rota tercihleri ve yasal metinler.
struct SettingsView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @Environment(\.openURL) private var openURL
    @Environment(\.scenePhase) private var scenePhase
    @State private var voice: VoiceChoice?
    @State private var sampler = VoiceGuide(languageCode: TripText.voiceLanguage)

    var body: some View {
        @Bindable var preferences = model.preferences
        NavigationStack {
            ScrollView {
                VStack(spacing: 28) {
                    group("Appearance") {
                        HStack(spacing: 10) {
                            ForEach(Preferences.Theme.allCases) { theme in
                                ThemeOption(theme: theme, isSelected: preferences.theme == theme) { preferences.theme = theme }
                            }
                        }
                        .sensoryFeedback(.selection, trigger: preferences.theme)
                    }

                    group("Driving") {
                        VStack(spacing: 0) {
                            toggle("Voice guidance", "speaker.wave.2.fill", .green, $preferences.speaks)
                            separator
                            voiceSample
                            separator
                            toggle("Avoid tolls", "creditcard.fill", .blue, $preferences.avoidsTolls)
                            separator
                            toggle("Avoid highways", "road.lanes", .blue, $preferences.avoidsHighways)
                        }
                        .card()
                    }

                    group("Privacy and legal") {
                        VStack(spacing: 0) {
                            Button {
                                if let url = URL(string: UIApplication.openSettingsURLString) { openURL(url) }
                            } label: {
                                row("Location access", "location.fill", .blue) {
                                    Text(accessText).font(.detail).foregroundStyle(Color.inkSecondary)
                                }
                            }
                            separator
                            NavigationLink { LegalView(document: .privacy) } label: { row("Privacy", "hand.raised.fill", .green) { chevron } }
                                .accessibilityIdentifier("privacy")
                            separator
                            NavigationLink { LegalView(document: .terms) } label: { row("Terms and safety", "checkmark.shield.fill", .green) { chevron } }
                                .accessibilityIdentifier("terms")
                        }
                        .buttonStyle(RowButtonStyle())
                        .card()
                    }

                    Text(verbatim: "Enlem \(Self.version)").font(.note).foregroundStyle(Color.inkTertiary)
                }
                .padding(Metrics.edge)
            }
            .background(Color.surface)
            .navigationTitle("Settings")
            .navigationBarTitleDisplayMode(.inline)
            .toolbarBackground(Color.surface, for: .navigationBar)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { dismiss() }
                        .fontWeight(.bold)
                        .accessibilityIdentifier("settings-done")
                }
            }
        }
        .tint(Color.action)
        // Ayarlar'dan ses indirip dönünce yenilenir.
        .task(id: scenePhase) { voice = await VoiceChoice.current(for: TripText.voiceLanguage) }
        .onDisappear { sampler.stop() }
    }

    /// Seçilen sesi dinletir; telefonda yalnızca temel ses varsa daha doğalının nereden ineceğini söyler.
    private var voiceSample: some View {
        Button {
            sampler.say(TripText.current.announcement(String(localized: "Turn right"), stage: .prepare, distance: 300))
        } label: {
            VStack(alignment: .leading, spacing: 6) {
                HStack {
                    label("Listen to the voice", "play.fill", .green)
                    Spacer()
                    if let voice { Text(verbatim: voice.name).font(.detail).foregroundStyle(Color.inkSecondary).lineLimit(1) }
                }
                if voice?.isNatural == false {
                    Text("For a more natural voice, open the iPhone's Settings, search for “Voices” and download an Enhanced or Premium one. Enlem switches to it by itself.")
                        .font(.note).foregroundStyle(Color.inkSecondary).multilineTextAlignment(.leading)
                        .padding(.leading, 48)
                }
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 13)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .buttonStyle(RowButtonStyle())
        .accessibilityIdentifier("voice-sample")
    }

    private static let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? ""

    private var accessText: LocalizedStringKey {
        switch model.location.access {
        case .precise: "On"
        case .approximate: "Approximate"
        case .denied: "Off"
        case .undetermined: "Not asked yet"
        }
    }

    private func group(_ title: LocalizedStringKey, @ViewBuilder content: () -> some View) -> some View {
        VStack(spacing: 12) {
            SectionTitle(title)
            content()
        }
    }

    private func toggle(_ title: LocalizedStringKey, _ symbol: String, _ tone: Tone, _ value: Binding<Bool>) -> some View {
        Toggle(isOn: value) { label(title, symbol, tone) }
            .tint(.switchOn)
            .padding(.horizontal, 16)
            .frame(minHeight: 60)
    }

    private func row(_ title: LocalizedStringKey, _ symbol: String, _ tone: Tone, @ViewBuilder trailing: () -> some View) -> some View {
        HStack {
            label(title, symbol, tone)
            Spacer()
            trailing()
        }
        .padding(.horizontal, 16)
        .frame(minHeight: 60)
        .contentShape(.rect)
    }

    private func label(_ title: LocalizedStringKey, _ symbol: String, _ tone: Tone) -> some View {
        HStack(spacing: 14) {
            SymbolTile(symbol: symbol, tone: tone, size: 34)
            Text(title).font(.body).foregroundStyle(Color.ink)
        }
    }

    private var chevron: some View {
        Image(systemName: "chevron.right").font(.system(size: 13, weight: .bold)).foregroundStyle(Color.inkTertiary)
    }

    private var separator: some View {
        Rectangle().fill(Color.hairline).frame(height: 1).padding(.leading, 64)
    }
}

/// Temanın kendi renkleriyle küçük bir harita: seçmeden önce nasıl görüneceğini gösterir.
private struct ThemeOption: View {
    let theme: Preferences.Theme
    let isSelected: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            VStack(spacing: 10) {
                ZStack {
                    if theme != .light { swatch.environment(\.colorScheme, .dark) }
                    if theme != .dark { swatch.environment(\.colorScheme, .light).clipShape(TrailingPart(share: theme == .light ? 1 : 0.5)) }
                }
                .frame(height: 74)
                .clipShape(.rect(cornerRadius: Metrics.controlRadius, style: .continuous))
                .overlay {
                    RoundedRectangle(cornerRadius: Metrics.controlRadius, style: .continuous)
                        .strokeBorder(isSelected ? Color.action : Color.hairline, lineWidth: isSelected ? 2.5 : 1)
                }
                Text(theme.title)
                    .font(.system(.footnote, weight: isSelected ? .bold : .medium))
                    .foregroundStyle(isSelected ? Color.actionInk : Color.inkSecondary)
            }
            .frame(maxWidth: .infinity)
        }
        .buttonStyle(RowButtonStyle())
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(theme.title)
        .accessibilityAddTraits(isSelected ? [.isButton, .isSelected] : .isButton)
        .accessibilityIdentifier("theme-\(theme.rawValue)")
    }

    /// Park, deniz ve aradan geçen rota
    private var swatch: some View {
        ZStack {
            Color.surfaceRaised
            Circle().fill(Color.actionSoft).frame(width: 92, height: 92).offset(x: -38, y: -24)
            Circle().fill(Color.routeSoft).frame(width: 110, height: 110).offset(x: 44, y: 38)
            Path { path in
                path.move(to: CGPoint(x: -4, y: 58))
                path.addCurve(to: CGPoint(x: 130, y: 14), control1: CGPoint(x: 40, y: 62), control2: CGPoint(x: 50, y: 6))
            }
            .stroke(Color.routeLine, style: StrokeStyle(lineWidth: 6, lineCap: .round))
        }
    }
}

private nonisolated struct TrailingPart: Shape {
    let share: CGFloat

    func path(in rect: CGRect) -> Path {
        Path(CGRect(x: rect.maxX - rect.width * share, y: rect.minY, width: rect.width * share, height: rect.height))
    }
}
