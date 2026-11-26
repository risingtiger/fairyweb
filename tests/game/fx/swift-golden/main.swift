// Fixed scenarios for the FX package, run on the real Swift (Effects, Party, Ceremony, StarOrbs,
// WandStream, BetweenWorlds, OrbDoor) with a recording renderer, at the game's step
// (`GameLoop.dt`, 1/120 s). A `[9]` call marks where `Effects.draw` begins in a frame; each frame
// also records how many particles the pools held, so the test can tell particle quads apart.
import Foundation

let dt: Float = GameLoop.dt
var out: [String: Any] = [:]
func d(_ x: Float) -> Double { Double(x) }

@MainActor
func take(_ r: QuadRenderer) -> [[Double]] {
    let c = r.calls.map { $0.map(d) }
    r.calls = []
    return c
}

// MARK: Fakes (as in SpectacleTests)

@MainActor final class FakePlayer: CeremonyPlayer {
    var x: Float = 1000, y: Float = 0, vy: Float = 0
    var facing: Float = 1
    var grounded = true
    var levitating = false
    var targetY: Float = 0
    var log: [Double] = []
    private var damped = Damped(0)
    func backSocket() -> Vec2 { Vec2(x - 25 * facing, y - 173) }
    func levitate(toY: Float, x: Float?) {
        if !levitating { levitating = true; damped.reset(y); grounded = false }
        targetY = toY
        log.append(d(toY))
        log.append(x.map(d) ?? -9999)
    }
    func release() { levitating = false; log.append(7777) }
    func step(_ dt: Float) {
        if levitating {
            y = damped.follow(targetY, smoothing: 0.45, dt: dt)
        } else if !grounded {
            vy += 3600 * dt
            y += vy * dt
            if y >= 0 { y = 0; vy = 0; grounded = true }
        }
    }
}
@MainActor final class FakeCharm: CeremonyCharm {
    var x: Float = 1000
    var currentY: Float = -520
    var excitement: Float = 0
    var summoned = false
    var touchAfter: Float? = 1.2
    private var summonedFor: Float = 0
    func summon(to player: CeremonyPlayer) { summoned = true }
    var touchingPlayer: Bool { summoned && touchAfter.map { summonedFor >= $0 } == true }
    func step(_ dt: Float) {
        if summoned { summonedFor += dt; currentY += (-200 - currentY) * min(1, 2 * dt); x += 30 * dt }
    }
}
@MainActor final class FakeWings: CeremonyWings {
    var flash: Float = 0
    var log: [Double] = []
    func celebrate(_ on: Bool) { log.append(on ? 1 : 0) }
}
@MainActor final class FakeOrbs: CeremonyOrbs {
    var log: [Double] = []
    var escorts = 0
    func escort(x: Float, y: Float, radius: Float, spin: Float) {
        escorts += 1
        if escorts % 97 == 1 { log.append(contentsOf: [1, d(x), d(y), d(radius), d(spin)]) }
    }
    func clearEscort() { log.append(2) }
    func fling(x: Float, y: Float, speed: Float) { log.append(contentsOf: [3, d(x), d(y), d(speed)]) }
}
@MainActor final class FakeReactor: Reactor {
    var log: [String] = []
    func react(_ kind: ReactionKind, _ seconds: Float, then next: ReactionKind?, for nextSeconds: Float) {
        log.append("\(kind) \(seconds) \(next.map { "\($0)" } ?? "nil") \(nextSeconds)")
    }
}
@MainActor final class FakeSound: SoundPlayer {
    var log: [String] = []
    func play(_ name: String, volume: Float, rate: Float) { log.append("\(name) \(volume) \(rate)") }
}

