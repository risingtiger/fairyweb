import Foundation
import simd

// Golden runs of the real Swift Level 4 actors, magic and scenery for golden.test.ts, which runs
// the TypeScript through the same calls in the same order. Usage: golden <assets-src> <out.json>
//
// Each scenario scripts its actor step by step at the game's step (`GameLoop.dt`) and records its
// state (`rows`) and what it draws (`quads`, 17 numbers a quad: Stubs.swift), each tagged with the
// step it was taken on. Particle pools are never stepped, so what a spray emitted is drawn where
// it was emitted (`extra`, right after each event).

let args = CommandLine.arguments
let assets = URL(fileURLWithPath: args[1])
let outURL = URL(fileURLWithPath: args[2])
let dt: Float = 1.0 / 120

func d(_ f: Float) -> Double { Double(f) }
func b(_ x: Bool) -> Double { x ? 1 : 0 }

/// A PNG's width and height (its IHDR).
func pngSize(_ path: String) -> (Int, Int) {
    let data = try! Data(contentsOf: assets.appendingPathComponent(path))
    func u32(_ at: Int) -> Int { data[at..<at + 4].reduce(0) { $0 << 8 | Int($1) } }
    return (u32(16), u32(20))
}

/// Every sheet decodes over a 2048 × 2048 stand-in texture (golden.test.ts uses the same size).
@MainActor func sheet(_ name: String, in folder: String? = nil) -> SpriteSheet {
    let data = try! Data(contentsOf: assets.appendingPathComponent("sprites/\(folder ?? name)/\(name).json"))
    return try! SpriteSheet(json: data, texture: Texture(width: 2048, height: 2048))
}

/// An atlas over a texture of its image's size.
@MainActor func atlas(_ name: String) -> SkyAtlas {
    let data = try! Data(contentsOf: assets.appendingPathComponent("sprites/\(name)/\(name).json"))
    let (w, h) = pngSize("sprites/\(name)/\(name).png")
    return SkyAtlas(Atlas(texture: Texture(width: w, height: h), json: data))!
}

@MainActor final class Rec {
    var rows: [[Double]] = []
    var quads: [[Double]] = []
    var extra: [[Double]] = []
    let r = QuadRenderer()
    func row(_ k: Int, _ values: [Double]) { rows.append([Double(k)] + values) }
    func take(_ k: Int) {
        quads.append([Double(k)] + r.quads.map(d))
        r.quads = []
    }
    func takeExtra(_ k: Int) {
        extra.append([Double(k)] + r.quads.map(d))
        r.quads = []
    }
    var json: [String: Any] { ["rows": rows, "quads": quads, "extra": extra] }
}

/// The shared art, decoded once.
@MainActor enum Art {
    static let skyThings = atlas("sky-things")
    static let battleThings = BattleThings(atlas("battle-things"))!
    static let bossThings = BossThings(atlas("boss-things"))!
}
@MainActor var skyThings: SkyAtlas { Art.skyThings }
@MainActor var battleThings: BattleThings { Art.battleThings }
@MainActor var bossThings: BossThings { Art.bossThings }

// MARK: Camera

@MainActor func camera() -> [String: Any] {
    let rec = Rec()
    let cam = BattleCamera(height: 1080, x: 100)
    let target = CameraTarget(x: 0, y: 0)
    for k in 0..<240 {
        cam.target = Vec2(100 + 2.5 * Float(k), 20 * sin(Float(k) * 0.05))
        if k == 150 { cam.reset(x: -500, y: 30) }
        cam.update(dt: dt, target: target)
        let v = cam.frame(alpha: 0.25, aspect: 4.0 / 3.0)
        rec.row(k, [d(cam.centre.x), d(cam.centre.y), d(v.x), d(v.y), d(v.width), d(v.height)])
    }
    return rec.json
}

// MARK: The dragon

let acts: [FightDragon.Act] = [.hidden, .hover, .fly, .windup, .blow, .exhale, .hurt, .defeat, .ejected]

