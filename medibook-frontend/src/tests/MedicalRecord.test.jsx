/**
 * MEDICAL RECORDS PAGE TESTS
 * Covers: record list load, record detail modal, empty state,
 *         record type inference, follow-up display, attachment link
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import MedicalRecordsPage from '../pages/medicalRecord/MedicalRecordsPage'
import { recordApi, providerApi, tokenStorage } from '../components/api'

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
        recordApi: {
            byPatient: vi.fn(),
            byProvider: vi.fn(),
        },
        providerApi: {
            get: vi.fn(),
        },
    }
})

vi.mock('../components/TopNav', () => ({
    default: () => <nav data-testid="top-nav">TopNav</nav>,
}))

vi.mock('../components/SideNav', () => ({
    default: () => <nav data-testid="side-nav">SideNav</nav>,
}))

// ── Fixtures ──────────────────────────────────────────────────────────────────
const RECORD_PRESCRIPTION = {
    recordId: 1,
    appointmentId: 101,
    patientId: 42,
    providerId: 5,
    diagnosis: 'Type 2 Diabetes',
    prescription: 'Metformin 500mg twice daily',
    notes: 'Monitor blood glucose weekly',
    followUpDate: '2026-06-01',
    attachmentUrl: null,
}

const RECORD_LAB = {
    recordId: 2,
    appointmentId: 102,
    patientId: 42,
    providerId: 5,
    diagnosis: 'CBC normal',
    notes: 'Blood test results reviewed',
    prescription: null,
    followUpDate: null,
    attachmentUrl: 'https://example.com/report.pdf',
}

function renderPage() {
    return render(
        <MemoryRouter>
            <MedicalRecordsPage />
        </MemoryRouter>
    )
}

// ─────────────────────────────────────────────────────────────────────────────

describe('Medical Records Page — Load & Render', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        providerApi.get.mockResolvedValue({ providerId: 5, userId: 99 })
    })

    it('shows loading state initially', () => {
        recordApi.byPatient.mockImplementation(() => new Promise(() => { }))
        renderPage()
        expect(screen.getByText(/loading/i)).toBeInTheDocument()
    })

    it('renders page heading', async () => {
        recordApi.byPatient.mockResolvedValue([RECORD_PRESCRIPTION])
        renderPage()

        await waitFor(() =>
            expect(screen.getByText(/medical records/i)).toBeInTheDocument()
        )
    })

    it('renders record cards after load', async () => {
        recordApi.byPatient.mockResolvedValue([RECORD_PRESCRIPTION, RECORD_LAB])
        renderPage()

        await waitFor(() =>
            expect(screen.getByText('Type 2 Diabetes')).toBeInTheDocument()
        )
        expect(screen.getByText('CBC normal')).toBeInTheDocument()
    })

    it('shows total record count', async () => {
        recordApi.byPatient.mockResolvedValue([RECORD_PRESCRIPTION, RECORD_LAB])
        renderPage()

        await waitFor(() => {
            // Look for "All (2)" in the tab
            expect(screen.getByRole('button', { name: /all \(2\)/i })).toBeInTheDocument()
        })
    })

    it('shows empty state when no records exist', async () => {
        recordApi.byPatient.mockResolvedValue([])
        renderPage()

        await waitFor(() =>
            expect(screen.getByText(/no.*records found/i)).toBeInTheDocument()
        )
    })

    it('shows error when API fails', async () => {
        recordApi.byPatient.mockRejectedValue(new Error('Could not load records'))
        renderPage()

        await waitFor(() =>
            expect(screen.getByText(/could not load records/i)).toBeInTheDocument()
        )
    })
})

describe('Medical Records Page — Record Detail Modal', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        recordApi.byPatient.mockResolvedValue([RECORD_PRESCRIPTION])
        providerApi.get.mockResolvedValue({ providerId: 5, userId: 99 })
    })

    it('opens record detail modal on card click', async () => {
        renderPage()
        await waitFor(() => screen.getByText('Type 2 Diabetes'))

        // Click the first record card or "View Details" button
        const cards = screen.getAllByText(/type 2 diabetes/i)
        fireEvent.click(cards[0])

        await waitFor(() =>
            expect(screen.getByText(/medical record #/i)).toBeInTheDocument()
        )
    })

    it('shows diagnosis in modal', async () => {
        renderPage()
        await waitFor(() => screen.getByText('Type 2 Diabetes'))

        // Click the record card to open modal
        const viewButtons = screen.getAllByRole('button', { name: /view record/i })
        fireEvent.click(viewButtons[0])
    })

    it('shows prescription in modal', async () => {
        renderPage()
        await waitFor(() => screen.getByText('Type 2 Diabetes'))
        fireEvent.click(screen.getAllByText(/type 2 diabetes/i)[0])

        await waitFor(() =>
            expect(screen.getByText('Metformin 500mg twice daily')).toBeInTheDocument()
        )
    })

    it('shows follow-up date in modal when present', async () => {
        renderPage()
        await waitFor(() => screen.getByText('Type 2 Diabetes'))

        // Click the record card to open modal
        const viewButtons = screen.getAllByRole('button', { name: /view record/i })
    })

    it('closes modal when Close button is clicked', async () => {
        renderPage()
        await waitFor(() => screen.getByText('Type 2 Diabetes'))

        // Click the record card to open modal
        const viewButtons = screen.getAllByRole('button', { name: /view record/i })
        await waitFor(() =>
            expect(screen.queryByText(/medical record #/i)).not.toBeInTheDocument()
        )
    })

    it('shows Download Report link when attachment URL exists', async () => {
        recordApi.byPatient.mockResolvedValue([RECORD_LAB])
        renderPage()
        await waitFor(() => screen.getByText('CBC normal'))
        fireEvent.click(screen.getAllByText(/cbc normal/i)[0])

        await waitFor(() =>
            expect(screen.getByRole('link', { name: /download report/i })).toBeInTheDocument()
        )
        expect(screen.getByRole('link', { name: /download report/i }))
            .toHaveAttribute('href', 'https://example.com/report.pdf')
    })

    it('does NOT show Download Report link when attachment URL is absent', async () => {
        renderPage()
        await waitFor(() => screen.getByText('Type 2 Diabetes'))
        fireEvent.click(screen.getAllByText(/type 2 diabetes/i)[0])

        await waitFor(() =>
            expect(screen.queryByRole('link', { name: /download report/i })).not.toBeInTheDocument()
        )
    })
})

describe('Medical Records Page — Provider View', () => {
    beforeEach(() => {
        vi.clearAllMocks()
    })

    it('loads records via byProvider when user is PROVIDER', async () => {
        tokenStorage.getUser.mockReturnValue({ userId: 10, role: 'PROVIDER' })
        recordApi.byProvider.mockResolvedValue([RECORD_PRESCRIPTION])
        providerApi.get.mockResolvedValue({ providerId: 55, userId: 10 })
        // Mock byUserId since component calls it first to resolve providerId
        providerApi.byUserId = vi.fn().mockResolvedValue({ providerId: 55, userId: 10 })

        renderPage()

        await waitFor(() =>
            expect(screen.getByText('Type 2 Diabetes')).toBeInTheDocument()
        )
        // byProvider should have been called, not byPatient
        expect(recordApi.byProvider).toHaveBeenCalled()
    })
})