import Foundation

/// Haritanın kendi görünüşü. Açık harita karolarını (OpenFreeMap, OpenMapTiles şeması) Walt'un renkleriyle boyar.
/// Çıktı MapLibre'nin stil dosyasıdır; uygulama onu olduğu gibi haritaya verir.
public struct MapStyle: Sendable {
    public var isDark: Bool
    /// "tr" ya da "en"
    public var language: String
    /// Canlı trafik karoları için TomTom anahtarı
    public var trafficKey: String?
    /// Rota çizgisi; nil ise temanın rengi
    public var routeColor: String?

    public init(isDark: Bool, language: String, trafficKey: String? = nil, routeColor: String? = nil) {
        self.isDark = isDark
        self.language = language
        self.trafficKey = trafficKey
        self.routeColor = routeColor
    }

    /// Uygulamanın çalışırken doldurduğu kaynaklar
    public enum Source {
        public static let alternates = "alternates", routeFar = "route-far", routeNear = "route-near", jams = "jams", transit = "transit"
        public static let dots = "dots", all = [alternates, routeFar, routeNear, jams, transit, dots]
    }

    public enum Layer {
        public static let places = ["places-minor", "places-major"]
        public static let roadside = "places-roadside"
        public static let traffic = ["traffic-minor", "traffic-major"]
        public static let buildings = "buildings"
    }

    struct Palette {
        var land, minor, minorEdge, major, majorEdge, water, park, block, label, halo, water2, place, rail, building: String
        var route, casing, alternate: String
    }

    var palette: Palette {
        isDark
            ? Palette(
                land: "#3f434a", minor: "#2d3039", minorEdge: "#2d3039", major: "#22252e", majorEdge: "#22252e", water: "#545a68", park: "#3d4a47",
                block: "#454950", label: "#f1f1ee", halo: "#15161a", water2: "#b4bccd", place: "#b3b5b9", rail: "#565a63", building: "#4b5059",
                route: "#ffffff", casing: "#111216", alternate: "#8a8f9a"
            )
            : Palette(
                land: "#e5e8ee", minor: "#ffffff", minorEdge: "#dadee6", major: "#ffffff", majorEdge: "#c9cfdb", water: "#a9cdf5", park: "#b5dfbd",
                block: "#dde1e8", label: "#43474f", halo: "#ffffff", water2: "#4a78ad", place: "#5d636e", rail: "#bcc2cd", building: "#d5dae3",
                route: "#3d3d3f", casing: "#000000", alternate: "#9aa4b8"
            )
    }

    public var json: String {
        let data = try! JSONSerialization.data(withJSONObject: document, options: [.sortedKeys])
        return String(decoding: data, as: UTF8.self)
    }

    typealias Object = [String: Any]

    private var document: Object {
        var sources: Object = [
            "map": ["type": "vector", "url": "https://tiles.openfreemap.org/planet", "attribution": "© OpenStreetMap"]
        ]
        for name in Source.all {
            sources[name] = ["type": "geojson", "data": ["type": "FeatureCollection", "features": [] as [Any]] as Object, "tolerance": 0.2] as Object
        }
        if let trafficKey {
            sources["traffic"] = [
                "type": "vector", "minzoom": 5, "maxzoom": 18,
                "tiles": ["https://api.tomtom.com/traffic/map/4/tile/flow/relative/{z}/{x}/{y}.pbf?key=\(trafficKey)"]
            ] as Object
        }
        return [
            "version": 8, "name": isDark ? "Walt siyah" : "Walt beyaz",
            "glyphs": "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
            "sources": sources, "layers": ground + roads + traffic + routes + labels
        ]
    }

    // MARK: Zemin