@MainActor func dragon(sheet s: SpriteSheet?, fire: SpriteSheet?, hue: Float, tint: Color, eject: Bool) -> [String: Any] {
    let rec = Rec()
    let dr = FightDragon(sheet: s, fire: fire)
    dr.hue = hue
    dr.tint = tint
    for k in 0..<2100 {
        switch k {
        case 0: dr.put(at: Vec2(400, -50), size: 0.85)
        case 30: dr.windUp(toward: Vec2(-700, 120))
        case 200: dr.blow(for: 1.6)
        case 430: dr.hurt()
        case 450: dr.talking = true
        case 520: dr.talking = false; dr.beaten = true
        case 600: dr.beaten = false; dr.drift(to: Vec2(300, -120), time: 1.0)
        case 760: dr.flashNow()
        case 800: dr.fly(from: Vec2(1600, -200), to: Vec2(450, -60), fromSize: 0.3, toSize: 0.85, time: 2.5, arc: 120)
        case 1150: if eject { dr.eject(to: Vec2(1400, -600), time: 2.8) } else { dr.defeat() }
        case 1600: if eject { dr.put(at: Vec2(300, 0), size: 1.08, facing: 1) }
        case 1700: if eject { dr.hide() }
        default: break
        }
        if k > 30 && k < 200 { dr.aimAt(Vec2(-700 + 2 * Float(k), 120 + Float(k))) }
        dr.update(dt: dt)
        if k % 4 == 0 || (k >= 1150 && k < 1160) {
            let m = dr.mouth, c = dr.chest, f = dr.fireDirection
            let p1 = m + f * 600, p2 = m + f * 1200 + Vec2(0, 200)
            rec.row(k, [Double(acts.firstIndex(of: dr.act)!), d(dr.actTime), d(dr.x), d(dr.y), d(dr.size), d(dr.aim),
                        d(dr.fireOut), d(dr.fade), Double(dr.strokes), Double(dr.reelStep), b(dr.reeling), b(dr.gone),
                        b(dr.busy), b(dr.landed), b(dr.showsBeaten), d(dr.charge), d(m.x), d(m.y), d(c.x), d(c.y),
                        d(dr.fireLength), d(f.x), d(f.y), b(dr.fireHits(p1)), b(dr.fireHits(p2)), b(dr.fireHits(Vec2(-900, 100))),
                        d(dr.ejectProgress), b(dr.visible)])
        }
        if k % 10 == 0 {
            dr.draw(rec.r, alpha: 0.5)
            rec.take(k)
        }
    }
    return rec.json
}

// MARK: Rhonoa

let rhonoaActs: [Rhonoa.Act] = [.fly, .rear, .lunge, .buck, .kick, .cheer]

@MainActor func rhonoa(sheet s: SpriteSheet?) -> [String: Any] {
    let rec = Rec()
    let rh = Rhonoa(sheet: s)
    for k in 0..<1200 {
        switch k {
        case 0: rh.fly(from: Vec2(1500, -300), to: Vec2(300, -100), fromSize: 0.08, toSize: 1, time: 3.4, arc: 200)
        case 450: rh.talking = true
        case 560: rh.talking = false; rh.show(.rear)
        case 640: rh.show(.lunge)
        case 720: rh.show(.buck); rh.facing = -1
        case 780: rh.show(.kick)
        case 840: rh.show(.cheer)
        case 900: rh.show(.fly); rh.fly(to: Vec2(600, -300), time: 1.2, arc: 60)
        case 1000: rh.talking = true
        default: break
        }
        if k >= 420 && k < 700 { rh.hover(at: Vec2(300 + 80 * sin(Float(k) * 0.02), -100)) }
        rh.update(dt: dt)
        let h = rh.hornTip, kh = rh.kickHooves, mk = rh.middle(kickingAt: Vec2(500, -50))
        if k % 2 == 0 { rec.row(k, [d(rh.x), d(rh.y), d(rh.size), d(rh.facing), Double(rhonoaActs.firstIndex(of: rh.act)!), d(rh.progress),
                    b(rh.moving), b(rh.visible), d(h.x), d(h.y), d(kh.x), d(kh.y), d(mk.x), d(mk.y), d(rh.middle.x)]) }
        if k % 20 == 0 {
            rh.draw(rec.r, alpha: 0.5)
            rec.take(k)
        }
    }
    return rec.json
}

// MARK: Pip and the falls

