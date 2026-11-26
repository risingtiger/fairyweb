import Foundation
import simd

// Golden runs of the real Swift actors (Player, Npc, Sidekick, Wings, WingCharm) over the scripted
// scenarios in scenarios.json, for golden.test.ts. Usage: golden <scenarios.json> <assets-src> <out.json>
//
// Each step, in this order (golden.test.ts does the same):
//   1. the scenario's ops for this step;  2. the gliding island moves;  3. her flight is set;
//   4. now += dt, player.step;  5. the walls;  6. wings.update;  7. star.update;  8. charm.update;
//   9. the elf's behaviour, elf.update;  10. drawing at alpha 0.5 (every `quadEvery` steps
//   recorded): shadow, wings, body, (wings from a root), star, elf shadow, elf, charm.

let args = CommandLine.arguments
let scenariosURL = URL(fileURLWithPath: args[1])
let assets = URL(fileURLWithPath: args[2])
let outURL = URL(fileURLWithPath: args[3])

/// The continuous state and the quads are recorded this many steps apart (keeps golden.json small;
/// the discrete state, the events and the flaps and trail sparkles are recorded every step).
let fullEvery = 8
let quadEvery = 40

func d(_ f: Float) -> Double { Double(f) }
func b(_ x: Bool) -> Double { x ? 1 : 0 }
func num(_ a: Any) -> Float { Float((a as! NSNumber).doubleValue) }
func optNum(_ a: Any) -> Float? { a is NSNull ? nil : num(a) }

/// Every sheet decodes over a 2048 × 2048 stand-in texture (golden.test.ts uses the same size).
@MainActor func sheet(_ stem: String) -> SpriteSheet {
    let data = try! Data(contentsOf: assets.appendingPathComponent("\(stem).json"))
    return try! SpriteSheet(json: data, texture: Texture(width: 2048, height: 2048))
}

@MainActor final class Ledge: Platform {
    var left: Float, right: Float, y: Float, moved: Float = 0, movedY: Float = 0
    init(_ l: Float, _ r: Float, _ y: Float) { left = l; right = r; self.y = y }
}

/// An island gliding over a gap: centre = base + amplitude × sin(frequency × t).
@MainActor final class Glider: Platform {
    let base: Float, amplitude: Float, frequency: Float, half: Float
    var left: Float, right: Float, y: Float, moved: Float = 0, movedY: Float = 0
    var t: Float = 0
    init(_ base: Float, _ amplitude: Float, _ frequency: Float, _ half: Float, _ y: Float) {
        self.base = base; self.amplitude = amplitude; self.frequency = frequency; self.half = half; self.y = y
        left = base - half; right = base + half
    }
    func update(dt: Float) {
        t += dt
        let c = base + amplitude * sin(frequency * t)
        moved = c - half - left
        left = c - half
        right = c + half
    }
}

@MainActor final class Log: PlayerEvents {
    var events: [[Any]] = []
    func playerJumped(_ player: Player) { events.append(["jumped"]) }
    func playerLanded(_ player: Player, impact: Float) { events.append(["landed", d(impact)]) }
    func playerStepped(_ player: Player, running: Bool) { events.append(["stepped", b(running)]) }
    func playerAttacked(_ player: Player, tip: Vec2) { events.append(["attacked", d(tip.x), d(tip.y)]) }
    func playerCaptured(_ player: Player, tip: Vec2) { events.append(["captured", d(tip.x), d(tip.y)]) }
    func playerCast(_ player: Player, tip: Vec2) { events.append(["cast", d(tip.x), d(tip.y)]) }
    func playerHurt(_ player: Player, head: Vec2) { events.append(["hurt", d(head.x), d(head.y)]) }
    func playerTookOff(_ player: Player) { events.append(["tookOff"]) }
    func playerTired(_ player: Player) { events.append(["tired"]) }
}

let actions: [String: Action] = ["left": .left, "right": .right, "down": .down, "jump": .jump, "run": .run, "attack": .attack,
                                 "capture": .capture, "cast": .cast, "hurt": .hurt]
let states: [String: PlayerState] = ["attack": .attack, "hurt": .hurt, "fly": .fly, "cast": .cast, "capture": .capture]
let faces: [String: StarFace] = ["cheer": .cheer, "happy": .happy, "ouch": .ouch, "curious": .curious, "spin": .spin]
let styles: [String: WingStyle] = ["purple": .purple, "rainbow": .rainbow]
let flights: [String: FlightAbility] = ["tallTree": .tallTree, "purple": WingStyle.purple.flight, "rainbow": WingStyle.rainbow.flight]
let modes: [Wings.FlapMode] = [.celebrating, .climbing, .diving, .airborne, .walking, .standing]
let leadStates: [Npc.LeadState] = [.run, .wait, .fetch, .beckon]

