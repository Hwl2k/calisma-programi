import EnlemCore
import SwiftUI

/// Yazdıkça öneren arama
struct SearchPanel: View {
    let purpose: SearchPurpose
    @Environment(AppModel.self) private var model
    @FocusState private var isFocused: Bool

    var body: some View {
        @Bindable var search = model.search
        VStack(spacing: 0) {
            HStack(spacing: 12) {
                HStack(spacing: 12) {
                    Image(systemName: "magnifyingglass").font(.system(size: 17, weight: .bold)).foregroundStyle(Color.action)
                    TextField(prompt, text: $search.query)
                        .font(.system(.title3, weight: .medium))
                        .focused($isFocused)
                        .submitLabel(.search)
                        .autocorrectionDisabled()
                        .onSubmit { model.submitSearch(for: purpose) }
                        .accessibilityIdentifier("search-field")
                    if model.isLoading {
                        ProgressView().controlSize(.small)
                    } else if !search.query.isEmpty {
                        Button("Clear text", systemImage: "xmark.circle.fill") { search.query = "" }
                            .labelStyle(.iconOnly)
                            .foregroundStyle(Color.inkTertiary)
                    }
                }
                .foregroundStyle(Color.ink)
                .padding(.horizontal, 18)
                .frame(minHeight: 54)
                .background(Color.surfaceRaised, in: .capsule)

                Button { model.back() } label: {
                    Text("Cancel").font(.button).foregroundStyle(Color.actionInk).frame(minHeight: 54).contentShape(.rect)
                }
                .buttonStyle(RowButtonStyle())
            }
            .padding(.horizontal, Metrics.edge)
            .padding(.top, 22)
            .padding(.bottom, 10)

            ScrollView {
                LazyVStack(spacing: 2) {
                    if search.query.isEmpty { saved } else { suggestions }
                }
                .padding(.horizontal, Metrics.edge)
                .padding(.bottom, 24)
            }
            .scrollDismissesKeyboard(.immediately)
        }
        .onAppear { isFocused = true }
    }

    private var prompt: LocalizedStringKey {
        switch purpose {
        case .destination: "Where to?"
        case .origin: "Where from?"
        case .shortcut(.home): "Home address"
        case .shortcut(.work): "Work address"
        }
    }

    @ViewBuilder
    private var suggestions: some View {
        ForEach(model.search.suggestions) { suggestion in
            Button { model.pick(suggestion, for: purpose) } label: {
                HStack(spacing: 14) {
                    SymbolTile(symbol: suggestion.subtitle.isEmpty ? "magnifyingglass" : "mappin", tone: .neutral)
                    VStack(alignment: .leading, spacing: 2) {
                        highlighted(suggestion).font(.body).foregroundStyle(Color.ink).lineLimit(1)
                        if !suggestion.subtitle.isEmpty {
                            Text(suggestion.subtitle).font(.detail).foregroundStyle(Color.inkSecondary).lineLimit(1)
                        }
                    }
                    Spacer(minLength: 0)
                }
                .padding(.vertical, 8)
            }
            .buttonStyle(RowButtonStyle())
            .accessibilityElement(children: .combine)
            .accessibilityIdentifier("suggestion-\(suggestion.id)")
        }
        if model.search.hasFailed {
            Text("Search isn't available right now. Check your connection.")
                .font(.detail).foregroundStyle(Color.inkSecondary).padding(.top, 28)
        }
    }

    /// Yazılan harfler kalın görünür.
    private func highlighted(_ suggestion: PlaceSearch.Suggestion) -> Text {
        var text = AttributedString(suggestion.title)
        for range in suggestion.highlights {
            let utf16 = suggestion.title.utf16
            guard let start = utf16.index(utf16.startIndex, offsetBy: range.lowerBound, limitedBy: utf16.endIndex),
                  let end = utf16.index(utf16.startIndex, offsetBy: range.upperBound, limitedBy: utf16.endIndex),
                  let lower = AttributedString.Index(start, within: text),
                  let upper = AttributedString.Index(end, within: text), lower < upper else { continue }
            text[lower..<upper].font = .system(.body, weight: .bold)
        }
        return Text(text)
    }