let poses: [BattlePip.Pose] = [.flying, .ready, .throwing, .hurt, .tumbling, .cheering]
let stages: [SkyFall.Stage] = [.dropping, .caught, .carried, .done]

func fallRow(_ f: SkyFall?) -> [Double] {
    guard let f else { return [-1, 0, 0, 0, 0, 0, 0, 0, 0] }
    return [Double(stages.firstIndex(of: f.stage)!), d(f.time), d(f.feet.x), d(f.feet.y), d(f.puff.x), d(f.puff.y), d(f.spin),
            b(f.done), b(f.puffShows)]
}

@MainActor func pip(wings: SpriteSheet?, hover: SpriteSheet?, fight: SpriteSheet?, things: SkyAtlas?, battle: BattleThings?) -> [String: Any] {
    let rec = Rec()
    let elf = Npc(x: -500, facing: 1, terrain: Terrain(), idle: sheet("elf"), moves: sheet("elf-moves", in: "elf"))
    let p = BattlePip(elf: elf, wings: wings, hover: hover, fight: fight)
    var fall: SkyFall?
    var clock: Float = 0
    for k in 0..<1200 {
        clock += dt
        switch k {
        case 0: p.put(at: Vec2(-500, -100))
        case 120: p.fly(to: Vec2(-200, -250), time: 1.0, arc: 80)
        case 300: p.show(.ready)
        case 340: p.show(.throwing)
        case 420: p.show(.flying)
        case 480: p.show(.hurt)
        case 520: fall = SkyFall(from: p.feet); p.show(.tumbling)
        case 1000: p.show(.cheering); p.facesLeft = true
        case 1100: p.facesLeft = false; p.show(.flying)
        default: break
        }
        if k < 300 { p.hold(at: Vec2(-500 + Float(k), -100)) }
        if var f = fall {
            f.step(dt, home: Vec2(-480 + 0.5 * Float(k - 520), -120))
            p.update(dt: dt, carried: f.feet, spin: f.spin)
            fall = f
            if f.done { fall = nil; p.show(.flying) }
        } else {
            p.update(dt: dt)
        }
        let c = p.chest, h = p.hand
        if k % 2 == 0 { rec.row(k, [d(p.x), d(p.y), Double(poses.firstIndex(of: p.pose)!), d(p.poseTime), d(p.home.x), d(p.home.y), d(p.spin),
                    b(p.moving), d(c.x), d(c.y), d(h.x), d(h.y), b(p.paintedTumble), d(p.feet.x)] + fallRow(fall)) }
        if k % 10 == 0 {
            if let f = fall, f.puffShows {
                drawDandypuff(rec.r, things: things, battle: battle, at: f.puff, scale: 0.9, time: clock)
            }
            p.draw(rec.r, alpha: 0.5)
            rec.take(k)
        }
    }
    return rec.json
}

@MainActor func fallAlone() -> [String: Any] {
    let rec = Rec()
    var f = SkyFall(from: Vec2(100, 0), hands: Vec2(0, -330))
    for k in 0..<500 {
        f.step(dt, home: Vec2(-200 + Float(k), -300))
        rec.row(k, fallRow(f))
    }
    return rec.json
}

@MainActor func dandypuffs() -> [String: Any] {
    let rec = Rec()
    let reaches: [Float?] = [nil, 400, 50]
    let arts: [(SkyAtlas?, BattleThings?)] = [(skyThings, battleThings), (nil, battleThings), (nil, nil), (skyThings, nil)]
    var k = 0
    for (things, battle) in arts {
        for reach in reaches {
            for time: Float in [0.3, 2.7] {
                drawDandypuff(rec.r, things: things, battle: battle, at: Vec2(120, -40), scale: 0.9, time: time, alpha: 0.8, reach: reach)
                rec.take(k)
                k += 1
            }
        }
    }
    return rec.json
}

// MARK: The magic

@MainActor func kinds(_ m: BattleMagic) -> Double {
    m.arrivals.reduce(0) { $0 * 3 + ($1 == .star ? 1 : 2) }
}

