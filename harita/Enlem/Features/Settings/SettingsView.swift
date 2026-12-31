import SwiftUI

/// Tema, ses, rota tercihleri ve yasal metinler.
struct SettingsView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @Environment(\.openURL) private var openURL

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
                            toggle("Voice guidance", "speaker.wave.2.fill", $preferences.speaks)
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
        .tint(Color.ink)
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
            .toggleStyle(InkToggleStyle())
            .padding(.horizontal, 16)
            .frame(minHeight: 58)
    }

    private func row(_ title: LocalizedStringKey, _ symbol: String, @ViewBuilder trailing: () -> some View) -> some View {
        HStack {
            label(title, symbol)
            Spacer()
            trailing()
        }
        .padding(.horizontal, 16)
        .frame(minHeight: 58)
        .contentShape(.rect)
    }

    private func label(_ title: LocalizedStringKey, _ symbol: String) -> some View {
        HStack(spacing: 14) {
            Image(systemName: symbol).font(.system(size: 16, weight: .semibold)).frame(width: 24)
            Text(title).font(.row)
        }
        .foregroundStyle(Color.ink)
    }

    private var chevron: some View {
        Image(systemName: "chevron.right").font(.system(size: 13, weight: .bold)).foregroundStyle(Color.inkTertiary)
    }

    private var separator: some View {
        Rectangle().fill(Color.hairline).frame(height: 1).padding(.leading, 54)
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
                        .strokeBorder(isSelected ? Color.ink : Color.hairline, lineWidth: isSelected ? 2.5 : 1)
                }
                Text(theme.title)
                    .font(.system(.footnote, weight: isSelected ? .bold : .medium))
                    .foregroundStyle(isSelected ? Color.ink : Color.inkSecondary)
            }
            .frame(maxWidth: .infinity)
        }
        .buttonStyle(RowButtonStyle())
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(theme.title)
        .accessibilityAddTraits(isSelected ? [.isButton, .isSelected] : .isButton)
        .accessibilityIdentifier("theme-\(theme.rawValue)")
    }

    private var swatch: some View {
        ZStack {
            Color.surfaceRaised
            Path { path in
                path.move(to: CGPoint(x: -4, y: 58))
                path.addCurve(to: CGPoint(x: 130, y: 14), control1: CGPoint(x: 40, y: 62), control2: CGPoint(x: 50, y: 6))
            }
            .stroke(Color.ink, style: StrokeStyle(lineWidth: 6, lineCap: .round))
        }
    }
}

private nonisolated struct TrailingPart: Shape {
    let share: CGFloat

    func path(in rect: CGRect) -> Path {
        Path(CGRect(x: rect.maxX - rect.width * share, y: rect.minY, width: rect.width * share, height: rect.height))
    }
}

extension View {
    /// Ayarlarda satırları toplayan yükseltilmiş kart
    fileprivate func card() -> some View {
        background(Color.surfaceRaised, in: .rect(cornerRadius: Metrics.cardRadius, style: .continuous))
    }
}