    private var ground: [Object] {
        let p = palette
        return [
            ["id": "land", "type": "background", "paint": ["background-color": p.land]],
            fill("blocks", "landuse", p.block, filter: among("class", ["residential", "commercial", "industrial", "retail", "school", "university", "hospital"]), opacity: isDark ? 0.35 : 0.5),
            fill("wood", "landcover", p.park, filter: among("class", ["wood", "grass"]), opacity: ["interpolate", ["linear"], ["zoom"], 7, 0.35, 12, 0.75]),
            fill("park", "park", p.park, opacity: 0.8),
            fill("green", "landuse", p.park, filter: among("class", ["cemetery", "pitch", "stadium", "zoo", "theme_park"]), opacity: 0.8),
            fill("water", "water", p.water, filter: ["!=", ["get", "brunnel"], "tunnel"]),
            line("rivers", "waterway", p.water, [8: 0.6, 14: 2.5, 18: 9], filter: ["!=", ["get", "brunnel"], "tunnel"]),
            fill("runway-area", "aeroway", p.minor, filter: ["==", ["geometry-type"], "Polygon"], opacity: 0.5),
            line("borders", "boundary", p.rail, [3: 0.5, 10: 1.4], filter: ["all", ["<=", ["get", "admin_level"], 4], ["!=", ["get", "maritime"], 1]], dash: [3, 2])
        ]
    }

    // MARK: Yollar

    private var roads: [Object] {
        let p = palette
        let street: [Any] = among("class", ["minor", "service"])
        let middle: [Any] = among("class", ["secondary", "tertiary"])
        let main: [Any] = among("class", ["motorway", "trunk", "primary"])
        let widths: (street: [Double: Double], middle: [Double: Double], main: [Double: Double]) = (
            [12.5: 0.4, 14: 1.6, 16: 6, 18: 17, 20: 44], [9: 0.5, 12: 1.8, 14: 4.2, 16: 10.5, 18: 25, 20: 60], [5: 0.6, 9: 1.7, 12: 3.8, 14: 6.5, 16: 14, 18: 32, 20: 76]
        )
        func edge(_ stops: [Double: Double]) -> [Double: Double] { stops.mapValues { $0 + max(0.8, $0 * 0.1) } }
        var layers: [Object] = [
            line("rail", "transportation", p.rail, [10: 0.5, 16: 2], filter: among("class", ["rail", "transit"])),
            line("paths", "transportation", p.minor, [14: 0.5, 18: 3.5], filter: among("class", ["path", "track"]), dash: [2, 1.4], from: 14)
        ]
        if !isDark {
            layers += [
                line("street-edge", "transportation", p.minorEdge, edge(widths.street), filter: street, from: 13),
                line("middle-edge", "transportation", p.minorEdge, edge(widths.middle), filter: middle, from: 11),
                line("main-edge", "transportation", p.majorEdge, edge(widths.main), filter: main, from: 7)
            ]
        }
        layers += [
            line("street", "transportation", p.minor, widths.street, filter: street, from: 12),
            line("middle", "transportation", p.minor, widths.middle, filter: middle, from: 9),
            line("main", "transportation", p.major, widths.main, filter: main, from: 5)
        ]
        layers.append([
            "id": Layer.buildings, "type": "fill-extrusion", "source": "map", "source-layer": "building", "minzoom": 15,
            "filter": ["!=", ["get", "hide_3d"], true] as [Any],
            "paint": [
                "fill-extrusion-color": p.building, "fill-extrusion-opacity": isDark ? 0.55 : 0.6,
                "fill-extrusion-height": ["interpolate", ["linear"], ["zoom"], 15, 0, 15.6, ["coalesce", ["get", "render_height"], 5]] as [Any],
                "fill-extrusion-base": ["interpolate", ["linear"], ["zoom"], 15, 0, 15.6, ["coalesce", ["get", "render_min_height"], 0]] as [Any]
            ] as Object
        ])
        return layers
    }

    /// Yavaşlayan yollar renklenir, akan yol ince yeşildir.
    private var traffic: [Object] {
        guard trafficKey != nil else { return [] }
        let level: [Any] = ["coalesce", ["get", "traffic_level"], 1]
        let color: [Any] = ["step", level, "#e5483a", 0.35, "#f0a02c", 0.75, "#35a873"]
        let major: [Any] = ["match", ["get", "road_type"], ["Motorway", "International road", "Major road", "Secondary road"], true, false]
        func layer(_ id: String, filter: [Any], from: Double, widths: [Double: Double]) -> Object {
            [
                "id": id, "type": "line", "source": "traffic", "source-layer": "Traffic flow", "minzoom": from, "filter": filter,
                "layout": ["line-cap": "round", "line-join": "round"],
                "paint": ["line-color": color, "line-width": zoomed(widths), "line-opacity": ["interpolate", ["linear"], level, 0.7, 1, 1, 0.75] as [Any]] as Object
            ]
        }
        return [
            layer(Layer.traffic[0], filter: ["!", major], from: 13.5, widths: [13: 1, 16: 2.6, 19: 5]),
            layer(Layer.traffic[1], filter: major, from: 8, widths: [8: 1, 12: 2, 16: 4, 19: 7])
        ]
    }

