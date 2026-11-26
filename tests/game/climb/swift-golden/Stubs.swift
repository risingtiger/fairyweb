import Foundation
import simd

// What the actors need from the rest of the app, cut down to plain Swift so the real Player,
// Npc, Sidekick, WingStyle, Wings and WingCharm compile on their own.
//
// `QuadRenderer` records every quad the way the real one resolves it (QuadRenderer.swift: the
// sprite's pivot offset, sheared and rotated; premultiplied colour, alpha 0 for additive), in the
// web renderer's 16-float layout (src/engine/render/shaderTypes.ts), but at full Float precision:
// the iOS renderer then packs sizes, skew, param and colour as Float16, which the web does not.

enum Blend: UInt8, Sendable { case alpha, additive }
enum Shape: UInt8, Sendable {
    case texture = 0, glow, sparkle, ring, crescent, orb, disc, beam, heart, box, star, island, fade, cloud, arrow, hand, wand, twinkles, butterfly, moon, fish
}

struct Color: Equatable, Sendable {
    var rgba: SIMD4<Float>
    init(rgba: SIMD4<Float>) { self.rgba = rgba }
    static func rgba(_ r: Float, _ g: Float, _ b: Float, _ a: Float = 1) -> Color { Color(rgba: SIMD4(r / 255, g / 255, b / 255, a)) }
    static func rgb(_ r: Float, _ g: Float, _ b: Float) -> Color { .rgba(r, g, b, 1) }
    static let WHITE = Color(rgba: SIMD4(1, 1, 1, 1))
    var r: Float { rgba.x }
    var g: Float { rgba.y }
    var b: Float { rgba.z }
    var a: Float { rgba.w }
    func withAlpha(_ a: Float) -> Color { Color(rgba: SIMD4(rgba.x, rgba.y, rgba.z, a)) }
    func faded(_ k: Float) -> Color { Color(rgba: SIMD4(rgba.x, rgba.y, rgba.z, rgba.w * k)) }
}

final class Texture {
    let width: Int, height: Int
    init(width: Int, height: Int) { self.width = width; self.height = height }
}

final class TextureLoader {}

extension SpriteSheet {
    /// Wings.loadArts's loader; never called here.
    static func load(_ name: String, subdirectory: String, loader: TextureLoader) -> SpriteSheet {
        fatalError("not in the golden harness")
    }
}

/// `Action` and `Controls.Buffer` exactly as Controls.swift declares them.
enum Action: Hashable, CaseIterable, Sendable {
    case left, right, down, jump, forward, run, attack, capture, cast, wings, hurt, mute, music, debug, help, ok, skip
}
enum Controls {
    enum Buffer {
        static let jump: Double = 130
        static let action: Double = 150
        static let wings: Double = 150
    }
}

@MainActor final class QuadRenderer {
    /// 16 floats a quad: u0 v0 u1 v1, centre x y, w h, premultiplied r g b a (a = 0 additive),
    /// rotation, skew, param, shape.
    var quads: [Float] = []

    private func write(_ uv: SIMD4<Float>, _ x: Float, _ y: Float, _ w: Float, _ h: Float, _ color: Color, _ blend: Blend,
                       _ rotation: Float, _ skew: Float, _ param: Float, _ shape: Shape) {
        let a = color.a
        quads += [uv.x, uv.y, uv.z, uv.w, x, y, w, h, color.r * a, color.g * a, color.b * a, blend == .additive ? 0 : a,
                  rotation, skew, param, Float(shape.rawValue)]
    }

    func shape(_ shape: Shape, x: Float, y: Float, w: Float, h: Float, color: Color,
               blend: Blend = .alpha, param: Float = 0, rotation: Float = 0) {
        precondition(shape != .island && shape != .orb, "the actors draw neither")
        write(SIMD4(0, 0, 0, 0), x, y, w, h, color, blend, rotation, 0, param, shape)
    }

    func sprite(sheet: SpriteSheet, frame: Int, x: Float, y: Float, scale: Float = 1, flipX: Bool = false,
                color: Color = .WHITE, blend: Blend = .alpha, rotation: Float = 0, skew: Float = 0, flash: Float = 0) {
        sprite(sheet: sheet, frame: frame, x: x, y: y, sx: flipX ? -scale : scale, sy: scale,
               color: color, blend: blend, rotation: rotation, skew: skew, flash: flash)
    }

    func sprite(sheet: SpriteSheet, frame: Int, x: Float, y: Float, sx: Float, sy: Float,
                color: Color = .WHITE, blend: Blend = .alpha, rotation: Float = 0, skew: Float = 0, flash: Float = 0) {
        guard frame >= 0, frame < sheet.frames.count else { return }
        let f = sheet.frames[frame]
        let w = sheet.cellSize.x * sx
        let h = sheet.cellSize.y * sy
        var o = SIMD2<Float>((0.5 - sheet.pivotFraction.x) * w, (0.5 - sheet.pivotFraction.y) * h)
        o.x += o.y * skew
        if rotation != 0 {
            let s = sin(rotation), c = cos(rotation)
            o = SIMD2(o.x * c - o.y * s, o.x * s + o.y * c)
        }
        write(f.uv, x + o.x, y + o.y, w, h, color, blend, rotation, skew, flash, .texture)
    }

