# Game modules

The map of the game's TypeScript modules (`src/game`, `src/hud`, `src/app`): which Swift each one
ports, what it exports, how many bodies are still `notPorted`, and which other packages it leans
on. The tables are generated: run `bun scripts/gameModules.ts` after changing a module (a test
fails while this page is stale). The conventions every module follows are checked by
`bun scripts/gameConventions.ts` (and its test); the decisions behind them are at the end.

<!-- generated:summary (bun scripts/gameModules.ts) -->

**219 modules, 2369 exported members, 0 `notPorted` bodies left** (0 modules still marked `// SKELETON`).

| Package | Modules | Exported members | `notPorted` bodies |
|---|---:|---:|---:|
| core | 4 | 62 | 0 |
| world | 16 | 111 | 0 |
| actors | 9 | 108 | 0 |
| prizes | 4 | 41 | 0 |
| config | 4 | 40 | 0 |
| adapters | 8 | 46 | 0 |
| quest | 5 | 135 | 0 |
| reading | 17 | 257 | 0 |
| pool | 13 | 158 | 0 |
| fx | 9 | 106 | 0 |
| climb | 27 | 247 | 0 |
| climbReading | 9 | 94 | 0 |
| clouds | 22 | 260 | 0 |
| battle | 20 | 343 | 0 |
| garden | 8 | 103 | 0 |
| hud | 22 | 163 | 0 |
| app | 22 | 95 | 0 |

### Swift files with no module

Deliberately not ported:

- `FairyWings/App/CompanionLink.swift`: the companion remote: a socket to a server the grown-up runs; the site has no server.
- `FairyWings/App/PhaseStats.swift`: `-logStats` per-phase peaks for tuning on the device (with `StatPeaks`).
- `FairyWings/App/FairyWingsApp.swift`: the SwiftUI app entry; the page boot is app/main.ts.
- `FairyWings/App/RootView.swift`: the SwiftUI root (loading card, game view, HUD); app/main.ts does this with GameHost and the HUD.
- `FairyWings/Game/Climb/PlaceholderPerchPainter.swift`: stand-in perches drawn only when the perch atlases are missing; its two values used in play (the debris tints, the glow wash) are kept as NOTEs in climbCourse.ts and atlasPerchPainter.ts.
- `FairyWings/Game/FX/SpectacleDemoScene.swift`: a demo scene.
- `FairyWings/Game/Reading/ReadingDemoScene.swift`: a demo scene.
- `FairyWings/Game/World/ActorsDemoScene.swift`: a demo scene.
- `FairyWings/HUD/HudModel+Preview.swift`: SwiftUI previews.

Not in this skeleton yet:


<!-- /generated:summary -->

### Left out inside ported files

Each is marked by a `NOTE` (or a "Not ported" comment) where it would have been:

- **The companion remote** (`CompanionLink`): `GameHost.companion`/`companionKey`, the HUD's
  `companionEndpoint`/`companionStatus`, the grown-ups panel's companion section. The site has no
  server. `Story.confirmReading` stays (a grown-up confirming from afar), with no caller yet.
- **`-logStats`**: the stats line once a second and each phase's peaks (`PhaseStats`, `StatPeaks`;
  `PlayScene.Tuning.logEvery` is kept for the record). `?showStats` (the overlay) is ported.
- **GPU timing**: `HudStats.gpuMs` (the web has no portable GPU timer).
- **Stand-ins drawn only when art is missing** (all the art is in `assets-src/`; each Swift branch
  was checked, see "Stand-ins" below): the procedural tree (`TreeBackdrop`'s trunk, roots,
  branches, foliage), `PlaceholderPerchPainter`, Pip's leaf-green wings (`PipWings`), the sky
  sights' shape cartoons (`SkySights.Pen` and the cartoon functions), the clue things' shader toys
  and wooden bench (`ClueThing`), the door drawn from orbs (`OrbDoor`'s `frame`, `leaf`,
  `leafSide`, `leafPhase`), Dragon's and Twinkle's flat shapes, the castle's layer fallbacks.
- **Demo-only code**: `Effects.drawShadow`'s instance twin, the three demo scenes.

<!-- generated:modules (bun scripts/gameModules.ts) -->

### Import cycles and reads at load

- Cycle: `reading/gapRules` ↔ `reading/gapSentence` ↔ `reading/wordPick`.
- Cycle: `pool/skySights` ↔ `pool/skySightsFigures` ↔ `reading/clueField` ↔ `reading/clueThing`.
- Cycle: `climb/perch` ↔ `climb/perchClue`.
- Cycle: `game` ↔ `quest/readingQuest` ↔ `quest/voiceCues` ↔ `reading/readingTurn`.
- Cycle: `quest/climbStory` ↔ `world/tree`.
- Cycle: `battle/bossFinale` ↔ `battle/bossScene` ↔ `battle/dragonStory`.

What modules read from other game modules while they load (top-level code; everything else runs inside functions). None of these is a read inside an import cycle, and every module loads first in a fresh process (tests/game/imports.test.ts):

- `actors/npc`: `actors/elfPose.ElfPose`, `actors/elfPose.allElfPoses`, `actors/elfMove.allElfMoves`
- `actors/sidekick`: `actors/starFace.StarFace`
- `assets`: `prizes/wingStyle.all`, `gameAudio.loadSounds()`, `world/level.makeBackground()`
- `battle/battleArt`: `actors/npc.Tuning`
- `battle/battleMagic`: `clouds/twinkleFairy.Tuning`
- `battle/dragonStory`: `clouds/castleVisit.Tuning`, `battle/fightDragon.Tuning`, `quest/story.createQuestView()`
- `climb/atlasPerchPainter`: `climb/perch.Tuning`
- `climb/climbLayout`: `climb/climbPlayfield.left`, `world/sideWalls.Tuning`, `climb/climbPlayfield.right`
- `climbReading/clueChallenge`: `climbReading/confirmPulse.Tuning`, `climbReading/guideOrb.Tuning`
- `climbReading/guideOrb`: `climb/perchColor.allPerchColors`
- `clouds/cloudPip`: `climb/pipWings.Tuning`
- `clouds/cloudsStory`: `clouds/wingTrophy.Tuning`, `config/audioMix.Voice`, `clouds/skyFrameView.create()`, `quest/story.createQuestView()`
- `clouds/skyCamera`: `clouds/skyFrameView.create()`
- `clouds/skyCritters`: `clouds/skyFrame.create()`
- `clouds/wingTrophy`: `clouds/skyFrame.create()`
- `garden/gardenStory`: `quest/story.createQuestView()`
- `pool/phrases`: `pool/figure.create`, `reading/thingLook.create`, `pool/skySight.one()`, `pool/skySight.two()`, `pool/skySight.red`, `pool/skySight.blue`, `pool/skySight.pink`, `pool/skySight.gold`, `pool/skySight.black`, `pool/skySight.yellow`, `pool/skySight.create()`
- `pool/skySightArt`: `world/assetRef.optional()`, `clouds/cloudsArt.folder()`, `reading/meadowArt.atlas`, `reading/meadowArt.folder`
- `prizes/wingStyle`: `prizes/flightAbility.create()`
- `quest/climbStory`: `actors/player.Tuning`, `climb/climbPlayfield.start`, `climb/climbPlayfield.pipStart`
- `quest/finaleStory`: `quest/readingQuest.Tuning`
- `quest/readingQuest`: `reading/sentenceSign.Tuning`, `config/audioMix.Voice`, `fx/party.Tuning`, `actors/npc.Tuning`
- `world/clouds`: `prizes/flightAbility.create()`
- `world/garden`: `prizes/flightAbility.create()`
- `world/tree`: `climb/climbLayout.Tuning`, `climb/perchMetrics.of()`
- `hud/hudView`: `hud/endingVeil.fullBlur`, `hud/endingVeil.maxBlur`
- `app/demo/hudDemo`: `hud/hudModel.setStarGoal()`, `hud/hudModel.setStars()`, `hud/hudModel.setFlight()`
- `app/gameHost`: `assets.load`
- `app/gardenAutopilot`: `config/controls.Action`
- `app/storyAutopilot`: `config/controls.Action`

