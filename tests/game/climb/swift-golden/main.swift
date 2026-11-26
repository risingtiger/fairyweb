import Foundation
import simd

// Golden runs of the real Swift climb (ClimbLayout, ReachModel, Perch, PerchLook, ClimbSentences'
// stops, ClimbCourse, Fallback, ClimbCamera, ClimbPilot, with the real Player, SideWalls and the
// real PerchDebris) for golden.test.ts, which runs the TypeScript through the same calls in the
// same order. Usage: golden <out.json>
//
// Sections: `layouts` (every generated value), `statics` (the layout's and perch's pure helpers),
// `reach` (simulated hops and an envelope), `perches` (scripted perches step by step), `courses`
// (ClimbRun scenarios step by step: her, the fall-back, the pilot's holds, the perches, the
// events, the candidates' span, what is drawn), `camera` (a scripted follow, every other step) and
// `climb` (the pilot climbing the whole tree).

let outURL = URL(fileURLWithPath: CommandLine.arguments[1])
/// A `Float` as the shortest decimal that reads back as the same `Float` (golden.test.ts compares
/// 32-bit values with `Math.fround(golden) === value`).
func d(_ f: Float) -> Double { Double(String(f))! }
func b(_ x: Bool) -> Double { x ? 1 : 0 }

let kinds: [PerchKind] = [.leaf, .puff, .flower, .branch]
let colors: [PerchColor] = [.green, .yellow, .red, .pink, .blue, .purple, .white, .brown]
let extras: [PerchExtra] = [.none, .bug, .nest, .bird]
func look(_ l: PerchLook) -> [Double] {
    [Double(kinds.firstIndex(of: l.kind)!), Double(colors.firstIndex(of: l.color)!), b(l.big), Double(extras.firstIndex(of: l.extra)!)]
}
func role(_ r: PerchRole) -> [Double] {
    switch r {
    case .path(let s): return [0, Double(s), 0]
    case .stop(let n): return [1, Double(n), 0]
    case .candidate(let n, let s): return [2, Double(n), Double(s)]
    case .wings: return [3, 0, 0]
    case .exit: return [4, 0, 0]
    }
}
func stab(_ s: PerchStability) -> Double { Double(s.rawValue) }
func box(_ a: AABB) -> [Double] { [d(a.minX), d(a.minY), d(a.maxX), d(a.maxY)] }
func end(_ e: ClimbLayout.End) -> [Double] { [d(e.left), d(e.right), d(e.y), d(e.sway), d(e.bob), d(e.dip)] }
func slot(_ s: ClimbLayout.Slot) -> [Double] { [d(s.x), d(s.y), d(s.side), d(s.reach)] }

// MARK: Layouts

@MainActor func layoutJSON(_ l: ClimbLayout) -> [String: Any] {
    [
        "seed": Double(l.seed),
        "placements": l.placements.map { look($0.look) + [d($0.x), d($0.y), d($0.side), d($0.reach), stab($0.stability)] + role($0.role) + [Double($0.seed)] },
        "boxes": l.placements.map { box(ClimbLayout.box($0)) + box(ClimbLayout.box($0, margin: 30)) },
        "stops": l.stops.map { st in [Double(st.number), Double(st.perch)] + st.slots.flatMap(slot) },
        "slotBoxes": l.stops.map { st in st.slots.flatMap { ClimbLayout.boxes($0).flatMap(box) } },
        "wings": slot(l.wingsSlot), "exit": slot(l.exitSlot), "crownY": d(l.crownY), "viewTopY": d(l.viewTopY),
        "cameraTopLimit": d(l.cameraTopLimit),
        "hops": l.hops.map { h -> [Double] in
            let n = ClimbLayout.need(from: h.from, to: h.to)
            return end(h.from) + end(h.to) + [d(n.dx), d(n.dy), b(ClimbLayout.fits(n))]
        },
    ]
}

@MainActor func layouts() -> [[String: Any]] {
    var out: [[String: Any]] = [layoutJSON(ClimbLayout.generate(forks: ClimbSentences.forkLooks)), layoutJSON(ClimbLayout.generate())]
    for seed: UInt32 in [1, 2, 3, 42, 99, 777, 0xFFFF_FFFF] { out.append(layoutJSON(ClimbLayout.generate(seed: seed))) }
    return out
}