func showing(_ s: Npc.Showing?) -> [Double] {
    switch s {
    case .none: return [-1, -1]
    case .pose(let p): return [0, Double(p.rawValue)]
    case .move(let m): return [1, Double(m.rawValue)]
    }
}

@MainActor func run() throws {
    let file = try JSONSerialization.jsonObject(with: Data(contentsOf: scenariosURL)) as! [String: Any]
    let fairy = sheet("sprites/fairy/fairy")
    let elfIdle = sheet("sprites/elf/elf"), elfMoves = sheet("sprites/elf/elf-moves")
    let starSheet = sheet("sprites/star/star")
    let purple = sheet("sprites/wings-purple/wings-purple"), rainbow = sheet("sprites/wings/wings")
    let arts: [Wings.Art?] = [Wings.Art(sheet: purple, frame: purple.frame(named: "w01") ?? 0),
                              Wings.Art(sheet: rainbow, frame: rainbow.frame(named: "w03") ?? 0)]
    var results: [[String: Any]] = []
    let dt = GameLoop.dt

    for case let sc as [String: Any] in file["scenarios"] as! [Any] {
        let p0 = sc["player"] as! [Any]
        let gaps = (sc["gaps"] as? [[Any]] ?? []).map { Span(left: num($0[0]), right: num($0[1])) }
        var platforms: [Platform] = (sc["platforms"] as? [[Any]] ?? []).map { Ledge(num($0[0]), num($0[1]), num($0[2])) }
        var glider: Glider?
        if let g = sc["glider"] as? [Any] {
            glider = Glider(num(g[0]), num(g[1]), num(g[2]), num(g[3]), num(g[4]))
            platforms.append(glider!)
        }
        let terrain = Terrain(gaps: gaps, platforms: platforms)
        let player = Player(sheet: fairy)
        player.reset(x: num(p0[0]), y: num(p0[1]), facing: num(p0[2]))
        let log = Log()
        player.events = log
        let input = InputState<Action>()
        let wings = Wings(arts: arts)
        var flaps: [[Double]] = []
        wings.onFlap = { x, y, f in flaps.append([d(x), d(y), d(f)]) }
        for id in sc["wings"] as? [String] ?? [] { wings.earn(id) }
        let star = Sidekick(sheet: starSheet)
        star.reset(near: player)
        var trail: [[Double]] = []
        star.onTrail = { x, y in trail.append([d(x), d(y)]) }
        var elf: Npc?
        if let e = sc["elf"] as? [Any] { elf = Npc(x: num(e[0]), facing: num(e[1]), terrain: terrain, idle: elfIdle, moves: elfMoves) }
        var elfMode = sc["elfMode"] as? [Any] ?? ["none"]
        var charm: WingCharm?
        var collected = 0
        if let c = sc["charm"] as? [Any] {
            let style = styles[c[0] as! String]!
            charm = WingCharm(style: style, x: num(c[1]), y: num(c[2]), art: style == .purple ? arts[0] : arts[1],
                              locked: (c[3] as! NSNumber).boolValue)
            charm!.onCollected = { _ in collected += 1 }
        }
        let drawRoot = sc["drawRoot"] as? [Any]
        var flightSource = "wings"
        var herIdle: Float = 0, herIdleRising = false
        var carry: (s0: Int, x0: Float, y0: Float, vx: Float, vy: Float)?
        var clampLeft: Float?, clampRight: Float?
        let ops = sc["ops"] as! [[Any]]
        let r = QuadRenderer()
        var now: Double = 1000
        var steps: [[String: Any]] = []

        let lastStep = (sc["steps"] as! Int) - 1
        var lastD = ""
        for k in 0...lastStep {
            log.events = []
            flaps = []
            trail = []
            var elfReturn: Double = -1
            // 1. Ops.
            for op in ops where (op[0] as! Int) == k {
                let a = Array(op.dropFirst(2))
                switch op[1] as! String {
                case "hold": input.set(actions[a[0] as! String]!, held: (a[1] as! NSNumber).boolValue, source: .script, at: now)
                case "holdStrength": input.set(actions[a[0] as! String]!, held: true, source: .script, strength: num(a[1]), at: now)
                case "flight": flightSource = a[0] as? String ?? "none"
                case "ceilingY": player.ceilingY = num(a[0])
                case "ignoresPlatforms": player.ignoresPlatforms = (a[0] as! NSNumber).boolValue
                case "ignoresControls": player.ignoresControls = (a[0] as! NSNumber).boolValue
                case "hidden": player.hidden = (a[0] as! NSNumber).boolValue
                case "still": player.still = (a[0] as! NSNumber).boolValue
                case "hurt": player.hurt(knock: num(a[0]))
                case "hurtFrom": player.hurt(from: num(a[0]))
                case "levitate": player.levitate(toY: num(a[0]), x: optNum(a[1]))
                case "perform": player.perform(states[a[0] as! String]!)
                case "carry": carry = (k, num(a[0]), num(a[1]), num(a[2]), num(a[3]))
                case "carryStop": carry = nil
                case "release": player.release()
                case "walk": player.walk(to: optNum(a[0]))
                case "pointAt": player.pointAt(optNum(a[0]))
                case "stopFlying": player.stopFlying()
                case "clampLeft": clampLeft = num(a[0])
                case "clampRight": clampRight = num(a[0])
                case "wingsEarn": wings.earn(a[0] as! String)
                case "wingsCycle": wings.cycle()
                case "wingsCelebrate": wings.celebrate((a[0] as! NSNumber).boolValue)
                case "wingsReset": wings.reset()
                case "elfMode": elfMode = a
                case "elfStartLead": elf!.startLead()
                case "elfHerIdle": herIdle = num(a[0]); herIdleRising = false
                case "elfHerIdleRising": herIdleRising = true
                case "elfGreet": elf!.greeting = (a[0] as! NSNumber).boolValue
                case "elfWave": elf!.wave(num(a[0]))
                case "elfTalk": elf!.talk((a[0] as! NSNumber).boolValue)
                case "elfHop": elf!.hop(speed: num(a[0]), gravity: num(a[1]))
                case "elfToss": elf!.toss()
                case "elfLook": elf!.lookAt(num(a[0]))
                case "elfPlace": elf!.place(num(a[0]), num(a[1]))
                case "elfStand": elf!.stand()
                case "elfReset": elf!.reset(x: num(a[0]), facing: num(a[1]))
                case "starReact":
                    star.react(faces[a[0] as! String]!, num(a[1]), then: (a[2] as? String).map { faces[$0]! }, num(a[3]))
                case "starAvoid": star.avoid = a[0] is NSNull ? nil : Sidekick.Avoid(left: num(a[0]), right: num(a[1]), bottom: num(a[2]))
                case "starTalk": star.talking = (a[0] as! NSNumber).boolValue
                case "charmSummon": charm!.summon(player)
                case "charmEmerge": charm!.emerge(x: num(a[0]), y: num(a[1]), riseTo: num(a[2]))
                case "charmFlyAway": charm!.flyAway(x: num(a[0]), y: num(a[1]))
                case "charmExcitement": charm!.excitement = optNum(a[0])
                default: fatalError("unknown op \(op[1])")
                }
            }
            // 2. The island.
            glider?.update(dt: dt)
            // 3. Her flight.
            switch flightSource {
            case "wings": player.flight = wings.flight
            case "none": player.flight = nil
            default: player.flight = flights[flightSource]!
            }
            if let c = carry {
                let t = Float(k - c.s0) * dt
                player.carry(toX: c.x0 + c.vx * t, y: c.y0 + c.vy * t, vx: c.vx, vy: c.vy)
            }
            // 4. Her step.
            now += Double(dt)
            player.step(dt: dt, now: now, input: input, terrain: terrain)
            // 5. The walls.
            if let x = clampLeft { player.clampLeft(x) }
            if let x = clampRight { player.clampRight(x) }
            // 6–8.
            wings.update(dt: dt, player: player)
            star.update(dt: dt, player: player)
            charm?.update(dt: dt, player: player)
            // 9. The elf.
            if let elf {
                if herIdleRising { herIdle += dt }
                elf.herIdle = herIdle
                switch elfMode[0] as! String {
                case "follow": elf.follow(player, dt: dt)
                case "lead":
                    switch elf.lead(player, goal: num(elfMode[1]), dt: dt, viewWidth: 1440) {
                    case .none: elfReturn = 0
                    case .fetched: elfReturn = 1
                    case .reachedGoal: elfReturn = 2
                    }
                case "walkTo": elfReturn = b(elf.walkTo(num(elfMode[1]), dt: dt, speed: num(elfMode[2])))
                case "flyTo": elfReturn = b(elf.flyTo(num(elfMode[1]), num(elfMode[2]), dt: dt, speed: num(elfMode[3])))
                default: break
                }
                elf.update(dt: dt)
            }
            input.clearEdges()

            // 10. Drawing.
            r.quads = []
            let lift = wings.bodyLift(player)
            player.updatePose(alpha: 0.5, bodyLift: lift)
            player.drawShadow(r, terrain: terrain)
            wings.draw(r, player: player, flash: k % 3 == 0 ? 0.2 : 0)
            player.drawBody(r)
            if let g = drawRoot {
                wings.draw(r, root: Vec2(num(g[0]), num(g[1])), scale: num(g[2]), facing: num(g[3]), opacity: num(g[4]),
                           poseFlash: num(g[5]), flash: num(g[6]), turn: num(g[7]))
            }
            star.updatePose(alpha: 0.5)
            star.draw(r)
            if let elf {
                elf.drawShadow(r, alpha: 0.5)
                elf.draw(r, alpha: 0.5)
                if k % 50 == 0 { elf.draw(r, alpha: 0.5, sheet: elfMoves, frame: 5) }
            }
            charm?.draw(r, alpha: 0.5)

            // Record: the discrete state every step, the continuous state every `fullEvery` steps
            // (and the last), the quads every `quadEvery` steps.
            let p = player, pose = p.pose
            var dv: [Any] = [p.state.rawValue, b(p.grounded), Double(p.supportPlatform ?? -1), b(p.flying), b(p.levitating),
                             b(p.flightSpent), d(p.facing), Double(pose.frame), Double(modes.firstIndex(of: wings.mode)!),
                             b(wings.worn), Double(wings.styleIndex ?? -1), Double(star.expression.rawValue), b(star.asleep),
                             d(star.face), b(star.reacting)]
            if let elf {
                dv += showing(elf.showing) + [Double(leadStates.firstIndex(of: elf.leadState)!), b(elf.isLeaping), elfReturn,
                                              b(elf.airborne)] + showing(elf.layers.under)
            }
            if let c = charm {
                dv += [b(c.hidden), b(c.collected), b(c.flying), b(c.summoned), b(c.emerged), b(c.locked), Double(collected)]
            }
            let ds = dv.map { v -> String in
                if let x = v as? Double, x == x.rounded(), abs(x) < 1e9 { return String(Int(x)) }
                return "\(v)"
            }.joined(separator: " ")
            var step: [String: Any] = [:]
            if ds != lastD { step["d"] = ds }   // only when it changes (golden.test.ts carries it forward)
            lastD = ds
            if !log.events.isEmpty { step["events"] = log.events }
            if !flaps.isEmpty { step["flaps"] = flaps }
            if !trail.isEmpty { step["trail"] = trail }
            if k % fullEvery == 0 || k == lastStep {
                step["p"] = [d(p.x), d(p.y), d(p.vx), d(p.vy), d(p.stateTime), d(p.idleTime),
                             p.flightLeft.isInfinite ? 1e30 : d(p.flightLeft), d(p.flyEffort), d(p.invulnerable), d(p.hurtFlash),
                             d(p.axis), d(p.lean), d(p.squash.value), d(p.squash.velocity), d(p.lastSurfaceY), d(p.flightFraction)]
                step["pose"] = [d(pose.x), d(pose.y), d(pose.feetY), d(pose.sx), d(pose.sy), d(pose.skew), d(pose.flash),
                                d(pose.opacity)]
                step["w"] = [d(wings.presence), d(wings.pop.value), d(wings.rate), d(wings.depth), d(wings.phase), d(wings.glee),
                             d(lift)]
                step["s"] = [d(star.x), d(star.y), d(star.vx), d(star.vy), d(star.px), d(star.py)]
                if let elf {
                    let l = elf.layers
                    step["e"] = [d(elf.x), d(elf.y), d(elf.prevX), d(elf.prevY), d(elf.vx), d(elf.vy), d(elf.talkAmount),
                                 d(elf.settle.value), d(l.underOpacity), d(l.topOpacity)]
                }
                if let c = charm {
                    step["c"] = [d(c.x), d(c.y), d(c.prevX), d(c.prevY), d(c.time), d(c.excite), d(c.grown), d(c.flap),
                                 d(c.currentY)]
                }
            }
            if k % quadEvery == 0 { step["quads"] = r.quads.map(d) }
            steps.append(step)
        }
        results.append(["name": sc["name"] as! String, "steps": steps])
    }
    let json = try JSONSerialization.data(withJSONObject: ["scenarios": results])
    try json.write(to: outURL)
}

MainActor.assumeIsolated { try! run() }