### core: the game, its assets and audio

| Module | Ports | Exports | `notPorted` | Imports from other packages (**value**, plain: type only) |
|---|---|---:|---:|---|
| `assets` | Game/Assets.swift | 19 | 0 | **fx/objectArt**, prizes/wings, **prizes/wingStyle**, **world/assetRef**, **world/level** |
| `game` | Game/Game.swift | 35 | 0 | **actors/npc**, **actors/player**, **actors/sidekick**, **actors/starFace**, **adapters/audioAdapters**, **adapters/ceremonyFairy**, **adapters/ceremonyWardrobe**, **adapters/ceremonyWingCharm**, **adapters/soundBankPlayer**, **adapters/twinkleReactor**, **clouds/cloudsArt**, **clouds/skyAtlas**, config/audioMix, **config/controls**, **fx/betweenWorlds**, **fx/ceremony**, **fx/effects**, **fx/objectArt**, **fx/party**, fx/spectacleProtocols, pool/phraseChoice, **pool/skySightArt**, prizes/flightAbility, **prizes/wingCharm**, **prizes/wings**, **prizes/wingStyle**, **quest/readingQuest**, **quest/story**, quest/voiceCues, **reading/meadowArt**, **world/leftWall**, **world/level**, **world/levelExit**, **world/obstacleCourse**, **world/sideWalls**, **hud/hudModel** |
| `gameAudio` | Game/Assets.swift (GameAudio) | 7 | 0 | **adapters/soundBankPlayer**, **battle/battleTalk**, **clouds/castleTalk**, **config/audioMix**, **garden/gardenTalk** |
| `notPorted` | — (not a port) | 1 | 0 |  |

### world: levels, the course, the exit

| Module | Ports | Exports | `notPorted` | Imports from other packages (**value**, plain: type only) |
|---|---|---:|---:|---|
| `world/assetRef` | Game/World/Level.swift (AssetRef) | 3 | 0 |  |
| `world/clouds` | Game/World/Clouds.swift | 3 | 0 | **climb/treeArt**, **clouds/castleArt**, **clouds/cloudsArt**, **clouds/cloudsStory**, **clouds/skyDepth**, **pool/skySightArt**, **prizes/flightAbility**, **prizes/wingStyle** |
| `world/courseDef` | Game/World/Level.swift (CourseDef) | 3 | 0 |  |
| `world/dragons` | Game/World/Dragons.swift | 2 | 0 | **battle/battleArt**, **battle/dragonStory**, **clouds/castleArt**, **clouds/cloudsArt**, **pool/skySightArt**, **prizes/wingStyle** |
| `world/floatingIsland` | Game/World/ObstacleCourse.swift (FloatingIsland) | 9 | 0 |  |
| `world/garden` | — (not a port) | 2 | 0 | **battle/battleArt**, **clouds/castleArt**, **clouds/cloudsArt**, **garden/gardenArt**, **garden/gardenCourse**, **garden/gardenStory**, **pool/skySightArt**, **prizes/flightAbility**, **prizes/wingStyle** |
| `world/leftWall` | Game/World/LeftWall.swift | 7 | 0 | **actors/player** |
| `world/level` | Game/World/Level.swift | 17 | 0 | **actors/player**, prizes/flightAbility, quest/story |
| `world/levelExit` | Game/World/LevelExit.swift | 22 | 0 | **actors/player**, **clouds/cloudsArt**, **fx/betweenWorlds**, **fx/effects**, **fx/orbDoor**, fx/spectacleProtocols, **reading/meadowArt** |
| `world/levelRegistry` | Game/World/LevelRegistry.swift | 7 | 0 |  |
| `world/meadow` | Game/World/Meadow.swift | 1 | 0 | **assets**, **clouds/cloudsArt**, **pool/skySightArt**, **quest/readingQuest**, quest/story, **reading/meadowArt** |
| `world/obstacleCourse` | Game/World/ObstacleCourse.swift | 18 | 0 | **actors/player**, **clouds/cloudsArt**, clouds/skyFrame, **reading/meadowArt** |
| `world/sideWalls` | Game/World/SideWalls.swift | 6 | 0 | **actors/player** |
| `world/skyIsland` | Game/World/LevelExit.swift (SkyIsland) | 7 | 0 |  |
| `world/tree` | Game/World/Tree.swift | 3 | 0 | **climb/climbLayout**, **climb/climbPlayfield**, **climb/perchMetrics**, **climb/treeArt**, **climbReading/climbSentences**, **clouds/cloudsArt**, **pool/skySightArt**, **prizes/flightAbility**, **prizes/wingStyle**, **quest/climbStory** |
| `world/treeFoot` | Game/World/TreeFoot.swift | 1 | 0 | **climb/climbPlayfield**, **clouds/cloudsArt**, **prizes/wingStyle**, **quest/finaleStory** |

### actors: Crystal, the elf, Twinkle

| Module | Ports | Exports | `notPorted` | Imports from other packages (**value**, plain: type only) |
|---|---|---:|---:|---|
| `actors/elfMove` | Game/Actors/Npc.swift (ElfMove) | 4 | 0 |  |
| `actors/elfPose` | Game/Actors/Npc.swift (ElfPose) | 4 | 0 |  |
| `actors/elfRig` | Game/Actors/Npc.swift (ElfRig) | 4 | 0 |  |
| `actors/fairyRig` | Game/Actors/Player.swift (FairyRig) | 6 | 0 |  |
| `actors/npc` | Game/Actors/Npc.swift | 35 | 0 |  |
| `actors/player` | Game/Actors/Player.swift | 39 | 0 | **config/controls**, **prizes/flightAbility** |
| `actors/playerState` | Game/Actors/Player.swift (PlayerState) | 2 | 0 |  |
| `actors/sidekick` | Game/Actors/Sidekick.swift | 10 | 0 |  |
| `actors/starFace` | Game/Actors/Sidekick.swift (StarFace) | 4 | 0 |  |

### prizes: wings and charms

| Module | Ports | Exports | `notPorted` | Imports from other packages (**value**, plain: type only) |
|---|---|---:|---:|---|
| `prizes/flightAbility` | Game/Prizes/WingStyle.swift (FlightAbility) | 5 | 0 |  |
| `prizes/wingCharm` | Game/Prizes/WingCharm.swift | 11 | 0 | actors/player |
| `prizes/wingStyle` | Game/Prizes/WingStyle.swift | 6 | 0 |  |
| `prizes/wings` | Game/Prizes/Wings.swift | 19 | 0 | **actors/player** |

### config: controls, the mix, phonics settings

| Module | Ports | Exports | `notPorted` | Imports from other packages (**value**, plain: type only) |
|---|---|---:|---:|---|
| `config/audioMix` | Game/Config/AudioMix.swift | 11 | 0 |  |
| `config/battleSettings` | — (not a port) | 7 | 0 |  |
| `config/controls` | Game/Config/Controls.swift | 8 | 0 |  |
| `config/phonicsSettings` | Game/Config/PhonicsSettings.swift | 14 | 0 |  |

### adapters: the protocol glue

| Module | Ports | Exports | `notPorted` | Imports from other packages (**value**, plain: type only) |
|---|---|---:|---:|---|
| `adapters/audioAdapters` | Game/Adapters/AudioAdapters.swift | 1 | 0 | quest/voiceCues |
| `adapters/ceremonyAdapters` | Game/Adapters/CeremonyAdapters.swift | 2 | 0 | fx/spectacleProtocols, **fx/starOrbs** |
| `adapters/ceremonyFairy` | Game/Adapters/CeremonyAdapters.swift (CeremonyFairy) | 10 | 0 | **actors/player**, fx/spectacleProtocols |
| `adapters/ceremonyKeepsake` | Game/Adapters/CeremonyAdapters.swift (CeremonyKeepsake) | 9 | 0 | actors/player, **climb/pipWings**, fx/spectacleProtocols |
| `adapters/ceremonyWardrobe` | Game/Adapters/CeremonyAdapters.swift (CeremonyWardrobe) | 6 | 0 | fx/spectacleProtocols, **prizes/wings** |
| `adapters/ceremonyWingCharm` | Game/Adapters/CeremonyAdapters.swift (CeremonyWingCharm) | 9 | 0 | actors/player, fx/spectacleProtocols, **prizes/wingCharm** |
| `adapters/soundBankPlayer` | Game/Adapters/AudioAdapters.swift (SoundBankPlayer) | 4 | 0 | **config/audioMix**, fx/spectacleProtocols |
| `adapters/twinkleReactor` | Game/Adapters/CeremonyAdapters.swift (TwinkleReactor) | 5 | 0 | **actors/sidekick**, **actors/starFace**, fx/spectacleProtocols |