@MainActor func magic(battle: BattleThings?, magicSheet: SpriteSheet?, star: SpriteSheet?) -> [String: Any] {
    let rec = Rec()
    let effects = Effects()
    let m = BattleMagic(effects: effects, battle: battle, magic: magicSheet, star: star)
    for k in 0..<300 {
        var event = true
        switch k {
        case 10: m.zap(from: Vec2(-300, -100), to: Vec2(400, -50), glow: WandTier.at(3).glow)
        case 40: m.throwStar(from: Vec2(-500, -200), to: Vec2(400, -50))
        case 60: m.throwSeed(from: Vec2(-450, 0), to: Vec2(380, -40))
        case 90: m.fizzle(at: Vec2(-200, -120), glow: WandTier.at(6).glow)
        case 150: m.zap(from: Vec2(-250, -80), to: Vec2(420, -30), glow: WandTier.at(0).glow)
        default: event = false
        }
        if event {
            effects.particles.draw(rec.r)
            rec.takeExtra(k)
        }
        m.update(dt: dt)
        if !m.arrivals.isEmpty {
            effects.particles.draw(rec.r)
            rec.takeExtra(k)
        }
        rec.row(k, [Double(m.shots.count), Double(m.bolts.count), Double(m.bursts.count), kinds(m), b(m.busy),
                    Double(effects.particles.count)])
        if k % 6 == 0 {
            m.draw(rec.r)
            rec.take(k)
        }
    }
    return rec.json
}

@MainActor func wands() -> [String: Any] {
    let rec = Rec()
    var k = 0
    for battle in [nil, battleThings] {
        for tier in -1...7 {
            for glow: Float in [0, 0.5, 1] {
                drawWand(rec.r, battle: battle, tier: tier, grip: Vec2(-100, 40), angle: -0.9, size: 1.3, glow: glow, time: 1.7,
                         alpha: 0.9)
                rec.take(k)
                k += 1
            }
        }
    }
    rec.row(0, [d(wandLength(painted: true, size: 1.3)), d(wandLength(painted: false, size: 0.7))])
    return rec.json
}

// MARK: The gems and the potion

@MainActor func gems(battle: BattleThings?) -> [String: Any] {
    let rec = Rec()
    let effects = Effects()
    let sky = GemSky(effects: effects, battle: battle)
    var clock: Float = 0
    for k in 0..<1100 {
        clock += dt
        let view = CameraView(x: Float(k) * 2.5, y: 0, width: 1440, height: 1080)
        switch k {
        case 0: sky.shower()
        case 300: sky.startField(from: view.x + 900)
        case 800: sky.stopField()
        case 950: sky.clear()
        case 960: sky.shower()
        default: break
        }
        var grabbed: Double = -1
        if [200, 400, 450, 600, 700, 1000].contains(k) {
            if let g = sky.gems.first(where: { !$0.drifting && $0.x < view.x + 0.4 * view.width }) ?? sky.gems.first {
                let p = sky.at(g)
                effects.particles.clear()
                grabbed = b(sky.grab(near: p + Vec2(10, 5), reach: 150))
                effects.particles.draw(rec.r)
                rec.takeExtra(k)
            }
        }
        sky.update(dt: dt, view: view)
        var sx: Float = 0, sy: Float = 0, sk = 0, sa: Float = 0
        for g in sky.gems { sx += g.x; sy += g.y; sk += g.kind; sa += g.age }
        rec.row(k, [Double(sky.gems.count), Double(sky.caught), b(sky.showering), b(sky.spawning), Double(sky.caughtNow.count),
                    d(sx), d(sy), Double(sk), d(sa), Double(effects.particles.count), grabbed])
        if k % 100 == 0 {
            rec.extra.append([Double(-k - 1)] + sky.gems.flatMap {
                [Double($0.kind), d($0.x), d($0.y), d($0.vx), d($0.vy), d($0.phase), d($0.age), b($0.drifting)]
            })
        }
        if k % 50 == 0 {
            let her = sky.gems.first.map { sky.at($0) + Vec2(30, 20) }
            sky.draw(rec.r, her: her, reach: 200, time: clock)
            rec.take(k)
        }
    }
    return rec.json
}

let potionStages: [Potion.Stage] = [.hidden, .appearing, .waiting, .sinking, .popped, .leaving]

