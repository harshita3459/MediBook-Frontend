/**
 * APPOINTMENT BOOKING FLOW TESTS
 * Covers: page load, appointments render, cancellation UI update,
 *         empty states, tab switching, error handling
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import AppointmentsPage from '../pages/appointments/AppointmentsPage'
import { appointmentApi, recordApi, reviewApi, providerApi, authApi, tokenStorage } from '../components/api'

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
        appointmentApi: {
            byPatient: vi.fn(),
            cancel: vi.fn(),
        },
        providerApi: {
            get: vi.fn(),
        },
        authApi: {
            getProfile: vi.fn(),
            googleLoginUrl: () => '/oauth2/authorization/google',
        },
        recordApi: {
            byAppointment: vi.fn(),
        },
        reviewApi: {
            add: vi.fn(),
        },
    }
})

vi.mock('../components/TopNav', () => ({
    default: () => <nav data-testid="top-nav">TopNav</nav>,
}))

// ── Sample fixtures ───────────────────────────────────────────────────────────
const UPCOMING_APPT = {
    appointmentId: 101,
    providerId: 5,
    patientId: 42,
    status: 'SCHEDULED',
    appointmentDate: '2099-12-31',   // far future so it's always "upcoming"
    startTime: '10:00',
    endTime: '10:30',
    modeOfConsultation: 'IN_PERSON',
    serviceType: 'Consultation',
}

const PAST_APPT = {
    appointmentId: 202,
    providerId: 5,
    patientId: 42,
    status: 'COMPLETED',
    appointmentDate: '2020-01-01',
    startTime: '09:00',
    endTime: '09:30',
    modeOfConsultation: 'TELECONSULTATION',
}

const CANCELLED_APPT = {
    appointmentId: 303,
    providerId: 5,
    patientId: 42,
    status: 'CANCELLED',
    appointmentDate: '2023-06-15',
    startTime: '14:00',
    endTime: '14:30',
    modeOfConsultation: 'IN_PERSON',
}

function renderPage() {
    return render(
        <MemoryRouter>
            <AppointmentsPage />
        </MemoryRouter>
    )
}

function setupProviderMocks() {
    providerApi.get.mockResolvedValue({ providerId: 5, userId: 99, isVerified: true })
    authApi.getProfile.mockResolvedValue({ fullName: 'Dr. Smith', role: 'PROVIDER' })
}

// ─────────────────────────────────────────────────────────────────────────────

describe('Appointments Page — Load & Render', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        setupProviderMocks()
    })

    it('shows loading spinner initially', () => {
        appointmentApi.byPatient.mockImplementation(() => new Promise(() => { }))
        renderPage()
        expect(screen.getByText(/loading/i)).toBeInTheDocument()
    })

    it('renders page title and book-new button after load', async () => {
        appointmentApi.byPatient.mockResolvedValue([UPCOMING_APPT])
        renderPage()

        await waitFor(() => expect(screen.getByText(/my appointments/i)).toBeInTheDocument())
        expect(screen.getByRole('button', { name: /book new/i })).toBeInTheDocument()
    })

    it('renders all three tab buttons (Upcoming, Past, Cancelled)', async () => {
        appointmentApi.byPatient.mockResolvedValue([UPCOMING_APPT, PAST_APPT, CANCELLED_APPT])
        renderPage()

        // Wait for the page to fully load and render tabs with counts
        await waitFor(() => {
            expect(screen.getByText(/upcoming \(\d+\)/i)).toBeInTheDocument()
            expect(screen.getByText(/past \(\d+\)/i)).toBeInTheDocument()
            expect(screen.getByText(/cancelled \(\d+\)/i)).toBeInTheDocument()
        })
    })

    it('shows upcoming appointment card by default', async () => {
        appointmentApi.byPatient.mockResolvedValue([UPCOMING_APPT])
        renderPage()

        await waitFor(() =>
            expect(screen.getByText(`Appointment #${UPCOMING_APPT.appointmentId}`)).toBeInTheDocument()
        )
    })

    it('shows empty state when no upcoming appointments exist', async () => {
        appointmentApi.byPatient.mockResolvedValue([PAST_APPT])
        renderPage()

        await waitFor(() => expect(screen.getByText(/no upcoming appointments/i)).toBeInTheDocument())
    })

    it('displays error message when API fails', async () => {
        appointmentApi.byPatient.mockRejectedValue(new Error('Server error'))
        renderPage()

        await waitFor(() => expect(screen.getByText(/server error/i)).toBeInTheDocument())
    })
})

describe('Appointments Page — Tab Switching', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        setupProviderMocks()
        appointmentApi.byPatient.mockResolvedValue([UPCOMING_APPT, PAST_APPT, CANCELLED_APPT])
    })

    it('switches to Past tab and shows completed appointment', async () => {
        renderPage()
        // Wait for page to fully load first
        await waitFor(() => expect(screen.getByText(/my appointments/i)).toBeInTheDocument())

        // Click the Past tab button specifically (not the text in description)
        fireEvent.click(screen.getByRole('button', { name: /^past \(1\)$/i }))

        await waitFor(() =>
            expect(screen.getByText(`Appointment #${PAST_APPT.appointmentId}`)).toBeInTheDocument()
        )
    })

    it('switches to Cancelled tab and shows cancelled appointment', async () => {
        renderPage()
        await waitFor(() => screen.getByText(/cancelled/i))

        fireEvent.click(screen.getByText(/cancelled/i))

        await waitFor(() =>
            expect(screen.getByText(`Appointment #${CANCELLED_APPT.appointmentId}`)).toBeInTheDocument()
        )
    })

    it('tab counts reflect correct appointment distribution', async () => {
        renderPage()
        await waitFor(() => screen.getByText(/upcoming \(1\)/i))
        expect(screen.getByText(/past \(1\)/i)).toBeInTheDocument()
        expect(screen.getByText(/cancelled \(1\)/i)).toBeInTheDocument()
    })
})

describe('Appointments Page — Cancellation', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        setupProviderMocks()
        appointmentApi.byPatient.mockResolvedValue([UPCOMING_APPT])
        // Mock window.confirm
        vi.spyOn(window, 'confirm').mockReturnValue(true)
    })

    afterEach(() => {
        window.confirm.mockRestore()
    })

    it('calls cancel API and moves appointment to Cancelled tab', async () => {
        appointmentApi.cancel.mockResolvedValue(null)
        renderPage()

        await waitFor(() => screen.getByText(`Appointment #${UPCOMING_APPT.appointmentId}`))

        fireEvent.click(screen.getByRole('button', { name: /^cancel$/i }))

        await waitFor(() => {
            expect(appointmentApi.cancel).toHaveBeenCalledWith(UPCOMING_APPT.appointmentId, 'Cancelled by patient')
        })

        // After cancellation, tab switches to cancelled automatically
        await waitFor(() =>
            expect(screen.getByText(/cancelled \(1\)/i)).toBeInTheDocument()
        )
    })

    it('shows "Cancelling…" while cancel request is in-flight', async () => {
        appointmentApi.cancel.mockImplementation(() => new Promise(() => { }))
        renderPage()

        await waitFor(() => screen.getByText(`Appointment #${UPCOMING_APPT.appointmentId}`))

        fireEvent.click(screen.getByRole('button', { name: /^cancel$/i }))

        await waitFor(() =>
            expect(screen.getByRole('button', { name: /cancelling/i })).toBeDisabled()
        )
    })

    it('does NOT cancel if user clicks "Cancel" in the confirm dialog', async () => {
        window.confirm.mockReturnValue(false)
        renderPage()

        await waitFor(() => screen.getByText(`Appointment #${UPCOMING_APPT.appointmentId}`))
        fireEvent.click(screen.getByRole('button', { name: /^cancel$/i }))

        expect(appointmentApi.cancel).not.toHaveBeenCalled()
    })

    it('shows alert on cancellation API failure', async () => {
        appointmentApi.cancel.mockRejectedValue(new Error('Cannot cancel COMPLETED appointment'))
        vi.spyOn(window, 'alert').mockImplementation(() => { })
        renderPage()

        await waitFor(() => screen.getByText(`Appointment #${UPCOMING_APPT.appointmentId}`))
        fireEvent.click(screen.getByRole('button', { name: /^cancel$/i }))

        await waitFor(() =>
            expect(window.alert).toHaveBeenCalledWith(
                expect.stringContaining('Cannot cancel COMPLETED appointment')
            )
        )
        window.alert.mockRestore()
    })
})

describe('Appointments Page — Medical Records & Reviews', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        setupProviderMocks()
        appointmentApi.byPatient.mockResolvedValue([PAST_APPT])
    })

    it('shows View Prescription button on past appointments', async () => {
        renderPage()
        // Wait for page to load
        await waitFor(() => expect(screen.getByText(/my appointments/i)).toBeInTheDocument())

        // Click the Past tab button
        fireEvent.click(screen.getByRole('button', { name: /^past \(1\)$/i }))

        await waitFor(() =>
            expect(screen.getByRole('button', { name: /view prescription/i })).toBeInTheDocument()
        )
    })

    it('opens record modal when prescription exists', async () => {
        const mockRecord = {
            recordId: 1,
            appointmentId: PAST_APPT.appointmentId,
            diagnosis: 'Common cold',
            prescription: 'Paracetamol 500mg',
            notes: 'Rest and hydration',
        }
        recordApi.byAppointment.mockResolvedValue(mockRecord)
        renderPage()

        // Wait for page to load
        await waitFor(() => expect(screen.getByText(/my appointments/i)).toBeInTheDocument())

        // Click the Past tab button
        fireEvent.click(screen.getByRole('button', { name: /^past \(1\)$/i }))

        await waitFor(() => screen.getByRole('button', { name: /view prescription/i }))
        fireEvent.click(screen.getByRole('button', { name: /view prescription/i }))

        await waitFor(() => expect(screen.getByText('Common cold')).toBeInTheDocument())
        expect(screen.getByText(/Paracetamol 500mg/)).toBeInTheDocument()
    })

    it('shows alert when no medical record exists (404)', async () => {
        recordApi.byAppointment.mockRejectedValue(new Error('Record not found (404)'))
        vi.spyOn(window, 'alert').mockImplementation(() => { })
        renderPage()

        // Wait for page to load
        await waitFor(() => expect(screen.getByText(/my appointments/i)).toBeInTheDocument())

        // Click the Past tab button
        fireEvent.click(screen.getByRole('button', { name: /^past \(1\)$/i }))

        await waitFor(() => screen.getByRole('button', { name: /view prescription/i }))
        fireEvent.click(screen.getByRole('button', { name: /view prescription/i }))

        await waitFor(() => expect(window.alert).toHaveBeenCalled())
        window.alert.mockRestore()
    })

    it('opens Rate Visit modal and submits review', async () => {
        reviewApi.add.mockResolvedValue({ reviewId: 9 })
        renderPage()

        // Wait for page to load
        await waitFor(() => expect(screen.getByText(/my appointments/i)).toBeInTheDocument())

        // Click the Past tab button
        fireEvent.click(screen.getByRole('button', { name: /^past \(1\)$/i }))

        await waitFor(() => screen.getByRole('button', { name: /rate visit/i }))
        fireEvent.click(screen.getByRole('button', { name: /rate visit/i }))

        // Modal opens
        await waitFor(() => expect(screen.getByText(/rate your visit/i)).toBeInTheDocument())

        fireEvent.click(screen.getByRole('button', { name: /submit review/i }))

        await waitFor(() => expect(reviewApi.add).toHaveBeenCalledTimes(1))
    })
})