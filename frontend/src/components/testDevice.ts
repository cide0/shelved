// The devices that the tests pretend to be.
import { vi } from 'vitest'

const macAgent = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15'
const androidAgent = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36'

const devices = {
  iPhone: {
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
    maxTouchPoints: 5,
    isTouch: true,
  },
  iPadAsMac: { userAgent: macAgent, maxTouchPoints: 5, isTouch: true },
  android: { userAgent: androidAgent, maxTouchPoints: 5, isTouch: true },
  androidWithMouse: { userAgent: androidAgent, maxTouchPoints: 5, isTouch: false },
  otherPhone: { userAgent: 'Mozilla/5.0 (Mobile; rv:120.0) Gecko/120.0 Firefox/120.0', maxTouchPoints: 5, isTouch: true },
  mac: { userAgent: macAgent, maxTouchPoints: 0, isTouch: false },
  windowsWithTouch: { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0.0.0', maxTouchPoints: 10, isTouch: false },
}

export function useDevice(name: keyof typeof devices) {
  const { isTouch, ...navigator } = devices[name]
  vi.stubGlobal('navigator', navigator)
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('coarse') && isTouch }))
}
