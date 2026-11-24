import Foundation
import simd

// Golden values from the real Swift reading package (SentenceSign, OrbLetter, ReadAlong, WordPick),
// for the TypeScript port's tests. Input: the scenarios generate.ts wrote (the pool's sentences, the
// layouts to fit, the read-along script).
func d(_ f: Float) -> Double { Double(f) }
func col(_ c: Color) -> [Double] { [d(c.r), d(c.g), d(c.b), d(c.a)] }

func callJSON(_ c: Call) -> [Any] {
    if c.kind == "image" {
        return [c.paint ? "paint" : "image", d(c.x), d(c.y), d(c.w), d(c.h), col(c.color), [d(c.uv.x), d(c.uv.y), d(c.uv.z), d(c.uv.w)],
                d(c.param), d(c.rotation)]
    }
    if c.kind == "orb" {
        return ["orb", d(c.x), d(c.y), d(c.w), col(c.color), col(c.core), d(c.coreRatio), d(c.param), Int(c.blend.rawValue)]
    }
    return [Int(c.shape.rawValue), d(c.x), d(c.y), d(c.w), d(c.h), col(c.color), Int(c.blend.rawValue), d(c.param), d(c.rotation)]
}

@MainActor func layoutJSON(_ sign: SentenceSign) -> [String: Any] {
    var letters: [[Double]] = []
    for n in 0..<sign.letterCount {
        let s = sign.slot(n), r = sign.letterRect(n), t = sign.letterTarget(n)
        letters.append([d(s.x), d(s.y), d(r.minX), d(r.minY), d(r.maxX), d(r.maxY), Double(sign.word(ofLetter: n)),
                        Double(sign.index(inWord: n)), Double(sign.letter(n).orbCount), d(t.x), d(t.y)])
    }
    var words: [[Double]] = []
    for w in 0..<sign.wordCount {
        let m = sign.wordMiddle(w)
        words.append([d(sign.wordLeft(w)), d(sign.wordRight(w)), Double(sign.line(ofWord: w)), Double(sign.firstLetter(ofWord: w)),
                      Double(sign.letterCount(ofWord: w)), d(m.x), d(m.y)])
    }
    let m = sign.middle
    return ["lineCount": sign.lineCount, "letterHeight": d(sign.letterHeight), "top": d(sign.top), "lastLineY": d(sign.lastLineY),
            "left": d(sign.left), "right": d(sign.right), "bottom": d(sign.bottom), "orbCount": sign.orbCount,
            "letterCount": sign.letterCount, "wordCount": sign.wordCount, "middle": [d(m.x), d(m.y)], "letters": letters,
            "words": words]
}

@MainActor func letterState(_ sign: SentenceSign) -> [[Double]] {
    (0..<sign.letterCount).map { n in
        let L = sign.letter(n), s = L.swarm
        var sx: Float = 0, sy: Float = 0
        for i in 0..<s.count { sx += s.position[i].x; sy += s.position[i].y }
        let k = Float(max(s.count, 1))
        return [d(s.anchor.x), d(s.anchor.y), d(s.scale), d(s.form), d(L.opacity), d(L.highlight), d(L.flash), d(s.tilt),
                d(sx / k), d(sy / k)]
    }
}

