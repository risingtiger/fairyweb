import Foundation
import simd

// What Level 4's actors need from the rest of the app, cut down to plain Swift so the real
// BattleArt, BattleCamera, BattleFriends, BattleMagic, FairylandSky, FightDragon, GemSky, Rhonoa
// and SpellMagic (with the real Color, Shape, Camera, CloudsArt, Npc, Effects, ParticlePool, and
// Glide, HoverLoop and WandTier cut from their files) compile on their own.
//
// `QuadRenderer` records every quad the way the real one resolves it (QuadRenderer.swift: the
// sprite's pivot offset, sheared and rotated; premultiplied colour, alpha 0 for additive; the hue
// turn in the param with its flag; centres relative to the view), 17 numbers a quad in the web
// renderer's order: u0 v0 u1 v1, centre x y, w h, r g b a, rotation, skew, param, shape, flags. At
// full Float precision: the iOS renderer then packs sizes, skew, param and colour as Float16, which
// the web does not.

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
    var quads: [Float] = []
    private var viewX: Float = 0, viewY: Float = 0

    /// The headless web renderer's: an iPad Pro 12.9's drawable, 2732 × 2048.
    var screenWidth: Float { 1080 * Float(2732.0 / 2048.0) }

    func setView(_ view: CameraView) {
        viewX = view.x
        viewY = view.y
    }

    private func write(_ uv: SIMD4<Float>, _ x: Float, _ y: Float, _ w: Float, _ h: Float, _ color: Color, _ blend: Blend,
                       _ rotation: Float, _ skew: Float, _ param: Float, _ shape: Shape, _ flags: UInt8 = 0) {
        let a = color.a
        quads += [uv.x, uv.y, uv.z, uv.w, x - viewX, y - viewY, w, h, color.r * a, color.g * a, color.b * a,
                  blend == .additive ? 0 : a, rotation, skew, param, Float(shape.rawValue), Float(flags)]
    }

    func shape(_ shape: Shape, x: Float, y: Float, w: Float, h: Float, color: Color,
               blend: Blend = .alpha, param: Float = 0, rotation: Float = 0) {
        precondition(shape != .island && shape != .orb, "Level 4's actors draw neither")
        write(SIMD4(0, 0, 0, 0), x, y, w, h, color, blend, rotation, 0, param, shape)
    }

    func sprite(sheet: SpriteSheet, frame: Int, x: Float, y: Float, scale: Float = 1, flipX: Bool = false,
                color: Color = .WHITE, blend: Blend = .alpha, rotation: Float = 0, skew: Float = 0, flash: Float = 0) {
        sprite(sheet: sheet, frame: frame, x: x, y: y, sx: flipX ? -scale : scale, sy: scale,
               color: color, blend: blend, rotation: rotation, skew: skew, flash: flash)
    }

    func sprite(sheet: SpriteSheet, frame: Int, x: Float, y: Float, sx: Float, sy: Float,
                color: Color = .WHITE, blend: Blend = .alpha, rotation: Float = 0, skew: Float = 0, flash: Float = 0) {
        sprite(sheet: sheet, frame: frame, x: x, y: y, sx: sx, sy: sy, color: color, blend: blend, rotation: rotation,
               skew: skew, flash: flash, hue: 0)
    }

    func sprite(sheet: SpriteSheet, frame: Int, x: Float, y: Float, sx: Float, sy: Float,
                color: Color = .WHITE, blend: Blend = .alpha, rotation: Float = 0, skew: Float = 0, flash: Float = 0,
                hue: Float) {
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
        write(f.uv, x + o.x, y + o.y, w, h, color, blend, rotation, skew, hue != 0 ? fract(hue) : flash, .texture,
              hue != 0 ? QuadFlags.hue : 0)
    }

    func image(_ texture: Texture, x: Float, y: Float, w: Float, h: Float, uv: SIMD4<Float> = SIMD4(0, 0, 1, 1),
               color: Color = .WHITE, blend: Blend = .alpha, rotation: Float = 0, flash: Float = 0, wrapU: Bool = false) {
        write(uv, x, y, w, h, color, blend, rotation, 0, flash, .texture, wrapU ? QuadFlags.wrapU : 0)
    }

    func image(_ texture: Texture, x: Float, y: Float, w: Float, h: Float, uv: SIMD4<Float>, paint: Color,
               lightness: Float, rotation: Float = 0) {
        write(uv, x, y, w, h, paint, .alpha, rotation, 0, lightness, .texture, QuadFlags.paint)
    }

    func quad(shape: Shape, x: Float, y: Float, w: Float, h: Float, rotation: Float = 0, skew: Float = 0,
              uv: SIMD4<Float> = SIMD4(0, 0, 1, 1), color: Color, blend: Blend = .alpha, param: Float = 0,
              texture: Texture? = nil, wrapU: Bool = false) {
        if shape == .texture, texture == nil { return }
        write(uv, x, y, w, h, color, blend, rotation, skew, param, shape)
    }
}

/// CloudPip.swift's top-level `rotate`, copied (Wings.swift and BattleFriends.swift call it).
func rotate(_ v: Vec2, by angle: Float) -> Vec2 {
    guard angle != 0 else { return v }
    let s = sin(angle), c = cos(angle)
    return Vec2(v.x * c - v.y * s, v.x * s + v.y * c)
}

/// Assets.swift's atlas: its texture and its JSON.
struct Atlas {
    let texture: Texture
    let json: Data
}

/// Level.swift's `AssetRef`, as BattleArt's lists use it.
struct AssetRef: Sendable, Hashable {
    var name: String
    var folder: String
    var isOptional = false
    static func optional(_ name: String, in folder: String) -> AssetRef {
        AssetRef(name: name, folder: folder, isOptional: true)
    }
}

/// The level's textures by name (all FairylandSky asks of `Assets`).
@MainActor final class Assets {
    let textures: [String: Texture]
    init(textures: [String: Texture]) { self.textures = textures }
    func texture(named name: String) -> Texture? { textures[name] }
}

/// The two constants the fights read from Level 3's Twinkle and Pip.
enum TwinkleFairy {
    enum Tuning {
        static let scale: Float = 345.0 / 640
    }
}
enum PipWings {
    enum Tuning {
        static let sheetScale: Float = 0.42
        static let wornScale: Float = 0.82
    }
}
enum CloudPip {
    enum Tuning {
        static let sideWingsScale: Float = PipWings.Tuning.sheetScale * PipWings.Tuning.wornScale
    }
}