### quest: the Story record and the meadow, climb and finale stories

| Module | Ports | Exports | `notPorted` | Imports from other packages (**value**, plain: type only) |
|---|---|---:|---:|---|
| `quest/climbStory` | Game/Quest/ClimbStory.swift | 51 | 0 | **actors/npc**, **actors/player**, **actors/sidekick**, **actors/starFace**, **adapters/ceremonyKeepsake**, **assets**, **climb/atlasPerchPainter**, **climb/climbCamera**, **climb/climbCourse**, **climb/climbEvents**, **climb/climbLayout**, **climb/climbPlayfield**, **climb/fallback**, **climb/perch**, climb/perchLook, **climb/pipWings**, **climb/treeArt**, **climb/treeBackdrop**, **climb/treeSegments**, **climbReading/climbReading**, climbReading/clueChallenge, climbReading/clueProtocols, **climbReading/readingCast**, **clouds/cloudsArt**, **clouds/skyAtlas**, **config/audioMix**, **config/phonicsSettings**, **fx/ceremony**, **fx/effects**, fx/spectacleProtocols, fx/starOrbs, **game**, pool/skySight, **pool/skySightArt**, **reading/readingTurn**, world/level, **world/levelExit**, **world/tree** |
| `quest/finaleStory` | Game/Quest/FinaleStory.swift | 21 | 0 | **actors/npc**, **actors/player**, **actors/sidekick**, **actors/starFace**, **assets**, **climb/pipWings**, **climb/treeArt**, **climb/treeBackdrop**, **climb/treeSegments**, **clouds/cloudsArt**, **clouds/skyAtlas**, **config/audioMix**, **fx/effects**, **fx/party**, fx/spectacleProtocols, **game**, **prizes/wings**, **reading/sentenceSign**, world/level, **world/tree** |
| `quest/readingQuest` | Game/Quest/ReadingQuest.swift | 42 | 0 | **actors/npc**, **actors/player**, **actors/sidekick**, **actors/starFace**, climbReading/clueProtocols, **climbReading/readingCast**, **config/audioMix**, **config/phonicsSettings**, fx/effects, **fx/party**, fx/spectacleProtocols, fx/starOrbs, fx/wandStream, **game**, **pool/phraseChoice**, **pool/phrasePool**, **pool/phrases**, **pool/phraseSettings**, pool/skySightArt, **prizes/wingCharm**, **reading/clueField**, **reading/clueThing**, reading/meadowArt, reading/readAlong, **reading/readingTurn**, **reading/sentenceSign**, world/leftWall, **world/levelExit**, **world/obstacleCourse** |
| `quest/story` | Game/Quest/Story.swift | 13 | 0 | actors/npc, actors/player, actors/sidekick, assets, config/phonicsSettings, fx/effects, fx/party, fx/spectacleProtocols, fx/starOrbs, game, pool/phraseChoice, prizes/wingCharm, prizes/wings, reading/readingTurn, world/leftWall, world/level, world/levelExit, world/obstacleCourse |
| `quest/voiceCues` | Game/Quest/VoiceCues.swift | 8 | 0 | **actors/npc**, **config/audioMix** |

### reading: the sentence, the letters, the turn

| Module | Ports | Exports | `notPorted` | Imports from other packages (**value**, plain: type only) |
|---|---|---:|---:|---|
| `reading/clueField` | Game/Reading/ClueThings.swift (ClueField) | 11 | 0 | **fx/effects**, **pool/phraseChoice**, **pool/skySight**, pool/skySightArt |
| `reading/clueThing` | Game/Reading/ClueThings.swift (ClueThing) | 34 | 0 | **clouds/cloudsArt**, clouds/skyFrame, **fx/effects**, pool/skySight, pool/skySightArt, **pool/skySights**, **pool/skySightsFigures** |
| `reading/gapRules` | Game/Reading/MarkedSentence.swift (GapRules) | 5 | 0 | **config/phonicsSettings** |
| `reading/gapSentence` | Game/Reading/GapSentence.swift | 28 | 0 |  |
| `reading/markedSentence` | Game/Reading/MarkedSentence.swift | 8 | 0 |  |
| `reading/meadowArt` | Game/Reading/MeadowArt.swift | 8 | 0 | assets, **clouds/skyAtlas**, clouds/skyFrame |
| `reading/orbGlyphs` | Game/Reading/OrbLetter.swift (OrbGlyphs) | 2 | 0 |  |
| `reading/orbLetter` | Game/Reading/OrbLetter.swift | 16 | 0 |  |
| `reading/phonicsChallenge` | Game/Reading/PhonicsChallenge.swift | 23 | 0 | **clouds/skyDepth**, **fx/wandStream** |
| `reading/readAlong` | Game/Reading/ReadAlong.swift | 15 | 0 | **config/phonicsSettings** |
| `reading/readingTurn` | Game/Reading/ReadingTurn.swift | 33 | 0 | **actors/player**, **actors/sidekick**, **actors/starFace**, climbReading/clueProtocols, **climbReading/readingCast**, **config/controls**, **config/phonicsSettings**, **fx/effects**, **fx/starOrbs**, **fx/wandStream**, **pool/phraseChoice**, **quest/readingQuest**, quest/story |
| `reading/sentenceSign` | Game/Reading/SentenceSign.swift | 44 | 0 |  |
| `reading/sentences` | Game/Reading/Sentences.swift | 4 | 0 |  |
| `reading/thingColor` | Game/Reading/Sentences.swift (ThingColor) | 4 | 0 |  |
| `reading/thingLook` | Game/Reading/Sentences.swift (ThingLook) | 11 | 0 |  |
| `reading/thingShape` | Game/Reading/Sentences.swift (ThingShape) | 3 | 0 |  |
| `reading/wordPick` | Game/Reading/WordPick.swift | 8 | 0 | **climbReading/climbSentences**, **pool/phrases** |

### pool: the phrases and their pictures

| Module | Ports | Exports | `notPorted` | Imports from other packages (**value**, plain: type only) |
|---|---|---:|---:|---|
| `pool/figure` | Game/Pool/Picture.swift (Figure) | 6 | 0 | reading/thingColor |
| `pool/phrase` | Game/Pool/Phrases.swift (Phrase) | 4 | 0 | **reading/sentenceSign** |
| `pool/phraseChoice` | Game/Pool/PhrasePool.swift (PhraseChoice) | 7 | 0 | reading/markedSentence |
| `pool/phrasePool` | Game/Pool/PhrasePool.swift | 13 | 0 | **climbReading/climbSentences**, config/phonicsSettings, reading/markedSentence, **hud/sentenceOption** |
| `pool/phraseSettings` | Game/Pool/PhrasePool.swift (PhraseSettings) | 24 | 0 |  |
| `pool/phraseWords` | Game/Pool/PhraseWords.swift | 6 | 0 | **reading/gapSentence**, **reading/markedSentence**, **reading/sentenceSign** |
| `pool/phrases` | Game/Pool/Phrases.swift | 9 | 0 | **reading/sentences**, **reading/thingColor**, **reading/thingLook** |
| `pool/picture` | Game/Pool/Picture.swift | 7 | 0 | reading/sentences, reading/thingLook |
| `pool/pictureGallery` | Game/Pool/PictureGallery.swift | 5 | 0 |  |
| `pool/skySight` | Game/Pool/Picture.swift (SkySight) | 16 | 0 | **reading/thingLook** |
| `pool/skySightArt` | Game/Pool/SkySights.swift (SkySightArt) | 12 | 0 | **assets**, **clouds/cloudsArt**, **clouds/skyAtlas**, clouds/skyFrame, **reading/meadowArt**, **world/assetRef** |
| `pool/skySights` | Game/Pool/SkySights.swift (SkySights) | 17 | 0 | **clouds/cloudsArt**, clouds/skyFrame, **reading/meadowArt** |
| `pool/skySightsFigures` | Game/Pool/SkySights+Figures.swift | 32 | 0 | clouds/skyFrame, **reading/clueField**, **reading/clueThing**, reading/meadowArt, reading/thingColor, reading/thingLook |