    func quad(shape: Shape, x: Float, y: Float, w: Float, h: Float, rotation: Float = 0, skew: Float = 0,
              uv: SIMD4<Float> = SIMD4(0, 0, 1, 1), color: Color, blend: Blend = .alpha, param: Float = 0,
              texture: Texture? = nil, wrapU: Bool = false) {
        if shape == .texture, texture == nil { return }
        write(uv, x, y, w, h, color, blend, rotation, skew, param, shape)
    }
}

/// CloudPip.swift's top-level `rotate`, copied (Wings.swift calls it).
func rotate(_ v: Vec2, by angle: Float) -> Vec2 {
    guard angle != 0 else { return v }
    let s = sin(angle), c = cos(angle)
    return Vec2(v.x * c - v.y * s, v.x * s + v.y * c)
}

// MARK: For the climb

extension QuadRenderer {
    /// CloudsArt's `atlasPart` (the fall-back's painted seed); the harness never sets seed art.
    func atlasPart(_ texture: Texture, _ f: SkyFrame, x: Float, y: Float, width: Float, height: Float? = nil,
                   rotation: Float = 0, color: Color = .WHITE, flash: Float = 0, paint: Color? = nil,
                   lightness: Float = 0.8) {
        fatalError("not in the golden harness")
    }
}

/// CloudsArt's frame, cut down to what the climb names.
struct SkyFrame: Sendable { var span = Vec2(1, 1) }

/// The reading pool's picture, cut down: candidates carry none in the harness.
struct SkySight: Sendable, Equatable { var name = "" }
final class SkySightArt {}
enum SkySights {
    static func extent(_ sight: SkySight) -> Vec2 { Vec2(100, 100) }
    static func draw(_ r: QuadRenderer, _ sight: SkySight, x: Float, y: Float, s: Float, alpha: Float, t: Float,
                     art: SkySightArt? = nil, stacked: Bool = false) {}
}

/// What ClimbSentences.swift's `ClimbSentence` builds on, cut down (the harness reads only the stops).
struct GapPiece: Sendable, Equatable { var word = 0, first = 0, text = "" }
struct MarkedSentence {
    let text: String, words: [String], pieces: [GapPiece]
    init(_ marked: String) {
        text = marked.replacingOccurrences(of: "[", with: "").replacingOccurrences(of: "]", with: "")
        words = text.split(separator: " ").map(String.init)
        pieces = []
    }
}
enum Phrase { static func slug(_ text: String) -> String { text.lowercased().replacingOccurrences(of: " ", with: "-") } }
enum WordPick { static func letters(of word: String) -> String { word } }
struct PhraseChoice {
    var id = "", text = "", words: [String] = [], pieces: [GapPiece] = [], hint = "", sight = SkySight()
    func decoys(_ count: Int) -> [SkySight] { [] }
}

/// The placeholder painter's colour table and bark (ClimbCourse tints debris with them, exactly as
/// PlaceholderPerchPainter.swift has them); as a painter it records which perches it was asked to draw.
@MainActor final class PlaceholderPerchPainter: PerchPainter {
    enum Tuning {
        static let leafGreen = Color.rgb(118, 201, 72)
        static let leafYellow = Color.rgb(246, 206, 70)
        static let leafRed = Color.rgb(226, 86, 58)
        static let flowerRed = Color.rgb(238, 64, 84)
        static let flowerPink = Color.rgb(248, 140, 196)
        static let flowerYellow = Color.rgb(255, 214, 58)
        static let flowerBlue = Color.rgb(86, 148, 248)
        static let flowerPurple = Color.rgb(168, 98, 232)
        static let puffWhite = Color.rgb(252, 252, 255)
        static let bark = Color.rgb(128, 84, 50)
    }
    static func color(for look: PerchLook) -> Color {
        switch look.kind {
        case .leaf:
            switch look.color {
            case .yellow: return Tuning.leafYellow
            case .red: return Tuning.leafRed
            default: return Tuning.leafGreen
            }
        case .flower:
            switch look.color {
            case .red: return Tuning.flowerRed
            case .pink: return Tuning.flowerPink
            case .yellow: return Tuning.flowerYellow
            case .blue: return Tuning.flowerBlue
            default: return Tuning.flowerPurple
            }
        case .puff: return Tuning.puffWhite
        case .branch: return Tuning.bark
        }
    }
    var drawn: [Perch] = []
    var debrisDrawn = 0
    nonisolated init() {}
    func draw(_ perch: Perch, in r: QuadRenderer, alpha: Float) { drawn.append(perch) }
    func draw(_ debris: PerchDebris, in r: QuadRenderer, alpha: Float) { debrisDrawn += 1 }
}