@MainActor func run() throws {
    let args = CommandLine.arguments
    let input = try JSONSerialization.jsonObject(with: Data(contentsOf: URL(fileURLWithPath: args[1]))) as! [String: Any]
    inputPool = input["pool"] as! [String]
    var out: [String: Any] = [:]
    let dt = Float(1.0 / 120.0)

    // MARK: Orb glyphs
    var glyphs: [String: Any] = [:]
    for c in StrokeFont.shared.characters {
        guard let g = OrbGlyphs.layout(c) else { continue }
        glyphs[String(c)] = ["strokePoints": g.strokePoints, "slots": g.slots.map { [d($0.x), d($0.y)] }]
    }
    out["glyphs"] = glyphs

    // MARK: Layouts
    var layouts: [[String: Any]] = []
    for item in input["layouts"] as! [[String: Any]] {
        let sign = SentenceSign()
        if let inset = item["topInset"] as? Double { sign.topInset = Float(inset) }
        if let h = item["maxLetterHeight"] as? Double { sign.maxLetterHeight = Float(h) }
        sign.setSentence(item["words"] as! [String])
        sign.update(dt: dt, viewWidth: Float(item["width"] as! Double))
        var l = layoutJSON(sign)
        l["tallest"] = (1...3).map { d(SentenceSign.tallest(lines: $0, max: sign.maxLetterHeight)) }
        layouts.append(l)
    }
    out["layouts"] = layouts

    // MARK: Orb counts of every pool sentence
    let counter = SentenceSign()
    out["orbCounts"] = inputPool.map { s -> Int in
        counter.setSentence(s.split(separator: " ").map(String.init))
        return counter.orbCount
    }

    // MARK: The toss and the events, step by step, and what is drawn
    do {
        let sign = SentenceSign()
        let words = input["dynamicsWords"] as! [String]
        let width = Float(input["dynamicsWidth"] as! Double)
        sign.setSentence(words)
        sign.update(dt: dt, viewWidth: width)
        sign.toss(fromX: -300, fromY: 420)
        let r = QuadRenderer()
        r.screenWidth = width
        var frames: [[String: Any]] = []
        var counts: [Int] = []
        let record = Set(input["recordSteps"] as! [Int])
        let draws = Set(input["drawSteps"] as! [Int])
        for step in 1...600 {
            switch step {
            case 230: sign.setFocus(letters: 0, count: 1)
            case 250: sign.lit = 0; sign.litCount = 1
            case 300: sign.said(0); sign.lit = -1
            case 320: sign.setFocus(letters: 1, count: 3)
            case 350: sign.touch(1)
            case 360: sign.excite(0)
            case 380: sign.setFocus(word: 1, hint: true)
            case 400: sign.celebrate(1)
            case 420: sign.highlightWord = 3
            case 470: sign.setBlank(5, true); sign.blankOutline = true
            case 500: sign.celebrateAll()
            case 520: sign.reveal(5)
            case 560: sign.hide()
            default: break
            }
            sign.update(dt: dt, viewWidth: width)
            counts.append(sign.particles.count)
            if record.contains(step) {
                var f: [String: Any] = ["step": step, "presence": d(sign.presence), "time": d(sign.time),
                                        "particles": sign.particles.count, "letters": letterState(sign),
                                        "settled": sign.settled, "visible": sign.visible]
                if draws.contains(step) {
                    r.calls = []
                    sign.drawBackdrop(r, alpha: 0.5)
                    let backdrop = r.calls.count
                    sign.draw(r, alpha: 0.5)
                    f["backdrop"] = backdrop
                    f["calls"] = r.calls.map(callJSON)
                    f["glowLayers"] = r.glowLayers
                }
                frames.append(f)
            }
        }
        out["dynamics"] = frames
        out["particleCounts"] = counts
    }

    // MARK: The read-along over a scripted finger
    do {
        let sign = SentenceSign()
        let words = input["readWords"] as! [String]
        sign.setSentence(words)
        sign.update(dt: dt, viewWidth: 1440)
        sign.toss(fromX: 0, fromY: 480)
        while !sign.settled { sign.update(dt: dt, viewWidth: 1440) }
        let reader = ReadAlong(sign: sign)
        var events: [[Any]] = []
        reader.found = { events.append(["found", $0]) }
        reader.swiped = { events.append(["swiped", $0]) }
        var steps: [[Any]] = []
        for cmd in input["readScript"] as! [[Any]] {
            let op = cmd[0] as! String
            var result: Any = NSNull()
            switch op {
            case "begin": reader.begin(word: cmd[1] as! Int, at: cmd[2] as! Double)
            case "stop": reader.stop()
            case "confirm": result = "\(reader.confirm())"
            case "confirmSound": result = "\(reader.confirmSound())"
            case "confirmWord": result = reader.confirmWord()
            case "none": reader.update(aim: nil)
            case "aim":
                // ["aim", letter, dx (× H), dy (× H), pressed, pressLetter, pressDx, pressDy, pressAt]
                let H = sign.letterHeight
                let p = sign.slot(cmd[1] as! Int), q = sign.slot(cmd[5] as! Int)
                let aim = ReadAlong.Aim(x: p.x + Float(cmd[2] as! Double) * H, y: p.y + Float(cmd[3] as! Double) * H,
                                        pressed: cmd[4] as! Bool,
                                        pressX: q.x + Float(cmd[6] as! Double) * H, pressY: q.y + Float(cmd[7] as! Double) * H,
                                        pressAt: cmd[8] as! Double)
                reader.update(aim: aim)
            case "lerp":
                // ["lerp", fromLetter, toLetter, u, pressed, pressLetter, pressDx, pressDy, pressAt]: 0.03 H right
                // of and 0.2 H below the point u of the way between the two letters' slots.
                let H = sign.letterHeight
                let a = sign.slot(cmd[1] as! Int), b = sign.slot(cmd[2] as! Int), q = sign.slot(cmd[5] as! Int)
                let u = Float(cmd[3] as! Double)
                let aim = ReadAlong.Aim(x: a.x + (b.x - a.x) * u + 0.03 * H, y: a.y + (b.y - a.y) * u + 0.2 * H,
                                        pressed: cmd[4] as! Bool,
                                        pressX: q.x + Float(cmd[6] as! Double) * H, pressY: q.y + Float(cmd[7] as! Double) * H,
                                        pressAt: cmd[8] as! Double)
                reader.update(aim: aim)
            case "sky":
                // ["sky", x, y, pressed, pressX, pressY, pressAt]
                reader.update(aim: ReadAlong.Aim(x: Float(cmd[1] as! Double), y: Float(cmd[2] as! Double), pressed: cmd[3] as! Bool,
                                                 pressX: Float(cmd[4] as! Double), pressY: Float(cmd[5] as! Double),
                                                 pressAt: cmd[6] as! Double))
            case "high":
                let y = sign.lastLineY + 2.5 * sign.letterHeight + Float(cmd[1] as! Double)
                reader.update(aim: ReadAlong.Aim(x: 100, y: y, pressed: cmd[2] as! Bool, pressX: 100, pressY: y,
                                                 pressAt: cmd[3] as! Double))
            case "tick": sign.update(dt: dt, viewWidth: 1440)
            default: fatalError("unknown op \(op)")
            }
            let pa: Any = reader.pointAt.map { [d($0.x), d($0.y)] } ?? NSNull()
            let tg: Any = reader.target.map { [d($0.x), d($0.y)] } ?? NSNull()
            steps.append([op, result, "\(reader.step)", reader.word, reader.letter, reader.soundFirst, reader.soundLength,
                          reader.tapped, reader.swipes, reader.reached, reader.lit, reader.soundsSaid, reader.wandUp, pa, tg,
                          sign.lit, sign.litCount, sign.focusWord, sign.focusFirst, sign.focusCount, sign.hintOn,
                          reader.currentLetter, reader.soundCount, reader.wordBeganAt])
        }
        out["readAlong"] = ["steps": steps, "events": events]
    }

    // MARK: The word pick
    do {
        var picks: [[Any]] = []
        for item in input["picks"] as! [[Any]] {
            let id = item[0] as! String
            let words = item[1] as! [String]
            let pieces = (item[2] as! [Int]).map { GapPiece(word: $0, first: 0, text: "x") }
            let p = WordPick.pick(id: id, words: words, pieces: pieces)
            picks.append([p.word, p.choices, p.answerIndex])
        }
        out["wordPick"] = ["vocabulary": WordPick.vocabulary, "picks": picks]
    }

    out["clue"] = try clueScenarios(input["clue"] as! [String: Any])

    let data = try JSONSerialization.data(withJSONObject: out, options: [.sortedKeys])
    try data.write(to: URL(fileURLWithPath: args[2]))
}

