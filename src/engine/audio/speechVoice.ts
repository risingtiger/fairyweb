/**
 * Browser-safe Web Speech API text-to-speech voice-over fallback.
 *
 * Game-agnostic: callers register named scripts with voice profiles, and `VoiceQueue` falls back to
 * speaking a registered script whenever no recorded audio file is available. In headless or
 * unsupported environments (`bun test`, browsers without `speechSynthesis`), `browserBackend()`
 * degrades cleanly to a no-op returning `false`.
 */

export type SpeechVoiceProfile = {
  readonly pitch: number
  readonly rate: number
  readonly volume: number
  readonly voiceHint: string
}

export type SpeechScript = {
  readonly text: string
  readonly profile: SpeechVoiceProfile
}

export type SpeechBackend = {
  speak: (text: string, profile: SpeechVoiceProfile, onEnd: () => void) => boolean
  cancel: () => void
}

export type SpeechVoice = {
  readonly scripts: Map<string, SpeechScript>
  readonly backend: SpeechBackend
  speaking: boolean
  currentName: string | null
}

/** Per-instance utterance generation to ignore stale callbacks after cancel or replacement. */
const tokens = new WeakMap<SpeechVoice, number>()

function nextToken(speech: SpeechVoice): number {
  const token = (tokens.get(speech) ?? 0) + 1
  tokens.set(speech, token)
  return token
}

function getSynthesis(): SpeechSynthesis | null {
  if (
    typeof globalThis === 'undefined' ||
    !('speechSynthesis' in globalThis) ||
    typeof SpeechSynthesisUtterance === 'undefined'
  ) {
    return null
  }
  const synth = globalThis.speechSynthesis
  if (!synth) return null
  return synth
}

function pickVoice(synth: SpeechSynthesis, voiceHint: string): SpeechSynthesisVoice | null {
  const voices = synth.getVoices()
  if (voices.length === 0) return null
  const english = voices.filter((voice) => voice.lang.toLowerCase().startsWith('en'))
  const hint = voiceHint.trim().toLowerCase()
  if (hint.length > 0) {
    const englishMatch = english.find((voice) => voice.name.toLowerCase().includes(hint)) ?? null
    if (englishMatch !== null) return englishMatch
    const anyMatch = voices.find((voice) => voice.name.toLowerCase().includes(hint)) ?? null
    if (anyMatch !== null) return anyMatch
  }
  return english.find((voice) => voice.default) ?? english.find((voice) => voice.localService) ?? english[0] ?? null
}

/** Browser Web Speech API backend; safe no-op returning `false` when speech synthesis is unavailable. */
export function browserBackend(): SpeechBackend {
  // Strong reference prevents Chrome/Safari from GC'ing the active utterance before `onend`.
  let activeUtterance: SpeechSynthesisUtterance | null = null
  let pendingTimer: ReturnType<typeof setTimeout> | null = null
  let generation = 0

  const clearPending = (): void => {
    if (pendingTimer !== null) {
      clearTimeout(pendingTimer)
      pendingTimer = null
    }
  }

  return {
    speak: (text: string, profile: SpeechVoiceProfile, onEnd: () => void): boolean => {
      const synth = getSynthesis()
      if (synth === null) return false
      try {
        clearPending()
        generation += 1
        const myGen = generation
        const utterance = new SpeechSynthesisUtterance(text)
        const voice = pickVoice(synth, profile.voiceHint)
        if (voice !== null) utterance.voice = voice
        utterance.lang = voice !== null ? voice.lang : 'en-US'
        utterance.pitch = profile.pitch
        utterance.rate = profile.rate
        utterance.volume = profile.volume
        let finished = false
        const finish = () => {
          if (finished) return
          finished = true
          if (activeUtterance === utterance) activeUtterance = null
          onEnd()
        }
        utterance.onend = finish
        utterance.onerror = finish
        activeUtterance = utterance

        const startNow = (): void => {
          if (myGen !== generation) return
          if (synth.paused) synth.resume()
          synth.speak(utterance)
        }

        // Only cancel if an utterance is actually active or queued; calling `synth.cancel()`
        // synchronously right before `synth.speak()` swallows the new utterance on Chrome/Safari.
        if (synth.speaking || synth.pending) {
          synth.cancel()
          pendingTimer = setTimeout(() => {
            pendingTimer = null
            startNow()
          }, 0)
        } else {
          startNow()
        }
        return true
      } catch {
        activeUtterance = null
        return false
      }
    },
    cancel: () => {
      clearPending()
      generation += 1
      activeUtterance = null
      const synth = getSynthesis()
      if (synth === null) return
      try {
        if (synth.speaking || synth.pending) synth.cancel()
      } catch {
        // Ignore browser speech synthesis cancel failures.
      }
    },
  }
}

/** Primes the browser voice list (call inside the Play gesture so Safari/Chrome unlock TTS). */
export function warmUp(_speech: SpeechVoice | null): void {
  const synth = getSynthesis()
  if (synth === null) return
  try {
    synth.getVoices()
    if (synth.paused) synth.resume()
  } catch {
    // Ignore browser speech synthesis warm-up errors.
  }
}

/** Creates a speech voice store backed by `backend` (or the browser Web Speech API when null). */
export function create(backend: SpeechBackend | null = null): SpeechVoice {
  return {
    scripts: new Map(),
    backend: backend ?? browserBackend(),
    speaking: false,
    currentName: null,
  }
}

/** Registers (or replaces) the spoken script and voice profile for `name`. */
export function register(
  speech: SpeechVoice,
  name: string,
  text: string,
  profile: SpeechVoiceProfile,
): void {
  speech.scripts.set(name, { text, profile })
}

/** True when `name` has a registered speech script. */
export function hasScript(speech: SpeechVoice, name: string): boolean {
  return speech.scripts.has(name)
}

/** Speaks the registered script for `name`, invoking `onEnd` once when finished. Returns false if unavailable. */
export function speak(speech: SpeechVoice, name: string, onEnd: () => void): boolean {
  const script = speech.scripts.get(name) ?? null
  if (script === null) return false
  const token = nextToken(speech)
  speech.speaking = true
  speech.currentName = name
  const started = speech.backend.speak(script.text, script.profile, () => {
    if (tokens.get(speech) !== token) return
    nextToken(speech)
    speech.speaking = false
    speech.currentName = null
    onEnd()
  })
  if (!started && tokens.get(speech) === token) {
    nextToken(speech)
    speech.speaking = false
    speech.currentName = null
  }
  return started
}

/** Cancels any active speech utterance immediately and suppresses its pending `onEnd`. */
export function cancel(speech: SpeechVoice): void {
  nextToken(speech)
  speech.speaking = false
  speech.currentName = null
  speech.backend.cancel()
}