### fx: effects, the ceremony, the party, the door

| Module | Ports | Exports | `notPorted` | Imports from other packages (**value**, plain: type only) |
|---|---|---:|---:|---|
| `fx/betweenWorlds` | Game/FX/BetweenWorlds.swift | 6 | 0 |  |
| `fx/ceremony` | Game/FX/Ceremony.swift | 16 | 0 |  |
| `fx/effects` | Game/FX/Effects.swift | 33 | 0 |  |
| `fx/objectArt` | Game/FX/ObjectArt.swift | 6 | 0 | assets, **clouds/skyAtlas**, clouds/skyFrame |
| `fx/orbDoor` | Game/FX/OrbDoor.swift | 8 | 0 | **clouds/cloudsArt**, clouds/skyFrame |
| `fx/party` | Game/FX/Party.swift | 8 | 0 |  |
| `fx/spectacleProtocols` | Game/FX/SpectacleProtocols.swift | 8 | 0 |  |
| `fx/starOrbs` | Game/FX/StarOrbs.swift | 15 | 0 |  |
| `fx/wandStream` | Game/FX/WandStream.swift | 6 | 0 | **reading/sentenceSign** |

### climb: Level 2

| Module | Ports | Exports | `notPorted` | Imports from other packages (**value**, plain: type only) |
|---|---|---:|---:|---|
| `climb/atlasPerchPainter` | Game/Climb/AtlasPerchPainter.swift | 17 | 0 | **assets** |
| `climb/atlasSprite` | Game/Climb/AtlasPerchPainter.swift (AtlasSprite) | 6 | 0 |  |
| `climb/climbCamera` | Game/Climb/ClimbCamera.swift | 14 | 0 |  |
| `climb/climbCourse` | Game/Climb/ClimbCourse.swift | 16 | 0 | actors/player, pool/skySight, pool/skySightArt, **pool/skySights**, **pool/skySightsFigures** |
| `climb/climbEvents` | Game/Climb/Fallback.swift (ClimbEvents) | 3 | 0 |  |
| `climb/climbLayout` | Game/Climb/ClimbLayout.swift | 32 | 0 | **world/sideWalls** |
| `climb/climbPilot` | Game/Climb/ClimbPilot.swift | 9 | 0 | actors/player, **config/controls** |
| `climb/climbPlayfield` | Game/Climb/Perch.swift (ClimbPlayfield) | 6 | 0 |  |
| `climb/debrisPiece` | Game/Climb/PerchPainter.swift (DebrisPiece) | 5 | 0 |  |
| `climb/fallback` | Game/Climb/Fallback.swift | 13 | 0 | **actors/player**, **clouds/cloudsArt**, clouds/skyFrame |
| `climb/perch` | Game/Climb/Perch.swift | 33 | 0 | climbReading/clueProtocols, pool/skySight |
| `climb/perchAtlasFile` | Game/Climb/AtlasPerchPainter.swift (PerchAtlasFile) | 4 | 0 | assets |
| `climb/perchClue` | Game/Climb/Perch+Clue.swift | 1 | 0 | climbReading/clueProtocols |
| `climb/perchColor` | Game/Climb/PerchLook.swift (PerchColor) | 4 | 0 |  |
| `climb/perchDebris` | Game/Climb/PerchPainter.swift (PerchDebris) | 8 | 0 |  |
| `climb/perchExtra` | Game/Climb/PerchLook.swift (PerchExtra) | 4 | 0 |  |
| `climb/perchKind` | Game/Climb/PerchLook.swift (PerchKind) | 4 | 0 |  |
| `climb/perchLook` | Game/Climb/PerchLook.swift | 5 | 0 |  |
| `climb/perchMetrics` | Game/Climb/Perch.swift (PerchMetrics) | 3 | 0 |  |
| `climb/perchPainter` | Game/Climb/PerchPainter.swift | 1 | 0 |  |
| `climb/pilotTarget` | Game/Climb/ClimbPilot.swift (PilotTarget) | 6 | 0 |  |
| `climb/pipWings` | Game/Climb/PipWings.swift | 20 | 0 | **actors/npc**, **actors/player**, actors/sidekick |
| `climb/reachModel` | Game/Climb/ReachModel.swift | 9 | 0 | **actors/player**, **config/controls**, prizes/flightAbility |
| `climb/treeArt` | Game/Climb/TreeArt.swift | 9 | 0 |  |
| `climb/treeBackdrop` | Game/Climb/TreeBackdrop.swift | 7 | 0 | **clouds/cloudsArt**, clouds/skyFrame |
| `climb/treeManifest` | Game/Climb/TreeBackdrop.swift (TreeManifest) | 3 | 0 | assets |
| `climb/treeSegments` | Game/Climb/TreeBackdrop.swift (TreeSegments) | 5 | 0 | **assets** |

### climbReading: Level 2's reading

| Module | Ports | Exports | `notPorted` | Imports from other packages (**value**, plain: type only) |
|---|---|---:|---:|---|
| `climbReading/climbReading` | Game/ClimbReading/ClimbReading.swift | 23 | 0 | config/phonicsSettings, **fx/starOrbs**, **fx/wandStream**, pool/phraseChoice, **pool/phrasePool**, **pool/phrases**, **pool/phraseSettings**, quest/story, **reading/orbGlyphs**, **reading/readAlong**, **reading/readingTurn**, **reading/sentenceSign** |
| `climbReading/climbSentence` | Game/ClimbReading/ClimbSentences.swift (ClimbSentence) | 6 | 0 | **climb/perchColor**, climb/perchLook, **pool/phrase**, **pool/phraseChoice**, pool/skySight, **reading/markedSentence**, **reading/wordPick** |
| `climbReading/climbSentences` | Game/ClimbReading/ClimbSentences.swift | 5 | 0 | **climb/perchLook**, reading/markedSentence |
| `climbReading/climbStop` | Game/ClimbReading/ClimbSentences.swift (ClimbStop) | 3 | 0 | climb/perchLook |
| `climbReading/clueChallenge` | Game/ClimbReading/ClueChallenge.swift | 25 | 0 | **actors/sidekick**, **actors/starFace**, quest/story, **reading/readingTurn** |
| `climbReading/clueProtocols` | Game/ClimbReading/ClueProtocols.swift | 3 | 0 | climb/perchLook, pool/skySight |
| `climbReading/confirmPulse` | Game/ClimbReading/ConfirmPulse.swift | 8 | 0 | **actors/sidekick**, **actors/starFace** |
| `climbReading/guideOrb` | Game/ClimbReading/GuideOrb.swift | 18 | 0 | **climb/perchColor**, fx/effects, fx/spectacleProtocols, quest/story |
| `climbReading/readingCast` | Game/ClimbReading/ClueProtocols.swift (ReadingCast) | 3 | 0 | actors/player, actors/sidekick, config/audioMix, fx/effects, fx/spectacleProtocols |

### clouds: Level 3 and the castle

