import Foundation
import simd

// Golden runs of the real Swift clouds (SkyDepth's camera and projection, CloudCourse, Glide,
// FreeFlight, HoverLoop, TwinkleFairy, Dragon, SkyScenery, SkyCritters and CloudsArt's drawing) for
// golden.test.ts, which runs the TypeScript through the same calls in the same order.
// Usage: golden <out.json> <FairyWings/Resources>

let outURL = URL(fileURLWithPath: CommandLine.arguments[1])
let resources = URL(fileURLWithPath: CommandLine.arguments[2])
/// A `Float` as the shortest decimal that reads back as the same `Float`.
func d(_ f: Float) -> Double { Double(String(f))! }
func b(_ x: Bool) -> Double { x ? 1 : 0 }
let dt: Float = 1.0 / 120

/// A picture's real size (its PNG header).
func pngSize(_ url: URL) -> (Int, Int) {
    let data = try! Data(contentsOf: url)
    let be = { (o: Int) -> Int in Int(data[o]) << 24 | Int(data[o + 1]) << 16 | Int(data[o + 2]) << 8 | Int(data[o + 3]) }
    return (be(16), be(20))
}
func texture(_ folder: String, _ name: String) -> Texture {
    let (w, h) = pngSize(resources.appendingPathComponent("\(folder)/\(name).png"))
    return Texture(width: w, height: h)
}
@MainActor func sheet(_ name: String) -> SpriteSheet {
    let data = try! Data(contentsOf: resources.appendingPathComponent("sprites/\(name)/\(name).json"))
    return try! SpriteSheet(json: data, texture: texture("sprites/\(name)", name))
}
func atlas(_ name: String) -> Atlas {
    Atlas(texture: texture("sprites/\(name)", name),
          json: try! Data(contentsOf: resources.appendingPathComponent("sprites/\(name)/\(name).json")))
}
let challengeRows: Set<Int> = [3, 9, 15, 21, 27]

// MARK: The camera

@MainActor func camera() -> [[Double]] {
    let cam = SkyCamera(depth: -1.5, x: -1160, focus: -1.25)
    var rows: [[Double]] = []
    for i in 0..<900 {
        let t = Float(i) * dt
        cam.speed = i < 200 ? 0.6 : i < 400 ? -0.3 : 1.1
        cam.liftTarget = i >= 150 && i < 500 ? 165 : 0
        cam.riseTarget = i >= 450 ? 120 : 0
        cam.panLimit = i >= 600 ? 2600 : SkyCamera.Tuning.panLimit
        cam.focusTarget = -1.25 + 0.004 * Float(i)
        if i == 700 { cam.stageTarget = Vec2(80, -40) }
        if i > 700 { cam.stageTarget = Vec2(80 + Float(i - 700), -40); cam.stageHeight = 1674 }
        if i == 820 { cam.stageTarget = nil }
        if i == 350 { cam.place(depth: 2, x: 300) }
        let target = CameraTarget(x: 900 * sin(0.8 * t), y: 0, vx: 720 * cos(0.8 * t), facing: 1)
        cam.update(dt: dt, target: target)
        guard i % 3 == 0 else { continue }
        let s = cam.sky(alpha: 0.5, aspect: 1.6)
        let f = cam.frame(alpha: 0.5, aspect: 1.6)
        let v = s.view(1.3)
        let p = s.screen(-300, -60, 2.2)
        let q = s.row(p, 2.2)
        rows.append([Double(i), d(cam.depth), d(cam.x), d(cam.focus), d(cam.lift), d(cam.rise), d(s.x), d(s.depth),
                     d(s.lift), d(s.rise), d(f.x), d(f.y), d(f.width), d(f.height), d(v.x), d(v.y), d(v.width),
                     d(v.height), d(p.x), d(p.y), d(q.x), d(q.y), d(cam.centre.x), d(cam.centre.y)])
    }
    return rows
}

// MARK: The course

@MainActor func courses() -> [[[Double]]] {
    var out: [[[Double]]] = []
    let runs: [(UInt32, Int, Set<Int>)] = [(CloudCourse.Tuning.seed, CloudCourse.Tuning.rows, challengeRows),
                                           (CloudCourse.Tuning.seed, CloudCourse.Tuning.rows, []), (1, 60, [5, 11]),
                                           (77, 90, challengeRows), (2024, 45, [2, 3, 30])]
    for (seed, rows, ch) in runs {
        let c = CloudCourse(seed: seed, rows: rows, challengeRows: ch)
        out.append(c.clouds.map { [Double($0.row), Double($0.look), d($0.size), d($0.x), d($0.y), d($0.halfWalk),
                                   d($0.standIn), d($0.artScale), Double($0.lean), d($0.left), d($0.right)] })
    }
    let c = CloudCourse(challengeRows: challengeRows)
    let decoy = c.decoy(row: 4, x: 700, y: -320, look: 2, size: 1.1, lean: 1)
    out.append([[d(decoy.halfWalk), d(decoy.standIn), d(decoy.artScale)]])
    // A cloud's squash after a landing.
    let cl = c.clouds[3]
    cl.landed(impact: 1500)
    var sq: [Double] = []
    for _ in 0..<130 { cl.update(dt: dt); sq.append(d(cl.squash)) }
    out.append([sq])
    return out
}

