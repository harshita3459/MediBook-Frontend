/**
 * API UTILITIES & ERROR HANDLING TESTS
 * Covers: normalizeAppointment, normalizeSlot, normalizeProvider,
 *         asArray, isRole, normalizeDate/Time edge cases,
 *         getFriendlyErrorMessage, fetch failure handling
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
    normalizeAppointment,
    normalizeSlot,
    normalizeProvider,
    asArray,
    isRole,
    getFriendlyErrorMessage,
    tokenStorage,
} from '../components/api'

// ─────────────────────────────────────────────────────────────────────────────

describe('asArray', () => {
    it('returns array as-is', () => {
        expect(asArray([1, 2, 3])).toEqual([1, 2, 3])
    })

    it('returns content field when data has .content', () => {
        expect(asArray({ content: ['a', 'b'] })).toEqual(['a', 'b'])
    })

    it('returns empty array for null/undefined', () => {
        expect(asArray(null)).toEqual([])
        expect(asArray(undefined)).toEqual([])
    })

    it('returns empty array for non-array without .content', () => {
        expect(asArray({ totalPages: 1 })).toEqual([])
    })
})

// ─────────────────────────────────────────────────────────────────────────────

describe('isRole', () => {
    it('returns true when profile role matches', () => {
        expect(isRole({ role: 'PROVIDER' }, 'PROVIDER')).toBe(true)
        expect(isRole({ role: 'ADMIN' }, 'ADMIN')).toBe(true)
    })

    it('returns false when roles do not match', () => {
        expect(isRole({ role: 'PATIENT' }, 'PROVIDER')).toBe(false)
    })

    it('is case-insensitive', () => {
        expect(isRole({ role: 'provider' }, 'PROVIDER')).toBe(true)
    })

    it('returns false for null/undefined profile', () => {
        expect(isRole(null, 'PROVIDER')).toBe(false)
        expect(isRole(undefined, 'ADMIN')).toBe(false)
    })
})

// ─────────────────────────────────────────────────────────────────────────────

describe('normalizeProvider', () => {
    it('returns null for null input', () => {
        expect(normalizeProvider(null)).toBeNull()
    })

    it('maps verified → isVerified', () => {
        expect(normalizeProvider({ verified: true }).isVerified).toBe(true)
    })

    it('maps available → isAvailable', () => {
        expect(normalizeProvider({ available: true }).isAvailable).toBe(true)
    })

    it('prefers isVerified over verified when both present', () => {
        expect(normalizeProvider({ verified: false, isVerified: true }).isVerified).toBe(true)
    })

    it('defaults isVerified to false when not provided', () => {
        expect(normalizeProvider({}).isVerified).toBe(false)
    })

    it('defaults isAvailable to false when not provided', () => {
        expect(normalizeProvider({}).isAvailable).toBe(false)
    })
})

// ─────────────────────────────────────────────────────────────────────────────

describe('normalizeAppointment', () => {
    it('returns null for null input', () => {
        expect(normalizeAppointment(null)).toBeNull()
    })

    it('normalizes ISO date string — keeps YYYY-MM-DD part', () => {
        const result = normalizeAppointment({
            appointmentDate: '2026-04-26T00:00:00',
            startTime: '10:00:00',
            endTime: '10:30:00',
        })
        expect(result.appointmentDate).toBe('2026-04-26')
    })

    it('normalizes time string — strips seconds to HH:MM', () => {
        const result = normalizeAppointment({
            appointmentDate: '2026-04-26',
            startTime: '22:04:00',
            endTime: '22:34:00',
        })
        expect(result.startTime).toBe('22:04')
        expect(result.endTime).toBe('22:34')
    })

    it('normalizes Java LocalDate array format [YYYY, M, D]', () => {
        const result = normalizeAppointment({
            appointmentDate: [2026, 4, 26],
            startTime: [22, 4],
            endTime: [22, 34],
        })
        expect(result.appointmentDate).toBe('2026-04-26')
        expect(result.startTime).toBe('22:04')
        expect(result.endTime).toBe('22:34')
    })

    it('pads single-digit month and day', () => {
        const result = normalizeAppointment({
            appointmentDate: [2026, 1, 5],
            startTime: [9, 5],
            endTime: null,
        })
        expect(result.appointmentDate).toBe('2026-01-05')
        expect(result.startTime).toBe('09:05')
    })

    it('passes through unrelated fields unchanged', () => {
        const result = normalizeAppointment({
            appointmentId: 42,
            status: 'SCHEDULED',
            appointmentDate: '2026-04-26',
            startTime: '10:00',
            endTime: '10:30',
        })
        expect(result.appointmentId).toBe(42)
        expect(result.status).toBe('SCHEDULED')
    })
})

// ─────────────────────────────────────────────────────────────────────────────

describe('normalizeSlot', () => {
    it('returns null for null input', () => {
        expect(normalizeSlot(null)).toBeNull()
    })

    it('maps booked → isBooked', () => {
        expect(normalizeSlot({ booked: true, slotDate: '2026-04-26', startTime: '10:00', endTime: '10:30' }).isBooked).toBe(true)
    })

    it('maps blocked → isBlocked', () => {
        expect(normalizeSlot({ blocked: true, slotDate: '2026-04-26', startTime: '10:00', endTime: '10:30' }).isBlocked).toBe(true)
    })

    it('defaults isBooked to false when absent', () => {
        expect(normalizeSlot({ slotDate: '2026-04-26', startTime: '10:00', endTime: '10:30' }).isBooked).toBe(false)
    })

    it('normalizes slotDate array format', () => {
        const result = normalizeSlot({ slotDate: [2026, 4, 26], startTime: '10:00', endTime: '10:30' })
        expect(result.slotDate).toBe('2026-04-26')
        expect(result.date).toBe('2026-04-26')
    })
})

// ─────────────────────────────────────────────────────────────────────────────

describe('getFriendlyErrorMessage', () => {
    it('returns error.message when error is an Error instance', () => {
        const err = new Error('Custom error message')
        expect(getFriendlyErrorMessage(err, 'Fallback')).toBe('Custom error message')
    })

    it('returns fallback when error has no message', () => {
        expect(getFriendlyErrorMessage({}, 'Fallback message')).toBe('Fallback message')
    })

    it('returns fallback for null error', () => {
        expect(getFriendlyErrorMessage(null, 'Fallback')).toBe('Fallback')
    })

    it('returns fallback for string error without .message', () => {
        expect(getFriendlyErrorMessage('oops', 'Default')).toBe('Default')
    })
})

// ─────────────────────────────────────────────────────────────────────────────

describe('tokenStorage (real implementation)', () => {
    beforeEach(() => {
        localStorage.clear()
    })

    it('getAccess returns null when not set', () => {
        expect(tokenStorage.getAccess()).toBeNull()
    })

    it('set stores accessToken', () => {
        tokenStorage.set('acc-tok', 'ref-tok', { userId: 1 })
        expect(localStorage.getItem('medibook_access_token')).toBe('acc-tok')
    })

    it('set stores refreshToken', () => {
        tokenStorage.set('acc', 'ref-tok', null)
        expect(localStorage.getItem('medibook_refresh_token')).toBe('ref-tok')
    })

    it('set stores user as JSON', () => {
        tokenStorage.set('acc', 'ref', { userId: 5, role: 'PATIENT' })
        expect(JSON.parse(localStorage.getItem('medibook_user'))).toEqual({ userId: 5, role: 'PATIENT' })
    })

    it('getUser returns parsed object', () => {
        localStorage.setItem('medibook_user', JSON.stringify({ userId: 7, role: 'ADMIN' }))
        expect(tokenStorage.getUser()).toEqual({ userId: 7, role: 'ADMIN' })
    })

    it('getUser returns null when not set', () => {
        expect(tokenStorage.getUser()).toBeNull()
    })

    it('clear removes all medibook keys', () => {
        tokenStorage.set('acc', 'ref', { userId: 1 })
        tokenStorage.clear()
        expect(localStorage.getItem('medibook_access_token')).toBeNull()
        expect(localStorage.getItem('medibook_refresh_token')).toBeNull()
        expect(localStorage.getItem('medibook_user')).toBeNull()
    })
})

// ─────────────────────────────────────────────────────────────────────────────

describe('API fetch failure handling', () => {
    beforeEach(() => {
        vi.stubGlobal('fetch', vi.fn())
        localStorage.setItem('medibook_access_token', 'tok')
        localStorage.setItem('medibook_user', JSON.stringify({ userId: 1, role: 'PATIENT' }))
    })

    afterEach(() => {
        vi.unstubAllGlobals()
        localStorage.clear()
    })

    it('throws connection error when fetch throws TypeError (network down)', async () => {
        fetch.mockRejectedValue(new TypeError('Failed to fetch'))

        const { authApi } = await import('../components/api')
        await expect(authApi.login('a@b.com', 'pass')).rejects.toThrow(
            /cannot connect to the medibook backend/i
        )
    })

    it('throws backend error message for non-2xx responses', async () => {
        fetch.mockResolvedValue({
            ok: false,
            status: 401,
            text: async () => JSON.stringify({ message: 'Unauthorized access' }),
        })

        const { authApi } = await import('../components/api')
        await expect(authApi.login('a@b.com', 'wrong')).rejects.toThrow('Unauthorized access')
    })

    it('throws fallback message when backend returns non-JSON error', async () => {
        fetch.mockResolvedValue({
            ok: false,
            status: 500,
            text: async () => '',
        })

        const { authApi } = await import('../components/api')
        await expect(authApi.login('a@b.com', 'pass')).rejects.toThrow(/login failed \(500\)/i)
    })
})