| Module | Ports | Exports | `notPorted` | Imports from other packages (**value**, plain: type only) |
|---|---|---:|---:|---|
| `clouds/castleArt` | Game/Clouds/CastleArt.swift | 20 | 0 | assets, **world/assetRef** |
| `clouds/castleTalk` | Game/Clouds/CastleTalk.swift | 11 | 0 |  |
| `clouds/castleVisit` | Game/Clouds/CastleVisit.swift | 18 | 0 | **actors/npc**, **actors/player**, **actors/sidekick**, **actors/starFace**, **assets**, config/audioMix, **fx/effects**, fx/spectacleProtocols, quest/voiceCues |
| `clouds/cloudCourse` | Game/Clouds/CloudCourse.swift | 12 | 0 |  |
| `clouds/cloudPip` | Game/Clouds/CloudPip.swift | 18 | 0 | **actors/npc**, **climb/pipWings** |
| `clouds/cloudsArt` | Game/Clouds/CloudsArt.swift | 16 | 0 |  |
| `clouds/cloudsStory` | Game/Clouds/CloudsStory.swift | 41 | 0 | actors/npc, **actors/player**, **actors/sidekick**, **actors/starFace**, **assets**, **climb/treeArt**, **climbReading/readingCast**, **config/audioMix**, **config/controls**, **config/phonicsSettings**, **fx/effects**, **fx/party**, fx/spectacleProtocols, **fx/starOrbs**, **game**, **pool/phraseChoice**, **pool/phrasePool**, **pool/phraseSettings**, pool/skySight, **pool/skySightArt**, **pool/skySights**, prizes/wings, **prizes/wingStyle**, **quest/story**, quest/voiceCues, reading/gapSentence, reading/phonicsChallenge, **reading/readingTurn**, **reading/sentenceSign**, world/level, **hud/hudModel** |
| `clouds/dragon` | Game/Clouds/Dragon.swift | 9 | 0 |  |
| `clouds/freeFlight` | Game/Clouds/TwinkleFairy.swift (FreeFlight) | 3 | 0 | **config/controls** |
| `clouds/glide` | Game/Clouds/TwinkleFairy.swift (Glide) | 6 | 0 |  |
| `clouds/hoverLoop` | Game/Clouds/TwinkleFairy.swift (HoverLoop) | 6 | 0 |  |
| `clouds/skyAtlas` | Game/Clouds/CloudsArt.swift (SkyAtlas) | 5 | 0 | assets |
| `clouds/skyCamera` | Game/Clouds/SkyDepth.swift (SkyCamera) | 11 | 0 |  |
| `clouds/skyCritters` | Game/Clouds/SkyCritters.swift | 10 | 0 |  |
| `clouds/skyDepth` | Game/Clouds/SkyDepth.swift | 3 | 0 |  |
| `clouds/skyFrame` | Game/Clouds/CloudsArt.swift (SkyFrame) | 4 | 0 |  |
| `clouds/skyFrameView` | Game/Clouds/SkyDepth.swift (SkyFrameView) | 9 | 0 |  |
| `clouds/skyScenery` | Game/Clouds/SkyScenery.swift | 14 | 0 | **assets** |
| `clouds/steppingCloud` | Game/Clouds/CloudCourse.swift (SteppingCloud) | 6 | 0 |  |
| `clouds/talkRunner` | Game/Clouds/CastleTalk.swift (TalkRunner) | 9 | 0 | quest/voiceCues |
| `clouds/twinkleFairy` | Game/Clouds/TwinkleFairy.swift | 11 | 0 |  |
| `clouds/wingTrophy` | Game/Clouds/WingTrophy.swift | 18 | 0 | **reading/sentenceSign** |

### battle: Level 4

| Module | Ports | Exports | `notPorted` | Imports from other packages (**value**, plain: type only) |
|---|---|---:|---:|---|
| `battle/battleArt` | Game/Battle/BattleArt.swift | 32 | 0 | **actors/npc**, **clouds/skyAtlas**, clouds/skyFrame, **world/assetRef** |
| `battle/battleCamera` | Game/Battle/BattleCamera.swift | 7 | 0 |  |
| `battle/battleFriends` | Game/Battle/BattleFriends.swift | 2 | 0 | **clouds/cloudsArt**, **clouds/skyAtlas**, clouds/skyFrame |
| `battle/battleMagic` | Game/Battle/BattleMagic.swift | 17 | 0 | **clouds/cloudsArt**, **clouds/glide**, clouds/skyFrame, **clouds/twinkleFairy**, **fx/effects** |
| `battle/battlePip` | Game/Battle/BattleFriends.swift (BattlePip) | 16 | 0 | **actors/elfMove**, **actors/npc**, **clouds/cloudPip**, **clouds/glide**, **clouds/hoverLoop** |
| `battle/battleTalk` | Game/Battle/BattleTalk.swift | 19 | 0 | clouds/castleTalk |
| `battle/bossFinale` | Game/Battle/BossFinale.swift | 20 | 0 | **actors/sidekick**, **actors/starFace**, clouds/castleTalk, **clouds/cloudPip**, **clouds/cloudsArt**, clouds/skyFrame, **clouds/talkRunner**, **fx/effects** |
| `battle/bossScene` | Game/Battle/BossScene.swift | 33 | 0 | **actors/sidekick**, **actors/starFace**, **clouds/castleTalk**, **clouds/cloudsArt**, **clouds/talkRunner**, **config/audioMix**, **fx/effects** |
| `battle/dragonStory` | Game/Battle/DragonStory.swift | 68 | 0 | **actors/npc**, **actors/player**, **actors/sidekick**, **actors/starFace**, **assets**, **climbReading/readingCast**, **clouds/castleArt**, clouds/castleTalk, **clouds/castleVisit**, **clouds/cloudsArt**, **clouds/freeFlight**, **clouds/glide**, **clouds/skyAtlas**, **clouds/talkRunner**, **clouds/twinkleFairy**, config/audioMix, **config/controls**, **config/phonicsSettings**, **fx/effects**, fx/spectacleProtocols, **fx/starOrbs**, **game**, **pool/phraseChoice**, **pool/phrasePool**, **pool/phraseSettings**, pool/skySight, **pool/skySightArt**, **pool/skySights**, **prizes/wings**, **quest/story**, **reading/readingTurn**, **reading/sentenceSign**, world/level, **hud/hudModel** |
| `battle/fairylandSky` | Game/Battle/FairylandSky.swift | 9 | 0 | **assets**, **clouds/cloudsArt**, **clouds/skyAtlas**, clouds/skyFrame |
| `battle/fightDragon` | Game/Battle/FightDragon.swift | 32 | 0 | **clouds/glide** |
| `battle/gemSky` | Game/Battle/GemSky.swift | 14 | 0 | **clouds/cloudsArt**, **fx/effects** |
| `battle/potion` | Game/Battle/GemSky.swift (Potion) | 14 | 0 |  |
| `battle/rhonoa` | Game/Battle/Rhonoa.swift | 17 | 0 | **clouds/glide** |
| `battle/runeGlyphs` | Game/Battle/SpellMagic.swift (RuneGlyphs) | 4 | 0 | **clouds/cloudsArt** |
| `battle/skyFall` | Game/Battle/BattleFriends.swift (SkyFall) | 7 | 0 | **clouds/glide** |
| `battle/spellMagic` | Game/Battle/SpellMagic.swift | 6 | 0 | **clouds/cloudsArt** |
| `battle/spellOrb` | Game/Battle/SpellMagic.swift (SpellOrb) | 8 | 0 | **clouds/cloudsArt** |
| `battle/spellTrail` | Game/Battle/SpellMagic.swift (SpellTrail) | 14 | 0 |  |
| `battle/wandTier` | Game/Battle/BattleTalk.swift (WandTier) | 4 | 0 |  |

### garden: Level 5 (The Castle Gardens)

