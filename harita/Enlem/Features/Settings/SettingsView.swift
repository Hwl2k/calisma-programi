import EnlemCore
import SwiftUI

/// Senin Walt'ın: araç, renkler, tema, hitap, ses, rota tercihleri ve yasal metinler.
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
                    group("The car on your map") {
                        HStack(spacing: 8) {
                            ForEach(Vehicle.allCases) { vehicle in
                                VehicleOption(vehicle: vehicle, isSelected: preferences.vehicle == vehicle) { preferences.vehicle = vehicle }
                            }
                        }
                        .sensoryFeedback(.selection, trigger: preferences.vehicle)
                    }

                    group("Route color") {
                        HStack(spacing: 14) {
                            ForEach(Preferences.RouteColor.allCases) { color in
                                let isSelected = preferences.routeColor == color
                                Button { preferences.routeColor = color } label: {
                                    Circle().fill(color.hex.map { Color(line: String($0.dropFirst())) } ?? Color.ink)
                                        .frame(width: 42, height: 42)
                                        .padding(5)
                                        .overlay { Circle().strokeBorder(isSelected ? Color.ink : .clear, lineWidth: 2.5) }
                                }
                                .buttonStyle(RowButtonStyle())
                                .accessibilityLabel(color.title)
                                .accessibilityAddTraits(isSelected ? .isSelected : [])
                                .accessibilityIdentifier("route-\(color.rawValue)")
                            }
                            Spacer(minLength: 0)
                        }
                        .sensoryFeedback(.selection, trigger: preferences.routeColor)
                    }

                    group("Theme") {
                        HStack(spacing: 8) {
                            ForEach(Preferences.Theme.allCases) { theme in
                                let isSelected = preferences.theme == theme
                                Button { preferences.theme = theme } label: {
                                    Text(theme.title)
                                        .font(.system(.subheadline, weight: .semibold))
                                        .lineLimit(1)
                                        .minimumScaleFactor(0.7)
                                        .foregroundStyle(isSelected ? Color.onAction : Color.ink)
                                        .padding(.horizontal, 8)
                                        .frame(maxWidth: .infinity, minHeight: 46)
                                        .background(isSelected ? Color.action : Color.surfaceRaised, in: .capsule)
                                }
                                .buttonStyle(RowButtonStyle())
                                .accessibilityAddTraits(isSelected ? .isSelected : [])
                                .accessibilityIdentifier("theme-\(theme.rawValue)")
                            }
                        }
                        .sensoryFeedback(.selection, trigger: preferences.theme)
                    }

                    group("What should I call you?") {
                        HStack {
                            TextField("Captain", text: $preferences.callName)
                                .font(.row)
                                .submitLabel(.done)
                                .autocorrectionDisabled()
                                .onChange(of: preferences.callName) { if preferences.callName.count > 20 { preferences.callName = String(preferences.callName.prefix(20)) } }
                                .accessibilityIdentifier("call-name")
                            Image(systemName: "pencil").foregroundStyle(Color.inkSecondary).accessibilityHidden(true)
                        }
                        .padding(.horizontal, 16)
                        .frame(minHeight: 56)
                        .card()
                    }

                    group("Live traffic") { TrafficKeyCard() }

                    group("Driving") {
                        VStack(spacing: 0) {
                            toggle("Voice guidance", "speaker.wave.2.fill", $preferences.speaks)
                            separator
                            voiceSample
                            separator
                            toggle("Avoid tolls", "creditcard.fill", $preferences.avoidsTolls)
                            separator
                            toggle("Avoid highways", "road.lanes", $preferences.avoidsHighways)
                        }
                        .card()
                    }

                    group("Privacy and legal") {
                        VStack(spacing: 0) {
                            Button {
                                if let url = URL(string: UIApplication.openSettingsURLString) { openURL(url) }
                            } label: {
                                row("Location access", "location.fill") {
                                    Text(accessText).font(.detail).foregroundStyle(Color.inkSecondary)
                                }
                            }
                            separator
                            NavigationLink { LegalView(document: .privacy) } label: { row("Privacy", "hand.raised.fill") { chevron } }
                                .accessibilityIdentifier("privacy")
                            separator
                            NavigationLink { LegalView(document: .terms) } label: { row("Terms and safety", "checkmark.shield.fill") { chevron } }
                                .accessibilityIdentifier("terms")
                        }
                        .buttonStyle(RowButtonStyle())
                        .card()
                    }

                    Text(verbatim: "Walt \(Self.version)").font(.note).foregroundStyle(Color.inkTertiary)
                }
                .padding(Metrics.edge)
            }
            .background(Color.surface)
            .navigationTitle("Your Walt")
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
                    label("Listen to the voice", "play.fill")
                    Spacer()
                    if let voice { Text(verbatim: voice.name).font(.detail).foregroundStyle(Color.inkSecondary).lineLimit(1) }
                }
                if voice?.isNatural == false {
                    Text("For a more natural voice, open the iPhone's Settings, search for “Voices” and download an Enhanced or Premium one. Walt switches to it by itself.")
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

    private func toggle(_ title: LocalizedStringKey, _ symbol: String, _ value: Binding<Bool>) -> some View {
        Toggle(isOn: value) { label(title, symbol) }
            .tint(.switchOn)
            .padding(.horizontal, 16)
            .frame(minHeight: 60)
    }

    private func row(_ title: LocalizedStringKey, _ symbol: String, @ViewBuilder trailing: () -> some View) -> some View {
        HStack {
            label(title, symbol)
            Spacer()
            trailing()
        }
        .padding(.horizontal, 16)
        .frame(minHeight: 60)
        .contentShape(.rect)
    }

    private func label(_ title: LocalizedStringKey, _ symbol: String) -> some View {
        HStack(spacing: 14) {
            SymbolTile(symbol: symbol, size: 34)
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

/// Haritada yol alacak araç
private struct VehicleOption: View {
    let vehicle: Vehicle
    let isSelected: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Group {
                if vehicle == .arrow {
                    Image(systemName: "location.north.fill")
                        .font(.system(size: 19)).foregroundStyle(.black)
                        .frame(width: 40, height: 40).background(.white, in: .circle)
                        .overlay { Circle().strokeBorder(.black, lineWidth: 5) }
                } else {
                    Image(uiImage: vehicle.image(height: 72))
                }
            }
            .frame(maxWidth: .infinity, minHeight: 104)
            .card()
            .modifier(SelectionFrame(isSelected: isSelected, radius: Metrics.cardRadius))
        }
        .buttonStyle(RowButtonStyle())
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(title)
        .accessibilityAddTraits(isSelected ? [.isButton, .isSelected] : .isButton)
        .accessibilityIdentifier("vehicle-\(vehicle.rawValue)")
    }

    private var title: LocalizedStringKey {
        switch vehicle {
        case .white: "White car"
        case .red: "Red car"
        case .blue: "Blue car"
        case .dark: "Dark car"
        case .arrow: "Arrow"
        }
    }
}

/// Canlı trafik, kaza ve kapalı yol bilgisi kullanıcının kendi ücretsiz TomTom anahtarıyla gelir.
private struct TrafficKeyCard: View {
    @Environment(AppModel.self) private var model
    @State private var key = ""
    @State private var isChecking = false
    @State private var problem: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            if model.preferences.trafficKey != nil {
                HStack {
                    Label("Connected", systemImage: "checkmark.circle.fill").font(.button).foregroundStyle(Color.ink)
                    Spacer()
                    Button("Remove") { model.preferences.trafficKey = nil }.font(.detail).foregroundStyle(Color.inkSecondary)
                }
                Text("Traffic, crashes and closed roads are live.").font(.detail).foregroundStyle(Color.inkSecondary)
            } else {
                Text("Traffic, crashes and closed roads come from TomTom with your own free key. Create one on their site, paste it here and you're done.")
                    .font(.detail).foregroundStyle(Color.inkSecondary)
                Link("Get a free key", destination: URL(string: "https://developer.tomtom.com/user/register")!)
                    .font(.button).foregroundStyle(Color.ink).underline()
                HStack(spacing: 10) {
                    SecureField("Paste the key", text: $key)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .padding(.horizontal, 14)
                        .frame(minHeight: 46)
                        .background(Color.surface, in: .rect(cornerRadius: Metrics.controlRadius, style: .continuous))
                        .accessibilityIdentifier("traffic-key")
                    Button(action: connect) {
                        if isChecking { ProgressView().tint(Color.onAction) } else { Text("Connect") }
                    }
                    .buttonStyle(CompactButtonStyle())
                    .disabled(key.trimmingCharacters(in: .whitespacesAndNewlines).count < 16 || isChecking)
                }
                if let problem { Text(verbatim: problem).font(.note).foregroundStyle(Color.trafficHeavy) }
            }
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .card()
        .animation(.value, value: model.preferences.trafficKey)
    }

    private func connect() {
        let candidate = key.trimmingCharacters(in: .whitespacesAndNewlines)
        isChecking = true
        problem = nil
        Task {
            defer { isChecking = false }
            do {
                try await DirectionsService.check(key: candidate)
                model.preferences.trafficKey = candidate
                key = ""
            } catch {
                problem = Web.Failure(error).localizedDescription
            }
        }
    }
}