// MARK: Statics

let allLooks: [PerchLook] = {
    var out: [PerchLook] = []
    for k in kinds { for c in PerchColor.choices(for: k) { for big in [false, true] { out.append(PerchLook(kind: k, color: c, big: big)) } } }
    out.append(PerchLook(kind: .branch, extra: .nest))
    out.append(PerchLook(kind: .leaf, color: .purple))
    out.append(PerchLook(kind: .branch, extra: .bug))
    return out
}()

@MainActor func statics() -> [String: Any] {
    let forks = ClimbSentences.forkLooks
    let spreads: [Double] = (0..<4).map { n in
        ClimbLayout.forkSpread(for: (0..<forks[n][0].count).map { i in forks[n].map { $0[i] } }).map(d) ?? -1
    }
    let bad = [ClimbStop([PerchLook(kind: .leaf, color: .purple)]), ClimbStop([]),
               ClimbStop([PerchLook(kind: .flower), PerchLook(kind: .flower), PerchLook(kind: .flower), PerchLook(kind: .flower)])]
    return [
        "ground": end(ClimbLayout.End.ground),
        "looks": allLooks.map { l -> [Any] in
            let s1 = Perch.showSpan(look: l, x: 333.3, side: 1, reach: 777.7)
            let s2 = Perch.showSpan(look: l, x: -123.4, side: -1, reach: 612.5, scale: 1.6)
            var nums: [Double] = look(l) + [b(l.isValid), d(ClimbLayout.halfSpan(l))]
            nums += end(ClimbLayout.End.perch(look: l, x: 210.7, y: -3333.3, side: 1, reach: 731.9))
            nums += end(ClimbLayout.End.perch(look: l, x: -480.1, y: -77.7, side: -1, reach: 912.3, scale: 1.6))
            nums += box(Perch.reachBox(look: l, x: 210.7, y: -3333.3, side: 1, reach: 731.9))
            nums += box(Perch.reachBox(look: l, x: -480.1, y: -77.7, side: -1, reach: 912.3, scale: 1.6, margin: 30))
            nums += [d(s1.lowerBound), d(s1.upperBound), d(s2.lowerBound), d(s2.upperBound)]
            return [l.name, nums]
        },
        "slots": [ClimbLayout.Slot(x: 412.25, y: -900.5), ClimbLayout.Slot(x: Perch.branchMiddle(side: -1, reach: 941.3), y: -10_000, side: -1, reach: 941.3)].map { s in
            end(ClimbLayout.End.of(s)) + ClimbLayout.boxes(s, puff: false, margin: 30).flatMap(box)
        },
        "branchMiddle": [(Float(-1), Float(600)), (1, 950), (1, 777.77), (-1, 512.3)].map { d(Perch.branchMiddle(side: $0.0, reach: $0.1)) },
        "forkSpreads": spreads,
        "zoom": [(Float(-900), Float(800), Float(4.0 / 3)), (-1150, 1150, 4.0 / 3), (0, 200, 4.0 / 3), (-1200, 300, 16.0 / 9)].map {
            d(ClimbCamera.zoom(toShow: $0.0...$0.1, aspect: $0.2))
        },
        "clampX": [(Float(-3000), Float(1440)), (3000, 1920), (100, 3000), (-200, 1600)].map { d(ClimbCamera.clampX($0.0, viewWidth: $0.1)) },
        "problems": ClimbSentences.problems(), "badProblems": ClimbSentences.problems(with: bad),
        "forkLooks": forks.map { $0.map { $0.map(look) } },
    ]
}

// MARK: Reach