| Module | Ports | Exports | `notPorted` | Imports from other packages (**value**, plain: type only) |
|---|---|---:|---:|---|
| `garden/gardenArt` | — (not a port) | 17 | 0 | **assets**, **clouds/skyAtlas**, clouds/skyFrame, **world/assetRef** |
| `garden/gardenBackdrop` | — (not a port) | 5 | 0 |  |
| `garden/gardenCamera` | — (not a port) | 9 | 0 |  |
| `garden/gardenCourse` | — (not a port) | 19 | 0 | **clouds/cloudsArt**, clouds/skyFrame |
| `garden/gardenFinale` | — (not a port) | 11 | 0 | **clouds/cloudsArt**, clouds/skyFrame, **fx/effects** |
| `garden/gardenRhonoa` | — (not a port) | 8 | 0 |  |
| `garden/gardenStory` | — (not a port) | 23 | 0 | **actors/npc**, **actors/player**, **actors/sidekick**, **actors/starFace**, **assets**, **battle/battleArt**, **climb/pipWings**, **climbReading/readingCast**, **clouds/castleArt**, **clouds/castleTalk**, **clouds/cloudsArt**, **clouds/talkRunner**, **clouds/twinkleFairy**, config/audioMix, **config/phonicsSettings**, **fx/effects**, **fx/starOrbs**, **game**, **pool/phrasePool**, **pool/phrases**, **pool/phraseSettings**, **quest/story**, **reading/readingTurn** |
| `garden/gardenTalk` | — (not a port) | 11 | 0 | clouds/castleTalk |

### hud: the DOM overlay

| Module | Ports | Exports | `notPorted` | Imports from other packages (**value**, plain: type only) |
|---|---|---:|---:|---|
| `hud/controlsHelpPanel` | HUD/ControlsHelpPanel.swift | 8 | 0 |  |
| `hud/dom` | — (not a port) | 4 | 0 |  |
| `hud/endingVeil` | HUD/EndingVeil.swift | 8 | 0 |  |
| `hud/grownUpsPanel` | HUD/GrownUpsPanel.swift | 25 | 0 | **config/battleSettings**, **config/phonicsSettings**, **pool/phrasePool**, **pool/phrases**, **pool/phraseSettings** |
| `hud/hud` | — (not a port) | 7 | 0 | **config/battleSettings**, **config/phonicsSettings**, pool/phrase, **pool/phrases**, **pool/phraseSettings** |
| `hud/hudArt` | HUD/HudArt.swift | 2 | 0 |  |
| `hud/hudModel` | HUD/HudModel.swift | 29 | 0 | **config/battleSettings**, **config/phonicsSettings**, **pool/phraseSettings** |
| `hud/hudShapes` | HUD/HudShapes.swift | 2 | 0 |  |
| `hud/hudStyle` | HUD/HudStyle.swift | 7 | 0 |  |
| `hud/hudView` | HUD/HudView.swift | 5 | 0 |  |
| `hud/keyboardCornerHint` | HUD/KeyboardCornerHint.swift | 2 | 0 |  |
| `hud/loadingAndErrorCards` | HUD/LoadingAndErrorCards.swift | 6 | 0 |  |
| `hud/phrasePoolPanels` | HUD/PhrasePoolPanels.swift | 17 | 0 | **pool/phrase**, **pool/phrases**, **pool/phraseSettings**, **pool/phraseWords** |
| `hud/sentenceOption` | HUD/HudModel.swift (SentenceOption) | 5 | 0 |  |
| `hud/skipTalkingButton` | HUD/SkipTalkingButton.swift | 3 | 0 |  |
| `hud/speechCaption` | HUD/SpeechCaption.swift | 3 | 0 |  |
| `hud/starRow` | HUD/StarRow.swift | 5 | 0 |  |
| `hud/statsOverlay` | HUD/StatsOverlay.swift | 3 | 0 |  |
| `hud/symbols` | — (not a port) | 2 | 0 |  |
| `hud/systemControls` | — (not a port) | 13 | 0 |  |
| `hud/turnSidewaysCard` | HUD/TurnSidewaysCard.swift | 2 | 0 |  |
| `hud/wingBadge` | HUD/WingBadge.swift | 5 | 0 |  |

### app: the boot, the play scene, the autopilots

| Module | Ports | Exports | `notPorted` | Imports from other packages (**value**, plain: type only) |
|---|---|---:|---:|---|
| `app/autoFiller` | App/AutoFiller.swift | 4 | 0 | **reading/gapSentence**, **reading/phonicsChallenge**, reading/readingTurn |
| `app/autoReader` | App/AutoReader.swift | 4 | 0 | fx/wandStream, **reading/readAlong**, **reading/sentenceSign** |
| `app/autopilots` | App/StoryAutopilot.swift (Autopilots) | 1 | 0 | world/level |
| `app/climbAutopilot` | App/ClimbAutopilot.swift | 8 | 0 | **climb/climbCourse**, **climb/climbPilot**, **climb/fallback**, **climb/perch**, **climb/pilotTarget**, **climb/pipWings**, **climbReading/climbReading**, **config/controls**, **game**, **quest/climbStory**, **quest/story**, **reading/sentenceSign**, **world/levelExit** |
| `app/cloudsAutopilot` | App/CloudsAutopilot.swift | 8 | 0 | **clouds/cloudCourse**, **clouds/cloudsStory**, **clouds/dragon**, **config/controls**, game, **quest/story**, **reading/gapSentence**, **reading/phonicsChallenge** |
| `app/demo/audioDemo` | — (not a port) | 1 | 0 |  |
| `app/demo/fxDemo` | — (not a port) | 1 | 0 | **fx/betweenWorlds**, **fx/ceremony**, **fx/effects**, **fx/orbDoor**, **fx/party**, fx/spectacleProtocols, **fx/starOrbs**, **fx/wandStream** |
| `app/demo/hudDemo` | — (not a port) | 1 | 0 | **config/phonicsSettings**, **pool/phrasePool**, **pool/phraseSettings**, **hud/endingVeil**, **hud/hud**, **hud/hudModel**, **hud/sentenceOption** |
| `app/demo/inputDemo` | — (not a port) | 1 | 0 |  |
| `app/demo/picturesDemo` | — (not a port) | 1 | 0 | assets, **pool/pictureGallery**, **pool/skySightArt**, **reading/meadowArt** |
| `app/demo/renderDemo` | — (not a port) | 1 | 0 |  |
| `app/demo/selfTest` | — (not a port) | 4 | 0 |  |
| `app/demo/signDemo` | — (not a port) | 1 | 0 | **reading/readAlong**, **reading/sentenceSign** |
| `app/dragonsAutopilot` | App/DragonsAutopilot.swift | 8 | 0 | **battle/bossScene**, **battle/dragonStory**, **battle/fightDragon**, **battle/gemSky**, **config/controls**, **game**, **quest/story** |
| `app/finaleAutopilot` | App/FinaleAutopilot.swift | 8 | 0 | game, **quest/finaleStory**, **quest/story**, **reading/sentenceSign** |
| `app/gameHost` | App/GameHostView.swift (GameHost) | 9 | 0 | **assets**, **battle/bossScene**, **battle/dragonStory**, **clouds/cloudsStory**, **config/battleSettings**, **config/phonicsSettings**, **game**, **gameAudio**, **garden/gardenStory**, **pool/phrasePool**, **pool/phraseSettings**, quest/story, world/level, **world/levelRegistry**, **hud/hudModel** |
| `app/gameHostView` | App/GameHostView.swift | 3 | 0 |  |
| `app/gardenAutopilot` | — (not a port) | 7 | 0 | **config/controls**, game, **garden/gardenCourse**, **garden/gardenStory**, **quest/story** |
| `app/launchOptions` | App/LaunchOptions.swift | 3 | 0 |  |
| `app/main` | — (not a port) | 0 | 0 | **gameAudio**, **hud/hud**, hud/hudModel |
| `app/playScene` | App/PlayScene.swift | 11 | 0 | **clouds/cloudsStory**, **config/controls**, **game**, **gameAudio**, **pool/pictureGallery**, **world/levelExit**, **hud/hudModel** |
| `app/storyAutopilot` | App/StoryAutopilot.swift | 10 | 0 | **config/controls**, **game**, **quest/readingQuest**, **quest/story**, **reading/clueThing**, **world/floatingIsland**, **world/levelExit** |

<!-- /generated:modules -->

## Stand-ins

Each stand-in was read in the Swift to see whether it is drawn only when its art is missing (then
leaving it out is right) or also in normal play. Normal play has every asset: `assets-src/` is
the iOS bundle's `Resources/` (same files), and every frame name the Swift looks up exists in its
atlas JSON.

