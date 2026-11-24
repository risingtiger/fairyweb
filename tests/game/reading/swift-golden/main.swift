import Foundation
import simd

// Golden values from the real Swift reading package (SentenceSign, OrbLetter, ReadAlong, WordPick),
// for the TypeScript port's tests. Input: the scenarios generate.ts wrote (the pool's sentences, the
// layouts to fit, the read-along script).
func d(_ f: Float) -> Double { Double(f) }
func col(_ c: Color) -> [Double] { [d(c.r), d(c.g), d(c.b), d(c.a)] }

func callJSON(_ c: Call) -> [Any] {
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

    let data = try JSONSerialization.data(withJSONObject: out, options: [.sortedKeys])
    try data.write(to: URL(fileURLWithPath: args[2]))
}

MainActor.assumeIsolated { try! run() }
