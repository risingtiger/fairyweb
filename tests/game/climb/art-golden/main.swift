import Foundation
import simd

// Golden runs of the real Swift drawing of the tall tree (AtlasPerchPainter with the real atlases'
// JSON, PerchDebris, TreeSegments with the real tree.json, TreeBackdrop, GuideOrb, ConfirmPulse,
// PipWings with the real sheet's JSON) for art-golden.test.ts, which runs the TypeScript through
// the same script. Every draw call is recorded (Stubs.swift's QuadRenderer: 25 floats a quad, its
// view included). Usage: golden <out.json> <public/assets dir>

let outURL = URL(fileURLWithPath: CommandLine.arguments[1])
let assetsDir = URL(fileURLWithPath: CommandLine.arguments[2])
func file(_ path: String) -> Data { try! Data(contentsOf: assetsDir.appendingPathComponent(path)) }
func d(_ f: Float) -> Double { Double(f) }
let dt = GameLoop.dt

@MainActor final class FakeCandidate: ClueCandidate {
    let look = PerchLook(kind: .flower, color: .yellow)
    var t: Float = 0
    var surfaceX: Float { 300 + 40 * sin(t) }
    var surfaceY: Float { -700 }
    var arrived = true
    var gone = false
    var glow: Float = 0
}

@MainActor func drain(_ r: QuadRenderer) -> [Double] {
    let q = r.quads.map(d)
    r.quads = []
    return q
}

