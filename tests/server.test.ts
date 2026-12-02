import { afterAll, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir, type NetworkInterfaceInfo } from 'node:os'
import { join } from 'node:path'
import { buildSan, ensureSelfSignedCert, lanAddresses, resolveTls } from '../server'

const scratch = await mkdtemp(join(tmpdir(), 'fairyweb-server-test-'))
afterAll(() => rm(scratch, { recursive: true, force: true }))

function iface(address: string, family: 'IPv4' | 'IPv6', internal = false): NetworkInterfaceInfo {
  return family === 'IPv4'
    ? { address, netmask: '255.255.255.0', family: 'IPv4', mac: '00:00:00:00:00:00', internal, cidr: `${address}/24` }
    : { address, netmask: 'ffff::', family: 'IPv6', mac: '00:00:00:00:00:00', internal, cidr: `${address}/64`, scopeid: 0 }
}

test('lanAddresses keeps external IPv4 addresses and puts en* first', () => {
  const ips = lanAddresses({
    lo0: [iface('127.0.0.1', 'IPv4', true), iface('::1', 'IPv6', true)],
    utun0: [iface('10.8.0.2', 'IPv4'), iface('fe80::1', 'IPv6')],
    en0: [iface('fe80::2', 'IPv6'), iface('192.168.1.42', 'IPv4')],
    en1: [iface('192.168.1.42', 'IPv4'), iface('192.168.1.99', 'IPv4')],
  })
  expect(ips).toEqual(['192.168.1.42', '192.168.1.99', '10.8.0.2'])
})

test('buildSan includes localhost, hostname, and sorted unique IPs', () => {
  const san = buildSan(['192.168.1.99', '10.0.0.5', '192.168.1.99'], 'my-mac.local')
  expect(san).toBe('DNS:localhost,IP:127.0.0.1,IP:::1,DNS:my-mac.local,IP:10.0.0.5,IP:192.168.1.99')
})

test('ensureSelfSignedCert generates, caches, and regenerates when IPs change', async () => {
  const dir = join(scratch, 'self-signed')
  const first = ensureSelfSignedCert(dir, ['192.168.40.111'], 'test-host.local')
  const firstPem = await first.cert.text()
  expect(first.selfSigned).toBe(true)
  expect(firstPem).toContain('BEGIN CERTIFICATE')

  const inspected = Bun.spawnSync(['openssl', 'x509', '-in', first.certPath, '-noout', '-ext', 'subjectAltName'], {
    stdout: 'pipe',
    stderr: 'pipe',
  })
  expect(inspected.exitCode).toBe(0)
  const sanText = inspected.stdout.toString()
  expect(sanText).toContain('DNS:localhost')
  expect(sanText).toContain('DNS:test-host.local')
  expect(sanText).toContain('IP Address:192.168.40.111')

  const cached = ensureSelfSignedCert(dir, ['192.168.40.111'], 'test-host.local')
  expect(await cached.cert.text()).toBe(firstPem)

  const rotated = ensureSelfSignedCert(dir, ['192.168.40.222'], 'test-host.local')
  expect(await rotated.cert.text()).not.toBe(firstPem)
})

test('resolveTls handles HTTP, mismatched env vars, custom certs, and self-signed fallback', async () => {
  expect(resolveTls({ https: false, certPath: null, keyPath: null, ips: [] })).toBeNull()
  expect(() => resolveTls({ https: false, certPath: '/tmp/a.pem', keyPath: null, ips: [] })).toThrow()

  const customDir = join(scratch, 'custom')
  const generated = ensureSelfSignedCert(customDir, ['192.168.1.10'])
  await Bun.write(join(customDir, 'cert.pem'), generated.cert)
  await Bun.write(join(customDir, 'key.pem'), generated.key)

  const autoPicked = resolveTls({ https: true, certPath: null, keyPath: null, ips: ['192.168.1.10'], tlsDir: customDir })
  expect(autoPicked?.selfSigned).toBe(false)
  expect(autoPicked?.certPath).toBe(join(customDir, 'cert.pem'))

  const fallbackDir = join(scratch, 'fallback')
  const selfSigned = resolveTls({ https: true, certPath: null, keyPath: null, ips: ['192.168.1.10'], tlsDir: fallbackDir })
  expect(selfSigned?.selfSigned).toBe(true)
})
