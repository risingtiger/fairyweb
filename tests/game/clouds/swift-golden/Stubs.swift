import Foundation
import simd

// What the clouds' files touch outside the files compiled here, cut down to plain Swift: a renderer
// that records every quad the way the real one resolves it (QuadRenderer.swift: the sprite's pivot
// offset, sheared and rotated; premultiplied colour, alpha 0 for additive), in the web renderer's
// 16-float layout but at full Float precision; Texture, Atlas, the level's Assets lookups, `Action`.

final class Texture {
    let width: Int, height: Int
    init(width: Int, height: Int) { self.width = width; self.height = height }
}
final class TextureLoader {}
extension SpriteSheet {
    static func load(_ name: String, subdirectory: String, loader: TextureLoader) -> SpriteSheet {
        fatalError("not in the golden harness")
    }
}
struct Atlas { let texture: Texture; let json: Data }

/// The level's art as the scenery looks it up (by name).
@MainActor final class Assets {
    var textures: [String: Texture] = [:]
    var atlases: [String: Atlas] = [:]
    var datas: [String: Data] = [:]
    func texture(named n: String) -> Texture? { textures[n] }
    func atlas(named n: String) -> Atlas? { atlases[n] }
    func data(named n: String) -> Data? { datas[n] }
}

/// `Action` exactly as Controls.swift declares it.
enum Action: Hashable, CaseIterable, Sendable {
    case left, right, down, jump, forward, run, attack, capture, cast, wings, hurt, mute, music, debug, help, ok, skip
}

@MainActor final class QuadRenderer {
    /// 16 floats a quad: u0 v0 u1 v1, centre x y, w h, premultiplied r g b a (a = 0 additive),
    /// rotation, skew, param, shape.
    var quads: [Float] = []

    private func write(_ uv: SIMD4<Float>, _ x: Float, _ y: Float, _ w: Float, _ h: Float, _ color: Color, _ blend: Blend,
                       _ rotation: Float, _ skew: Float, _ param: Float, _ shape: Shape) {
        let c = color.rgba
        let a = c.w
        quads += [uv.x, uv.y, uv.z, uv.w, x, y, w, h, c.x * a, c.y * a, c.z * a, blend == .additive ? 0 : a,
                  rotation, skew, param, Float(shape.rawValue)]
    }

    func shape(_ shape: Shape, x: Float, y: Float, w: Float, h: Float, color: Color,
               blend: Blend = .alpha, param: Float = 0, rotation: Float = 0) {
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

    func image(_ texture: Texture, x: Float, y: Float, w: Float, h: Float, uv: SIMD4<Float> = SIMD4(0, 0, 1, 1),
               color: Color = .WHITE, blend: Blend = .alpha, rotation: Float = 0, flash: Float = 0, wrapU: Bool = false) {
        write(uv, x, y, w, h, color, blend, rotation, 0, flash, .texture)
    }

    func image(_ texture: Texture, x: Float, y: Float, w: Float, h: Float, uv: SIMD4<Float>, paint: Color,
               lightness: Float, rotation: Float = 0) {
        fatalError("the clouds never paint")
    }
}

/// CloudPip.swift's top-level `rotate`, copied (TwinkleFairy.swift calls it).
func rotate(_ v: Vec2, by angle: Float) -> Vec2 {
    guard angle != 0 else { return v }
    let s = sin(angle), c = cos(angle)
    return Vec2(v.x * c - v.y * s, v.x * s + v.y * c)
}