@MainActor func reach() -> [String: Any] {
    var hops: [[Double]] = []
    for runs in [false, true] {
        for dx: Float in [0, 200, 400, 680, 900, 1200, -500] {
            for dy: Float in [20, 150, 300, 440, 580] {
                let h = ReachModel.hop(dx: dx, dy: dy, flight: .tallTree, runs: runs)
                hops.append([b(runs), d(dx), d(dy), b(h.landed), d(h.flightUsed), d(h.time)])
            }
        }
    }
    // Out of reach: she falls until the model gives up.
    let never = ReachModel.hop(dx: 3000, dy: 580, flight: .tallTree)
    hops.append([0, 3000, 580, b(never.landed), d(never.flightUsed), d(never.time)])
    let env = ReachModel.measure(flight: .tallTree, dxStep: 100, maxDx: 1500)
    return [
        "hops": hops, "envelope": env.rise.map(d),
        "maxRise": [0, 50, 680, 1234, 1500, 1600].map { d(env.maxRise(dx: $0)) },
        "maxDx": [100, 400, 590, 700].map { d(env.maxDx(rise: $0)) },
        "allows": [(Float(680), Float(440)), (600, 300), (1300, 200), (900, 500)].map { b(ReachModel.allows(dx: $0.0, dy: $0.1, envelope: env)) },
    ]
}

// MARK: Perches

let stateNames: [PerchState] = [.arriving, .idle, .shaking, .breaking, .leaving, .gone, .regrowing]

/// Its discrete state (and timers) every step; where it is every fourth step.
@MainActor func perchRow(_ p: Perch, full: Bool) -> [Double] {
    let row = [Double(stateNames.firstIndex(of: p.state)!), d(p.stateTime), d(p.pictureShown), b(p.standable), stab(p.stability)]
    guard full else { return row }
    return row + [d(p.x), d(p.surfaceY), d(p.left), d(p.right), d(p.moved), d(p.movedY), d(p.grown), d(p.appear), d(p.tilt),
                  d(p.shakeOffset), d(p.dipAmount), d(p.surfaceX), d(p.walkWidth), d(p.drawX(alpha: 0.5)),
                  d(p.drawY(alpha: 0.5))] + box(p.drawBox)
}

/// Seven perches, each with its own script (golden.test.ts has the same table).
@MainActor func perches() -> [[[Double]]] {
    let made: [Perch] = [
        Perch(look: PerchLook(kind: .leaf, color: .red), x: 300, y: -900, stability: .crumbly, seed: 77),
        Perch(look: PerchLook(kind: .puff), x: 0, y: -500, seed: 5),
        Perch(look: PerchLook(kind: .flower, color: .blue), x: -200, y: -800, stability: .trap, seed: 9),
        Perch(look: PerchLook(kind: .leaf, color: .yellow, big: true), x: 100, y: -1200, seed: 0x7EE5_0002),
        Perch(look: PerchLook(kind: .branch), x: 0, y: -1000, side: 1, reach: 800, seed: 4),
        Perch(look: PerchLook(kind: .branch), x: 0, y: -1400, stability: .crumbly, side: -1, reach: 700, seed: 12),
        Perch(look: PerchLook(kind: .leaf, color: .green, big: true), x: 0, y: -2000, role: .exit, scale: 1.6, seed: 902),
    ]
    var out: [[[Double]]] = []
    for (i, p) in made.enumerated() {
        var rows: [[Double]] = [perchRow(p, full: true)]
        for step in 1...700 {
            if step == 1 && i % 2 == 0 { p.arrive(from: 700) }
            if step == 1 && i == 5 { p.arrive(from: 0) }
            if step == 100 { p.retirePicture() }
            if step == 300 { _ = p.landed(impact: 900) }
            if step == 450 && i == 1 { p.dismiss() }
            if step == 460 && i == 4 { p.breakApart() }
            if step == 600 { p.regrow() }
            var shown: [Double] = []
            if step == 650 {
                p.show(atX: 55.5, y: -777.25)
                shown = [d(p.left), d(p.right), d(p.y), d(p.moved), d(p.movedY), d(p.drawX(alpha: 0.3)), d(p.drawY(alpha: 0.3))]
            }
            p.update(dt: GameLoop.dt)
            p.glow = Float(step % 10) / 10
            rows.append([b(p.takeBreak()), d(p.glow)] + perchRow(p, full: step % 4 == 0) + shown)
        }
        out.append(rows)
    }
    return out
}

// MARK: Courses

