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
    static let WHITE = Color(rgba: SIMD4(1, 1, 1, 1))
    var a: Float { rgba.w }
    func faded(_ k: Float) -> Color { Color(rgba: SIMD4(rgba.x, rgba.y, rgba.z, rgba.w * k)) }
}
struct Call {
    var shape: Shape; var x, y, w, h: Float; var color: Color; var blend: Blend; var param, rotation: Float
}
@MainActor final class QuadRenderer {
    var calls: [Call] = []
    func shape(_ shape: Shape, x: Float, y: Float, w: Float, h: Float, color: Color, blend: Blend = .alpha, param: Float = 0, rotation: Float = 0) {
        calls.append(Call(shape: shape, x: x, y: y, w: w, h: h, color: color, blend: blend, param: param, rotation: rotation))
    }
}
final class Texture {
    let width: Int, height: Int
    init(width: Int, height: Int) { self.width = width; self.height = height }
}