// MARK: Glide, FreeFlight, HoverLoop

@MainActor func flights() -> [String: Any] {
    var g = Glide(from: Vec2(-200, 40), to: Vec2(500, -300), time: 1.7, arc: 120)
    var glide: [Double] = []
    for _ in 0..<220 { let p = g.step(dt); glide += [d(p.x), d(p.y), b(g.done)] }
    var l = Glide(from: Vec2(0, 0), to: Vec2(-900, -100), time: 3.2, arc: 160, launch: true)
    for _ in 0..<400 { let p = l.step(dt); glide += [d(p.x), d(p.y), b(l.done)] }
    let input = InputState<Action>()
    var f = FreeFlight(speed: 950, accel: 5200)
    var at = Vec2(300, -200)
    var free: [Double] = []
    for i in 0..<720 {
        let now = Double(i) * Double(dt)
        input.set(.left, held: i < 150 || (i > 400 && i < 470), source: .script, at: now)
        input.set(.right, held: i >= 200 && i < 300, source: .script, at: now)
        input.set(.jump, held: i >= 250 && i < 330, source: .script, at: now)
        input.set(.down, held: i >= 500 && i < 600, source: .touch, strength: 0.6, at: now)
        input.set(.forward, held: i >= 600 && i < 650, source: .touch, strength: 0.4, at: now)
        at = f.step(from: at, input: i % 97 == 5 ? nil : input, dt: dt, left: -700 + 0.5 * Float(i), right: 700, top: -500, bottom: 480)
        free += [d(at.x), d(at.y), d(f.velocity.x), d(f.velocity.y)]
    }
    var hover = HoverLoop(sheet: sheet("pip-hover"), seed: 405)!
    var loop: [Double] = []
    for _ in 0..<2400 { hover.step(dt); loop.append(Double(hover.frame)) }
    return ["glide": glide, "free": free, "hover": loop]
}

// MARK: Twinkle

@MainActor func twinkle() -> [[Double]] {
    let t = TwinkleFairy(sheet: sheet("twinkle"), wings: sheet("twinkle-wings"), fight: sheet("twinkle-fight"))
    let r = QuadRenderer()
    var rows: [[Double]] = []
    t.put(x: 100, y: 0, facing: 1)
    for i in 0..<1500 {
        switch i {
        case 60: t.fly(to: Vec2(500, -320), time: 1.8, arc: 110)
        case 320: t.greeting = true; t.talking = true
        case 420: t.greeting = false
        case 450: t.land(at: Vec2(80, 0), time: 2.3, arc: 70, facing: 1)
        case 800: t.pointing = true
        case 900: t.pointing = false; t.hover(at: Vec2(300, -200))
        case 1100: t.fightFrame = 2
        case 1300: t.place(x: 260, y: -150); t.fly(to: Vec2(-400, -600), time: 2.0, arc: 180, launch: true)
        default: break
        }
        if i > 900 && i < 1300 { t.hover(at: Vec2(300 + Float(i - 900), -200)) }
        t.update(dt: dt)
        guard i % 4 == 0 else { continue }
        r.quads = []
        t.draw(r, alpha: 0.5, rotation: i >= 1100 ? 0.002 * Float(i - 1100) : 0)
        rows.append([Double(i), d(t.x), d(t.y), d(t.facing), b(t.flying), b(t.moving), -9] + r.quads.map(d))
    }
    return rows
}

// MARK: The dragon

@MainActor func dragon() -> [[Double]] {
    let dr = Dragon(sheet: sheet("dragon"))
    let r = QuadRenderer()
    var rows: [[Double]] = []
    dr.approach(from: Vec2(1400, -900), fromSize: 0.22, to: Vec2(600, -500), time: 6)
    for i in 0..<1100 {
        if i == 780 { dr.roar() }
        if i == 1000 { dr.facing = 1 }
        dr.update(dt: dt)
        guard i % 4 == 0 else { continue }
        r.quads = []
        dr.draw(r, alpha: 0.5)
        rows.append([Double(i), d(dr.x), d(dr.y), d(dr.size), Double(dr.strokes), b(dr.arrived), b(dr.roaring), -9]
                    + r.quads.map(d))
    }
    return rows
}

// MARK: The scenery

