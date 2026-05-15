/**
 * ADMIN DASHBOARD TESTS
 * Covers: pending providers list load, approve/reject actions,
 *         appointments overview, empty states, action loading states
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import AdminDashboardPage from '../pages/adminDashboard/AdminDashboardPage'
import { providerApi, appointmentApi, authApi, tokenStorage } from '../components/api'

// ── Mocks ─────────────────────────────────────────────────────────────────────
vi.mock('../components/api', async (importOriginal) => {
    const actual = await importOriginal()
    return {
        ...actual,
        tokenStorage: {
            getAccess: vi.fn(() => 'admin-token'),
            getUser: vi.fn(() => ({ userId: 1, fullName: 'Admin User', role: 'ADMIN' })),
            set: vi.fn(),
            clear: vi.fn(),
        },
        authApi: {
            getProfile: vi.fn(),
            googleLoginUrl: () => '/oauth2/authorization/google',
        },
        providerApi: {
            pending: vi.fn(),
            verify: vi.fn(),
            reject: vi.fn(),
            get: vi.fn(),
        },
        appointmentApi: {
            all: vi.fn(),
        },
    }
})

vi.mock('../components/SideNav', () => ({
    default: () => <nav data-testid="side-nav">SideNav</nav>,
}))

// ── Fixtures ──────────────────────────────────────────────────────────────────
const PENDING_PROVIDER = {
    providerId: 77,
    userId: 200,
    isVerified: false,
    isAvailable: false,
    specialization: 'Oncology',
    experienceYears: 8,
    consultationFee: 1200,
    city: 'Chennai',
    registrationNumber: 'MH12345',
    qualification: 'MD',
}

const APPOINTMENT = {
    appointmentId: 501,
    patientId: 300,
    providerId: 77,
    status: 'COMPLETED',
    appointmentDate: '2025-01-15',
}

function setupBasicMocks() {
    providerApi.pending.mockResolvedValue([PENDING_PROVIDER])
    appointmentApi.all.mockResolvedValue([APPOINTMENT])
    authApi.getProfile.mockImplementation((id) => {
        if (id === PENDING_PROVIDER.userId) return Promise.resolve({ fullName: 'Dr. Pending', role: 'PROVIDER' })
        return Promise.resolve({ fullName: `User #${id}`, role: 'PATIENT' })
    })
    providerApi.get.mockResolvedValue(PENDING_PROVIDER)
}

function renderPage() {
    return render(
        <MemoryRouter>
            <AdminDashboardPage />
        </MemoryRouter>
    )
}

// ─────────────────────────────────────────────────────────────────────────────

describe('Admin Dashboard — Load & Render', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        setupBasicMocks()
    })

    it('renders the side navigation', async () => {
        renderPage()
        await waitFor(() => expect(screen.getByTestId('side-nav')).toBeInTheDocument())
    })

    it('shows loading text initially', () => {
        providerApi.pending.mockImplementation(() => new Promise(() => { }))
        appointmentApi.all.mockImplementation(() => new Promise(() => { }))
        renderPage()
        expect(screen.getAllByText(/loading/i).length).toBeGreaterThan(0)
    })

    it('renders "All Appointments" section', async () => {
        renderPage()
        await waitFor(() =>
            expect(screen.getByText(/all appointments/i)).toBeInTheDocument()
        )
    })

    it('renders "Provider Verification" section', async () => {
        renderPage()
        await waitFor(() =>
            expect(screen.getByText(/provider verification/i)).toBeInTheDocument()
        )
    })

    it('shows pending count badge', async () => {
        renderPage()
        await waitFor(() =>
            expect(screen.getByText(/1 pending/i)).toBeInTheDocument()
        )
    })
})

describe('Admin Dashboard — Pending Provider List', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        setupBasicMocks()
    })

    it('renders pending provider card with specialization', async () => {
        renderPage()
        await waitFor(() => expect(screen.getByText(/Oncology/i)).toBeInTheDocument())
    })

    it('renders Approve and Reject buttons for each pending provider', async () => {
        renderPage()
        await waitFor(() => {
            expect(screen.getByRole('button', { name: /approve/i })).toBeInTheDocument()
            expect(screen.getByRole('button', { name: /reject/i })).toBeInTheDocument()
        })
    })

    it('shows "No pending verifications" when list is empty', async () => {
        providerApi.pending.mockResolvedValue([])
        appointmentApi.all.mockResolvedValue([])
        renderPage()

        await waitFor(() =>
            expect(screen.getByText(/no pending verifications/i)).toBeInTheDocument()
        )
    })

    it('shows registration number on provider card', async () => {
        renderPage()
        await waitFor(() =>
            expect(screen.getByText(/MH12345/)).toBeInTheDocument()
        )
    })
})

describe('Admin Dashboard — Approve / Reject Actions', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        setupBasicMocks()
    })

    it('calls providerApi.verify and removes provider from list on Approve', async () => {
        providerApi.verify.mockResolvedValue({})
        renderPage()

        await waitFor(() => screen.getByRole('button', { name: /approve/i }))
        fireEvent.click(screen.getByRole('button', { name: /approve/i }))

        await waitFor(() =>
            expect(providerApi.verify).toHaveBeenCalledWith(PENDING_PROVIDER.providerId)
        )
        // Provider should be removed from list
        await waitFor(() =>
            expect(screen.getByText(/no pending verifications/i)).toBeInTheDocument()
        )
    })

    it('disables Approve button while action is in-flight', async () => {
        providerApi.verify.mockImplementation(() => new Promise(() => { }))
        renderPage()

        await waitFor(() => screen.getByRole('button', { name: /approve/i }))
        fireEvent.click(screen.getByRole('button', { name: /approve/i }))

        await waitFor(() => {
            const button = screen.getAllByRole('button').find(b => b.textContent === '…')
            expect(button).toBeDisabled()
        })
    })

    it('calls providerApi.reject and removes provider from list on Reject confirmation', async () => {
        providerApi.reject.mockResolvedValue({})
        vi.spyOn(window, 'confirm').mockReturnValue(true)
        renderPage()

        await waitFor(() => screen.getByRole('button', { name: /reject/i }))
        fireEvent.click(screen.getByRole('button', { name: /reject/i }))

        await waitFor(() =>
            expect(providerApi.reject).toHaveBeenCalledWith(PENDING_PROVIDER.providerId)
        )
        await waitFor(() =>
            expect(screen.getByText(/no pending verifications/i)).toBeInTheDocument()
        )
        window.confirm.mockRestore()
    })

    it('does NOT reject if user cancels the confirm dialog', async () => {
        vi.spyOn(window, 'confirm').mockReturnValue(false)
        renderPage()

        await waitFor(() => screen.getByRole('button', { name: /reject/i }))
        fireEvent.click(screen.getByRole('button', { name: /reject/i }))

        expect(providerApi.reject).not.toHaveBeenCalled()
        window.confirm.mockRestore()
    })

    it('shows alert on approve failure', async () => {
        providerApi.verify.mockRejectedValue(new Error('Verification service unavailable.'))
        vi.spyOn(window, 'alert').mockImplementation(() => { })
        renderPage()

        await waitFor(() => screen.getByRole('button', { name: /approve/i }))
        fireEvent.click(screen.getByRole('button', { name: /approve/i }))

        await waitFor(() =>
            expect(window.alert).toHaveBeenCalledWith(expect.stringContaining('Verification service unavailable'))
        )
        window.alert.mockRestore()
    })
})

describe('Admin Dashboard — Appointments Table', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        setupBasicMocks()
    })

    it('renders appointments table with ID, Patient, Provider, Date, Status columns', async () => {
        renderPage()
        await waitFor(() => {
            expect(screen.getByText('ID')).toBeInTheDocument()
            expect(screen.getByText('Patient')).toBeInTheDocument()
            expect(screen.getByText('Provider')).toBeInTheDocument()
            expect(screen.getByText('Date')).toBeInTheDocument()
            expect(screen.getByText('Status')).toBeInTheDocument()
        })
    })

    it('shows appointment row with correct appointment ID', async () => {
        renderPage()
        await waitFor(() =>
            expect(screen.getByText(`#${APPOINTMENT.appointmentId}`)).toBeInTheDocument()
        )
    })

    it('shows "No appointments found" when list is empty', async () => {
        providerApi.pending.mockResolvedValue([])
        appointmentApi.all.mockResolvedValue([])
        renderPage()

        await waitFor(() =>
            expect(screen.getByText(/no appointments found/i)).toBeInTheDocument()
        )
    })
})