/// The climb tests' rig (ClimbTests.swift's `ClimbRun`), recording a row every step.
@MainActor final class ClimbRun: ClimbEvents {
    let terrain = Terrain()
    let course: ClimbCourse
    let painter = PlaceholderPerchPainter()
    let player = Player()
    let input = InputState<Action>()
    let pilot = ClimbPilot()
    let bounds = SideWalls(playfield: ClimbPlayfield.left...ClimbPlayfield.right)
    let r = QuadRenderer()
    var now: Double = 1000
    var time: Float = 0
    var steps = 0
    var rows: [[Double]] = []
    var events: [[Double]] = []
    var quads: [[Double]] = []
    var groundLandings = 0
    var record = true

    init(layout: ClimbLayout, start: Vec2 = ClimbPlayfield.start) {
        course = ClimbCourse(layout: layout, terrain: terrain, painter: painter)
        course.events = self
        player.reset(x: start.x, y: start.y, facing: 1)
        player.ceilingY = -20_000
        player.flight = .tallTree
    }

    func index(_ p: Perch?) -> Double {
        guard let p else { return -1 }
        return Double(course.perches.firstIndex { $0 === p } ?? -2)
    }

    func step(toward target: PilotTarget? = nil) {
        let dt = GameLoop.dt
        now += Double(dt)
        time += dt
        steps += 1
        course.update(dt: dt)
        var h = PilotHold()
        if let target { h = pilot.hold(player: player, target: target, terrain: terrain) }
        pilot.apply(h, to: input, now: now)
        player.step(dt: dt, now: now, input: input, terrain: terrain)
        bounds.update(player: player, dt: dt)
        course.watch(player, dt: dt)
        input.clearEdges()
        guard record else { return }
        let f = course.fallback
        let phases: [Fallback.Phase] = [.idle, .tumble, .float, .settle]
        var span: [Double] = [-1, 0, 0]
        if let s = course.candidateSpan(stop: 1) { span = [1, d(s.lowerBound), d(s.upperBound)] }
        var row: [Double] = [d(player.x), d(player.y), d(player.vx), d(player.vy), b(player.grounded),
                             player.supportPlatform.map(Double.init) ?? -1, index(course.standingOn),
                             Double(phases.firstIndex(of: f.phase)!), d(f.phaseTime), Double(f.targetIndex), d(f.puff),
                             Double(f.history.count), Double(course.debris.liveCount), d(h.axis), b(h.jump),
                             Double(terrain.platforms.count), b(player.ignoresControls), b(player.levitating),
                             Double(f.misses), Double(f.breaks), Double(f.settledCount)] + span + [debrisTint()]
        if steps % 8 == 0 {
            for p in course.perches { row += [Double(stateNames.firstIndex(of: p.state)!), d(p.x), d(p.surfaceY), d(p.left), d(p.right)] }
        }
        rows.append(row)
        if steps % 20 == 0 {
            // What is drawn: the perches in view (by index, in order), the debris, and the puff's quads.
            player.updatePose(alpha: 0.5, bodyLift: 0)
            let view = CameraView(x: player.x, y: player.y - 238, width: 1440, height: 1080)
            painter.drawn = []
            course.draw(r, view: view, alpha: 0.5)
            r.quads = []
            course.fallback.draw(r, player: player)
            quads.append([Double(steps)] + painter.drawn.map(index) + [-9] + r.quads.map(Double.init))
        }
    }

    /// The live debris's tints, summed (r + 2g + 3b over the pieces alive): the course tints a break
    /// with the placeholder painter's body colours.
    func debrisTint() -> Double {
        var t: Float = 0
        for p in course.debris.pieces where p.alive { t += p.color.r + 2 * p.color.g + 3 * p.color.b }
        return Double(t)
    }

    func idle(_ n: Int) { for _ in 0..<n { step() } }

    @discardableResult
    func hop(to perch: Perch, within seconds: Float = 10) -> Bool {
        pilot.reset()
        var t: Float = 0
        while t < seconds {
            if course.standingOn === perch && player.grounded { return true }
            step(toward: course.fallback.running ? nil : PilotTarget(perch))
            t += GameLoop.dt
        }
        return course.standingOn === perch
    }

