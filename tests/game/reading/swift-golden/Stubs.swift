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
