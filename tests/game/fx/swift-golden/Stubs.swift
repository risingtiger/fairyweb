// The engine and neighbouring-package pieces the FX files need, as small stand-ins: a recording
// QuadRenderer, Color, Shape, Blend, CameraView, the painted door's frames and the reading
// package's two wand recipes (copied from SentenceSign.swift).
import Foundation
import simd

enum Blend: UInt8, Sendable { case alpha, additive }
enum Shape: UInt8, Sendable {
    case texture = 0, glow, sparkle, ring, crescent, orb, disc, beam, heart, box, star, island, fade, cloud, arrow, hand, wand, twinkles, butterfly, moon, fish
}
struct Color: Equatable, Sendable {
    var rgba: SIMD4<Float>
    init(rgba: SIMD4<Float>) { self.rgba = rgba }
    static func rgba(_ r: Float, _ g: Float, _ b: Float, _ a: Float = 1) -> Color { Color(rgba: SIMD4(r / 255, g / 255, b / 255, a)) }
    static func rgb(_ r: Float, _ g: Float, _ b: Float) -> Color { .rgba(r, g, b, 1) }
    static func hsl(_ h: Float, _ s: Float, _ l: Float, _ a: Float = 1) -> Color {
        let c = hslToRGB(h, s, l)
        return Color(rgba: SIMD4(c.x, c.y, c.z, a))
    }
    static let WHITE = Color(rgba: SIMD4(1, 1, 1, 1))
    var r: Float { rgba.x }
    var g: Float { rgba.y }
    var b: Float { rgba.z }
    var a: Float { rgba.w }
    func withAlpha(_ a: Float) -> Color { Color(rgba: SIMD4(rgba.x, rgba.y, rgba.z, a)) }
    func faded(_ k: Float) -> Color { Color(rgba: SIMD4(rgba.x, rgba.y, rgba.z, rgba.w * k)) }
}
struct CameraView: Sendable, Equatable {
    var x: Float
    var y: Float
    var width: Float
    var height: Float
    var left: Float { x - width / 2 }
    var right: Float { x + width / 2 }
}
final class Texture {
    let width: Int, height: Int
    init(width: Int, height: Int) { self.width = width; self.height = height }
}

/// Every call as numbers: [0 shape, x, y, w, h, r, g, b, a, blend, param, rotation],
/// [1 orb, x, y, size, halo rgba, core rgba, coreRatio, falloff, haloBlend], [2] begin glow,
/// [3] end glow, [4 atlasPart, frame w, x, y, width, height (−1: nil), rotation, rgba, flash].
@MainActor final class QuadRenderer {
    var calls: [[Float]] = []
    func shape(_ shape: Shape, x: Float, y: Float, w: Float, h: Float, color: Color, blend: Blend = .alpha, param: Float = 0, rotation: Float = 0) {
        calls.append([0, Float(shape.rawValue), x, y, w, h, color.r, color.g, color.b, color.a, Float(blend.rawValue), param, rotation])
    }
    func orb(x: Float, y: Float, size: Float, halo: Color, core: Color, coreRatio: Float = 0.4,
             falloff: Float = 0.2, haloBlend: Blend = .alpha) {
        calls.append([1, x, y, size, halo.r, halo.g, halo.b, halo.a, core.r, core.g, core.b, core.a, coreRatio, falloff,
                      Float(haloBlend.rawValue)])
    }
    func beginGlowLayer() { calls.append([2]) }
    func endGlowLayer() { calls.append([3]) }
    func atlasPart(_ texture: Texture, _ f: SkyFrame, x: Float, y: Float, width: Float, height: Float? = nil,
                   rotation: Float = 0, color: Color = .WHITE, flash: Float = 0) {
        calls.append([4, f.w, x, y, width, height ?? -1, rotation, color.r, color.g, color.b, color.a, flash])
    }
}

struct SkyFrame {
    var uv: SIMD4<Float>
    var w: Float, h: Float
    var anchor: Vec2
    var span: Vec2
    var mark: Vec2?
}
@MainActor final class ObjectArt {
    let texture = Texture(width: 2048, height: 2048)
    let doorFrame = SkyFrame(uv: SIMD4(0, 0, 0.3, 0.4), w: 620, h: 900, anchor: Vec2(310, 880), span: Vec2(560, 860), mark: nil)
    let leafLeft = SkyFrame(uv: SIMD4(0.3, 0, 0.45, 0.4), w: 300, h: 780, anchor: Vec2(20, 770), span: Vec2(250, 700),
                            mark: Vec2(-240, -20))
    let leafRight = SkyFrame(uv: SIMD4(0.45, 0, 0.6, 0.4), w: 310, h: 790, anchor: Vec2(290, 770), span: Vec2(256, 704),
                             mark: Vec2(244, -22))
}

enum ReadingFX {
    static let rainbow: [Color] = (0..<24).map { .hsl(Float($0) / 24, 0.95, 0.62) }
    static let whiteShine: [Color] = [.rgb(255, 252, 245)]
    static let wandGlint = Spray(count: 1, shape: .sparkle, spread: .pi, speed: 15...70, rise: -15, jitter: Vec2(12, 12),
                                 life: 0.35...0.65, size: 20...32, end: 5...5, drag: 2, spin: 4,
                                 colors: rainbow, shine: whiteShine, shineChance: 0.3)
    static let wandSplash = Spray(count: 6, shape: .sparkle, spread: 0.3, even: true, speed: 80...200, life: 0.25...0.5,
                                  size: 18...30, end: 5...5, drag: 3, spin: 4, colors: rainbow, shine: whiteShine,
                                  shineChance: 0.3)
}
