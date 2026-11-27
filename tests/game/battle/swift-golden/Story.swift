import Foundation
import simd

// The part of `DragonStory` the final dragon's scene (`BossScene`, `BossFinale`) leans on, cut down to
// what golden.test.ts's TypeScript run does with the real story: no story step runs, so she stays
// where `layOut` put her (her feet at `herSpot`, facing right, her wand held out the stand-in's way:
// no fight frames headless), Twinkle at `twinkleSpot`, Pip put at `pipSpot` (the real `BattlePip`),
// the real dragon, talk runner, effects, magic and star, the story's own random numbers for its
// fireworks. Each hook does exactly what the real story's does to anything the scene reads or the
// test records (the sounds, the particles, the magic); hooks that only move people the test never
// steps (the friends' glides, hers) only remember that she glides, as the real story would say.

/// The sounds by name, in AudioMix.swift's order (the test records their indices).
enum SoundName: String, CaseIterable {
    case jump, land, landStep, step, run, attack, star, wings, hurt, stomp, toss, collect, zap, fizzle, boom, roar, inhale, fire,
         flap, dragonHurt, fall, victory, gem, potion, whoosh, wind, magic, `throw`, suspense
}

enum AudioMix {
    enum Voice { static let folder = "voice" }
}

protocol VoicePlayer: AnyObject {
    func say(_ name: String, now: Double)
    func skip()
    var isTalking: Bool { get }
}

@MainActor final class RecordingVoice: VoicePlayer {
    var lines: [String] = []
    func say(_ name: String, now: Double) { lines.append(name) }
    func skip() {}
    var isTalking: Bool { false }
}

/// The HUD's part the scene writes.
@MainActor final class HudModel {
    var spellWord: String?
    var spellLetter = 0
    var caption: String?
    var captionWho: String?
}

@MainActor final class DragonStory {
    enum Tuning {
        static let viewHeight: Float = 1080 * 1.55
        static let herSpot = Vec2(0.2, 0.1)
        static let twinkleSpot = Vec2(0.1, -0.13)
        static let pipSpot = Vec2(0.11, 0.36)
        static let dragonSpot = Vec2(0.75, -0.06)
        static let dragonSize: Float = 0.85
        static let chest: Float = 160
        static let grip = Vec2(72, -6)
        static let wandSize: Float = 1.1
        static let friendInFor: Float = 0.9
        static let friendThrowAt: Float = 1.15
        static let friendBackAt: Float = 2.3
        static let friendTurnFor: Float = 3.3
        static let rhonoaFarSize: Float = 0.2
    }

    let effects = Effects()
    let dragon = FightDragon(sheet: nil, fire: nil)
    let voice = RecordingVoice()
    let talk: TalkRunner
    let star = Sidekick()
    let pip: BattlePip
    let magic: BattleMagic
    let hudModel = HudModel()
    var hud: HudModel? { hudModel }
    var wandTier = WandTier.count - 1
    var lastNow: Double = 0
    var friendAttacking = false
    var herPin: Vec2?
    var sounds: [[Double]] = []
    private let aspect: Float = 4.0 / 3.0
    private let camX: Float = 0
    private var rng = Rng(seed: 4404)
    private var wandShow: Float = 0
    private var gliding = false
    private var friendIsTwinkle = true
    private var friendThrew = false

    init() {
        talk = TalkRunner(voice: voice)
        magic = BattleMagic(effects: effects, battle: nil, magic: nil, star: nil)
        pip = BattlePip(elf: Npc(x: -900, facing: 1, terrain: Terrain()), wings: nil, hover: nil, fight: nil)
        let her = spot(Tuning.herSpot)
        feetX = her.x
        feetY = her.y
        pip.put(at: spot(Tuning.pipSpot))
        dragon.put(at: spot(Tuning.dragonSpot), size: Tuning.dragonSize)
        dragon.hue = 0
    }

    private var feetX: Float = 0, feetY: Float = 0

