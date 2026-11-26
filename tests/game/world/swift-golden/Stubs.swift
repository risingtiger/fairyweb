import Foundation
import simd

// Stand-ins for what the world's Swift files use from other packages, recording every call so the
// TypeScript port can be compared call for call. Mirrored by the stubs in world.stubbed.ts.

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
}
final class Texture {}

func d(_ f: Float) -> Double { Double(f) }
func o(_ f: Float?) -> Any { f.map { Double($0) } ?? NSNull() }

/// Everything drawn and done, in order.
@MainActor enum Log {
    static var calls: [[Any]] = []
    static func add(_ c: [Any]) { calls.append(c) }
    static func take() -> [[Any]] { let c = calls; calls = []; return c }
}

@MainActor final class QuadRenderer {
    func shape(_ shape: Shape, x: Float, y: Float, w: Float, h: Float, color: Color, blend: Blend = .alpha, param: Float = 0,
               rotation: Float = 0) {
        Log.add(["shape", Int(shape.rawValue), d(x), d(y), d(w), d(h), d(color.rgba.x), d(color.rgba.y), d(color.rgba.z),
                 d(color.rgba.w), Int(blend.rawValue), d(param), d(rotation)])
    }
    func beginGlowLayer() { Log.add(["beginGlow"]) }
    func endGlowLayer() { Log.add(["endGlow"]) }
    func atlasPart(_ texture: Texture, _ f: SkyFrame, x: Float, y: Float, width: Float, height: Float? = nil,
                   rotation: Float = 0, color: Color = .WHITE, flash: Float = 0, paint: Color? = nil, lightness: Float = 0.8) {
        Log.add(["atlasPart", f.id, d(x), d(y), d(width), d(color.rgba.x), d(color.rgba.y), d(color.rgba.z), d(color.rgba.w)])
    }
}

struct CameraView: Sendable, Equatable {
    var x: Float, y: Float, width: Float, height: Float
    var left: Float { x - width / 2 }
    var right: Float { x + width / 2 }
}

struct SkyFrame { var id: Int }

final class MeadowArt {
    let texture = Texture()
    func island(seed: Int) -> SkyFrame { SkyFrame(id: 100 + seed) }
}

typealias ObjectArt = Int

@MainActor final class Player {
    var x: Float = 0, y: Float = 0, facing: Float = 1, grounded = true, still = false, levitating = false
    var supportPlatform: Int? = nil
    var walkTarget: Float? = nil
    /// Where the last `levitate` asked her to float to.
    var floatX: Float? = nil, floatY: Float = 0
    func levitate(toY: Float, x: Float?) { levitating = true; floatX = x; floatY = toY; Log.add(["levitate", d(toY), o(x)]) }
    func release() { levitating = false; Log.add(["release"]) }
    func walk(to x: Float?) { walkTarget = x; Log.add(["walk", o(x)]) }
    func clampLeft(_ wallX: Float) { if x < wallX { x = wallX }; Log.add(["clampLeft", d(wallX)]) }
    func clampRight(_ wallX: Float) { if x > wallX { x = wallX }; Log.add(["clampRight", d(wallX)]) }
}

@MainActor final class Effects {
    func earnBurst(x: Float, y: Float, color: Color) {
        Log.add(["earnBurst", d(x), d(y), d(color.rgba.x), d(color.rgba.y), d(color.rgba.z)])
    }
    func poof(x: Float, y: Float) { Log.add(["poof", d(x), d(y)]) }
    func trail(x: Float, y: Float) { Log.add(["trail", d(x), d(y)]) }
}

@MainActor protocol SoundPlayer: AnyObject { func play(_ name: String, volume: Float, rate: Float) }
@MainActor final class RecordingSound: SoundPlayer {
    func play(_ name: String, volume: Float, rate: Float) { Log.add(["sound", name, d(volume), d(rate)]) }
}
enum SoundName: String { case toss, star, wings }

@MainActor final class OrbDoor {
    enum Tuning {
        static let width: Float = 330
        static let height: Float = 520
    }
    var open: Float = 0, hint: Float = 0, glare: Float = 0
    var art: ObjectArt?
    static var middle: Vec2 { Vec2(0, -0.47 * Tuning.height) }
    func update(dt: Float) {}
    func drawAura(_ r: QuadRenderer, x: Float, y: Float, alpha: Float = 1) { Log.add(["doorAura", d(x), d(y), d(alpha)]) }
    func draw(_ r: QuadRenderer, x: Float, y: Float, alpha: Float = 1) { Log.add(["door", d(x), d(y), d(alpha)]) }
}

@MainActor final class BetweenWorlds {
    func reset() { Log.add(["space.reset"]) }
    func update(dt: Float) {}
    func draw(_ r: QuadRenderer, view: CameraView, alpha: Float = 1) { Log.add(["space.draw", d(view.x), d(view.y), d(alpha)]) }
}