@MainActor func runAll() {
    let r = QuadRenderer()

    // MARK: Effects
    do {
        let e = Effects()
        let view = CameraView(x: 0, y: -335, width: 1440, height: 1080)
        e.jumped(x: 10, y: 0)
        e.landed(x: 20, y: 0, impact: 900)
        for k in 0..<4 { e.stepped(x: Float(k) * 30, y: 0, facing: k % 2 == 0 ? 1 : -1, running: k < 2) }
        e.attacked(x: 100, y: -200, facing: 1)
        e.attacked(x: -100, y: -200, facing: -1)
        e.cast(x: 0, y: -250, facing: 1)
        e.cast(x: 0, y: -260, facing: -1)
        e.capture(x: 50, y: -220, facing: -1)
        e.hurt(x: 0, y: -150)
        e.tookOff(x: 300, y: 0)
        e.toss(x: -300, y: -260)
        e.stomp(x: 400, y: 0)
        e.zap(x: 450, y: -100, toward: -1)
        e.collect(x: 0, y: -300)
        e.starGift(x: 100, y: -500)
        e.poof(x: 200, y: -100)
        e.firework(x: 0, y: -700)
        e.firework(x: 300, y: -600, size: 0.7)
        e.flapped(backX: 0, backY: -170, facing: -1)
        e.trail(x: 10, y: -400)
        e.earnBurst(x: 0, y: -400, color: .rgba(196, 120, 255, 0.5))
        e.wingsTired(x: 0, y: -100, facing: 1)
        var steps: [[Double]] = []
        var frames: [[String: Any]] = []
        for step in 1...400 {
            e.headAt(x: Float(step), y: -10)
            e.update(dt: dt)
            e.updateMotes(dt: dt, view: view)
            steps.append([Double(e.particles.count), e.isDizzy ? 1 : 0, Double(e.spellOrbCount), d(e.time)])
            if [1, 16, 64, 128, 200, 320].contains(step) {
                r.calls.append([9])
                e.draw(r)
                frames.append(["step": step, "calls": take(r), "particles": e.particles.count, "motes": 46])
            }
        }
        Effects.drawShadow(r, x: 10, y: 0, width: 200, alpha: 0.3)
        Effects.drawShadow(r, x: 10, y: 0, width: 200, height: 50, alpha: 0.3)
        Effects.drawShadow(r, x: 10, y: 0, width: 200, alpha: 0.0005)
        frames.append(["step": -1, "calls": take(r)])
        out["effects"] = ["steps": steps, "frames": frames]
    }

    // MARK: Party
    do {
        let e = Effects()
        let p = Party(effects: e)
        let view = CameraView(x: 0, y: -335, width: 1440, height: 1080)
        p.start()
        var steps: [[Double]] = []
        var frames: [[String: Any]] = []
        for step in 1...800 {
            if step == 300 { p.start() }   // again while the first is still fading out
            p.update(dt: dt, view: view)
            e.update(dt: dt)
            steps.append([d(p.time), p.running ? 1 : 0, d(p.strength), Double(p.fireworksFired), Double(e.particles.count),
                          p.isVisible ? 1 : 0])
            if [7, 100, 150, 236, 301, 600].contains(step) {
                let alpha: Float = step % 2 == 0 ? 1 : 0.5
                p.drawBehind(r, view: view, alpha: alpha)
                r.calls.append([9])
                e.draw(r)
                p.drawFront(r, view: view, alpha: alpha)
                frames.append(["step": step, "alpha": d(alpha), "calls": take(r), "particles": e.particles.count, "motes": 0])
            }
        }
        out["party"] = ["steps": steps, "frames": frames]
    }

    // MARK: Ceremony
    do {
        let e = Effects(), player = FakePlayer(), charm = FakeCharm(), wings = FakeWings(), orbs = FakeOrbs()
        let reactor = FakeReactor(), sound = FakeSound()
        let c = Ceremony(effects: e, player: player, wings: wings, orbs: orbs, reactor: reactor, sound: sound)
        var events: [String] = []
        c.start(charm, collected: { events.append("collected") }, done: { events.append("done") })
        let view = CameraView(x: 1000, y: -400, width: 1440, height: 1080)
        var steps: [[Double]] = []
        var frames: [[String: Any]] = []
        let phases: [Ceremony.Phase: Double] = [.idle: 0, .awaken: 1, .descend: 2, .lift: 3, .settle: 4, .landing: 5]
        for step in 1...1800 {
            player.step(dt)
            charm.step(dt)
            c.update(dt: dt, camX: player.x, camY: -335, viewW: 1440, viewH: 1080)
            e.update(dt: dt)
            steps.append([phases[c.phase]!, d(c.phaseTime), d(c.time), d(c.light), d(c.rain), d(c.boost), d(c.flash),
                          d(c.focus.x), d(c.focus.y), Double(c.comets.count), Double(c.fireworksFired),
                          Double(e.particles.count), Double(c.big.count), d(player.y), d(charm.excitement),
                          c.cameraY.map(d) ?? -9999, c.busy ? 1 : 0, c.isVisible ? 1 : 0, c.featured == nil ? 0 : 1,
                          d(wings.flash)])
            if [1, 12, 290, 450, 470, 650, 1100, 1500].contains(step) {
                let alpha: Float = step % 2 == 0 ? 1 : 0.5
                c.drawBehind(r, view: view, alpha: alpha)
                r.calls.append([9])
                e.draw(r)
                c.drawFront(r, view: view, alpha: alpha)
                frames.append(["step": step, "alpha": d(alpha), "calls": take(r), "particles": e.particles.count,
                               "big": c.big.count, "motes": 0])
            }
        }
        out["ceremony"] = ["steps": steps, "frames": frames, "events": events, "player": player.log, "wings": wings.log,
                           "orbs": orbs.log, "reactor": reactor.log, "sound": sound.log]
    }

    // MARK: Ceremony on a perch (Level 2): a floor high up, a fixed x, no orbs, Twinkle or sound,
    // and wings that never touch her (collected anyway after 6 s); started again at step 400 while it
    // runs (ten more comets, and the whirlwind capped at 32).
    do {
        let e = Effects(), player = FakePlayer(), charm = FakeCharm(), wings = FakeWings()
        player.y = -800
        charm.touchAfter = nil
        let c = Ceremony(effects: e, player: player, wings: wings)
        c.floorY = -800
        c.floorX = 1100
        var events: [String] = []
        c.start(charm, done: { events.append("done") })
        let view = CameraView(x: 1000, y: -1200, width: 1440, height: 1080)
        var steps: [[Double]] = []
        var frames: [[String: Any]] = []
        for step in 1...2400 {
            player.step(dt)
            charm.step(dt)
            c.update(dt: dt, camX: player.x, camY: -1100, viewW: 1440, viewH: 1080)
            e.update(dt: dt)
            if step % 8 == 0 {
                steps.append([Double(step), d(c.phaseTime), d(c.light), d(c.boost), d(c.focus.x), d(c.focus.y),
                              Double(c.comets.count), Double(e.particles.count), Double(c.big.count), d(player.y)])
            }
            if step == 400 {   // the ceremony started again while it runs: ten more comets
                c.start(charm, done: { events.append("done again") })
            }
            if step == 1100 || step == 1700 {
                c.drawBehind(r, view: view)
                r.calls.append([9])
                e.draw(r)
                c.drawFront(r, view: view)
                frames.append(["step": step, "calls": take(r), "particles": e.particles.count, "big": c.big.count, "motes": 0])
            }
        }
        out["perchCeremony"] = ["steps": steps, "frames": frames, "events": events, "player": player.log, "wings": wings.log]
    }

    // MARK: StarOrbs
    do {
        let s = StarOrbs()
        var steps: [[Double]] = []
        var frames: [[String: Any]] = []
        func record(_ step: Int) {
            var row: [Double] = [Double(step), Double(s.count), s.waiting ? 1 : 0, Double(s.swirling)]
            for i in 0..<s.count { let p = s.position(i, alpha: 0.5); row.append(d(p.x)); row.append(d(p.y)) }
            steps.append(row)
        }
        var step = 0
        func run(_ n: Int) {
            for _ in 0..<n {
                step += 1
                s.update(dt: dt, centerX: 500 + 100 * sin(Float(step) * 0.01), centerY: -400)
                if step % 16 == 0 { record(step) }
                if step % 80 == 0 {
                    s.draw(r, alpha: 0.5, layer: .back)
                    let back = take(r)
                    s.draw(r, alpha: 0.5, layer: .front)
                    frames.append(["step": step, "back": back, "front": take(r)])
                }
            }
        }
        for k in 0..<5 {
            s.pop(x: Float(k) * 150, y: -600, homeX: Float(k) * 150, homeY: -520)
            run(60)
        }
        s.roundUp()
        run(256)
        for _ in 0..<128 { s.escort(center: Vec2(800, -300), radius: 200, spin: 2.6); run(1) }
        s.fling(x: 800, y: -300, speed: 900)
        run(64)
        s.clearEscort()
        run(128)
        s.clear()
        s.pop(x: 0, y: 0, homeX: 10, homeY: -50)
        run(64)
        out["starOrbs"] = ["steps": steps, "frames": frames]
    }

    // MARK: WandStream
    do {
        let w = WandStream()
        var steps: [[Double]] = []
        var frames: [[String: Any]] = []
        for step in 1...400 {
            let t = Float(step) * dt
            let lit = step < 150 || (step >= 220 && step < 330)
            w.update(dt: dt, tipX: -300 + 40 * sin(t), tipY: 200, target: lit ? Vec2(100 + 50 * sin(2 * t), -350) : nil)
            steps.append([d(w.reach), w.active ? 1 : 0, Double(w.particles.count)])
            if [1, 20, 38, 39, 100, 149, 150, 151, 230, 300, 360].contains(step) {
                w.draw(r, alpha: step % 2 == 0 ? 1 : 0.5)
                frames.append(["step": step, "calls": take(r), "particles": w.particles.count])
            }
        }
        out["wandStream"] = ["steps": steps, "frames": frames]
    }

    // MARK: BetweenWorlds
    do {
        let b = BetweenWorlds()
        let view = CameraView(x: 100, y: -300, width: 1440, height: 1080)
        var frames: [[String: Any]] = []
        var step = 0
        for target in [1, 64, 166, 512, 1242, 2560] {
            while step < target { b.update(dt: dt); step += 1 }
            b.draw(r, view: view, alpha: step % 2 == 0 ? 1 : 0.5)
            frames.append(["step": step, "calls": take(r)])
        }
        b.reset()
        b.update(dt: dt)
        b.draw(r, view: view, alpha: 0)
        frames.append(["step": 0, "calls": take(r)])
        out["betweenWorlds"] = ["frames": frames]
    }

    // MARK: OrbDoor
    do {
        let door = OrbDoor()
        door.art = ObjectArt()
        var frames: [[String: Any]] = []
        let looks: [(Float, Float, Float)] = [(0, 0, 0), (0, 1, 0), (0.005, 0.5, 0), (0.015, 0.011, 0), (0.3, 0.2, 0.1),
                                              (1, 0, 0.8), (1, 0.009, 1), (0.991, 0.3, 0.4)]
        for (k, look) in looks.enumerated() {
            for _ in 0..<(37 * (k + 1)) { door.update(dt: dt) }
            door.open = look.0
            door.hint = look.1
            door.glare = look.2
            door.drawAura(r, x: 600, y: -900, alpha: 0.5)
            let aura = take(r)
            door.draw(r, x: 600, y: -900, alpha: 0.5)
            frames.append(["open": d(look.0), "hint": d(look.1), "glare": d(look.2), "aura": aura, "door": take(r)])
        }
        out["orbDoor"] = ["frames": frames]
    }

    // MARK: The spray recipes, field by field
    func colours(_ cs: [Color]) -> [[Double]] { cs.map { [d($0.r), d($0.g), d($0.b), d($0.a)] } }
    out["recipes"] = Effects.Recipe.all.map { (name, s) -> [String: Any] in
        ["name": name, "count": s.count, "shape": Int(s.shape.rawValue), "param": d(s.param), "direction": d(s.direction),
         "spread": d(s.spread), "even": s.even, "mirror": s.mirror, "speed": [d(s.speed.lowerBound), d(s.speed.upperBound)],
         "rise": d(s.rise), "jitter": [d(s.jitter.x), d(s.jitter.y)], "life": [d(s.life.lowerBound), d(s.life.upperBound)],
         "size": [d(s.size.lowerBound), d(s.size.upperBound)], "end": [d(s.end.lowerBound), d(s.end.upperBound)],
         "drag": d(s.drag), "gravity": d(s.gravity), "spin": d(s.spin), "tilt": d(s.tilt), "stretch": d(s.stretch),
         "fadeIn": d(s.fadeIn), "fadeOut": d(s.fadeOut), "colors": colours(s.colors), "shine": colours(s.shine),
         "shineChance": d(s.shineChance), "blend": Int(s.blend.rawValue), "specCount": Effects.Recipe.specCounts[name] ?? -1]
    }

    let data = try! JSONSerialization.data(withJSONObject: out)
    try! data.write(to: URL(fileURLWithPath: CommandLine.arguments[1]))
}
MainActor.assumeIsolated { runAll() }