    @ViewBuilder
    private var saved: some View {
        if purpose == .origin {
            Button { model.useCurrentLocationAsOrigin() } label: {
                PlaceRow(symbol: "location.fill", tone: .blue, title: String(localized: "My location"), subtitle: "")
            }
            .buttonStyle(RowButtonStyle())
        }
        if purpose == .destination {
            ScrollView(.horizontal) {
                HStack(spacing: 8) {
                    ForEach(PlaceCategory.allCases, id: \.self) { category in
                        Button { model.pick(category) } label: {
                            Label(category.title, systemImage: category.symbol)
                                .font(.system(.subheadline, weight: .semibold))
                                .foregroundStyle(category.tone.content)
                                .padding(.horizontal, 14)
                                .frame(minHeight: 42)
                                .background(category.tone.fill, in: .capsule)
                        }
                        .buttonStyle(RowButtonStyle())
                        .accessibilityIdentifier("category-\(category.rawValue)")
                    }
                }
                .padding(.vertical, 6)
            }
            .scrollIndicators(.hidden)
            .scrollClipDisabled()
        }
        let library = model.library.library
        ForEach(library.favorites) { known($0, symbol: "star.fill", tone: .green) }
        ForEach(library.recents.filter { !library.isFavorite($0) }) { known($0, symbol: "clock.arrow.circlepath", tone: .neutral) }
    }

    private func known(_ place: Place, symbol: String, tone: Tone) -> some View {
        Button { model.choose(place, for: purpose) } label: {
            PlaceRow(symbol: symbol, tone: tone, title: place.name, subtitle: place.address)
        }
        .buttonStyle(RowButtonStyle())
    }
}

/// Birden çok sonuç: liste ve haritada işaretler
struct ResultsPanel: View {
    let results: SearchResults
    @Environment(AppModel.self) private var model

    var body: some View {
        VStack(spacing: 0) {
            PanelHeader(title: results.title)
            ScrollView {
                LazyVStack(spacing: 2) {
                    ForEach(Array(results.places.enumerated()), id: \.element.id) { index, place in
                        Button { model.show(place) } label: {
                            PlaceRow(
                                symbol: place.symbol, tone: place.tone, title: place.name, subtitle: place.address,
                                trailing: model.location.place.map { TripText.current.distance($0.distance(to: place.coordinate)).text }
                            )
                        }
                        .buttonStyle(RowButtonStyle())
                        .accessibilityIdentifier("result-\(index)")
                        .rises(index)
                    }
                }
                .padding(.horizontal, Metrics.edge)
                .padding(.bottom, 24)
            }
        }
    }
}

/// Panel başlığı ve kapatma düğmesi
struct PanelHeader: View {
    let title: String
    var subtitle: String?
    var symbol: String?
    var tone = Tone.green
    @Environment(AppModel.self) private var model

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            if let symbol { SymbolTile(symbol: symbol, tone: tone, size: 48) }
            VStack(alignment: .leading, spacing: 4) {
                Text(title)
                    .font(.heading)
                    .foregroundStyle(Color.ink)
                    .lineLimit(2)
                    .minimumScaleFactor(0.8)
                    .accessibilityAddTraits(.isHeader)
                if let subtitle, !subtitle.isEmpty {
                    Text(subtitle).font(.detail).foregroundStyle(Color.inkSecondary).lineLimit(2)
                }
            }
            Spacer(minLength: 0)
            CloseButton { model.back() }
        }
        .padding(.horizontal, Metrics.edge)
        .padding(.top, 24)
        .padding(.bottom, 12)
    }
}

struct CloseButton: View {
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Image(systemName: "xmark")
                .font(.system(size: 13, weight: .bold))
                .foregroundStyle(Color.ink)
                .frame(width: 34, height: 34)
                .background(Color.surfaceRaised, in: .circle)
                .padding(5)
                .contentShape(.rect)
        }
        .buttonStyle(RowButtonStyle())
        .padding(-5)
        .accessibilityLabel("Close")
        .accessibilityIdentifier("close")
    }
}
