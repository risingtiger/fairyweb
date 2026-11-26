import Foundation
import simd

// What the pool's Swift files need from the rest of the game, for the golden run: plain stand-ins
// with the real values, and a renderer that records what it is asked to draw. The real `SkyFrame`,
// `SkyAtlas`, `SkyFrame.markPoint` and `ClueThing.toyColor` are cut from the iOS files by
// generate.ts (Extracted.swift), so frames decode and marks land exactly as in the game.

enum Shape: UInt8, Sendable {
    case texture = 0, glow, sparkle, ring, crescent, orb, disc, beam, heart, box, star, island, fade, cloud, arrow, hand,
         wand, twinkles, butterfly, moon, fish
}

final class Texture {
    let width: Int, height: Int
    init(width: Int, height: Int) { self.width = width; self.height = height }
}

struct Atlas {
    let texture: Texture
    let json: Data
}

/// One recorded draw call.
struct Call {
    var kind: String
    var values: [Float]
}

@MainActor final class QuadRenderer {
    var calls: [Call] = []
    var screenWidth: Float = 1440
    func shape(_ shape: Shape, x: Float, y: Float, w: Float, h: Float, color: Color, blend: Blend = .alpha, param: Float = 0,
               rotation: Float = 0) {
        calls.append(Call(kind: "shape", values: [Float(shape.rawValue), x, y, w, h, color.rgba.x, color.rgba.y, color.rgba.z,
                                                  color.rgba.w, Float(blend.rawValue), param, rotation]))
    }
    func setView(x: Float, y: Float, width: Float, height: Float) {}
    /// The real `atlasPart` draws an image from these; recorded as given.
    func atlasPart(_ texture: Texture, _ f: SkyFrame, x: Float, y: Float, width: Float, height: Float? = nil,
                   rotation: Float = 0, color: Color = .WHITE, flash: Float = 0, paint: Color? = nil,
                   lightness: Float = 0.8) {
        let p = paint ?? Color(rgba: SIMD4(-1, -1, -1, -1))
        calls.append(Call(kind: "atlasPart", values: [f.uv.x, f.uv.y, f.uv.z, f.uv.w, x, y, width, height ?? -1, rotation,
                                                      color.rgba.x, color.rgba.y, color.rgba.z, color.rgba.w, flash, p.rgba.x, p.rgba.y, p.rgba.z, p.rgba.w, lightness]))
    }
}

struct AssetRef {
    let name: String, folder: String
    static func optional(_ name: String, in folder: String) -> AssetRef { AssetRef(name: name, folder: folder) }
}

enum CloudsArt {
    static func folder(_ name: String) -> String { "sprites/\(name)" }
}

@MainActor final class Assets {
    var atlases: [String: Atlas] = [:]
    func atlas(named name: String) -> Atlas? { atlases[name] }
}

/// Level 1's art: only its presence matters here (the toys' drawing is `ClueThing`'s, recorded).
@MainActor final class MeadowArt {
    static let atlas = "meadow-things"
    static let folder = "sprites/meadow-things"
    init?(_ atlas: Atlas?) { guard atlas != nil else { return nil } }
}

enum ClueField {
    enum Tuning {
        static let hopEvery: Float = 0.9
        static let spinTurns: Float = 0.45
    }
}

enum WordPick {
    nonisolated static func letters(of word: String) -> String {
        String(word.filter { !SentenceSign.Tuning.marks.contains($0) })
    }
}

enum SentenceSign {
    enum Tuning {
        static let marks: Set<Character> = ["?", "!", ".", ","]
    }
}

enum GapSentence {
    enum Tuning {
        static let maxPieces = 8
    }
}

enum ReadingMode: String, Sendable { case wholeSentence, fillGaps, pickWord }

enum PhonicsSettings {
    static let soundGroups: [String] = ["qu", "ow", "ar", "er", "ed", "ea", "ing", "ch", "ck", "sh", "th", "oo", "ee",
                                        "ai", "ay", "oa", "igh", "or", "ir", "ur", "wh"]
}

struct SentenceOption {
    let id: String, text: String, hint: String
}

/// The tree's last lines are the climb's (not ported here): none, as the TypeScript skeleton has them.
enum ClimbSentences {
    struct Final { let id: String, text: String, hint: String }
    static let finals: [Final] = []
}

struct ClueThing {
    struct Pose {
        var cx: Float, cy: Float, w: Float, h: Float, rot: Float, sq: Float, size: Float
        var opening: Float = 0
        var t: Float, phase: Float
        var zoomSpeed: Float = 0
        var alpha: Float = 1
    }

    @MainActor static func drawToy(_ r: QuadRenderer, _ look: ThingLook, _ p: Pose, art: MeadowArt?) {
        r.calls.append(Call(kind: "toy " + look.decoyText + (art == nil ? " (no art)" : ""),
                            values: [p.cx, p.cy, p.w, p.h, p.rot, p.sq, p.size, p.opening, p.t, p.phase, p.zoomSpeed, p.alpha]))
    }

    @MainActor static func drawBench(_ r: QuadRenderer, _ art: MeadowArt?, x cx: Float, groundY: Float, seatTop: Float,
                                     width: Float, alpha: Float = 1) {
        r.calls.append(Call(kind: "bench", values: [cx, groundY, seatTop, width, alpha]))
    }
}