@MainActor func potion(battle: BattleThings?) -> [String: Any] {
    let rec = Rec()
    let p = Potion(battle: battle)
    for k in 0..<900 {
        switch k {
        case 0: p.appear(goal: 10, hue: 0.83)
        case 260: p.sink()
        case 600: p.leave()
        case 720: p.appear(goal: 4, hue: 0.3)
        default: break
        }
        if (k >= 30 && k <= 210 && k % 20 == 10) || (k >= 740 && k <= 800 && k % 10 == 0) || k == 300 {
            p.add(from: Vec2(Float(k) - 400, 200))
        }
        p.update(dt: dt)
        let m = p.mouth
        rec.row(k, [Double(potionStages.firstIndex(of: p.stage)!), d(p.stageTime), Double(p.goal), Double(p.count), d(p.level),
                    b(p.full), b(p.visible), b(p.ready), d(m.x), d(m.y)])
        if k % 10 == 0 {
            p.draw(rec.r)
            rec.take(k)
        }
    }
    return rec.json
}

// MARK: The spell

let leavings: [SpellTrail.Leaving] = [.stays, .flying, .falling]

@MainActor func trail() -> [String: Any] {
    let rec = Rec()
    let t = SpellTrail()
    for k in 0..<760 {
        var grew: Double = -1
        if k == 0 { t.begin(at: Vec2(-300, 100)) }
        if k >= 1 && k < 120 { grew = b(t.move(to: Vec2(-300 + 4 * Float(k), 100 + 60 * sin(Float(k) * 0.08)))) }
        if k == 120 { t.flyAway(to: Vec2(0, -300)) }
        if k == 130 { grew = b(t.move(to: Vec2(0, 0))) }
        if k == 260 { t.begin(at: Vec2(100, 0)) }
        if k > 260 && k < 300 { grew = b(t.move(to: Vec2(100 + 3 * Float(k - 260), 2 * Float(k - 260)))) }
        if k == 300 { t.begin(at: Vec2(150, 50)) }
        if k > 300 && k < 340 { grew = b(t.move(to: Vec2(150 - 7 * Float(k - 300), 50 + 9 * Float(k - 300)))) }
        if k == 340 { t.fizzle() }
        if k == 500 { t.begin(at: Vec2(-600, 0)) }
        if k > 500 && k < 700 { grew = b(t.move(to: Vec2(-600 + 60 * Float(k - 500), 40 * sin(Float(k) * 0.1)))) }
        if k == 720 { t.clear() }
        t.update(dt: dt)
        let first = t.points.first?.at ?? Vec2(0, 0), last = t.points.last?.at ?? Vec2(0, 0)
        let seeds = t.points.reduce(Float(0)) { $0 + $1.seed }
        rec.row(k, [Double(t.points.count), Double(leavings.firstIndex(of: t.leaving)!), b(t.isEmpty), b(t.isLeaving), d(first.x),
                    d(first.y), d(last.x), d(last.y), d(seeds), grew])
        if [60, 118, 125, 150, 280, 330, 345, 380, 600, 698].contains(k) {
            t.draw(rec.r, tint: Color.rgb(255, 214, 120))
            rec.take(k)
        }
    }
    return rec.json
}

@MainActor func orb(art: BossThings?) -> [String: Any] {
    let rec = Rec()
    let o = SpellOrb()
    o.at = Vec2(0, -330)
    for k in 0..<700 {
        switch k {
        case 30: o.set(level: 0.25)
        case 90: o.set(level: 0.5)
        case 150: o.set(level: 0.75)
        case 210: o.set(level: 1)
        case 520: o.spent()
        case 600: o.set(level: 1.4)
        default: break
        }
        if k >= 260 && k < 400 { o.charge = min(1, Float(k - 260) / 60) }
        if k >= 400 && k < 520 { o.storm = Float(k - 400) / 120 }
        o.update(dt: dt)
        rec.row(k, [d(o.level), d(o.charge), d(o.storm), d(o.radius)])
        if k % 35 == 0 {
            o.draw(rec.r, art: art, alpha: 0.9)
            rec.take(k)
        }
    }
    return rec.json
}

