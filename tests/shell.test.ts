import { describe, it, expect } from 'vitest'
import { NAV_ITEMS } from '../src/components/shell/AppSidebar'
import { isAppShellRoute, isEmergencyRoute, isAboutRoute } from '../src/lib/routes'

describe('SafeSteps App Shell Specifications', () => {
  it('defines the required primary navigation items matching Stitch', () => {
    const labels = NAV_ITEMS.map((item) => item.label)
    expect(labels).toContain('Chat')
    expect(labels).toContain('My reports')
    expect(labels).toContain('Medicines')
    expect(labels).toContain('Trends')
    expect(labels).toContain('Health profile')
    expect(labels).toContain('History')
    expect(labels).toContain('Check-ins')
    expect(labels).toContain('Settings')
    expect(NAV_ITEMS.length).toBe(8)
  })

  it('binds correct URLs to each navigation item', () => {
    const navMap = Object.fromEntries(NAV_ITEMS.map((item) => [item.label, item.href]))
    expect(navMap['Chat']).toBe('/chat')
    expect(navMap['My reports']).toBe('/reports')
    expect(navMap['Medicines']).toBe('/medicines')
    expect(navMap['Trends']).toBe('/trends')
    expect(navMap['Check-ins']).toBe('/check-ins')
    expect(navMap['Health profile']).toBe('/profile')
    expect(navMap['History']).toBe('/history')
    expect(navMap['Settings']).toBe('/settings')
  })

  it('matches all routes to allowed protected redirects', () => {
    NAV_ITEMS.forEach((item) => {
      expect(item.href.startsWith('/')).toBe(true)
    })
  })

  it('correctly isolates app shell routes from marketing routes to prevent duplicate layout chrome', () => {
    // App shell routes MUST be recognized so marketing navbar/footer/disclaimer are suppressed
    expect(isAppShellRoute('/profile')).toBe(true)
    expect(isAppShellRoute('/chat')).toBe(true)
    expect(isAppShellRoute('/chat/123')).toBe(true)
    expect(isAppShellRoute('/medicines')).toBe(true)
    expect(isAppShellRoute('/medicines/interactions')).toBe(true)
    expect(isAppShellRoute('/reports')).toBe(true)
    expect(isAppShellRoute('/trends')).toBe(true)
    expect(isAppShellRoute('/check-ins')).toBe(true)
    expect(isAppShellRoute('/history')).toBe(true)
    expect(isAppShellRoute('/settings')).toBe(true)
    expect(isAppShellRoute('/admin')).toBe(true)
    expect(isAppShellRoute('/clinician')).toBe(true)

    // Public / marketing pages must NOT be treated as app shell routes
    expect(isAppShellRoute('/')).toBe(false)
    expect(isAppShellRoute('/privacy')).toBe(false)
    expect(isAppShellRoute('/terms')).toBe(false)
    expect(isAppShellRoute('/consent')).toBe(false)
    expect(isAppShellRoute('/chat-guest')).toBe(false)

    // Emergency and about route helpers
    expect(isEmergencyRoute('/emergency')).toBe(true)
    expect(isEmergencyRoute('/profile')).toBe(false)
    expect(isAboutRoute('/about')).toBe(true)
    expect(isAboutRoute('/')).toBe(false)
  })
})
