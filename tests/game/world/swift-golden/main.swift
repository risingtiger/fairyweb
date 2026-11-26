import Foundation

// Golden values from the real Swift world (ObstacleCourse, FloatingIsland, SkyIsland, LevelExit,
// LeftWall, SideWalls), for the TypeScript port's tests (world.stubbed.ts).

let dt = GameLoop.dt

@MainActor final class Events: CourseEvents {
    func courseCaught(x: Float, y: Float) { Log.add(["caught", d(x), d(y)]) }
    func courseRescueTrail(x: Float, y: Float) { Log.add(["rescueTrail", d(x), d(y)]) }
}

@MainActor final class Drawer: ExitPlatformDrawer {
    func drawExitPlatform(_ r: QuadRenderer, x: Float, surfaceY: Float, reach: Float, alpha: Float) {
        Log.add(["platform", d(x), d(surfaceY), d(reach), d(alpha)])
    }
}

/// Moves `v` toward `target` by at most `by` (whole numbers stay whole: the same in Float and double).
func toward(_ v: Float, _ target: Float, _ by: Float) -> Float {
    if abs(target - v) <= by { return target }
    return v + (target > v ? by : -by)
}

@MainActor func run() throws {
var out: [String: Any] = [:]
let r = QuadRenderer()

// MARK: The course
do {
    let gaps: [(Float, Float, Bool)] = [(1250, 1390, false), (1950, 2110, false), (2670, 3370, true), (3930, 4080, false),
                                        (4640, 4810, false), (5370, 6110, true), (6670, 6830, false), (7390, 8150, true)]
    let def = CourseDef(gaps: gaps.map { CourseGap(left: $0.0, right: $0.1, island: $0.2) }, seed: 0x6a95, fieldAhead: 800)
    let terrain = Terrain()
    let course = ObstacleCourse(def: def, terrain: terrain)
    let events = Events()
    course.events = events
    let end = course.start(x: 650)
    var layout: [String: Any] = ["end": d(end), "fieldX": d(course.fieldX)]
    layout["gaps"] = course.gaps.map { [d($0.left), d($0.right)] }
    layout["islands"] = course.islands.map { [d($0.from), d($0.to), d($0.run), d($0.period), d($0.time), d($0.x)] }
    out["courseLayout"] = layout

    let views = [CameraView(x: 1300, y: -335, width: 1440, height: 1080), CameraView(x: 3500, y: -335, width: 1440, height: 1080),
                 CameraView(x: 8000, y: -335, width: 1920, height: 1080)]
    func drawAll(_ alpha: Float) -> [[Any]] {
        for v in views {
            course.drawBeneath(r, view: v)
            course.drawBehind(r, view: v, alpha: alpha)
            course.drawFront(r, view: v)
        }
        return Log.take()
    }
    var frames: [[[Any]]] = [drawAll(0.5)]

    // The rescue: she walks right from 1800 two units a step; over a gap she falls six a step; while
    // magic carries her she drifts to its target five across and four up a step.
    let p = Player()
    p.x = 1800
    var steps: [[Any]] = []
    for i in 0..<1500 {
        course.update(dt: dt)
        if p.levitating {
            p.grounded = false
            p.x = toward(p.x, p.floatX ?? p.x, 5)
            p.y = toward(p.y, p.floatY, 4)
        } else if terrain.gapAt(p.x) != nil && p.y >= 0 {
            p.grounded = false
            p.y += 6
        } else if p.y < 0 {
            p.y = min(0, p.y + 6)
            p.grounded = p.y == 0
        } else {
            p.x += 2
            p.grounded = true
            p.y = 0
        }
        course.rescue(p, dt: dt)
        let calls = Log.take()
        steps.append([i, d(p.x), d(p.y), course.rescuing, d(course.lastGroundX), calls,
                      course.islands.map { d($0.x) }, course.islands.map { d($0.moved) }])
        if i % 300 == 150 { frames.append(drawAll(0.25)) }
    }
    out["courseSteps"] = steps
    out["courseFrames"] = frames
    course.clear()
    out["courseCleared"] = [course.isLaidOut, terrain.gaps.count, terrain.platforms.count]
}

// MARK: The exit, ahead of her (the meadow's)
do {
    let def = ExitDef(ahead: 3200, surfaceY: -470, swing: 360, period: 7)
    let effects = Effects()
    let exit = LevelExit(def: def, effects: effects, sound: RecordingSound())
    let terrain = Terrain()
    let p = Player()
    p.x = 1000
    exit.update(dt: dt)
    exit.direct(p, dt: dt)
    exit.appear(fromX: 1000, terrain: terrain)
    var through = 0
    exit.onThrough = { through += 1; Log.add(["through"]) }
    var steps: [[Any]] = []
    var frames: [[Any]] = []
    let view = CameraView(x: 4200, y: -600, width: 1440, height: 1080)
    for i in 0..<1500 {
        exit.update(dt: dt)
        // She stands 120 left of the door (on the island, riding it) until it opens; then she walks
        // three a step toward wherever she's walked; magic carries her straight there.
        let i0 = exit.island
        if exit.state < .opening {
            p.x = i0.x - 120 + (i < 60 ? Float(800 - 12 * i) : 0)
            p.y = i0.surfaceY
            p.grounded = true
        } else if let t = p.walkTarget {
            p.x = toward(p.x, t, 3)
        }
        var opened = false
        if i == 90 { opened = exit.tryOpen(p) }
        if i == 30 { Log.add(["tryEarly", exit.tryOpen(p)]) }
        exit.direct(p, dt: dt)
        steps.append([i, exit.state.rawValue, d(exit.stateTime), d(exit.flash), d(exit.door.hint), d(exit.door.open),
                      d(exit.door.glare), d(exit.island.x), d(exit.island.moved), d(exit.island.sway), p.still, d(p.facing),
                      d(p.x), d(p.y), exit.standsOn(p), opened, Log.take()])
        if i % 50 == 25 {
            exit.drawBehind(r, view: view, alpha: 0.5)
            exit.drawFlash(r, view: view)
            if exit.inBetween { exit.drawBetween(r, view: view, alpha: 0.5) }
            frames.append(Log.take())
        }
    }
    out["exitSteps"] = steps
    out["exitFrames"] = frames
    out["exitEnd"] = [through, terrain.platforms.count, exit.isShown, exit.isOpen, exit.holdsHer, exit.inBetween, d(exit.doorX),
                      [d(exit.doorMiddle.x), d(exit.doorMiddle.y)]]
}

// MARK: The exit where the story says (drifting in, its own platform drawn)
do {
    let def = ExitDef(swing: 180, period: 3.1, placement: .story, arriveDrop: 300, arriveTime: 1, reach: 272)
    let exit = LevelExit(def: def, effects: Effects(), sound: nil)
    let drawer = Drawer()
    exit.platformDrawer = drawer
    exit.islandArt = MeadowArt()
    let terrain = Terrain()
    exit.appear(at: Vec2(400, -600), terrain: terrain)
    var steps: [[Any]] = []
    let view = CameraView(x: 300, y: -700, width: 1440, height: 1080)
    for i in 0..<180 {
        exit.update(dt: dt)
        exit.drawBehind(r, view: view, alpha: 0.75)
        steps.append([i, exit.state.rawValue, d(exit.arrivalLift), terrain.platforms.count, d(exit.island.x),
                      d(exit.island.left), d(exit.island.right), Log.take()])
    }
    out["storyExit"] = steps
    // And the meadow's leafy island, painted.
    let painted = LevelExit(def: ExitDef(ahead: 0, surfaceY: -470, swing: 360, period: 7), effects: Effects(), sound: nil)
    painted.islandArt = MeadowArt()
    painted.appear(fromX: 0, terrain: Terrain())
    for _ in 0..<37 { painted.update(dt: dt) }
    painted.drawBehind(r, view: CameraView(x: 0, y: -500, width: 1440, height: 1080), alpha: 1)
    out["paintedExit"] = Log.take()
}

// MARK: The course's other branches: painted islands and puffs, a rescue from the right of a gap
// that times out, a fall outside any gap that a cutscene takes over, standing on an island
do {
    let gaps: [(Float, Float, Bool)] = [(1250, 1390, false), (1950, 2110, false), (2670, 3370, true)]
    let def = CourseDef(gaps: gaps.map { CourseGap(left: $0.0, right: $0.1, island: $0.2) }, seed: 0x6a95, fieldAhead: 800)
    let terrain = Terrain()
    let course = ObstacleCourse(def: def, terrain: terrain)
    let events = Events()   // `events` is weak: keep it alive
    course.events = events
    course.art = MeadowArt()
    course.cloudArt = (Texture(), [SkyFrame(id: 1), SkyFrame(id: 2), SkyFrame(id: 3)])
    course.start(x: 650)
    for v in [CameraView(x: 2000, y: -335, width: 1440, height: 1080), CameraView(x: 3700, y: -335, width: 1440, height: 1080)] {
        course.drawBeneath(r, view: v)
        course.drawBehind(r, view: v, alpha: 0.5)
        course.drawFront(r, view: v)
    }
    out["paintedCourse"] = Log.take()
    let p = Player()
    var steps: [[Any]] = []
    for i in 0..<700 {
        course.update(dt: dt)
        switch i {
        case 0: p.x = 2100; p.y = 0; p.grounded = true                 // on the ground right of gap 1
        case 1: p.x = 2000; p.y = 150; p.grounded = false              // in gap 1, from the right
        case 400: p.x = 2300; p.y = 200; p.grounded = false            // below the grass, no gap under her
        case 420: p.levitating = false                                 // a cutscene took her over
        case 450: p.x = 3600; p.y = 0; p.grounded = true; p.supportPlatform = 0   // on an island
        case 460: p.supportPlatform = nil; p.x = 4100                  // back on the ground
        default: break
        }
        course.rescue(p, dt: dt)
        steps.append([i, course.rescuing, d(course.lastGroundX), d(p.x), d(p.y), p.levitating, Log.take()])
    }
    out["courseBranches"] = steps
    withExtendedLifetime(events) {}
}

// MARK: The exit's other branches: the walk-in timeout, carried in from off the island, appearing
// with no drop, appearing twice
do {
    let def = ExitDef(ahead: 1000, surfaceY: -470, swing: 360, period: 7)
    let terrain = Terrain()
    let exit = LevelExit(def: def, effects: Effects(), sound: RecordingSound())
    exit.appear(fromX: 0, terrain: terrain)
    exit.appear(fromX: 5000, terrain: terrain)
    var steps: [[Any]] = [[d(exit.island.middle), terrain.platforms.count]]
    let p = Player()
    for i in 0..<1400 {
        exit.update(dt: dt)
        let i0 = exit.island
        if i < 20 {
            p.x = i0.x - 60; p.y = i0.surfaceY; p.grounded = true
        } else if p.levitating, let fx = p.floatX {
            p.grounded = false
            p.x = toward(p.x, fx, 3)
            p.y = toward(p.y, p.floatY, 3)
        }
        if i == 20 { Log.add(["open", exit.tryOpen(p)]) }
        exit.direct(p, dt: dt)
        steps.append([i, exit.state.rawValue, d(exit.stateTime), d(p.x), d(p.y), p.levitating, Log.take()])
    }
    out["exitWalkInTimeout"] = steps

    let flying = LevelExit(def: def, effects: Effects(), sound: nil)
    flying.appear(fromX: 0, terrain: Terrain())
    let q = Player()
    var carried: [[Any]] = []
    for i in 0..<900 {
        flying.update(dt: dt)
        let i0 = flying.island
        if i < 10 {
            q.x = i0.x + 150; q.y = i0.surfaceY - 100; q.grounded = false
        } else if q.levitating, let fx = q.floatX {
            q.x = toward(q.x, fx, 4)
            q.y = toward(q.y, q.floatY, 4)
        }
        if i == 10 { Log.add(["open", flying.tryOpen(q)]) }
        flying.direct(q, dt: dt)
        carried.append([i, flying.state.rawValue, d(flying.stateTime), d(q.x), d(q.y), flying.standsOn(q), Log.take()])
    }
    out["exitCarriedIn"] = carried

    let still = LevelExit(def: ExitDef(swing: 0, period: 1, placement: .story), effects: Effects(), sound: nil)
    let t2 = Terrain()
    still.appear(at: Vec2(10, -300), terrain: t2)
    still.appear(at: Vec2(900, -900), terrain: t2)
    still.update(dt: dt)
    out["exitNoDrop"] = [still.state.rawValue, t2.platforms.count, d(still.island.middle), d(still.island.surfaceY), d(still.arrivalLift)]
}

// MARK: The walls
do {
    let wall = LeftWall()
    let p = Player()
    var steps: [[Any]] = []
    for i in 0..<400 {
        p.x = Float(i < 200 ? 3 * i : 600 - 7 * (i - 200))
        wall.update(player: p, viewWidth: 1440, dt: dt)
        let view = CameraView(x: p.x + 300, y: -335, width: 1440, height: 1080)
        wall.draw(r, view: view, playerX: p.x)
        steps.append([i, d(p.x), d(wall.furthest), d(wall.wallX), d(wall.nearness(playerX: p.x)), Log.take()])
    }
    out["leftWall"] = steps
    wall.reset(start: 50)
    out["leftWallReset"] = [d(wall.furthest), d(wall.wallX)]

    let walls = SideWalls(playfield: -1440...1440)
    var side: [[Any]] = []
    for i in 0..<300 {
        p.x = Float(-1500 + 11 * i)
        walls.update(player: p, dt: dt)
        walls.draw(r, view: CameraView(x: p.x, y: -400, width: 1440, height: 1080), playerX: p.x)
        side.append([i, d(p.x), d(walls.nearness(playerX: p.x, side: -1)), d(walls.nearness(playerX: p.x, side: 1)), Log.take()])
    }
    out["sideWalls"] = side
    out["sideWallsEdges"] = [d(walls.leftX), d(walls.rightX), d(SideWalls(playfield: -100...900, inset: 20).leftX)]
}

let data = try JSONSerialization.data(withJSONObject: out, options: [.sortedKeys])
try data.write(to: URL(fileURLWithPath: CommandLine.arguments[1]))
}

MainActor.assumeIsolated { try! run() }