    func log(_ name: Double, _ more: [Double]) { if record { events.append([Double(steps), name] + more) } }
    func climbLanded(on perch: Perch?, impact: Float) { if perch == nil { groundLandings += 1 }; log(0, [index(perch), d(impact)]) }
    func climbPerchShakes(_ perch: Perch) { log(1, [index(perch)]) }
    func climbPerchBroke(_ perch: Perch) { log(2, [index(perch)]) }
    func climbPerchRegrew(_ perch: Perch) { log(3, [index(perch)]) }
    func climbFellOff(x: Float, y: Float, broke: Bool) { log(4, [d(x), d(y), b(broke)]) }
    func climbCaught(x: Float, y: Float) { log(5, [d(x), d(y)]) }
    func climbSettled(on perch: Perch?) { log(6, [index(perch)]) }

    var json: [String: Any] { ["rows": rows, "events": events, "quads": quads, "hops": hopsMade] }
    var hopsMade: [Double] = []
    func hopTo(_ p: Perch) { hopsMade.append(b(hop(to: p))) }
}

enum ClimbFixtures {
    static func ladder(count: Int = 5, trapAt: Int? = nil) -> ClimbLayout {
        var placements: [ClimbLayout.Placement] = []
        for i in 0..<count {
            placements.append(ClimbLayout.Placement(look: PerchLook(kind: .leaf, color: .green), x: i % 2 == 0 ? 0 : 420,
                                                    y: -300 * Float(i + 1), stability: i == trapAt ? .trap : .stable,
                                                    role: .path(section: 1), seed: UInt32(10 + i)))
        }
        let stopY = -300 * Float(count + 1)
        placements.append(ClimbLayout.Placement(look: PerchLook(kind: .leaf, color: .yellow, big: true), x: 200, y: stopY,
                                                role: .stop(1), seed: 99))
        let rowY = stopY - 390
        let slots = [ClimbLayout.Slot(x: -490, y: rowY), ClimbLayout.Slot(x: 200, y: rowY), ClimbLayout.Slot(x: 890, y: rowY)]
        let stop = ClimbLayout.Stop(number: 1, perch: placements.count - 1, slots: slots)
        return ClimbLayout(seed: 1, placements: placements, stops: [stop], wingsSlot: ClimbLayout.Slot(x: 0, y: rowY - 800),
                           exitSlot: ClimbLayout.Slot(x: 600, y: rowY - 1100), crownY: rowY - 2000, viewTopY: rowY - 2300)
    }
    static let candidates: [(looks: [PerchLook], target: Int)] = [
        ([PerchLook(kind: .flower, color: .yellow), PerchLook(kind: .flower, color: .blue),
          PerchLook(kind: .flower, color: .red)], 2),
        ([PerchLook(kind: .leaf, color: .green, big: true), PerchLook(kind: .leaf, color: .green),
          PerchLook(kind: .puff, big: true)], 0),
        ([PerchLook(kind: .leaf, color: .green), PerchLook(kind: .leaf, color: .green, extra: .bug),
          PerchLook(kind: .flower, color: .pink, extra: .bug)], 1),
        ([PerchLook(kind: .branch, extra: .nest), PerchLook(kind: .branch, extra: .bird)], 0),
    ]
}

let far = PilotTarget(left: -1300, right: -1250, y: 1000)

