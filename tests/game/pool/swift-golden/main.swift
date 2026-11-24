import Foundation
import simd

// Golden values from the real Swift pool, for the TypeScript port's tests (tests/game/pool/).
// Arguments: the sky-sights atlas JSON, its texture's width and height, the output folder.

func d(_ f: Float) -> Double { Double(f) }
func piece(_ p: GapPiece) -> String { "\(p.word):\(p.first):\(p.text)" }
func pieces(_ ps: [GapPiece]) -> String { ps.map(piece).joined(separator: " ") }

/// A picture in one line: its kind and parts, then its tint (or -), partner (1/0) and move.
func sightCode(_ s: SkySight) -> String {
    func figure(_ f: Figure) -> String { "\(f.thing.rawValue),\(f.tint.map { "\($0)" } ?? "-"),\(f.size)" }
    var kind: String
    switch s.kind {
    case let .seated(c, seat): kind = "seated \(c),\(seat)"
    case let .toy(l):
        let flags = [l.big, l.high, l.sparkles, l.dots, l.hat, l.grin, l.tooth, l.chick, l.dish, l.bench].map { $0 ? "1" : "0" }
        kind = "toy \(l.shape),\(l.color),\(l.move),\(flags.joined())"
    case let .one(f): kind = "one \(figure(f))"
    case let .two(a, r, b): kind = "two \(figure(a)) \(r) \(figure(b))"
    default: kind = "\(s.kind)"
    }
    let tint = s.tint.map { c in [c.rgba.x, c.rgba.y, c.rgba.z, c.rgba.w].map { String(format: "%.4f", $0) }.joined(separator: ",") } ?? "-"
    return "\(kind) / \(tint) / \(s.partner ? 1 : 0) / \(s.move.rawValue)"
}

func choiceJSON(_ c: PhraseChoice) -> String { "\(c.phrase.id)|\(c.variant)|\(pieces(c.pieces))" }

