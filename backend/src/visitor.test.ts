import { describe, expect, it } from 'vitest'
import { networkOf, visitorNetwork } from './visitor.ts'

describe('networkOf', () => {
  it.each([
    ['203.0.113.7', '203.0.113.7'],
    // How Node.js writes an IPv4 address when it listens on IPv6 too.
    ['::ffff:203.0.113.7', '203.0.113.7'],
    ['2001:db8:1:2:3:4:5:6', '2001:db8:1:2::/64'],
    ['2001:DB8:1:2::1', '2001:db8:1:2::/64'],
    ['2001:db8::1', '2001:db8:0:0::/64'],
    ['::1', '0:0:0:0::/64'],
    ['fe80::1%eth0', 'fe80:0:0:0::/64'],
  ])('of %s is %s', (address, network) => {
    expect(networkOf(address)).toBe(network)
  })

  it('tells neighboring networks apart', () => {
    expect(networkOf('2001:db8:1:2::1')).not.toBe(networkOf('2001:db8:1:3::1'))
  })
})

describe('visitorNetwork', () => {
  const request = (header?: string) => ({
    headers: { 'x-real-ip': header },
    socket: { remoteAddress: '10.0.0.1' },
  })

  it('is the address that Railway reports', () => {
    expect(visitorNetwork(request('203.0.113.7'), true)).toBe('203.0.113.7')
  })

  it('ignores the header elsewhere, as visitors could send it themselves', () => {
    expect(visitorNetwork(request('203.0.113.7'), false)).toBe('10.0.0.1')
  })

  it.each([undefined, '', 'nonsense'])('is the address of the connection for the header %s', (header) => {
    expect(visitorNetwork(request(header), true)).toBe('10.0.0.1')
  })
})