@MainActor func spellPieces() -> [String: Any] {
    let rec = Rec()
    var k = 0
    for art in [nil, bossThings] {
        for i in 0..<14 {
            RuneGlyphs.draw(rec.r, art: art, i, x: Float(i) * 90 - 600, y: 100, size: 70, rotation: 0.3 * Float(i),
                            color: Color.rgb(200, 170, 255).withAlpha(0.8))
        }
        rec.take(k)
        k += 1
        let storms: [(Float, Float)] = [(0, 0), (0.0005, 1), (0.1, 0.5), (0.3, 1.2), (0.6, 2.0), (1.0, 3.3)]
        for (u, time) in storms {
            drawRuneStorm(rec.r, art: art, orb: Vec2(0, -330), u: u, time: time)
            rec.take(k)
            k += 1
        }
    }
    drawLightning(rec.r, from: Vec2(-300, 50), to: Vec2(250, -180), glow: 60, core: 6, jag: 110, segments: 7, seed: 12345,
                  color: .rgb(190, 150, 255), alpha: 0.7)
    drawLightning(rec.r, from: Vec2(0, 0), to: Vec2(0.5, 0.5), glow: 60, core: 6, jag: 110, segments: 7, seed: 1, color: .rgb(190, 150, 255))
    drawLightning(rec.r, from: Vec2(0, 0), to: Vec2(50, 50), glow: 60, core: 6, jag: 110, segments: 0, seed: 1, color: .rgb(190, 150, 255))
    drawLightning(rec.r, from: Vec2(10, 20), to: Vec2(-400, 300), glow: 22, core: 3, jag: 20, segments: 4, seed: 4_000_000_000,
                  color: .rgb(255, 255, 255), alpha: 1)
    rec.take(k)
    k += 1
    for time: Float in [0, 1.3, 7.9] {
        drawSpellThread(rec.r, from: Vec2(-200, 300), to: Vec2(0, -330), time: time)
        rec.take(k)
        k += 1
    }
    return rec.json
}

// MARK: The sky

@MainActor func sky(layers: Bool, things: SkyAtlas?, width: Float) -> [String: Any] {
    let rec = Rec()
    var textures: [String: Texture] = [:]
    if layers {
        for name in BattleArt.layers {
            let (w, h) = pngSize("scenes/fairyland/\(name).png")
            textures[name] = Texture(width: w, height: h)
        }
    }
    let s = FairylandSky(assets: Assets(textures: textures), things: things)
    for k in 0..<600 {
        s.update(dt: dt)
        if k % 60 == 0 {
            let v = CameraView(x: -1500 + Float(k) * 5, y: 0, width: width, height: 1080)
            s.drawFar(rec.r, view: v)
            s.drawBank(rec.r, view: v)
            s.drawNear(rec.r, view: v)
            rec.take(k)
        }
    }
    rec.row(0, [d(positiveMod(-7.5, 2)), d(positiveMod(7.5, 2)), d(positiveMod(-4, 2))])
    return rec.json
}


// MARK: The final dragon

let beats: [BossScene.Beat] = [.idle, .relief, .hush, .spotted, .dread, .plea, .arrival, .taunt, .spell, .gather, .charge, .storm, .blast,
                               .ouch, .breather, .finale, .done]
let finaleStages: [BossFinale.Stage] = [.idle, .rising, .swoop, .rally, .onThree, .count, .push, .miss, .triumph, .kick, .flung, .huddle,
                                        .celebrate, .fade, .done]
let bossPoses: [BossScene.Pose] = [.free, .cheer, .cast, .release]

