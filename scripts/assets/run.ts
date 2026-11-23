// Runs a command-line encoder and fails loudly: a non-zero exit throws with the command and its stderr.

export type Output = { stdout: Uint8Array; stderr: string }

export async function run(command: string[]): Promise<Output> {
  const child = Bun.spawn(command, { stdout: 'pipe', stderr: 'pipe', stdin: 'ignore' })
  const [stdout, stderr, code] = await Promise.all([
    new Response(child.stdout).bytes(),
    new Response(child.stderr).text(),
    child.exited,
  ])
  if (code !== 0) throw new Error(`${command.join(' ')}\nexited with ${code}\n${stderr.trim()}`)
  return { stdout, stderr }
}

/** The first line a tool prints for `args` (its version), so a tool upgrade re-encodes everything. */
export async function versionLine(command: string[]): Promise<string> {
  const { stdout, stderr } = await run(command)
  const text = new TextDecoder().decode(stdout) + stderr
  return text.split('\n')[0]!.trim()
}