@MainActor func scenery() -> [String: Any] {
    let assets = Assets()
    let things = atlas(CloudsArt.things)
    assets.atlases[CloudsArt.things] = things
    for n in [CloudsArt.sky, CloudsArt.castles] + CloudsArt.seas { assets.textures[n] = texture(CloudsArt.sceneFolder, n) }
    assets.datas[CloudsArt.manifest] = try! Data(contentsOf: resources.appendingPathComponent("scenes/clouds/clouds.json"))
    let course = CloudCourse(challengeRows: challengeRows)
    let s = SkyScenery(assets: assets, course: course)
    let pieces = s.pieces.map { p in [d(p.frame.uv.x), d(p.frame.uv.y), d(p.frame.uv.z), d(p.frame.uv.w), d(p.frame.w), d(p.frame.h),
                                      d(p.frame.anchor.x), d(p.frame.anchor.y), d(p.x), d(p.y), d(p.depth), d(p.scale), d(p.alpha),
                                      d(p.bobPhase)] }
    func seedsNow() -> [Double] { s.seeds.flatMap { [d($0.x), d($0.y), d($0.depth), d($0.vx), d($0.vy), d($0.phase), d($0.size)] }
        + s.seedOrder.map(Double.init) }
    let start = seedsNow()
    let r = QuadRenderer()
    var frames: [[Double]] = []
    var camDepth: Float = -1.5
    for i in 0..<1800 {
        camDepth += 0.5 * dt
        s.update(dt: dt, cameraDepth: camDepth)
        guard i % 30 == 0 else { continue }
        let view = SkyFrameView(x: 400 * sin(0.003 * Float(i)), depth: camDepth, screenWidth: i % 60 == 0 ? 1440 : 1920,
                                lift: i > 900 ? 165 : 0, rise: i > 1200 ? 80 : 0)
        r.quads = []
        s.drawHorizon(r, sky: view)
        let horizon = r.quads.count / 16
        for k in 0..<s.pieces.count where abs(s.pieces[k].depth - view.depth) < 8 { s.drawPiece(r, k, sky: view) }
        let piecesEnd = r.quads.count / 16
        for k in s.seedOrder { s.drawSeed(r, k, sky: view) }
        let c = s.castlesOnScreen(sky: view)
        frames.append([Double(i), d(view.x), d(view.depth), d(view.screenWidth), d(view.lift), d(view.rise), d(c.x), d(c.y),
                       Double(horizon), Double(piecesEnd)] + seedsNow() + [-9] + r.quads.map(d))
    }
    return ["pieces": pieces, "start": start, "frames": frames, "presence": stride(from: Float(-0.5), to: 9, by: 0.25).map {
        [d(SkyScenery.presence($0)), d(SkyScenery.haze($0))] }]
}

// MARK: The critters

@MainActor func critters() -> [[Double]] {
    let course = CloudCourse(challengeRows: challengeRows)
    let things = SkyAtlas(atlas(CloudsArt.things))
    let c = SkyCritters(atlas: things, course: course, cameraDepth: -1.5)
    let r = QuadRenderer()
    var rows: [[Double]] = []
    var camDepth: Float = -1.5
    for i in 0..<6000 {
        camDepth += (i % 1000 < 600 ? 0.25 : 0) * dt
        let view = SkyFrameView(x: 300 * sin(0.0011 * Float(i)), depth: camDepth, screenWidth: 1440 + Float(i % 3) * 120,
                                lift: i > 3000 ? 165 : 0)
        c.calm = i >= 2000 && i < 2600
        if i % 700 == 350 {
            let k = min(course.clouds.count - 1, Int(camDepth.rounded(.up)) + 2)
            c.herLanding(on: course.clouds[k], x: course.clouds[k].x + 50, sky: view)
        }
        c.update(dt: dt, sky: view)
        guard i % 10 == 0 else { continue }
        r.quads = []
        for k in c.order { c.draw(r, k, sky: view, alpha: 0.5) }
        let state = c.critters.flatMap { k -> [Double] in
            let mode: Double = k.mode == .away ? 0 : k.mode == .arc ? 1 : 2
            return [Double(k.kind), mode, d(k.depth), d(k.x), d(k.y), d(k.shown), d(k.facing), Double(k.cloud), d(k.wait),
                    d(k.modeTime)]
        }
        rows.append([Double(i), d(camDepth)] + state + c.order.map(Double.init) + [-9] + r.quads.map(d))
    }
    return rows
}

MainActor.assumeIsolated {
    let json: [String: Any] = [
        "camera": camera(), "courses": courses(), "flights": flights(), "twinkle": twinkle(), "dragon": dragon(),
        "scenery": scenery(), "critters": critters(),
    ]
    try! JSONSerialization.data(withJSONObject: json).write(to: outURL)
}