| Stand-in | Swift branch | Verdict |
|---|---|---|
| Procedural tree | `TreeBackdrop.draw`: `if let segments … else drawTree` (TreeBackdrop.swift:282); `TreeSegments.init?` is nil only without `tree.json`, the base, the top or every middle | Left out. The sun and crown glows and the cloud puffs are drawn either way and are kept. The tree's door is not the tree's: it is `LevelExit.door` (an `OrbDoor`), painted (screenshots `tree/24`, `tree/27`). |
| `PlaceholderPerchPainter` | `AtlasPerchPainter.best` picks it only without the two atlases; `draw` hands a look to it only when its frame is missing — every `PerchLook` the game builds has a frame | Left out. Two of its values are used in normal play and are kept as private constants: the debris tints (`ClimbCourse`, NOTE in climbCourse.ts) and the confirmation glow (NOTE in atlasPerchPainter.ts). |
| Pip's wings | `PipWings.draw`: `if let sheet … else drawStandIn` (PipWings.swift:302); `pip-wings.json` is loaded by the tree, the tree's foot and the clouds | Left out. The glow and sparkles around them are drawn either way and are kept. `CloudPip` and the battle have no stand-in. |
| Sky sights' cartoons | `SkySights.draw`: `if let art, art.paints(sight)`; `paints` is false only for a seated or pig picture missing its frames, and `drawThing` falls back to shapes only when a frame is missing — all 89 `sky-sights` frames exist | Left out. Every normal-play caller passes the art. The gold ship's sparkle is on the painted path and is kept. |
| Clue things' toys and bench | `ClueThing.drawToy`: `if let art { drawPainted } else { shader }`; `MeadowArt.init?` needs every toy frame, all present | Left out. The bench is drawn in normal play but painted: `drawBench` stretches the `bench` frame (its `mark` is above its anchor, so it never falls to the wooden seat). Screenshots `meadow/20`, `meadow/22` show painted pictures. |
| The door from orbs | `OrbDoor.draw`: `if let art { drawPainted; return }` (OrbDoor.swift:180); `Game` always sets `exit.door.art` from `objects` | Left out. The doorway's glass, the portal, the vortex, the aura and the hint are drawn either way and are kept. |
| Dragon, Twinkle | `Dragon.draw`/`TwinkleFairy.draw` draw shapes only when their sheet is nil; both sheets (with their sockets) are loaded by the clouds and the fights | Left out. The socket fallbacks are kept. The battle's own stand-in paths (`FightDragon`, `Rhonoa`, `BossScene`, `GemSky`) were kept by their author. |
| Castle layers | `CastleVisit` draws each layer's stand-in only when its texture or cut is missing; all five layers and `castle.json` exist | Left out. `CastleManifest`'s defaults stay (the file can be absent). |

## Conventions

Checked by `scripts/gameConventions.ts` over every module (`tests/game/conventions.test.ts`):

- **Headers.** Line 1 `// Port of FairyWings/<Path>/<File>.swift`, with ` (<Type>)` when the
  module ports one type of a file holding several. Line 2 `// SKELETON: signatures only` exactly
  while any body is `notPorted`; a module with none has no such line. Further remarks go on line 3.
- **TypeScript.** No `any`, `interface`, `class`, `enum`, `namespace`, default exports or
  `@ts-` comments. No `undefined`. Optional members only in load-time argument types (`*Parts`,
  `*Fields`, `*Options`) and JSON file shapes (`*File`, for keys a file may leave out).
- **Imports.** Modules are imported as namespaces. Named imports only for free functions
  (`engine/core/math`, `closed`, `spawnCount`), the engine's `Shape` and `Blend`, and `notPorted`.
