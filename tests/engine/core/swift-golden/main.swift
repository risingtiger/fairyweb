import Foundation
import simd

// Golden values from the real Swift engine, for the TypeScript port's tests.
func d(_ f: Float) -> Double { Double(f) }
func v2(_ v: Vec2) -> [Double] { [d(v.x), d(v.y)] }
func opt(_ x: Any?) -> Any { x ?? NSNull() }

@MainActor final class Plat: Platform {
    var left: Float, right: Float, y: Float, moved: Float, movedY: Float
    init(_ l: Float, _ r: Float, _ y: Float, _ m: Float, _ my: Float) { left = l; right = r; self.y = y; moved = m; movedY = my }
}
@MainActor final class SidePlat: Platform {
    var left: Float, right: Float, y: Float, moved: Float
    init(_ l: Float, _ r: Float, _ y: Float, _ m: Float) { left = l; right = r; self.y = y; moved = m }
}
struct Target: Reachable { var x: Float, centreY: Float, halfWidth: Float, isActive: Bool }

@MainActor func run() throws {
var out: [String: Any] = [:]

// MARK: Rng
do {
    var rngs: [[String: Any]] = []
    for seed: UInt32 in [0, 1, 9, 31, 1234, 2654435769, 4294967295] {
        var a = Rng(seed: seed)
        let u32 = (0..<6).map { _ in Double(a.nextUInt32()) }
        var b = Rng(seed: seed)
        let nexts = (0..<6).map { _ in d(b.next()) }
        var c = Rng(seed: seed)
        let ints = [1, 2, 3, 7, 10, 100, 1000, 12345].map { c.int($0) }
        var e = Rng(seed: seed)
        let doubles = (0..<3).map { _ in e.nextDouble() }
        var f = Rng(seed: seed)
        let mixed: [Double] = [d(f.range(3, 5)), d(f.spread(2.5)), f.chance(0.3) ? 1 : 0, d(f.sign()),
                               Double(spawnCount(2.7, &f)), Double(spawnCount(0.25, &f)), Double(spawnCount(3, &f))]
        rngs.append(["seed": Double(seed), "u32": u32, "next": nexts, "int": ints, "nextDouble": doubles, "mixed": mixed])
    }
    out["rng"] = rngs
}

// MARK: Math
do {
    var hsl: [[Double]] = []
    for h: Float in [-0.3, 0, 0.05, 1.0 / 6, 0.25, 0.4, 0.5, 0.6, 0.75, 0.9, 0.999, 1.25] {
        for s: Float in [0, 0.6, 1] {
            for l: Float in [0.2, 0.5, 0.85] {
                let c = hslToRGB(h, s, l)
                hsl.append([d(h), d(s), d(l), d(c.x), d(c.y), d(c.z)])
            }
        }
    }
    var damped = Damped(3)
    let dampedValues = (0..<60).map { i -> [Double] in
        damped.follow(i < 30 ? 100 : -20, smoothing: 0.16, dt: 1.0 / 120)
        return [d(damped.value), d(damped.velocity)]
    }
    var spring = Spring(stiffness: 160, damping: 9, value: 1, target: 0)
    spring.kick(9)
    let springValues = (0..<60).map { _ -> [Double] in spring.update(1.0 / 120); return [d(spring.value), d(spring.velocity)] }
    out["math"] = ["hsl": hsl, "damped": dampedValues, "spring": springValues,
                   "fract": [d(fract(-0.25)), d(fract(3.75)), d(fract(-3))],
                   "smoothstep": [d(smoothstep(2, 4, 2.5)), d(smoothstep(2, 4, 1)), d(smoothstep(2, 4, 5))],
                   "approach": [d(approach(0, 10, 3)), d(approach(9, 10, 3)), d(approach(0, -10, 3)), d(approach(-9, -10, 3))]]
}

// MARK: GameLoop
do {
    let loop = GameLoop()
    let times: [Double] = [100, 100 + 1.0 / 60, 100 + 2.0 / 60, 100 + 2.0 / 60 + 0.004, 100.1, 100.1, 100.09, 101,
                           101 + 1.0 / 120, 101 + 1.0 / 120 + 1e-12, 101.02, -1, 101.5, 101.5 + 1.0 / 30, 101.6, 102.7,
                           102.755, 102.755 + 0.0542, 102.755 + 0.0542 + 0.05]
    var frames: [[String: Any]] = []
    for t in times {
        if t < 0 { loop.reset(); frames.append(["reset": true]); continue }
        let steps = loop.beginFrame(at: t)
        let alpha0 = d(loop.alpha)
        var alphas: [Double] = []
        for _ in 0..<steps { loop.endStep(); alphas.append(d(loop.alpha)) }
        frames.append(["time": t, "steps": steps, "alphaBegin": alpha0, "alphas": alphas, "now": loop.now,
                       "frameTime": loop.frameTime, "frameStart": loop.frameStart, "stepCount": Double(loop.stepCount),
                       "stepsRequested": loop.stepsRequested, "stepsThisFrame": loop.stepsThisFrame])
    }
    out["gameLoop"] = frames
}

// MARK: Animator
do {
    let walk = Clip(name: "walk", frames: [10, 11, 12, 13], fps: 8, loop: true)
    let once = Clip(name: "attack", frames: [20, 21, 22], fps: 10, loop: false)
    let empty = Clip(name: "none", frames: [], fps: 5, loop: false)
    var a = Animator(clip: walk)
    var log: [[Double]] = []
    func rec(_ op: Double) {
        log.append([op, d(a.time), Double(a.step), Double(a.index), Double(a.frame), a.isFinished ? 1 : 0, a.frameChanged ? 1 : 0])
    }
    let dts: [Float] = [0.05, 0.07, 0.01, 0.13, 0.5, 0.02, 0.3]
    for (i, dt) in dts.enumerated() { a.rate = i == 4 ? 1.5 : 1; a.update(dt); rec(1) }
    a.play(walk); rec(2)
    a.play(Clip(name: "walk", frames: [10, 11, 12, 13], fps: 8, loop: true)); rec(2)
    a.play(once); rec(3)
    for dt: Float in [0.04, 0.07, 0.1, 0.09, 0.2] { a.update(dt); rec(1) }
    a.play(once, restart: true); rec(4)
    a.play(empty); rec(5)
    a.update(1); rec(1)
    out["animator"] = log

    // Long runs at the game's step: 7 200 steps (60 s) per clip, rates held for 2 s each, one-shots
    // restarted every 900 steps. `changes` holds, for every step where `frameChanged` is true, the
    // steps since the previous one and the frame shown (minus 100), flattened; `finished` the steps
    // where `isFinished` flipped; `checkpoints` [step, frame, index, isFinished, time] every 600 steps.
    let combos: [(fps: Float, frames: Int, loop: Bool, rates: [Float])] = [
        (8, 4, true, [1]), (12, 4, true, [1]), (10, 6, true, [1]), (24, 8, true, [1]), (7, 5, true, [1.1]),
        (8, 4, true, [1.5]), (12, 4, true, [0.6, 1.6, 1.3, 0.75]), (9, 4, true, [0.6, 1, 1.45]),
        (15, 3, false, [1]), (12, 1, false, [1]), (30, 30, false, [0.9]), (10, 5, false, [1.3, 0.7]),
    ]
    var runs: [[String: Any]] = []
    for combo in combos {
        let clip = Clip(name: "c", frames: (0..<combo.frames).map { $0 + 100 }, fps: combo.fps, loop: combo.loop)
        var b = Animator(clip: clip)
        var changes: [Int] = []
        var finished: [Int] = []
        var checkpoints: [[Double]] = []
        var last = -1
        var wasFinished = b.isFinished
        for i in 0..<7200 {
            b.rate = combo.rates[(i / 240) % combo.rates.count]
            if !combo.loop && i % 900 == 899 { b.play(clip, restart: true) }
            b.update(GameLoop.dt)
            if b.frameChanged { changes.append(i - last); changes.append(b.frame - 100); last = i }
            if b.isFinished != wasFinished { finished.append(i) }
            wasFinished = b.isFinished
            if i % 600 == 599 { checkpoints.append([Double(i), Double(b.frame), Double(b.index), b.isFinished ? 1 : 0, d(b.time)]) }
        }
        runs.append(["fps": d(combo.fps), "frames": combo.frames, "loop": combo.loop, "rates": combo.rates.map(d),
                     "changes": changes, "finished": finished, "checkpoints": checkpoints])
    }
    out["animatorRuns"] = runs
}

// MARK: Particles
let magic: [Color] = [.rgb(255, 120, 220), .rgb(160, 110, 255), .rgb(120, 220, 255)]
let shine: [Color] = [.rgb(255, 250, 230), .rgba(255, 255, 255, 0.8)]
let dust: [Color] = [.rgba(210, 190, 160, 0.7), .rgba(180, 160, 140, 0.6)]
let override: [Color] = [.rgb(0, 255, 0)]
do {
    let pool = ParticlePool(capacity: 300)
    let r = QuadRenderer()
    let sparkles = Spray(count: 20, shape: .sparkle, spread: 0.2, even: true, speed: 175...500, life: 0.4...0.8,
                         size: 46...78, end: 14...14, drag: 3.5, gravity: 120, spin: 6, colors: magic, shine: shine, shineChance: 0.33)
    let puff = Spray(count: 7, shape: .disc, direction: -0.5, spread: 0.4, mirror: true, speed: 70...180,
                     jitter: Vec2(40, 5), life: 0.35...0.6, size: 24...40, end: 60...95, drag: 4, colors: dust)
    let swing = Spray(count: 12, shape: .glow, param: 1, direction: -0.15, spread: 0.75, speed: 500...1100,
                      jitter: Vec2(0, 30), life: 0.2...0.34, size: 24...24, end: 8...8, drag: 5, stretch: 0.035,
                      colors: magic, shine: shine, shineChance: 0.33, blend: .additive)
    let hearts = Spray(count: 7, shape: .heart, direction: -.pi / 2, spread: 0.6, speed: 300...560, rise: -50,
                       jitter: Vec2(50, 30), life: 1.1...1.6, size: 30...44, end: 54...70, drag: 1.8, gravity: -40,
                       spin: 0.6, tilt: 0.35, fadeIn: 0.1, fadeOut: 0.35, colors: [])
    var counts: [Int] = []
    pool.spray(x: 10, y: -20, sparkles); counts.append(pool.count)
    pool.spray(x: 0, y: 0, puff, scale: 2.5, facing: -1); counts.append(pool.count)
    pool.spray(x: 5, y: 5, swing, scale: 0.5, colors: override); counts.append(pool.count)
    pool.spray(x: -30, y: 40, hearts, scale: 1.2, facing: -1); counts.append(pool.count)
    // count × scale on a rounding edge: 15 × 2.1 is 31.5 in doubles but 31.499998 in Float (31),
    // 25 × 0.58 is 14.499999999999998 in doubles but 14.5 in Float (15).
    var fifteen = Spray(); fifteen.count = 15
    pool.spray(x: 0, y: 0, fifteen, scale: 2.1); counts.append(pool.count)
    var twentyFive = Spray(); twentyFive.count = 25
    pool.spray(x: 0, y: 0, twentyFive, scale: 0.58); counts.append(pool.count)
    pool.spray(x: 0, y: 0, fifteen, scale: 0); counts.append(pool.count)
    pool.ring(x: 1, y: 2, size0: 10, size1: 80, life: 0.6, color: .rgb(255, 200, 0), thickness: 0.12)
    pool.glow(x: 3, y: 4, size0: 50, size1: 10, life: 0.3, color: .rgba(255, 255, 255, 0.5))
    var p = ParticlePool.Particle(x: 7, y: 8)
    p.vx = 30; p.vy = -60; p.life = 2; p.gravity = 50; p.drag = 0.5; p.spin = 2; p.stretch = 0.02; p.shape = .star; p.param = 0.4
    p.color = .rgba(10, 20, 30, 0.9); p.blend = .additive; p.fadeIn = 0; p.fadeOut = 0
    pool.emit(p); counts.append(pool.count)
    // Lives on step boundaries, where 32-bit and 64-bit ages die on different steps: a 0.25 s
    // spray, and single particles living 0.1, 0.2 (24 steps in Float, 25 in doubles), 0.25 … 2 s.
    let boundary = Spray(count: 12, shape: .disc, speed: 20...40, life: 0.25...0.25, size: 10...10, end: 10...10)
    pool.spray(x: 50, y: 50, boundary); counts.append(pool.count)
    for (k, life) in ([0.1, 0.2, 0.25, 0.3, 0.5, 1, 1.5, 2] as [Float]).enumerated() {
        var q = ParticlePool.Particle(x: Float(k) * 10, y: -40)
        q.life = life; q.vx = 5; q.shape = .box
        pool.emit(q)
    }
    counts.append(pool.count)
    var stepCounts: [Int] = []
    var snapshots: [[String: Any]] = []
    func snapshot(_ step: Int) {
        r.calls.removeAll()
        pool.draw(r)
        let calls = r.calls.map { c -> [Double] in
            [Double(c.shape.rawValue), d(c.x), d(c.y), d(c.w), d(c.h), d(c.color.rgba.x), d(c.color.rgba.y), d(c.color.rgba.z),
             d(c.color.rgba.w), Double(c.blend.rawValue), d(c.param), d(c.rotation)]
        }
        snapshots.append(["step": step, "count": pool.count, "calls": calls])
    }
    snapshot(0)
    for s in 1...250 {
        pool.update(1.0 / 120)
        stepCounts.append(pool.count)
        if s == 1 || s == 5 || s % 10 == 0 { snapshot(s) }
    }
    // Each particle's life is the Float `rng.range` draws (the pool's arrays are private, so the
    // same random sequence is replayed: per particle spread, speed, jitter x and y, life, size,
    // end, spin, tilt, colour index).
    let livesPool = ParticlePool(capacity: 64, seed: 99)
    livesPool.spray(x: 0, y: 0, Spray(count: 40, life: 0.35...0.6))
    var replay = Rng(seed: 99)
    var lives: [Double] = []
    for _ in 0..<40 {
        for _ in 0..<4 { _ = replay.next() }
        lives.append(d(replay.range(0.35, 0.6)))
        for _ in 0..<4 { _ = replay.next() }
        _ = replay.int(1)
    }
    precondition(replay.state == livesPool.rng.state, "the replay drew a different number of values")
    out["particles"] = ["counts": counts, "stepCounts": stepCounts, "snapshots": snapshots, "rngState": Double(pool.rng.state), "lives": lives]
}

// MARK: Swarm
do {
    let swarm = Swarm(capacity: 64)
    swarm.setFormation(StrokeFont.shared.points(for: "B", spacing: 0.07).map(\.position))
    swarm.anchor = Vec2(100, 200)
    swarm.scale = 80
    swarm.flex = 0.6
    swarm.jitter = 3
    swarm.trail = 0.3
    swarm.form = 0.4
    var rng = Rng(seed: 7)
    swarm.scatter(x: 0, y: 0, radius: 60, speed: 40, rng: &rng)
    var t: Float = 0
    var frames: [[String: Any]] = []
    func record(_ step: Int) {
        let ps = (0..<swarm.count).map { v2(swarm.position($0, alpha: 0.25)) }
        let vs = (0..<swarm.count).map { v2(swarm.velocity[$0]) }
        frames.append(["step": step, "count": swarm.count, "positions": ps, "velocities": vs, "form": d(swarm.form),
                       "cloudRadius": d(swarm.cloudRadius), "turbulence": d(swarm.turbulence)])
    }
    record(0)
    for step in 1...360 {
        let dt: Float = 1.0 / 120
        t += dt
        swarm.anchor = Vec2(100 + 300 * sin(t * 1.3), 200 + 50 * cos(t * 0.7))
        if step > 120 { swarm.form = min(1, swarm.form + 0.5 * dt) }
        if step == 200 { swarm.tilt = 0.3 }
        swarm.turbulence = step >= 250 && step < 300 ? 150 : 0
        if step >= 300 { swarm.dissolve(dt: dt, height: 80) }
        swarm.update(dt: dt, t: t)
        if [1, 2, 60, 120, 200, 250, 299, 360].contains(step) { record(step) }
    }
    swarm.setFormation([Vec2(0, 0), Vec2(1, 1)])
    record(1000)
    swarm.anchor = Vec2(-50, 25)
    swarm.setFormation((0..<70).map { Vec2(Float($0) * 0.1, -Float($0) * 0.05) })
    record(1001)
    swarm.snap()
    record(1002)
    swarm.update(dt: 1.0 / 120, t: t + 1.0 / 120)
    record(1003)
    let seeds = (0..<64).map { d(swarm.seed[$0]) }
    out["swarm"] = ["frames": frames, "seeds": seeds]
}

// MARK: Terrain and reach
do {
    let a = Plat(0, 200, -300, 4, -6), b = SidePlat(150, 400, -200, -3), c = Plat(380, 600, -300, 0, 2), e = SidePlat(-100, 50, -50, 0)
    let terrain = Terrain(gaps: [Span(left: 100, right: 300), Span(left: 800, right: 950)], platforms: [a, b, c, e])
    func sup(_ s: Support?) -> Any { s.map { [d($0.y), $0.platform.map(Double.init) ?? -1] as Any } ?? NSNull() }
    let xs: [Float] = [-120, -100, -50, 0, 50, 99.9, 100, 150, 175, 200, 300, 390, 500, 600, 820, 950, 1000]
    var landings: [[Any]] = []
    for x in xs {
        for py: Float in [-400, -306, -305, -300, -294, -210, -150, -60, -5, 0, 39, 40, 41] {
            for ny: Float in [-310, -300, -299, -250, -200, -50, 0, 3, 45] {
                landings.append([d(x), d(py), d(ny), sup(terrain.landing(x: x, previousY: py, newY: ny)),
                                 sup(terrain.landing(x: x, previousY: py, newY: ny, platforms: false))])
            }
        }
    }
    var supports: [[Any]] = []
    var rides: [[Any]] = []
    var shadows: [[Any]] = []
    for x in xs {
        for y: Float in [-306.2, -306, -300.4, -300, -299.6, -296, -200.49, -200, -199.5, -50, -0.6, -0.4, 0, 0.4, 0.6, 10] {
            for vy: Float in [0, -1, 5] {
                supports.append([d(x), d(y), d(vy), sup(terrain.supportAt(x: x, y: y, vy: vy)),
                                 sup(terrain.supportAt(x: x, y: y, vy: vy, platforms: false))])
            }
            rides.append([d(x), d(y), v2(terrain.ride(x: x, y: y)), v2(terrain.ride(x: x, y: y, platforms: false)), d(terrain.carry(x: x, y: y))])
            shadows.append([d(x), d(y), opt(terrain.shadowFloor(x: x, y: y).map(d))])
        }
    }
    let gaps = xs.map { [d($0), opt(terrain.gapAt($0).map(Double.init)), terrain.isSolid($0) ? 1.0 : 0.0] as [Any] }
    // ride at the edges of a platform that moved: x within [left − moved, right − moved].
    var rideEdges: [[Any]] = []
    for x: Float in [-5, -4, -3.9, 0, 2, 150, 152, 153, 153.1, 196, 196.1, 197, 199.9, 200, 201, 397, 398, 400, 401, 403, 403.1, 600] {
        for y: Float in [-294.6, -294.4, -294, -300, -200.4, -200, -302, -298] {
            rideEdges.append([d(x), d(y), v2(terrain.ride(x: x, y: y))])
        }
    }
    // Ties: the ground and a platform at the same height, two overlapping platforms at the same height.
    let tieGround = SidePlat(0, 200, 0, 0), tieA = SidePlat(100, 300, -150, 0), tieB = SidePlat(150, 350, -150, 0)
    let ties = Terrain(gaps: [Span(left: 250, right: 260)], platforms: [tieGround, tieA, tieB])
    var tieLandings: [[Any]] = []
    for x: Float in [50, 120, 175, 200, 255, 320] {
        for py: Float in [-200, -160, -150, -5, 0] {
            for ny: Float in [-150, -100, 0, 10] {
                tieLandings.append([d(x), d(py), d(ny), sup(ties.landing(x: x, previousY: py, newY: ny)),
                                    sup(ties.supportAt(x: x, y: ny, vy: 0))])
            }
        }
    }
    let removed = [terrain.remove(b), terrain.remove(b), terrain.contains(b), terrain.contains(c)]
    let afterRemove = sup(terrain.landing(x: 450, previousY: -400, newY: 0))
    let targets = [Target(x: 300, centreY: 0, halfWidth: 20, isActive: true), Target(x: 150, centreY: -150, halfWidth: 40, isActive: true),
                   Target(x: -40, centreY: 0, halfWidth: 20, isActive: true), Target(x: 100, centreY: 0, halfWidth: 20, isActive: false),
                   Target(x: -200, centreY: 30, halfWidth: 60, isActive: true), Target(x: 150, centreY: 0, halfWidth: 40, isActive: true),
                   Target(x: 260, centreY: 230, halfWidth: 80, isActive: true)]
    var reach: [[Any]] = []
    for x: Float in [-300, -100, 0, 60, 200] {
        for y: Float in [-100, 0, 160, 400] {
            for facing: Float in [1, -1] {
                reach.append([d(x), d(y), d(facing),
                              opt(Reach.nearestInFront(targets, x: x, y: y, facing: facing)),
                              opt(Reach.nearestInFront(targets, x: x, y: y, facing: facing, reach: 100, behind: 10, height: 120, heightPerWidth: 0.4))])
            }
        }
    }
    let box = AABB(centerX: 10, centerY: -20, halfWidth: 5, halfHeight: 8)
    let grown = box.expanded(by: 2)
    out["terrain"] = ["landings": landings, "supports": supports, "rides": rides, "shadows": shadows, "gaps": gaps,
                      "removed": removed, "afterRemove": afterRemove, "reach": reach,
                      "rideEdges": rideEdges, "tieLandings": tieLandings,
                      "aabb": [d(box.minX), d(box.minY), d(box.maxX), d(box.maxY), d(box.width), d(box.height), d(box.center.x), d(box.center.y),
                               d(grown.minX), d(grown.minY), d(grown.maxX), d(grown.maxY),
                               box.intersects(AABB(minX: 15, minY: -12, maxX: 30, maxY: 0)) ? 1 : 0,
                               box.intersects(AABB(minX: 15.1, minY: -12, maxX: 30, maxY: 0)) ? 1 : 0,
                               box.contains(15, -28) ? 1 : 0, box.contains(15, -28.1) ? 1 : 0]]
}

// MARK: Stroke font
do {
    let font = StrokeFont.shared
    var glyphs: [String: Any] = [:]
    for c in font.characters {
        let g = font.glyph(c)!
        var pts: [String: Any] = [:]
        for s: Float in [0.07, 0.12] {
            pts[String(format: "%.2f", s)] = font.points(for: c, spacing: s).map { [d($0.position.x), d($0.position.y), d($0.tangent.x), d($0.tangent.y)] }
        }
        glyphs[String(c)] = ["width": d(g.width), "middle": d(g.middle), "bottom": d(g.bottom), "centreOffsetX": g.centreOffsetX,
                             "strokes": g.strokes.map { $0.map(v2) }, "points": pts]
    }
    let words = ["Big", "Hello world?", "a b", "", "  ", "zz9"]
    let layouts = words.map { w -> [String: Any] in
        ["word": w, "width": d(font.width(of: w)), "placed": font.layout(w).map { [String($0.glyph.character), d($0.x), d($0.width)] as [Any] }]
    }
    out["strokeFont"] = ["characters": font.characters.map(String.init), "glyphs": glyphs, "layouts": layouts,
                         "unknown": font.points(for: " ", spacing: 0.07).count]
}

// MARK: Sprite sheet
do {
    let url = URL(fileURLWithPath: CommandLine.arguments[1])
    let sheet = try SpriteSheet(json: Data(contentsOf: url), texture: Texture(width: 1408, height: 1540))
    let socketNames = ["back", "wand", "nope"]
    let frames = sheet.frames.enumerated().map { (i, f) -> [String: Any] in
        var sockets: [String: Any] = [:]
        for n in socketNames { sockets[n] = opt(sheet.socket(n, in: i).map(v2)) }
        return ["name": f.name, "x": d(f.x), "y": d(f.y), "w": d(f.w), "h": d(f.h),
                "uv": [d(f.uv.x), d(f.uv.y), d(f.uv.z), d(f.uv.w)], "head": v2(f.head), "sockets": sockets]
    }
    var clips: [String: Any] = [:]
    for (n, c) in sheet.clips { clips[n] = ["name": c.name, "frames": c.frames, "fps": d(c.fps), "loop": c.loop] }
    out["spriteSheet"] = ["cell": v2(sheet.cellSize), "pivot": v2(sheet.pivot), "pivotFraction": v2(sheet.pivotFraction),
                          "frames": frames, "clips": clips,
                          "outOfRange": [opt(sheet.socket("back", in: -1).map(v2)), opt(sheet.socket("back", in: 99).map(v2))]]
}

let data = try JSONSerialization.data(withJSONObject: out, options: [.sortedKeys])
FileManager.default.createFile(atPath: CommandLine.arguments[2], contents: data)
print("wrote \(data.count) bytes")

}
MainActor.assumeIsolated { try! run() }
