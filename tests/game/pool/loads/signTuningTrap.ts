// Stands in for game/reading/sentenceSign in noSignAtLoad.ts: any read of `Tuning` throws.
export const Tuning = new Proxy({}, {
  get(_target, key) {
    throw new Error(`SentenceSign.Tuning.${String(key)} read`)
  },
})