@MainActor func courses() -> [String: Any] {
    var out: [String: Any] = [:]
    // A trap breaks, she floats back two hops, it regrows sturdy, she climbs back onto it.
    do {
        let run = ClimbRun(layout: ClimbFixtures.ladder(count: 5, trapAt: 3), start: Vec2(0, 0))
        let p = (0..<5).map { run.course.perch(placement: $0) }
        for i in 0..<4 { run.hopTo(p[i]) }
        var t = 0
        while !run.course.fallback.running && t < 240 { run.step(); t += 1 }
        t = 0
        while run.course.fallback.running && t < 600 { run.step(); t += 1 }
        run.idle(60)
        run.hopTo(p[2])
        run.hopTo(p[3])
        run.idle(240)
        out["trap"] = run.json
    }
    // A missed hop floats her back two hops.
    do {
        let run = ClimbRun(layout: ClimbFixtures.ladder(count: 5), start: Vec2(0, 0))
        let p = (0..<5).map { run.course.perch(placement: $0) }
        for i in 0..<4 { run.hopTo(p[i]) }
        var t = 0
        while !run.course.fallback.running && t < 480 { run.step(toward: far); t += 1 }
        t = 0
        while run.course.fallback.running && t < 600 { run.step(); t += 1 }
        run.idle(60)
        out["miss"] = run.json
    }
    // Falling from the first hop is just a landing.
    do {
        let run = ClimbRun(layout: ClimbFixtures.ladder(count: 5), start: Vec2(0, 0))
        run.hopTo(run.course.perch(placement: 0))
        for _ in 0..<480 { run.step(toward: far) }
        out["ground"] = run.json
    }
    // A crumbly candidate breaks and is gone for good; the right one holds; the decoys leave.
    do {
        let run = ClimbRun(layout: ClimbFixtures.ladder(count: 5), start: Vec2(0, 0))
        let path = (0..<6).map { run.course.perch(placement: $0) }
        for perch in path { run.hopTo(perch) }
        let data = ClimbFixtures.candidates[0]
        let c = run.course.bringCandidates(stop: 1, looks: data.looks, target: data.target)
        var t = 0
        while !c.allSatisfy(\.arrived) && t < 480 { run.step(); t += 1 }
        run.hopTo(c[1])
        t = 0
        while !run.course.fallback.running && t < 480 { run.step(); t += 1 }
        t = 0
        while run.course.fallback.running && t < 600 { run.step(); t += 1 }
        run.idle(240)
        run.hopTo(path[5])
        run.hopTo(c[2])
        run.course.dismissDecoys(stop: 1)
        run.idle(240)
        out["crumbly"] = run.json
    }
    // Branch candidates in floating slots, the wings perch and the exit perch arriving.
    do {
        let run = ClimbRun(layout: ClimbFixtures.ladder(count: 5), start: Vec2(0, 0))
        let data = ClimbFixtures.candidates[3]
        run.course.bringCandidates(stop: 1, looks: [data.looks[0], PerchLook(kind: .leaf), data.looks[1]], target: 1)
        run.course.bringWingsPerch()
        run.course.bringExitPerch()
        run.idle(400)
        run.course.dismissDecoys(stop: 1)
        run.idle(200)
        out["finale"] = run.json
    }
    // Every look breaking: the debris takes each one's body colour (a branch's chips the bark).
    do {
        let run = ClimbRun(layout: ClimbFixtures.ladder(count: 5), start: Vec2(0, 0))
        let rounds: [[PerchLook]] = [
            [PerchLook(kind: .leaf, color: .green), PerchLook(kind: .leaf, color: .yellow), PerchLook(kind: .leaf, color: .red)],
            [PerchLook(kind: .flower, color: .red), PerchLook(kind: .flower, color: .pink), PerchLook(kind: .flower, color: .yellow)],
            [PerchLook(kind: .flower, color: .blue), PerchLook(kind: .flower, color: .purple), PerchLook(kind: .puff)],
            [PerchLook(kind: .branch), PerchLook(kind: .leaf, color: .green, big: true), PerchLook(kind: .branch)],
        ]
        for looks in rounds {
            let c = run.course.bringCandidates(stop: 1, looks: looks, target: 9)
            run.idle(300)
            for p in c { p.breakApart(); run.idle(40) }
        }
        out["breaks"] = run.json
    }
    return out
}

// MARK: Camera