@MainActor func run() -> [String: Any] {
    var out: [String: Any] = [:]
    let r = QuadRenderer()

    // MARK: The perch painter
    let perchTex = Texture(width: 1984, height: 2032), extrasTex = Texture(width: 472, height: 1496)
    let painter = AtlasPerchPainter(perches: PerchAtlasFile.decode(file("sprites/climb/perches.json"))!, perchTexture: perchTex,
                                    extras: PerchAtlasFile.decode(file("sprites/climb/extras.json"))!, extrasTexture: extrasTex)
    var geometry: [Double] = []
    let f = AtlasPerchPainter.floating((w: 400, h: 300, ax: 180, ay: 90, surface: 310), walkWidth: 260, x: 10, y: -20, tilt: 0.1)
    geometry += [f.centre.x, f.centre.y, f.size.x, f.size.y, f.scale].map(d)
    for (side, reach, grown) in [(Float(-1), Float(700), Float(0.3)), (1, 400, 1), (1, 950, 0), (-1, 520, 1)] {
        let b = AtlasPerchPainter.branch((w: 1287, h: 340, ax: 0, ay: 87, left: 344.8, right: 1110.9), side: side, reach: reach,
                                         grown: grown, surfaceY: -500)
        geometry += [b.centre.x, b.centre.y, b.size.x, b.size.y, b.scale, b.anchorX, b.rootEndX].map(d)
    }
    out["geometry"] = geometry
    let specs: [(PerchLook, Float, Float, Float, Float, UInt32)] = [
        (PerchLook(kind: .leaf, color: .green), -500, -600, 0, 0, 1),
        (PerchLook(kind: .leaf, color: .yellow, big: true, extra: .bug), -200, -650, 0, 0, 2),
        (PerchLook(kind: .leaf, color: .red, extra: .bug), 100, -600, 0, 0, 3),
        (PerchLook(kind: .flower, color: .red), 400, -700, 0, 0, 4),
        (PerchLook(kind: .flower, color: .pink, big: true, extra: .bug), -500, -900, 0, 0, 5),
        (PerchLook(kind: .flower, color: .yellow), -150, -950, 0, 0, 6),
        (PerchLook(kind: .flower, color: .blue), 150, -900, 0, 0, 7),
        (PerchLook(kind: .flower, color: .purple), 450, -950, 0, 0, 8),
        (PerchLook(kind: .puff), 0, -1150, 0, 0, 9),
        (PerchLook(kind: .branch), 0, -1300, -1, 700, 10),
        (PerchLook(kind: .branch, extra: .nest), 0, -1450, 1, 900, 11),
        (PerchLook(kind: .branch, extra: .bird), 0, -1600, -1, 520, 12),
        (PerchLook(kind: .branch, extra: .bird), 0, -1750, 1, 640, 13),
    ]
    let perches = specs.map { Perch(look: $0.0, x: $0.1, y: $0.2, side: $0.3, reach: $0.4, seed: $0.5) }
    for p in perches { p.arrive() }
    let debris = PerchDebris()
    let draws: Set<Int> = [30, 60, 120, 300, 320, 340, 360, 400, 450, 500, 520, 545, 600, 719]
    var frames: [[Double]] = []
    for s in 0..<720 {
        if s == 250 { _ = perches[8].landed(impact: 600) }
        if s == 290 { perches[0].glow = 0.7; perches[9].glow = 0.4 }
        if s == 310 {
            for p in perches {
                p.glow = 0
                p.breakApart()
                debris.burst(for: p, color: .rgb(200, 150, 90), accent: .rgb(128, 84, 50))
            }
        }
        if s == 530 { for p in perches { p.regrow() } }
        for p in perches { p.update(dt: dt) }
        debris.update(dt: dt)
        if draws.contains(s) {
            for p in perches { painter.draw(p, in: r, alpha: 0.5) }
            painter.draw(debris, in: r, alpha: 0.5)
            frames.append(drain(r))
        }
    }
    out["painter"] = frames

    // MARK: The stacked tree and the backdrop
    let manifest = TreeManifest.decode(file("scenes/tree/tree.json"))!
    let sizes: [String: (Int, Int)] = ["tree-base": (1024, 1536), "tree-middle-1": (1024, 1025), "tree-middle-2": (1024, 1075),
                                       "tree-middle-3": (1024, 1096), "tree-top": (1024, 1536)]
    var textures: [String: Texture] = [:]
    for (n, s) in sizes { textures[n] = Texture(width: s.0, height: s.1) }
    func index(_ t: Texture) -> Double { Double(TreeArt.segments.firstIndex { textures[$0] === t }!) }
    var stacks: [[Double]] = []
    for (crown, seed) in [(Float(-15800), UInt32(1)), (-15800, 77), (-9000, 5), (-3000, 9), (-1500, 3), (-2600, 4)] {
        let segs = TreeSegments(manifest: manifest, texture: { textures[$0] }, crownY: crown, seed: seed)!
        stacks.append(segs.placed.flatMap { [index($0.texture), d($0.top), d($0.width), d($0.height), d($0.centreX), d($0.fade)] })
    }
    out["segments"] = stacks
    let backdrop = TreeBackdrop(crownY: -15800, seed: 1, background: ParallaxBackground(),
                                segments: TreeSegments(manifest: manifest, texture: { textures[$0] }, crownY: -15800, seed: 1))
    var scenes: [[Double]] = []
    let ys: [Float] = [0, -335, -2000, -5000, -8000, -11000, -13000, -14500, -15500, -16300]
    for (k, y) in ys.enumerated() {
        backdrop.update(dt: 0.5)
        let wide = k == 6
        backdrop.draw(r, view: CameraView(x: -300 + 70 * Float(k), y: y, width: wide ? 1920 : 1440, height: wide ? 1440 : 1080),
                      glowLayer: k % 2 == 0)
        scenes.append([d(r.clearColor.r), d(r.clearColor.g), d(r.clearColor.b)] + drain(r))
    }
    out["backdrop"] = scenes

    // MARK: The color orb
    let orb = GuideOrb(effects: nil, sound: nil)
    let cand = FakeCandidate()
    let modes: [GuideOrb.Mode] = [.hidden, .forming, .aside, .guiding, .beckoning, .diving]
    var orbRows: [Double] = []
    var orbFrames: [[Double]] = []
    for s in 0..<900 {
        if s == 0 { orb.form(x: 0, y: -900, color: .pink, side: -1, delay: 0.2) }
        if s == 200 { orb.guide(to: cand) }
        if s == 420 { orb.urge() }
        if s == 600 { orb.dive(into: cand) }
        if s == 700 { orb.appear(over: cand, color: nil) }
        if s == 760 { orb.dive(into: cand) }
        if s == 800 { orb.form(x: 100, y: -1000, color: .white, side: 1) }
        cand.t += dt
        orb.update(dt: dt, view: QuestView(x: -100 + Float(s) * 0.2, y: -800, width: 1440))
        orbRows += [Double(modes.firstIndex(of: orb.mode)!), d(orb.modeTime), d(orb.position.x), d(orb.position.y),
                    Double(orb.beckons), d(orb.urgency)]
        if s % 15 == 0 {
            r.setView(x: 0, y: 0, width: 1440, height: 1080)
            orb.draw(r, alpha: 0.5)
            orbFrames.append(drain(r))
        }
    }
    out["orb"] = ["rows": orbRows, "frames": orbFrames]

    // MARK: The confirmation
    let player = Player()
    player.reset(x: 300, y: -700, facing: 1)
    let star = Sidekick()
    star.reset(near: player)
    let pulse = ConfirmPulse(cast: ReadingCast(player: player, star: star, effects: Effects(), sound: nil))
    let target = FakeCandidate()
    var pulseRows: [Double] = []
    var pulseFrames: [[Double]] = []
    for s in 0..<300 {
        if s == 0 || s == 150 { pulse.start(on: target) }
        player.reset(x: 300 + Float(s), y: -700, facing: 1)
        pulse.update(dt: dt)
        pulseRows += [d(target.glow), Double(pulse.washes), pulse.active ? 1 : 0, d(pulse.time)]
        if s % 6 == 0 {
            r.setView(x: 0, y: 0, width: 1440, height: 1080)
            pulse.draw(r, alpha: 0.5)
            pulseFrames.append(drain(r))
        }
    }
    out["pulse"] = ["rows": pulseRows, "frames": pulseFrames]

    // MARK: Pip's wings
    let sheet = try! SpriteSheet(json: file("sprites/pip-wings/pip-wings.json"), texture: Texture(width: 622, height: 569))
    let wings = PipWings(sheet: sheet)
    let her = Player()
    her.reset(x: 0, y: -1000, facing: 1)
    let twinkle = Sidekick()
    twinkle.reset(near: her)
    let flower = Perch(look: PerchLook(kind: .flower, color: .yellow, big: true), x: 100, y: -900, role: .wings)
    let pip = Npc(x: 400, facing: -1, terrain: Terrain())
    var wingRows: [Double] = []
    var wingFrames: [[Double]] = []
    var events: [Double] = []
    for s in 0..<1500 {
        if s == 0 { wings.rest(on: flower) }
        if s == 200 { wings.wake() }
        if s == 300 { wings.excitement = 0.8 }
        if s == 400 { wings.summon() }
        if s > 400 && wings.state < .shrinking && wings.touching(her) { wings.becomeKeepsake(); events.append(Double(s)) }
        if s == 900 { wings.glide(to: pip) }
        if s > 900 && wings.state == .toPip && wings.reachedWearer { wings.fasten(); events.append(Double(s)) }
        flower.update(dt: dt)
        twinkle.update(dt: dt, player: her)
        wings.update(dt: dt, player: her, star: twinkle)
        wingRows += [Double(wings.state.rawValue), d(wings.stateTime), d(wings.x), d(wings.y), d(wings.size), d(wings.excitement)]
        if s % 20 == 0 {
            r.setView(x: 0, y: 0, width: 1440, height: 1080)
            wings.draw(r, alpha: 0.5)
            wingFrames.append(drain(r))
        }
    }
    out["wings"] = ["rows": wingRows, "frames": wingFrames, "events": events]
    return out
}

let result = MainActor.assumeIsolated { run() }
let data = try! JSONSerialization.data(withJSONObject: result)
try! data.write(to: outURL)