/// The final dragon from its first frame (as `DragonStory.skipToTheBoss` begins it) through the talk,
/// two spells (her finger drawing each letter as a circle, the grown-up saying no to the first
/// stroke and yes to the rest), then its finale (a tap too soon, the miss, a tap on three) to the end.
@MainActor func boss(art: BossThings?, finale: FinaleThings?, dragonSheet: SpriteSheet?, rhonoaSheet: SpriteSheet?) -> [String: Any] {
    let rec = Rec()
    let story = DragonStory()
    let scene = BossScene(story: story, art: art, dragonSheet: dragonSheet, rhonoaSheet: rhonoaSheet, finaleArt: finale)
    scene.begin()
    let f = scene.finale
    var now: Double = 0
    var letterClock: Float = 0
    var said = false
    var skipped = false
    var tappedSoon = false
    var tapped = false
    var lastChange = 0
    var lastKey = -1
    for k in 0..<17000 {
        now += Double(dt)
        story.lastNow = now
        var aim: PointerAim?
        if scene.beat == .spell, scene.spells == 0 {
            letterClock += dt
            let u = letterClock - 0.8
            if u > 2.2 {
                letterClock = 0
                if said { story.grownUpOk(scene) } else { said = true; scene.reject() }
            } else if u >= 0, u <= 1.3 {
                let a = u / 1.3 * TAU
                let x = 80 * cos(a) + 150 * Float(scene.letter % 3) - 150, y = 220 * sin(a) - 40
                aim = PointerAim(x: x, y: y, pressX: x, pressY: y, pressed: true, pressedAt: 7)
            }
        } else if scene.beat == .spell, scene.spells == 1, scene.beatTime > 2, !skipped {
            skipped = true
            scene.skipToTheFinale()
        }
        if f.stage == .count, f.misses == 0, !tappedSoon, (f.countTime ?? 0) >= 0.3 {
            tappedSoon = true
            aim = PointerAim(x: 100, y: 100, pressX: 100, pressY: 100, pressed: true, pressedAt: now)
        }
        if f.stage == .count, f.misses == 1, !tapped, (f.countTime ?? 0) >= f.strikeAt - 0.05 {
            tapped = true
            aim = PointerAim(x: 100, y: 100, pressX: 100, pressY: 100, pressed: true, pressedAt: now)
        }
        story.talk.update(dt: dt, now: now)
        scene.update(dt: dt, aim: aim)
        story.dragon.update(dt: dt)
        let key = beats.firstIndex(of: scene.beat)! * 100 + finaleStages.firstIndex(of: f.stage)!
        if key != lastKey { lastKey = key; lastChange = k }
        let rh = scene.rhonoa, dr = story.dragon
        if k % 6 == 0 {
            rec.row(k, [Double(beats.firstIndex(of: scene.beat)!), d(scene.beatTime), d(scene.gloom), Double(scene.spells), Double(scene.letter), b(scene.drawing),
                        d(scene.orb.level), d(scene.orb.charge), d(scene.orb.storm), d(scene.orb.radius), Double(scene.trail.points.count),
                        Double(finaleStages.firstIndex(of: f.stage)!), d(f.stageTime), Double(f.misses), b(f.struck), b(f.assisted),
                        d(f.countTime ?? -1), d(f.flash), d(rh.x), d(rh.y), d(rh.size), d(rh.facing),
                        Double(rhonoaActs.firstIndex(of: rh.act)!), Double(acts.firstIndex(of: dr.act)!), d(dr.x), d(dr.y), d(dr.size),
                        b(dr.beaten), b(dr.talking), d(scene.whiteout), b(scene.wantsStrike), b(scene.holdsHer),
                        Double(bossPoses.firstIndex(of: scene.pose)!), Double(story.effects.particles.count), Double(story.sounds.count),
                        Double(story.voice.lines.count), b(story.hudModel.caption != nil), Double(story.hudModel.spellLetter),
                        b(story.hudModel.spellWord != nil), b(story.friendAttacking)])
        }
        if k % 720 == 0 || k - lastChange == 60 {
            let v = CameraView(x: 0, y: 0, width: story.viewWide, height: DragonStory.Tuning.viewHeight)
            rec.r.setView(v)
            scene.drawGloom(rec.r, view: v)
            f.drawBehindCast(rec.r)
            rh.draw(rec.r, alpha: 0.5)
            dr.draw(rec.r, alpha: 0.5)
            rec.r.setView(CameraView(x: 0, y: 0, width: rec.r.screenWidth, height: 1080))
            scene.drawScreen(rec.r)
            rec.take(k)
        }
        if scene.finished { break }
    }
    rec.extra.append(story.sounds.flatMap { $0 })
    var json = rec.json
    json["voice"] = story.voice.lines
    return json
}

extension DragonStory {
    /// The grown-up's ✓ as the story passes it on in the boss phase.
    func grownUpOk(_ b: BossScene) { b.accept() }
}

// MARK: The art's frames