@MainActor func camera() -> [[Double]] {
    let cam = ClimbCamera()
    cam.aspect = 4 / 3
    var rows: [[Double]] = []
    func rec() {
        let v = cam.frame(alpha: 0.5, aspect: 4 / 3)
        rows.append([d(cam.x.value), d(cam.y.value), d(cam.zoom.value), d(cam.lead.value), d(cam.feetShare.value),
                     d(cam.raise.value), d(v.x), d(v.y), d(v.width), d(v.height)])
    }
    func settle(_ x: Float, _ y: Float, steps: Int = 300, vx: Float = 0, frozen: Bool = false) {
        for _ in 0..<steps {
            cam.update(dt: GameLoop.dt, target: CameraTarget(x: x, y: y, vx: vx, facing: x > 0 ? 1 : -1, frozen: frozen))
            recEvery()
        }
    }
    var tick = 0
    func recEvery() { tick += 1; if tick % 2 == 0 { rec() } }
    settle(-1400, 0)
    settle(1400, -3000, vx: 300)
    cam.reading = true
    settle(0, -3000, frozen: true)
    cam.reading = false
    cam.lookUp = 180
    settle(0, -3000)
    cam.lookUp = 0
    cam.topLimit = -5000
    settle(0, -9000)
    cam.topLimit = ClimbCamera.Tuning.topLimit
    settle(0, -2000)
    var y: Float = -2000, vy: Float = 0
    while y < 0 {
        vy = min(1900, vy + 4950 * GameLoop.dt)
        y = min(0, y + vy * GameLoop.dt)
        cam.update(dt: GameLoop.dt, target: CameraTarget(x: 0, y: y))
        recEvery()
    }
    settle(300, -3000)
    cam.show = -900...800
    settle(300, -3000)
    cam.show = -1150...1150
    settle(0, -3000)
    cam.show = 700...900
    settle(-1000, -3000)
    settle(0, 0)
    cam.show = nil
    settle(0, -3000)
    var target = CameraTarget(x: 0, y: -4000)
    target.ceremonyY = -4500
    for _ in 0..<200 { cam.update(dt: GameLoop.dt, target: target); recEvery() }
    cam.reset(x: 2000, y: -100)
    rec()
    return rows
}

// MARK: The whole tree

/// ClimbPilotTests.swift: the pilot climbs the level's own tree without a miss.
@MainActor func climb() -> [String: Any] {
    let layout = ClimbLayout.generate(forks: ClimbSentences.forkLooks)
    let run = ClimbRun(layout: layout)
    run.record = false
    let course = run.course
    var order: [Perch] = (0..<layout.placements.count).map { course.perch(placement: $0) }
    var brought = Set<Int>(), dismissed = Set<Int>()
    var goal = 0
    var done = false
    var log: [Double] = []
    var path: [Double] = []
    func waitForArrivals(_ perches: [Perch]) {
        var t: Float = 0
        while !perches.allSatisfy(\.arrived) && t < 5 { run.step(); t += GameLoop.dt }
    }
    while run.time < 600 && !done {
        if run.steps % 60 == 0 { path += [Double(run.steps), d(run.player.x), d(run.player.y)] }
        if course.fallback.running { run.step(); continue }
        if run.player.grounded, let on = course.standingOn, let k = order.firstIndex(where: { $0 === on }) {
            switch on.role {
            case .stop(let n) where n <= 4 && !brought.contains(n):
                let data = ClimbFixtures.candidates[n - 1]
                let c = course.bringCandidates(stop: n, looks: data.looks, target: data.target)
                order.insert(c[data.target], at: k + 1)
                brought.insert(n)
                log += [Double(run.steps), 100 + Double(n)]
                waitForArrivals(c)
                continue
            case .candidate(let n, _) where !dismissed.contains(n):
                course.dismissDecoys(stop: n)
                dismissed.insert(n)
            case .stop(5) where course.wingsPerch == nil:
                order.append(course.bringWingsPerch())
                log += [Double(run.steps), 200]
                waitForArrivals([order.last!])
                continue
            case .wings where course.exitPerch == nil:
                order.append(course.bringExitPerch())
                log += [Double(run.steps), 300]
                waitForArrivals([order.last!])
                continue
            case .exit:
                done = true
                continue
            default:
                break
            }
            if goal != k + 1 { run.pilot.reset(); log += [Double(run.steps), Double(k + 1)] }
            goal = k + 1
        }
        guard goal < order.count else { break }
        run.step(toward: PilotTarget(order[goal]))
    }
    return ["done": b(done), "steps": Double(run.steps), "time": d(run.time), "misses": Double(course.fallback.misses),
            "breaks": Double(course.fallback.breaks), "ground": Double(run.groundLandings), "log": log, "path": path]
}

let result: [String: Any] = MainActor.assumeIsolated {
    ["layouts": layouts(), "statics": statics(), "reach": reach(), "perches": perches(), "courses": courses(),
     "camera": camera(), "climb": climb()]
}
let data = try! JSONSerialization.data(withJSONObject: result)
try! data.write(to: outURL)
