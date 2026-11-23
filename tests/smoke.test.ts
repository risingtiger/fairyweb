import { expect, test } from 'bun:test'

test('index.html links its script and stylesheet by relative URLs', async () => {
  const html = await Bun.file(new URL('../index.html', import.meta.url)).text()
  expect(html).toContain('src="./src/app/main.ts"')
  expect(html).toContain('href="./src/hud/hud.css"')
})
