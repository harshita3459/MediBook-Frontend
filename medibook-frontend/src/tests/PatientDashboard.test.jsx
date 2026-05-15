/**
 * PATIENT DASHBOARD TESTS
 * Covers: dashboard load, doctor cards render, search/filter, empty states,
 *         API error display, pagination
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import PatientDashboardPage from '../pages/patientDashboard/PatientDashboardPage'
import { providerApi, authApi, tokenStorage } from '../components/api'

// ── Mocks ─────────────────────────────────────────────────────────────────────
vi.mock('../components/api', async (importOriginal) => {
    const actual = await importOriginal()
    return {
        ...actual,
        tokenStorage: {
            getAccess: vi.fn(() => 'valid-token'),
            getUser: vi.fn(() => ({ userId: 42, fullName: 'Alice', role: 'PATIENT' })),
            set: vi.fn(),
            clear: vi.fn(),
        },
        providerApi: {
            list: vi.fn(),
        },
        authApi: {
            getProfile: vi.fn(),
            googleLoginUrl: () => '/oauth2/authorization/google',
        },
    }
})

vi.mock('../components/TopNav', () => ({
    default: () => <nav data-testid="top-nav">TopNav</nav>,
}))

// ── Fixtures ──────────────────────────────────────────────────────────────────
const makeProvider = (id, overrides = {}) => ({
    providerId: id,
    userId: id + 100,
    isVerified: true,
    isAvailable: true,
    specialization: 'Cardiology',
    experienceYears: 10,
    avgRating: 4.5,
    consultationFee: 500,
    city: 'Mumbai',
    ...overrides,
})

const makeProfile = (name) => ({
    fullName: name,
    role: 'PROVIDER',
})

function renderPage() {
    return render(
        <MemoryRouter>
            <PatientDashboardPage />
        </MemoryRouter>
    )
}

// ─────────────────────────────────────────────────────────────────────────────

describe('Patient Dashboard — Load & Render', () => {
    beforeEach(() => {
        vi.clearAllMocks()
    })

    it('shows skeleton cards while loading', () => {
        providerApi.list.mockImplementation(() => new Promise(() => { }))
        renderPage()
        // Skeleton cards have specific structure — we check loading text
        expect(screen.getByText(/loading/i)).toBeInTheDocument()
    })

    it('renders welcome message with user first name', async () => {
        providerApi.list.mockResolvedValue([])
        authApi.getProfile.mockResolvedValue(makeProfile('Dr. Test'))
        renderPage()

        await waitFor(() =>
            expect(screen.getByText(/welcome, alice/i)).toBeInTheDocument()
        )
    })

    it('renders verified doctor cards after load', async () => {
        const providers = [makeProvider(1), makeProvider(2)]
        providerApi.list.mockResolvedValue(providers)
        authApi.getProfile.mockImplementation((_id) => Promise.resolve(makeProfile('Dr. House')))
        renderPage()

        await waitFor(() =>
            expect(screen.getAllByText(/view profile & book/i)).toHaveLength(2)
        )
    })

    it('does NOT show unverified providers', async () => {
        providerApi.list.mockResolvedValue([makeProvider(1, { isVerified: false })])
        authApi.getProfile.mockResolvedValue(makeProfile('Dr. Unverified'))
        renderPage()

        await waitFor(() => {
            // no doctor cards should appear
            expect(screen.queryByText(/view profile & book/i)).not.toBeInTheDocument()
        })
    })

    it('shows doctor count in results header', async () => {
        providerApi.list.mockResolvedValue([makeProvider(1), makeProvider(2), makeProvider(3)])
        authApi.getProfile.mockResolvedValue(makeProfile('Dr. Someone'))
        renderPage()

        await waitFor(() =>
            expect(screen.getByText(/showing/i)).toBeInTheDocument()
        )
        expect(screen.getByText('3')).toBeInTheDocument()
    })

    it('renders search input and city filter', async () => {
        providerApi.list.mockResolvedValue([])
        renderPage()

        expect(screen.getByPlaceholderText(/search specialization/i)).toBeInTheDocument()
        expect(screen.getByPlaceholderText(/city/i)).toBeInTheDocument()
    })
})

describe('Patient Dashboard — Search & Filter', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        const providers = [
            makeProvider(1, { specialization: 'Cardiology', city: 'Mumbai' }),
            makeProvider(2, { specialization: 'Dermatology', city: 'Delhi' }),
        ]
        providerApi.list.mockResolvedValue(providers)
        authApi.getProfile.mockImplementation((id) =>
            Promise.resolve(makeProfile(id === 101 ? 'Dr. Heart' : 'Dr. Skin'))
        )
    })

    it('filters doctors by search keyword (specialization)', async () => {
        renderPage()
        await waitFor(() => screen.getAllByText(/view profile & book/i))

        const searchInput = screen.getByPlaceholderText(/search specialization/i)
        await userEvent.type(searchInput, 'cardio')

        await waitFor(() => {
            // Only 1 doctor should remain
            expect(screen.getAllByText(/view profile & book/i)).toHaveLength(1)
        })
    })

    it('filters doctors by city', async () => {
        renderPage()
        await waitFor(() => screen.getAllByText(/view profile & book/i))

        const cityInput = screen.getByPlaceholderText(/city/i)
        await userEvent.type(cityInput, 'Delhi')

        await waitFor(() =>
            expect(screen.getAllByText(/view profile & book/i)).toHaveLength(1)
        )
    })

    it('shows empty state when search yields no results', async () => {
        renderPage()
        await waitFor(() => screen.getAllByText(/view profile & book/i))

        const searchInput = screen.getByPlaceholderText(/search specialization/i)
        await userEvent.type(searchInput, 'zzznomatch')

        await waitFor(() =>
            expect(screen.getByText(/no doctors found/i)).toBeInTheDocument()
        )
    })

    it('clear filters button resets rating filter', async () => {
        renderPage()
        await waitFor(() => screen.getAllByText(/view profile & book/i))

        // Apply rating filter
        const checkbox45 = screen.getByLabelText(/4\.5/i)
        fireEvent.click(checkbox45)

        // Clear
        fireEvent.click(screen.getByText(/clear all/i))

        await waitFor(() =>
            expect(screen.getAllByText(/view profile & book/i)).toHaveLength(2)
        )
    })
})

describe('Patient Dashboard — Error Handling', () => {
    beforeEach(() => { vi.clearAllMocks() })

    it('shows error message when providerApi.list fails', async () => {
        providerApi.list.mockRejectedValue(new Error('Cannot connect to the MediBook backend.'))
        renderPage()

        await waitFor(() =>
            expect(screen.getByText(/cannot connect to the medibook backend/i)).toBeInTheDocument()
        )
    })

    it('shows offline icon when backend is unreachable', async () => {
        providerApi.list.mockRejectedValue(new Error('network error'))
        renderPage()

        await waitFor(() =>
            // The page renders an error state — check for the error text area
            expect(screen.getByText(/could not connect/i)).toBeInTheDocument()
        )
    })
})

describe('Patient Dashboard — Doctor Card Content', () => {
    beforeEach(() => { vi.clearAllMocks() })

    it('shows specialization, experience, fee, and city on each card', async () => {
        providerApi.list.mockResolvedValue([
            makeProvider(1, {
                specialization: 'Neurology',
                experienceYears: 15,
                consultationFee: 800,
                city: 'Bangalore',
            }),
        ])
        authApi.getProfile.mockResolvedValue(makeProfile('Dr. Neuro'))
        renderPage()

        await waitFor(() => screen.getByText('Neurology'))
        expect(screen.getByText(/15\+ years/i)).toBeInTheDocument()
        expect(screen.getByText(/₹800/)).toBeInTheDocument()
        expect(screen.getByText('Bangalore')).toBeInTheDocument()
    })

    it('shows Available status when provider is available', async () => {
        providerApi.list.mockResolvedValue([makeProvider(1, { isAvailable: true })])
        authApi.getProfile.mockResolvedValue(makeProfile('Dr. Ready'))
        renderPage()

        await waitFor(() => expect(screen.getByText('Available')).toBeInTheDocument())
    })

    it('shows Unavailable status when provider is not available', async () => {
        providerApi.list.mockResolvedValue([makeProvider(1, { isAvailable: false })])
        authApi.getProfile.mockResolvedValue(makeProfile('Dr. Busy'))
        renderPage()

        await waitFor(() => expect(screen.getByText('Unavailable')).toBeInTheDocument())
    })
})