    // MARK: Rota

    private var routes: [Object] {
        let p = palette
        let widths: [Double: Double] = [8: 4, 12: 5.5, 15: 9, 17: 15, 19: 24]
        let dots: [Double: Double] = [12: 4.5, 15: 7, 18: 12]
        func casing(_ stops: [Double: Double]) -> [Double: Double] { stops.mapValues { $0 * 1.35 + 2 } }
        func route(_ id: String, _ source: String, _ color: Any, _ stops: [Double: Double], opacity: Double = 1, dash: [Double]? = nil) -> Object {
            var paint: Object = ["line-color": color, "line-width": zoomed(stops), "line-opacity": opacity]
            if let dash { paint["line-dasharray"] = dash }
            return ["id": id, "type": "line", "source": source, "layout": ["line-cap": "round", "line-join": "round"], "paint": paint]
        }
        let line = routeColor ?? p.route, jam: [Any] = ["match", ["get", "level"], 2, "#e5483a", "#f0a02c"]
        return [
            route("alternates-casing", Source.alternates, p.casing, widths.mapValues { $0 + 2 }, opacity: 0.55),
            route("alternates", Source.alternates, p.alternate, widths.mapValues { $0 * 0.8 }),
            route("route-far-casing", Source.routeFar, p.casing, casing(widths)),
            route("route-near-casing", Source.routeNear, p.casing, casing(widths)),
            route("route-far", Source.routeFar, line, widths),
            route("route-near", Source.routeNear, line, widths),
            route("jams", Source.jams, jam, widths),
            route("transit-casing", Source.transit, p.casing, casing(widths)),
            [
                "id": "transit", "type": "line", "source": Source.transit, "layout": ["line-cap": "round", "line-join": "round"],
                "paint": ["line-color": ["get", "color"] as [Any], "line-width": zoomed(widths)] as Object
            ],
            // Yürünen yol: art arda mavi noktalar
            route("dots-casing", Source.dots, isDark ? "#0d1a33" : "#ffffff", dots.mapValues { $0 * 1.4 }, dash: [0, 1.8 / 1.4]),
            route("dots", Source.dots, "#2f6fe0", dots, dash: [0, 1.8])
        ]
    }

    // MARK: Yazılar

    private var name: [Any] { ["coalesce", ["get", "name:\(language)"], ["get", "name"]] }

