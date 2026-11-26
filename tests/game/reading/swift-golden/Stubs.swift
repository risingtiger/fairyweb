import Foundation
import simd

// Stand-ins for what the reading files touch outside the files compiled here: a renderer that
// records every quad, the read-along's settings, and the word pick's pool (filled from the input).

struct Call {
    var kind: String
    var shape: Shape
    var x, y, w, h: Float
    var color: Color
    var blend: Blend
    var param, rotation: Float
    var core: Color = .CLEAR
    var coreRatio: Float = 0
    var uv: SIMD4<Float> = .zero
    var paint = false
}

@MainActor final class QuadRenderer {
    var calls: [Call] = []
    var screenWidth: Float = 1440
    var isGlowLayerAvailable = true
    var glowLayers = 0
    func shape(_ shape: Shape, x: Float, y: Float, w: Float, h: Float, color: Color, blend: Blend = .alpha,
               param: Float = 0, rotation: Float = 0) {
        calls.append(Call(kind: "shape", shape: shape, x: x, y: y, w: w, h: h, color: color, blend: blend, param: param,
                          rotation: rotation))
    }
    func orb(x: Float, y: Float, size: Float, halo: Color, core: Color, coreRatio: Float = 0.4, falloff: Float = 0.2,
             haloBlend: Blend = .alpha) {
        calls.append(Call(kind: "orb", shape: .orb, x: x, y: y, w: size, h: size, color: halo, blend: haloBlend,
                          param: falloff, rotation: 0, core: core, coreRatio: coreRatio))
    }
    func image(_ texture: Texture, x: Float, y: Float, w: Float, h: Float, uv: SIMD4<Float> = SIMD4(0, 0, 1, 1),
               color: Color = .WHITE, blend: Blend = .alpha, rotation: Float = 0, flash: Float = 0, wrapU: Bool = false) {
        calls.append(Call(kind: "image", shape: .texture, x: x, y: y, w: w, h: h, color: color, blend: blend, param: flash,
                          rotation: rotation, uv: uv))
    }
    func image(_ texture: Texture, x: Float, y: Float, w: Float, h: Float, uv: SIMD4<Float>, paint: Color,
               lightness: Float, rotation: Float = 0) {
        calls.append(Call(kind: "image", shape: .texture, x: x, y: y, w: w, h: h, color: paint, blend: .alpha,
                          param: lightness, rotation: rotation, uv: uv, paint: true))
    }
    func beginGlowLayer() { glowLayers += 1 }
    func endGlowLayer() {}
}

// Letter by letter only: grouped sounds need `PhonicsSettings.soundLength`, not ported yet on the
// TypeScript side. (`soundGroups` is here for MarkedSentence.swift's `GapRules`, unused by the scenarios.)
@MainActor final class PhonicsSettings {
    static let soundGroups: [String] = []
    var groupSounds = false
    static func soundLength(at i: Int, count: Int, letter: (Int) -> Character) -> Int { 1 }
}

nonisolated(unsafe) var inputPool: [String] = []

struct PoolPhrase { var variants: [String] }
@MainActor enum Phrases {
    static var all: [PoolPhrase] { inputPool.map { PoolPhrase(variants: [$0]) } }
}
struct FinalLine { var text: String }
@MainActor enum ClimbSentences {
    static let finals: [FinalLine] = ["Fly Up And Get The Wings", "Zip Up To The Top", "Flap Up To The Wings",
                                      "Rush Up And Grab The Wings"].map { FinalLine(text: $0) }
}

// For MarkedSentence.swift's `GapRules.problems` default (unused by the scenarios).
enum GapSentence { enum Tuning { static let maxPieces = 8 } }

// For ClueThings.swift, MeadowArt.swift and CloudsArt.swift.
final class Texture {
    let width: Int, height: Int
    init(width: Int, height: Int) { self.width = width; self.height = height }
}
struct Atlas { let texture: Texture; let json: Data }

/// Only toys are laid out here: a picture's extent and drawing are the pool's.
struct SkySight: Equatable {
    enum Kind: Equatable { case toy(ThingLook), other }
    var kind: Kind
    static func toy(_ look: ThingLook) -> SkySight { SkySight(kind: .toy(look)) }
}
@MainActor enum SkySights {
    static func extent(_ sight: SkySight) -> Vec2 { fatalError("pictures are the pool's") }
    static func draw(_ r: QuadRenderer, _ sight: SkySight, x: Float, y: Float, s: Float, alpha: Float, t: Float,
                     art: SkySightArt?) { fatalError("pictures are the pool's") }
}
final class SkySightArt {}
struct Phrase { let picture: SkySight; let decoys: [SkySight] }
struct PhraseChoice { let phrase: Phrase; var sight: SkySight { phrase.picture } }

/// Effects as the clue field uses it: the shadow is the real `Effects.drawShadow`, word for word;
/// the bursts are counted.
@MainActor final class Effects {
    var events: [String] = []
    func stomp(x: Float, y: Float) { events.append("stomp") }
    func zap(x: Float, y: Float, toward: Float) { events.append("zap") }
    func collect(x: Float, y: Float) { events.append("collect") }
    func poof(x: Float, y: Float) { events.append("poof") }
    func earnBurst(x: Float, y: Float, color: Color) { events.append("earnBurst") }
    static func drawShadow(_ r: QuadRenderer, x: Float, y floorY: Float, width: Float, height: Float? = nil, alpha: Float) {
        guard alpha > 0.001, width > 0.5 else { return }
        r.shape(.disc, x: x, y: floorY + 4, w: width, h: height ?? 0.18 * width,
                color: .rgba(52, 28, 70, alpha), param: 0.1)
    }
}