func frameRow(_ f: SkyFrame?) -> [Double] {
    guard let f else { return [-1] }
    return [d(f.uv.x), d(f.uv.y), d(f.uv.z), d(f.uv.w), d(f.w), d(f.h), d(f.anchor.x), d(f.anchor.y), d(f.span.x), d(f.span.y)]
}

@MainActor func art() -> [String: Any] {
    let rec = Rec()
    let t = battleThings
    let finale = FinaleThings(atlas("finale-things"))!
    let lists: [[SkyFrame?]] = [
        t.wands, t.gems, [t.gemGlint, t.bottle, t.liquid, t.cork], t.puffs, t.bolts, t.bursts, t.sparks, t.seeds, t.pops,
        t.koStars, t.defeatBursts,
        bossThings.orbs, bossThings.runes, [bossThings.circle], bossThings.bolts, bossThings.bursts,
        [finale.shield], finale.shards, [finale.starOff], finale.stars, [finale.sigil, finale.puff, finale.kick, finale.beam],
    ]
    for (i, list) in lists.enumerated() { rec.row(i, list.flatMap(frameRow)) }
    rec.extra.append([b(BattleThings(nil) == nil), b(BossThings(nil) == nil), b(FinaleThings(nil) == nil)])
    return rec.json
}

@MainActor func run() {
    precondition(dt == GameLoop.dt)
    var out: [String: Any] = [:]
    out["camera"] = camera()
    out["dragonStandIn"] = dragon(sheet: nil, fire: nil, hue: 0.34, tint: .WHITE, eject: false)
    out["dragonArt"] = dragon(sheet: sheet("dragon-fight"), fire: sheet("fire"), hue: 0.34, tint: .WHITE, eject: false)
    out["dragonRed"] = dragon(sheet: sheet("dragon-fight"), fire: nil, hue: 0, tint: .WHITE, eject: false)
    out["boss"] = dragon(sheet: sheet("boss-dragon"), fire: sheet("fire"), hue: 0, tint: .rgba(120, 90, 160, 0.9), eject: true)
    out["bossStandIn"] = dragon(sheet: nil, fire: nil, hue: 0.76, tint: .WHITE, eject: true)
    out["rhonoaArt"] = rhonoa(sheet: sheet("rhonoa"))
    out["rhonoaStandIn"] = rhonoa(sheet: nil)
    out["pipArt"] = pip(wings: sheet("pip-wings-emerald"), hover: sheet("pip-hover"), fight: sheet("pip-fight"), things: skyThings,
                        battle: battleThings)
    out["pipHover"] = pip(wings: sheet("pip-wings-emerald"), hover: sheet("pip-hover"), fight: nil, things: nil, battle: battleThings)
    out["pipBare"] = pip(wings: nil, hover: nil, fight: nil, things: nil, battle: nil)
    out["fall"] = fallAlone()
    out["dandypuffs"] = dandypuffs()
    out["magicArt"] = magic(battle: battleThings, magicSheet: sheet("magic"), star: sheet("magic-star"))
    out["magicBare"] = magic(battle: nil, magicSheet: nil, star: nil)
    out["wands"] = wands()
    out["gemsArt"] = gems(battle: battleThings)
    out["gemsBare"] = gems(battle: nil)
    out["potionArt"] = potion(battle: battleThings)
    out["potionBare"] = potion(battle: nil)
    out["trail"] = trail()
    out["orbArt"] = orb(art: bossThings)
    out["orbBare"] = orb(art: nil)
    out["spell"] = spellPieces()
    out["skyPainted"] = sky(layers: true, things: skyThings, width: 1920)
    out["skyShapes"] = sky(layers: false, things: skyThings, width: 1440)
    out["skyBare"] = sky(layers: false, things: nil, width: 1440)
    out["art"] = art()
    out["bossBare"] = boss(art: nil, finale: nil, dragonSheet: nil, rhonoaSheet: nil)
    out["bossArt"] = boss(art: bossThings, finale: FinaleThings(atlas("finale-things")), dragonSheet: sheet("boss-dragon"),
                          rhonoaSheet: sheet("rhonoa"))
    let data = try! JSONSerialization.data(withJSONObject: out)
    try! data.write(to: outURL)
}

MainActor.assumeIsolated { run() }