    private var labels: [Object] {
        let p = palette
        func text(_ id: String, _ source: String, filter: [Any], size: [Double: Double], color: String, font: String = "Noto Sans Bold", from: Double, to: Double = 24, layout: Object = [:]) -> Object {
            [
                "id": id, "type": "symbol", "source": "map", "source-layer": source, "minzoom": from, "maxzoom": to, "filter": filter,
                "layout": ([
                    "text-field": name, "text-font": [font], "text-size": zoomed(size), "text-max-width": 8
                ] as Object).merging(layout) { $1 },
                "paint": ["text-color": color, "text-halo-color": p.halo, "text-halo-width": 1.4] as Object
            ]
        }
        let along: Object = ["symbol-placement": "line", "text-rotation-alignment": "map", "text-pitch-alignment": "viewport", "symbol-spacing": 320, "text-max-angle": 32]
        func places(_ id: String, _ filter: [Any], from: Double) -> Object {
            [
                "id": id, "type": "symbol", "source": "map", "source-layer": "poi", "minzoom": from, "filter": filter,
                "layout": [
                    "icon-image": Self.placeIcon, "icon-size": 1, "icon-padding": 3, "text-field": name, "text-font": ["Noto Sans Regular"], "text-size": 11.5,
                    "text-anchor": "left", "text-offset": [1.15, 0], "text-max-width": 8, "text-justify": "left", "text-optional": true,
                    "symbol-sort-key": ["coalesce", ["get", "rank"], 99] as [Any]
                ] as Object,
                "paint": ["text-color": p.place, "text-halo-color": p.halo, "text-halo-width": 1] as Object
            ]
        }
        let known = among("class", Self.placeClasses), kind: [Any] = ["get", "class"]
        let roadside: [Any] = ["match", kind, ["fuel", "parking"], true, false]
        let major: [Any] = ["match", kind, ["hospital", "stadium", "museum", "railway", "airport", "college", "attraction", "castle", "park"], true, false]
        return [
            text("streets", "transportation_name", filter: among("class", ["minor", "service", "tertiary"]), size: [14: 10.5, 18: 14], color: p.label, font: "Noto Sans Regular", from: 14.5, layout: along),
            text("avenues", "transportation_name", filter: among("class", ["secondary", "primary", "trunk", "motorway"]), size: [11: 10.5, 18: 15.5], color: p.label, from: 11.5, layout: along),
            text("waters", "water_name", filter: ["has", "name"], size: [6: 11, 14: 14], color: p.water2, font: "Noto Sans Italic", from: 5),
            places(Layer.places[0], ["all", known, ["!", major], ["!", roadside], ["<=", ["coalesce", ["get", "rank"], 99], ["step", ["zoom"], 8, 16, 25, 17, 200]]], from: 15),
            places(Layer.places[1], ["all", known, major, ["<=", ["coalesce", ["get", "rank"], 99], ["step", ["zoom"], 3, 14, 15, 16, 200]]], from: 13),
            places(Layer.roadside, ["all", known, roadside], from: 15),
            text("quarters", "place", filter: among("class", ["suburb", "neighbourhood", "quarter"]), size: [11: 11, 15: 15], color: p.place, from: 11, to: 16),
            text("towns", "place", filter: among("class", ["town", "village"]), size: [8: 11, 14: 18], color: p.label, from: 8, to: 15),
            text("cities", "place", filter: among("class", ["city"]), size: [4: 11, 10: 20], color: p.label, from: 4, to: 13, layout: ["symbol-sort-key": ["coalesce", ["get", "rank"], 99] as [Any]]),
            text("countries", "place", filter: among("class", ["country"]), size: [2: 11, 6: 17], color: p.place, from: 1, to: 7)
        ]
    }

    /// Haritada simgesi olan yer türleri; simgeler uygulamada çizilir.
    public static let placeClasses = [
        "cafe", "restaurant", "fast_food", "bakery", "grocery", "shop", "pharmacy", "hospital", "bank", "atm", "lodging", "fuel", "parking",
        "museum", "attraction", "castle", "stadium", "park", "college", "school", "railway", "bus", "airport", "harbor", "cinema", "library"
    ]

    public static func iconName(for placeClass: String) -> String { "walt-" + placeClass }

    private static var placeIcon: [Any] { ["concat", "walt-", ["get", "class"]] }

    // MARK: Kısaltmalar

    private func among(_ key: String, _ values: [String]) -> [Any] { ["match", ["get", key], values, true, false] }

    /// Yakınlaştıkça üstel büyüyen kalınlık
    private func zoomed(_ stops: [Double: Double]) -> [Any] {
        ["interpolate", ["exponential", 1.45], ["zoom"]] + stops.sorted { $0.key < $1.key }.flatMap { [$0.key, $0.value] as [Any] }
    }

    private func fill(_ id: String, _ layer: String, _ color: String, filter: [Any]? = nil, opacity: Any = 1) -> Object {
        var result: Object = [
            "id": id, "type": "fill", "source": "map", "source-layer": layer,
            "paint": ["fill-color": color, "fill-opacity": opacity, "fill-antialias": false] as Object
        ]
        if let filter { result["filter"] = filter }
        return result
    }

    private func line(_ id: String, _ layer: String, _ color: String, _ stops: [Double: Double], filter: [Any], dash: [Double]? = nil, from: Double = 0) -> Object {
        var paint: Object = ["line-color": color, "line-width": zoomed(stops)]
        if let dash { paint["line-dasharray"] = dash }
        return [
            "id": id, "type": "line", "source": "map", "source-layer": layer, "minzoom": from, "filter": filter,
            "layout": ["line-cap": dash == nil ? "round" : "butt", "line-join": "round"], "paint": paint
        ]
    }
}