// MARK: - The clue things (ClueThings.swift with the real MeadowArt and CloudsArt)

func look(_ j: [String: Any]) -> ThingLook {
    var l = ThingLook(shape: ThingShape.allCases.first { "\($0)" == j["shape"] as! String }!,
                      color: ThingColor.allCases.first { "\($0)" == j["color"] as! String }!)
    l.move = ThingMove.allCases.first { "\($0)" == (j["move"] as? String ?? "still") }!
    l.big = j["big"] as? Bool ?? false
    l.high = j["high"] as? Bool ?? false
    l.sparkles = j["sparkles"] as? Bool ?? false
    l.dots = j["dots"] as? Bool ?? false
    l.hat = j["hat"] as? Bool ?? false
    l.grin = j["grin"] as? Bool ?? false
    l.tooth = j["tooth"] as? Bool ?? false
    l.chick = j["chick"] as? Bool ?? false
    l.dish = j["dish"] as? Bool ?? false
    l.bench = j["bench"] as? Bool ?? false
    return l
}

func lookJSON(_ l: ThingLook) -> [String: Any] {
    ["shape": "\(l.shape)", "color": "\(l.color)", "move": "\(l.move)", "big": l.big, "high": l.high, "sparkles": l.sparkles,
     "dots": l.dots, "hat": l.hat, "grin": l.grin, "tooth": l.tooth, "chick": l.chick, "dish": l.dish, "bench": l.bench]
}

