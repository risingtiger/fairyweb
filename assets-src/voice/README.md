# Voice-over

Every spoken line in the game, one file per line.

- **Name:** `<speaker>-<what's said>.mp3`, lower-case words joined by hyphens. The speaker is the
  first word: `elf-` (the elf) or `crystal-` (Crystal, the fairy). The rest is a short name for the
  line (`elf-lets-go`, `crystal-intro-accept`).
- **Format:** mono MP3, 44.1 kHz. Every line plays through one voice node, connected at the first
  line's format, so all of them must match.
- **Adding a line:** drop the file here, add a `Line` (speaker, file name without `.mp3`, length in
  seconds from `afinfo`) to `AudioMix.Voice` and to `AudioMix.Voice.all`, then cue it in
  `VoiceCues.schedule`.