@MainActor func run() throws {
    let args = CommandLine.arguments
    let atlasJSON = try Data(contentsOf: URL(fileURLWithPath: args[1]))
    let tw = Int(args[2])!, th = Int(args[3])!
    let outDir = args[4]
    var out: [String: Any] = [:]

    // MARK: The phrases
    out["phrases"] = Phrases.all.map { p -> [String: Any] in
        ["id": p.id, "variants": p.variants, "difficulty": p.difficulty, "hint": p.hint, "picture": sightCode(p.picture),
         "decoys": p.decoys.map(sightCode),
         "differences": p.decoys.map { $0.differences(from: p.picture) }]
    }
    out["tables"] = ["toys": Phrases.toys.count, "perches": Phrases.perches.count, "sights": Phrases.sights.count,
                     "newOnes": Phrases.newOnes.count, "newerOnes": Phrases.newerOnes.count, "newestOnes": Phrases.newestOnes.count]
    // Each phrase's picture against the next one's (another kind or another thing).
    out["crossDifferences"] = Phrases.all.indices.map { i in
        Phrases.all[i].picture.differences(from: Phrases.all[(i + 1) % Phrases.all.count].picture)
    }
    out["sentences"] = Phrases.toys.map { p -> [String: Any] in
        guard case let .toy(l) = p.picture.kind else { return [:] }
        return ["name": l.name, "target": l.targetText, "decoy": l.decoyText, "flags": l.flagWords,
                "describe": Sentences.describe(l), "nearMissesNamed": Sentences.nearMisses(of: l, namesColor: true).map(\.decoyText),
                "nearMissesUnnamed": Sentences.nearMisses(of: l, namesColor: false).map(\.decoyText)]
    }

    // MARK: The words
    out["marks"] = PhraseWords.marks
    var sounds: [String: [String]] = [:]
    for w in Array(PhraseWords.marks.keys) + ["Red", "Sing,", "the", "xylophone", "Can?", "OWL"] {
        sounds[w] = PhraseWords.sounds(of: w).map { "\($0.first):\($0.text)" }
    }
    out["sounds"] = sounds
    out["allSounds"] = PhraseWords.allSounds
    var candidates: [String: String] = [:]
    for p in Phrases.all { for v in p.variants.indices { candidates[p.variants[v]] = pieces(PhraseWords.candidates(p.words(v))) } }
    out["candidates"] = candidates
    var anyPieces: [String: [String]] = [:]
    for seed in UInt32(1)...3 {
        var rng = Rng(seed: seed)
        var list: [String] = []
        for p in Phrases.all {
            for v in p.variants.indices {
                for count in [PhrasePool.fewGaps, PhrasePool.moreGaps, 2...2] {
                    list.append(pieces(PhraseWords.pieces(for: p.words(v), count: count, rng: &rng)))
                }
            }
        }
        anyPieces["\(seed)"] = list
    }
    out["pieces"] = anyPieces
    let soundSets: [[String]] = [["i"], ["a", "o"], ["sh", "ch", "th"], ["ee", "oo", "ow", "ing"], PhraseWords.allSounds]
    out["soundSets"] = soundSets
    var soundPieces: [String: [String]] = [:]
    for seed in UInt32(1)...2 {
        var rng = Rng(seed: seed)
        var list: [String] = []
        for set in soundSets {
            for p in Phrases.all {
                for v in p.variants.indices {
                    list.append(pieces(PhraseWords.pieces(for: p.words(v), count: 2...2, sounds: Set(set), rng: &rng)))
                }
            }
        }
        soundPieces["\(seed)"] = list
    }
    out["soundPieces"] = soundPieces

    // MARK: Marked sentences and the gap rules
    var inputs: [String] = []
    for key in PhraseWords.marks.keys.sorted() { inputs.append(contentsOf: PhraseWords.marks[key]!) }
    inputs += ["A B[i]g Pink [B]all", "T[oo][th]", "[Sh]ip", "S[h]ip", "[S]ky", "St[a]r", "B[a]ll", "Sh[i]nes", "R[e]d", "R[ed]",
               "L[e]af", "Fl[ow]er", "[I]n", "[The] [b]ox", "[Th]e B[o]x", "D[o]wn  [u]p", "[]Zip [z]ip", "S[un]", "[Bi]g", "B[ig]",
               "Wh[i]te [x]", "Mo[o]n", "Tr[u]ck", "[d][u][ck] [d]u[ck]", "Gl[a]ss B[e]lls", "J[u]mp[ed]", "R[ed]s", "H[o]p[s]",
               "[a] [b] [c] [d] [e]", "C[u]pc[a]ke"]
    out["marked"] = inputs.map { s -> [String: Any] in
        let m = MarkedSentence(s)
        return ["in": s, "words": m.words, "pieces": pieces(m.pieces), "text": m.text,
                "letters": pieces(m.pieces(grouped: false)), "runs": m.runs.map { [$0.text, $0.missing ? "1" : "0"] },
                "problems": GapRules.problems(with: m), "problems3": GapRules.problems(with: m, maxLetters: 3)]
    }
    out["alwaysOneSound"] = GapRules.alwaysOneSound
    // The words read on sight (a `Set`: sorted here; generate.ts adds the order the source lists them in).
    out["trickyWords"] = GapRules.trickyWords.sorted()

    // MARK: Picking
    var picks: [String: [String]] = [:]
    func record(_ name: String, _ s: PhraseSettings, _ cs: [PhraseChoice]) {
        picks[name, default: []].append(contentsOf: cs.map(choiceJSON))
        picks[name + " recent"] = s.recent
    }
    for seed in UInt32(1)...12 {
        let s = PhraseSettings(seed: seed)
        record("seed \(seed)", s, PhrasePool.pick(6, settings: s, mode: .wholeSentence, gaps: PhrasePool.fewGaps))
        record("seed \(seed)", s, PhrasePool.pick(5, settings: s, mode: .fillGaps, gaps: PhrasePool.moreGaps))
    }
    do {
        let s = PhraseSettings(seed: 6)
        s.sounds = ["oo"]
        for _ in 0..<5 { record("oo", s, PhrasePool.pick(4, settings: s, mode: .fillGaps, gaps: PhrasePool.moreGaps)) }
        for _ in 0..<2 { record("oo", s, PhrasePool.pick(4, settings: s, mode: .wholeSentence, gaps: PhrasePool.fewGaps)) }
    }
    do {
        let s = PhraseSettings(seed: 7)
        s.sounds = ["sh", "ch", "th", "ing"]
        for _ in 0..<3 { record("digraphs", s, PhrasePool.pick(5, settings: s, mode: .fillGaps, gaps: PhrasePool.moreGaps)) }
        for _ in 0..<2 { record("digraphs", s, PhrasePool.pick(5, settings: s, mode: .wholeSentence, gaps: PhrasePool.fewGaps)) }
    }
    do {
        let s = PhraseSettings(seed: 11)
        s.setWeight(10, for: Phrases.all[10].id)
        s.setWeight(-10, for: Phrases.all[20].id)
        s.setWeight(4, for: Phrases.all[30].id)
        for _ in 0..<40 { record("weights", s, [PhrasePool.pickOne(settings: s, mode: .wholeSentence, gaps: PhrasePool.fewGaps)!]) }
    }
    do {
        let s = PhraseSettings(seed: 2)
        s.setDifficulty(from: 5, to: 6)
        s.setDifficulty(9, for: Phrases.phrase(byId: "a-cow-on-a-box")!)
        for _ in 0..<10 { record("range", s, PhrasePool.pick(4, settings: s, mode: .wholeSentence, gaps: PhrasePool.fewGaps)) }
        s.setDifficulty(from: 9, to: 9)
        record("range", s, PhrasePool.pick(3, settings: s, mode: .wholeSentence, gaps: PhrasePool.fewGaps))
    }
    do {
        let s = PhraseSettings(seed: 4)
        for p in Phrases.toys { s.setUsed(false, for: p.id) }
        for _ in 0..<10 { record("toys off", s, PhrasePool.pick(5, settings: s, mode: .wholeSentence, gaps: PhrasePool.fewGaps)) }
    }
    do {
        let off = PhraseSettings(seed: 1)
        for p in Phrases.all { off.setUsed(false, for: p.id) }
        record("all off", off, PhrasePool.pick(3, settings: off, mode: .fillGaps, gaps: PhrasePool.moreGaps))
        record("all off", off, [PhrasePool.pickOne(settings: off, mode: .wholeSentence, gaps: PhrasePool.fewGaps)!])
        let range = PhraseSettings(seed: 2)
        range.setDifficulty(from: 10, to: 10)
        for p in Phrases.toys { range.setUsed(false, for: p.id) }
        record("no range", range, PhrasePool.pick(4, settings: range, mode: .wholeSentence, gaps: PhrasePool.fewGaps))
        let sounds = PhraseSettings(seed: 3)
        sounds.sounds = ["xyz"]
        sounds.setDifficulty(from: 2, to: 2)
        record("no sounds", sounds, PhrasePool.pick(3, settings: sounds, mode: .fillGaps, gaps: PhrasePool.moreGaps))
    }
    do {
        let s = PhraseSettings(seed: 5)
        let first = PhrasePool.pick(4, settings: s, mode: .fillGaps, gaps: PhrasePool.moreGaps)
        record("refresh", s, first)
        let others = Set(first.map(\.phrase.id))
        record("refresh", s, [PhrasePool.refresh(first[0], settings: s, mode: .fillGaps, gaps: PhrasePool.moreGaps, avoiding: others)])
        s.setUsed(false, for: first[0].phrase.id)
        for _ in 0..<5 {
            record("refresh", s, [PhrasePool.refresh(first[0], settings: s, mode: .fillGaps, gaps: PhrasePool.moreGaps, avoiding: others)])
        }
        s.setUsed(true, for: first[0].phrase.id)
        let dd = s.difficulty(of: first[0].phrase)
        s.setDifficulty(from: dd == 10 ? 1 : dd + 1, to: 10)
        record("refresh", s, [PhrasePool.refresh(first[0], settings: s, mode: .wholeSentence, gaps: PhrasePool.fewGaps)])
        let all = PhraseSettings(seed: 6)
        let box = PhrasePool.choice(forId: "a-box-that-spins", settings: all)!
        record("refresh box", all, [box])
        all.sounds = ["ing", "i"]
        record("refresh box", all, [PhrasePool.refresh(box, settings: all, mode: .fillGaps, gaps: PhrasePool.moreGaps)])
        record("refresh box", all, [PhrasePool.repick(box, settings: all, gaps: PhrasePool.moreGaps)])
        all.sounds = ["oo"]
        record("refresh box", all, [PhrasePool.refresh(box, settings: all, mode: .fillGaps, gaps: PhrasePool.moreGaps)])
    }
    do {
        let s = PhraseSettings(seed: 1)
        var ids: [String] = []
        for id in ["a-hat-on-a-pig", "a-spinning-box", "fly-up-and-get-the-wings", "sing-bird-sing", "can-the-bird-sing"] {
            ids.append(PhrasePool.choice(forId: id, settings: s).map(choiceJSON) ?? "none")
        }
        picks["choiceForId"] = ids
    }
    do {
        let s = PhraseSettings(seed: 8)
        let first = PhrasePool.pick(5, settings: s, mode: .wholeSentence, gaps: PhrasePool.fewGaps)
        record("avoiding", s, first)
        for _ in 0..<20 {
            record("avoiding", s, [PhrasePool.pickOne(settings: s, mode: .wholeSentence, gaps: PhrasePool.fewGaps,
                                                      avoiding: Set(first.map(\.phrase.id)))!])
        }
        for _ in 0..<10 { record("avoiding", s, PhrasePool.pick(5, settings: s, mode: .wholeSentence, gaps: PhrasePool.fewGaps)) }
    }
    do {
        let s = PhraseSettings(seed: 9)
        let phrase = Phrases.phrase(byId: "the-dancing-doll-on-top-the-box")!
        record("orders", s, (0..<30).map { _ in PhrasePool.choice(phrase, settings: s, mode: .wholeSentence, gaps: PhrasePool.fewGaps) })
    }
    out["picks"] = picks
    out["sentenceOptions"] = PhrasePool.sentenceOptions.map { [$0.id, $0.text, $0.hint] }

    // MARK: Layout, extents, hangs, moves
    func layoutJSON(_ l: SkySights.Layout) -> [Double] {
        let b = l.b ?? SkySights.Spot(u: 0, v: 0, k: 1)
        return [d(l.a.u), d(l.a.v), d(l.a.k), l.b == nil ? 0 : 1, d(b.u), d(b.v), d(b.k), l.bFirst ? 1 : 0, d(l.travel),
                d(l.clear), d(l.width), d(l.top), d(l.hold)]
    }
    var shapes: [[String: Any]] = []
    for p in Phrases.all {
        for sight in [p.picture] + p.decoys {
            let e = SkySights.extent(sight)
            let h0 = SkySights.hang(sight, stacked: false), h1 = SkySights.hang(sight, stacked: true)
            shapes.append(["layout": layoutJSON(SkySights.layout(sight, stacked: false)),
                           "stackedLayout": layoutJSON(SkySights.layout(sight, stacked: true)),
                           "extent": [d(e.x), d(e.y)], "hang": [d(h0.top), d(h0.hold)], "stackedHang": [d(h1.top), d(h1.hold)]])
        }
    }
    out["shapes"] = shapes
    var things: [String: Any] = [:]
    for t in Thing.allCases {
        let s = SkySights.size(of: t)
        things[t.rawValue] = [d(s.x), d(s.y), d(SkySights.top(of: t)), d(SkySights.sink(of: t)), SkySights.facesPartner(t) ? 1 : 0]
    }
    out["things"] = things
    let times: [Float] = [0, 0.05, 0.13, 0.37, 0.5, 0.61, 0.72, 0.9, 1.234, 1.5, 1.7, 2.05, 2.7, 3.33, 5.5, 7.77, 12.3]
    out["times"] = times.map(d)
    var poses: [String: [[Double]]] = [:]
    for m in Motion.allCases {
        var list: [[Double]] = []
        for t in times {
            for (h, travel, clear) in [(Float(100), Float(0), Float(0)), (150, 200, 80), (220, 140, 10)] {
                let p = m.pose(t, height: h, travel: travel, clear: clear)
                list.append([d(p.du), d(p.dv), d(p.turn), d(p.pivot), d(p.kx), d(p.ky), p.flip ? 1 : 0])
            }
        }
        poses[m.rawValue] = list
    }
    out["poses"] = poses
    out["motionFunctions"] = times.map { t -> [Double] in
        [d(Motion.zoomOffset(t)), d(Motion.zoomHeading(t)), Motion.aroundBehind(t) ? 1 : 0, Motion.inAir(t) ? 1 : 0,
         Motion.stompRaised(t) ? 1 : 0, d(Motion.stompHit(t))]
    }

    let data = try JSONSerialization.data(withJSONObject: out, options: [.sortedKeys])
    FileManager.default.createFile(atPath: outDir + "/golden.json", contents: data)
    print("wrote golden.json, \(data.count) bytes")

    // MARK: Drawing
    let assets = Assets()
    assets.atlases[SkySightArt.atlas] = Atlas(texture: Texture(width: tw, height: th), json: atlasJSON)
    assets.atlases[MeadowArt.atlas] = Atlas(texture: Texture(width: 1, height: 1), json: Data())
    let art = SkySightArt.load(assets)!
    let r = QuadRenderer()
    func callsJSON(_ calls: [Call]) -> [Any] { calls.map { [$0.kind] + $0.values.map(d) } }
    var draws: [[Any]] = []
    for p in Phrases.all {
        for sight in [p.picture] + Array(p.decoys.prefix(2)) {
            for (t, stacked) in [(Float(0.1), false), (1.7, false), (2.95, false), (0.1, true)] {
                r.calls = []
                SkySights.draw(r, sight, x: 100, y: 200, s: 0.8, alpha: 0.9, t: t, art: art, stacked: stacked)
                draws.append(callsJSON(r.calls))
            }
        }
    }
    var gallery: [[Any]] = []
    for (page, t) in [(0, Float(0.5)), (5, 2.2), (9, 3.9)] {
        r.calls = []
        PictureGallery.draw(r, t: t, page: page, art: art)
        gallery.append(callsJSON(r.calls))
    }
    let drawData = try JSONSerialization.data(withJSONObject: ["draws": draws, "gallery": gallery], options: [.sortedKeys])
    FileManager.default.createFile(atPath: outDir + "/draw.json", contents: drawData)
    print("wrote draw.json, \(drawData.count) bytes")
}
MainActor.assumeIsolated { try! run() }