func sightLook(_ s: SkySight) -> ThingLook {
    if case let .toy(l) = s.kind { return l }
    fatalError("not a toy")
}

@MainActor func thingState(_ t: ClueThing) -> [Any] {
    ["\(t.state)", d(t.stateTime), d(t.time), d(t.homeX), d(t.x), d(t.centreY), d(t.halfWidth), t.isActive, t.isOpened,
     d(t.squash.value), d(t.size), d(t.hover), d(t.hopHeight)]
}

@MainActor func clueScenarios(_ input: [String: Any]) throws -> [String: Any] {
    let dt = Float(1.0 / 120.0)
    var out: [String: Any] = [:]
    // The phrases' layouts (every toy phrase of the pool: its look and whether its words name the colour).
    var layouts: [[String: Any]] = []
    for p in input["phrases"] as! [[String: Any]] {
        let target = look(p["look"] as! [String: Any])
        let decoys = Sentences.nearMisses(of: target, namesColor: p["namesColor"] as! Bool).map(SkySight.toy)
        let f = ClueField()
        f.start(PhraseChoice(phrase: Phrase(picture: .toy(target), decoys: decoys)), fromX: 600)
        layouts.append(["decoys": decoys.map { lookJSON(sightLook($0)) }, "targetIndex": f.targetIndex,
                        "things": f.things.map { [d($0.homeX), d($0.phase), $0.isTarget, lookJSON(sightLook($0.sight))] as [Any] }])
    }
    out["layouts"] = layouts

    // Phrase 0's field, step by step: catches, recycling, the reach check.
    do {
        let p = (input["phrases"] as! [[String: Any]])[0]
        let target = look(p["look"] as! [String: Any])
        let decoys = Sentences.nearMisses(of: target, namesColor: p["namesColor"] as! Bool).map(SkySight.toy)
        let effects = Effects()
        let f = ClueField(effects: effects)
        f.start(PhraseChoice(phrase: Phrase(picture: .toy(target), decoys: decoys)), fromX: 600)
        var steps: [[Any]] = []
        for step in 1...720 {
            var wall: Float = -10_000
            if step == 100 { f.catchWrong(f.things[0], playerX: f.things[0].x - 130) }
            if step == 160 { f.bop(f.things[1]) }
            if step >= 300 && step < 400 { wall = f.things[f.targetIndex].homeX - 60 }
            if step == 420 { f.catchRight(f.target!) }
            f.update(dt: dt, wallX: wall)
            if step == 600 { f.burst(f.target!) }
            if step % 20 == 0 || step == 184 || step == 185 || step == 588 || step == 589 {
                let q = f.inFront(x: f.things[2].x - 130, y: 0, facing: 1).map { t in f.things.firstIndex { $0 === t }! } ?? -1
                steps.append([step, f.things.map(thingState), q, effects.events.count])
            }
        }
        out["field"] = ["steps": steps, "events": effects.events]
    }

    // Each look drawn in each state, painted from the real meadow-things atlas.
    do {
        let json = try Data(contentsOf: URL(fileURLWithPath: input["atlasJson"] as! String))
        let size = input["atlasSize"] as! [Int]
        let art = MeadowArt(Atlas(texture: Texture(width: size[0], height: size[1]), json: json))!
        let r = QuadRenderer()
        var draws: [[String: Any]] = []
        for (k, j) in (input["drawLooks"] as! [[String: Any]]).enumerated() {
            let t = ClueThing(sight: .toy(look(j)), x: 300, phase: Float(k) * 0.77)
            var frames: [[Any]] = []
            for step in 1...260 {
                if step == 80 { t.nope() }
                if step == 120 { t.bonk() }
                if step == 180 { t.open() }
                t.update(dt: dt)
                if [30, 61, 90, 130, 200, 250].contains(step) {
                    r.calls = []
                    t.draw(r, dtBack: 0.25 * dt, art: art)
                    frames.append([step, thingState(t), r.calls.map(callJSON)])
                }
            }
            draws.append(["look": lookJSON(look(j)), "frames": frames])
        }
        out["draws"] = draws
        // The bench alone, and SkyFrame.mirrored, MeadowArt.markPoint and CloudsArt.skyFrame/atlasPart.
        r.calls = []
        ClueThing.drawBench(r, art, x: 40, groundY: 0, seatTop: -90, width: 300, alpha: 0.7)
        let hat = art.hat, m = hat.mirrored
        r.skyFrame(art.texture, hat, x: 10, y: 20, scale: 0.5, fromRow: 30, rotation: 0.2, flash: 0.1)
        r.atlasPart(art.texture, m, x: -50, y: 70, width: 120, height: 90, rotation: -0.4, color: .rgba(255, 255, 255, 0.5), flash: 0.3)
        r.atlasPart(art.texture, art.body(.star, .pink), x: 5, y: 6, width: 200, rotation: 1.1, color: .rgba(255, 255, 255, 0.8),
                    paint: .rgba(200, 40, 90, 0.9), lightness: 0.7)
        let mp = art.bench.markPoint(x: 3, y: 4, width: 150, height: 120, rotation: 0.3)
        let mp2 = art.hat.markPoint(x: 3, y: 4, width: 150)
        out["parts"] = ["calls": r.calls.map(callJSON), "markPoints": [[d(mp.x), d(mp.y)], [d(mp2.x), d(mp2.y)]],
                        "mirrored": [d(m.uv.x), d(m.uv.y), d(m.uv.z), d(m.uv.w), d(m.anchor.x), d(m.anchor.y),
                                     m.mark.map { [d($0.x), d($0.y)] } ?? NSNull()],
                        "islands": art.islands.map { [d($0.uv.x), d($0.uv.y), d($0.anchor.x), d($0.anchor.y), d($0.span.x), d($0.span.y)] }]
    }
    return out
}

MainActor.assumeIsolated { try! run() }