- **Records.** A module with a `create` exports the record named after the module and `create`
  returns it (or `| null` for a failable init). Every non-private Swift `init` has a `create`
  (`create<Label>` for more; a data type kept in its file's module has `create<Type>`).
- **Protocols.** A record of functions (function-typed fields, never method signatures, never
  methods in object literals). Each conformance is a function named after the protocol in lower
  camel case, taking the conforming record (`levelAutopilot(pilot)`, `story(quest)`,
  `clueStage(climb)`); a conformance declared by an extension in another file lives in that file's
  module (`AudioAdapters.voicePlayer`, `CeremonyAdapters.ceremonyOrbs`, `PerchClue.clueCandidate`).
  A protocol with defaults has `withDefaults(parts: XParts)` (prefixed when it lives inside another
  module: `playerEventsWithDefaults`).
- **Stories.** Every concrete story module exports `story(x)`, `fromStory(story)` (Swift's
  `as? X`), `allPhases`, `phaseNames` (the static array; the instance property returns it) and
  `phaseIndex(x)`.
- **`out`.** A function returning a struct on the frame path takes `out` last. A function that
  fills a kept record from an init's arguments is `set<Label>(out, …)`, the record first.
- **Stored optional value records** (`Vec2`, ranges, views): a kept record plus a `has…` flag,
  never `T | null` (written in place, never replaced). References and immutable data stay `T | null`.
- **Names.** A field and a module function never share a name: the function is a Swift label
  overload and gets its label (`letterCountOfWord`, `positionAlpha`).

## Reconciliation decisions

The five skeleton authors wrote their packages in parallel; reconciling them changed the
following. Each item says what changed, why, and in which modules.

### Where types live (importers moved to the owner)

- `SkySight` is its own module (`pool/skySight`), not `Picture.SkySight`; `PhraseChoice` is
  `pool/phraseChoice`, not `PhrasePool.PhraseChoice`; `SentenceOption` is `hud/sentenceOption`,
  not `HudModel.SentenceOption`; `SkyFrame` is `clouds/skyFrame`, not `CloudsArt.SkyFrame`;
  `ClimbPlayfield` is `climb/climbPlayfield`, not `Perch.ClimbPlayfield`. Each has members of its
  own (PORTING §2). Changed: climbCourse, perch, climbSentence, clueProtocols, cloudsStory,
  climbStory, game, readingQuest, story, phrasePool, obstacleCourse, tree, treeFoot.
- Swift extension members declared in another file live in **the declaring file's module**, with
  their Swift name, prefixed with the extended type's name only where they would clash: Tree.swift's
  `ClimbLayout.tree` is `Tree.climbLayoutTree()` (the climb author had guessed `Tree.climbLayout`),
  Clouds.swift's `FlightAbility.clouds` is `Clouds.flightAbilityClouds`, Picture.swift's
  `ThingLook.differences(from:)` moved from reading/thingLook to `Picture.differences(look,
  other)` (as MeadowArt's `SkyFrame` extension, CloudsArt's `QuadRenderer`/`SpriteSheet`
  extensions, GuideOrb's `PerchColor.orbHue` and SkyCritters' `randomElement` already were).
- A Swift static computed property is a function: `CastleArt.textures()`, `sheets()`,
  `dataFiles()`, `BattleArt.textures()`, `sheets()`, `atlases()` (the world author had used them as
  arrays). Changed: world/clouds, world/dragons.

### Module load: lazy statics, cycles and the bodies run at import

- **Swift `static let`s whose initializer runs game code are functions that compute once**
  (Swift's statics are lazy; a module-level constant runs at import). The levels
  (`Meadow.meadow()`, `Tree.tree()`, `TreeFoot.treeFoot()`, `Clouds.clouds()`, `Clouds.castle()`,
  `Dragons.dragons()`, `Dragons.dragonBoss()`), `LevelRegistry.all()` and `shortcuts()`,
  `Tree.climbLayoutTree()` and `VoiceCues.schedule()`. Importing the registry no longer runs
  the climb's layout generator (a `notPorted` body today, a cost for every visitor later) nor
  reads any story or art module.
- `ReadingTurn.Tuning` no longer repeats seven of `ReadingQuest.Tuning`'s values (`grownUpWord`,
  `okSwallowsCastMs`, `starDrop`, `starPop`, `starRise`, `wordCheerFor`, `chimeStep`): its bodies
  read `ReadingQuest.Tuning`. `readingQuest` imports `readingTurn`, so copying them at load reads
  a half-loaded module whichever loads first.
- `VoiceCues.schedule` restated `ReadingQuest.Tuning.allWordsAt` as `1.0` to dodge the same cycle;
  it is now made on first use and reads the constant.
- Tiny bodies the level data calls at import are ported: `CloudsArt.folder`, `CastleArt.folder`,
  `textures`, `sheets`, `dataFiles`, `BattleArt.folder`, `textures`, `sheets`, `atlases`,
  `SkySightArt.pictureAtlases` (was an empty placeholder), `PerchMetrics.of`.
- **Cycle graph.** Before: one value-import cycle, `quest/climbStory ↔ world/tree`, with
  `world/tree` calling `ClimbLayout.generate` (and `ClimbSentences.forkLooks`, `PerchMetrics.of`,
  `CloudsArt.folder`) at import, so `tree`, `treeFoot`, `levelRegistry`, `clouds`, `meadow`,
  `dragons` and `climbStory` failed to import; and, implied by the Swift (bodies to come),
  `reading/readingTurn → quest/readingQuest` (Tuning read at load) against `readingQuest →
  readingTurn`, and `quest/voiceCues → quest/readingQuest` likewise. After: the one cycle left is
  `climbStory ↔ tree` (`tree()` makes a `ClimbStory`; `ClimbStory.create`'s default layout calls
  `Tree.climbLayoutTree()`), and neither reads the other at load. Every module imports first, alone
  (tests/game/imports.test.ts).

### Story and protocol contracts

- `fromStory` added to `ClimbStory`, `CloudsStory` and `DragonStory` (the autopilots and
  `GameHost` cast the running story; `ReadingQuest` and `FinaleStory` had it).
- `phaseNames` is the static constant in every story (`CloudsStory` and `DragonStory` had
  `phaseNames(story)` functions).
- The clouds' and the fights' autopilots export `levelAutopilot`, not `autopilot`.
- The spectacle protocols (`fx/spectacleProtocols`) and `PhonicsEvents` use function-typed fields
  like every other protocol record (they had method signatures). `ReadingTurn.phonicsEvents(turn)`
  added for its conformance.
- Methods in object literals flattened to module functions, named like `SkySights`' `Brush`
  functions already were: `ClueThing.paintedFill`, `paintedLayout`, `SkySights.paintedCritterHeight`.

### Signatures (cross-package checks against the Swift call sites)

- `Story.setQuestView(out, x, y, width, height = 1080)` added: the clouds' and the fights'
  `update` make a `QuestView` from scalars every step (DragonStory.swift:684, CloudsStory.swift:701).
- `Player.socketPoint(player, sx, sy, dx = 0, dy = 0, out)`: Swift's defaults kept
  (Wings.swift:203 relies on them), as elsewhere in the skeleton.
- Label overloads beside a same-named field get their labels: `SentenceSign.letterCountOfWord`
  (AutoReader.swift:88 calls it; `sign.letterCount` is the whole sentence's),
  `MarkedSentence.piecesGrouped`, `AtlasSprite.uvColumns`, `ClimbCamera.zoomToShow`,
  `Fallback.targetIndexBroke`, `GuideOrb.positionAlpha`, `PhonicsSettings.modeLevelDefault`,
  `ClimbStory.phaseFor`, `SentenceOption.idFor`.
- `ReadAlong.aimFrom(p, out)` is `setAim(out, p)` (fills a kept record, as `PilotTarget.set`,
  `setQuestViewCamera`).
- Everything else three audits compared matched: every exported function of core, world, actors,
  prizes, config, adapters, quest, hud and app (442) against its Swift declaration; the reading,
  pool and fx functions other packages call (about 160 of 366 exports) and the climb, climbReading,
  clouds and battle members other packages use (about 140 uses) against every cross-package Swift
  call site (order, presence, defaults, `out`, colour + alpha, scalars, optionality, return types);
  the fields read or written across packages; every protocol record against its Swift
  requirements and its conformers.

### Records and data

- Stored optional vectors are kept records with `has…` flags (as `DragonStory.herPin`,
  `ClimbCamera.show` and `SkySightsFigures.Layout.b` already were): `SkyCamera.stageTarget`,
  `stage`; `SkyFrame.mark` (so `copy` and `mirrored` allocate nothing); `PhonicsChallenge.pickedPoint`,
  `streamEnd`; `ReadAlong.pointAt`; `ReadingTurn.screenTip`, `pickedPoint`.
- Parsed JSON is `Assets.Json` (the value `JSON.parse` gives), not `unknown`: `Atlas.json`,
  `Assets.data`, `create`, `headless`. Each reader checks it against its file's shape and gets
  null without it, as Swift's `try? JSONDecoder().decode` does. The shapes are typed:
  `SkyAtlas.AtlasFile`, `PerchAtlasFile`, `TreeManifest`, `CastleArt.CastleManifestFile`,
  `SkyScenery.ManifestFile`.
- `ClimbEvents.withDefaults` takes `ClimbEventsParts`; `ThingLook.create` takes `ThingLookFields`.

### Files added or reshaped

- `app/gameHost.ts` and `app/gameHostView.ts`: skeletons of `GameHostView.swift`'s `GameHost` (the
  host that loads levels, moves on and wires the HUD) and the view hosting the canvas. No author
  had them; `load` takes the canvas (the web makes the GPU context from it).
- Every game module imports other modules as namespaces (58 modules used named imports).
- Headers name the Swift file first (`// Port of FairyWings/…/File.swift (Type)`, was `// Port of
  Type in …` in 18 modules); complete data modules (`battleTalk`, `perchPainter`, `treeArt`,
  `clueProtocols`, `controls`, `assetRef`) drop the `SKELETON` line.
- Engine tests written against the renderer stub (`spriteSheet.test.ts`, `frameDriver.test.ts`)
  use `Texture.create` and real quads.

### For the architect: rule-book gaps met, and how they were decided

1. **Lazy statics** (no rule): a Swift `static let` whose initializer runs game code is a function
   of no arguments with the static's name that computes once. Plain data stays a constant.
2. **Extension members in another file** (no rule beyond `Foo+Bar.swift`): the declaring file's
   module, Swift name, prefixed with the type's name on a clash.
3. **§4 "out last" vs filling a kept record from an init**: `set<Label>(out, …)`, record first
   (the engine's `Color.set`, `ClosedRange.set`; the authors' `PilotTarget.set`,
   `setQuestViewCamera`). `out` last stays the rule for results computed from other records.
4. **Defaults before a required trailing `out`**: kept as documentation (callers pass them).
5. **An optional `Vec2` parameter** (§2 spells `Vec2` as `x, y`, not `Vec2?`): `Readonly<Vec2> |
   null`, read at once, never kept (`WandStream.update`'s `target`, `SkyFrame.create`'s `mark`).
6. **Label-less overloads** (§2 appends a label that isn't there): append the parameter's name
   (`ReadingTurn.preparePhrase`); a static clashing with an instance method of the same name
   takes `From` (`MarkedSentence.piecesFrom`).
7. **A Swift static and instance member with one name** (`static let phaseNames` and `var
   phaseNames`): one export, the static.
8. **Secondary types with only inits** ("methods of its own"): inits do not count; such a type stays
   in its file's module with `create<Type>` (`CastleManifest`, `BossThings`, `QuestView`,
   `Motion`); one with a static function is its own module (`PerchAtlasFile`, `TreeManifest`).
9. **Nested types' static functions**: module functions named `<nestedType><Function>`
   (`brushHat`, `paintedFill`).
10. **Stored optional structs** (§4 is silent on storage): kept record plus `has…` flag for value
    records; `T | null` for references and immutable data.
11. **Optional keys in JSON file shapes**: allowed in `*File` types (the engine's
    `SpriteSheet.SheetFile` does the same).
12. **A protocol requirement a stored property satisfies** (`LevelCamera.centre` on
    `BattleCamera`): the field and a `centre(record, out)` function share the name, as the engine's
    `FixedCamera` does.
13. **Plain enums as numeric `as const` objects named after their module** read
    `ElfPose.ElfPose.ponder` under namespace imports. Kept for uniformity.
14. **The page entry** (`app/main.ts`) boots on import; it is the one module the import test skips.