    var viewWide: Float { Tuning.viewHeight * aspect }
    func spot(_ f: Vec2) -> Vec2 { Vec2(camX - viewWide / 2 + f.x * viewWide, f.y * Tuning.viewHeight) }
    func toScreen(_ p: Vec2) -> Vec2 {
        let k = 1080 / Tuning.viewHeight
        return Vec2((p.x - camX) * k, p.y * k)
    }
    func fromScreen(_ p: Vec2) -> Vec2 {
        let k = Tuning.viewHeight / 1080
        return Vec2(camX + p.x * k, p.y * k)
    }

    /// Her wand held out in front (no fight frames headless; she hasn't waved it: the resting swing).
    private var grip: Vec2 { Vec2(feetX + Tuning.grip.x, feetY - Tuning.chest + Tuning.grip.y) }
    private var angle: Float { -0.3 }
    var wandTip: Vec2 { grip + Vec2(cos(angle), sin(angle)) * (0.78 * wandLength(painted: false, size: Tuning.wandSize)) }
    var herMagicPoint: Vec2 { wandShow > 0 ? wandTip : grip }

    func play(_ name: SoundName, volume: Float = 1, rate: Float = 1) {
        sounds.append([Double(SoundName.allCases.firstIndex(of: name)!), Double(volume), Double(rate)])
    }

    func firework() {
        let h = Tuning.viewHeight, w = h * aspect
        effects.firework(x: camX + rng.spread(0.42 * w), y: rng.range(-0.42, 0.1) * h, size: 1.5)
        play(.star, volume: 0.25, rate: rng.range(0.9, 1.3))
    }

    func friendsCheer(_ on: Bool) { pip.show(on ? .cheering : .flying) }
    func friendsReady() { pip.show(.ready) }
    func friendsStrike() { pip.show(.throwing) }
    func friendsKnockedBack() { pip.show(.hurt) }
    var twinkleHands: Vec2 {
        let t = spot(Tuning.twinkleSpot)
        return Vec2(t.x + 239 * TwinkleFairy.Tuning.scale, t.y - 345 * TwinkleFairy.Tuning.scale)
    }
    func magicFizzle() { magic.fizzle(at: wandTip, glow: WandTier.at(wandTier).glow) }
    func pipFacesLeft(_ on: Bool) { pip.facesLeft = on }
    func sendFriends(twinkle t: Vec2, pip p: Vec2, time: Float) { pip.fly(to: p, time: time, arc: 40) }
    func showWand(for seconds: Float) { wandShow = max(wandShow, seconds) }
    func shake(_ by: Float) {}
    func bringHerToHerPlace() { glideHer(to: spot(Tuning.herSpot), time: 1.0, arc: 30) }
    func glideHer(to: Vec2, time: Float, arc: Float = 0) {
        herPin = nil
        gliding = true
    }
    var herGliding: Bool { gliding }

    func startFriendAttack(twinkle isTwinkle: Bool) {
        friendIsTwinkle = isTwinkle
        friendThrew = false
        if !isTwinkle { pip.fly(to: dragon.chest + Vec2(-660, 240), time: Tuning.friendInFor, arc: 60) }
        play(.wings, volume: 0.35, rate: 1.2)
    }

    func stepFriendAttack(_ t: Float) {
        if friendIsTwinkle {
            if !friendThrew, t >= Tuning.friendThrowAt {
                friendThrew = true
                magic.throwStar(from: twinkleHands, to: dragon.chest)
                play(.throw, volume: 0.7)
                play(.attack, volume: 0.5, rate: 1.2)
            }
            return
        }
        if !friendThrew, t >= Tuning.friendInFor, pip.pose != .throwing { pip.show(.throwing) }
        if !friendThrew, t >= Tuning.friendThrowAt {
            friendThrew = true
            magic.throwSeed(from: pip.hand, to: dragon.chest)
            play(.throw, volume: 0.7)
        }
        if t >= Tuning.friendBackAt, pip.pose == .throwing {
            pip.show(.flying)
            pip.fly(to: spot(Tuning.pipSpot), time: Tuning.friendInFor, arc: 40)
        }
    }
}

/// InputState.swift's pointer aim (screen units), as the scene reads it.
struct PointerAim: Sendable {
    var x: Float, y: Float, pressX: Float, pressY: Float
    var pressed: Bool
    var pressedAt: Double
}
