import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import TopNav from '../../components/TopNav'
import { appointmentApi, reviewApi, recordApi, providerApi, authApi, tokenStorage, normalizeProvider, normalizeAppointment, isRole } from '../../components/api'
import './AppointmentsPage.css'

function formatDate(d) {
  if (!d) return ''
  return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

function formatTime(t) {
  if (!t) return ''
  const [h, m] = t.split(':')
  const hour = parseInt(h, 10)
  return `${hour % 12 || 12}:${m} ${hour < 12 ? 'AM' : 'PM'}`
}

const STATUS_UPCOMING = ['SCHEDULED', 'RESCHEDULED']
const STATUS_PAST = ['COMPLETED']
const STATUS_CANCELLED = ['CANCELLED', 'NO_SHOW']

function ReviewModal({ appt, onClose, onSubmit }) {
  const [rating, setRating] = useState(5)
  const [comment, setComment] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async () => {
    setLoading(true); setError('')
    try {
      await onSubmit({ rating, comment })
      onClose()
    } catch (err) {
      setError(err.message || 'Could not submit review.')
    } finally { setLoading(false) }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" style={{ maxWidth: 440 }} onClick={e => e.stopPropagation()}>
        <h2 className="text-h3" style={{ marginBottom: 8 }}>Rate Your Visit</h2>
        <p className="text-body-md text-on-surface-variant" style={{ marginBottom: 24 }}>
          Appointment #{appt.appointmentId}
        </p>

        <div style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
          {[1, 2, 3, 4, 5].map(s => (
            <button key={s} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
              onClick={() => setRating(s)}>
              <span className="material-symbols-outlined filled" style={{ fontSize: 36, color: s <= rating ? '#f59e0b' : '#e2e8f0' }}>star</span>
            </button>
          ))}
        </div>

        <textarea
          className="input-field"
          style={{ width: '100%', minHeight: 100, resize: 'vertical', marginBottom: 16 }}
          placeholder="Share your experience (optional)…"
          value={comment}
          onChange={e => setComment(e.target.value)}
        />

        {error && <p style={{ color: '#dc2626', fontSize: 13, marginBottom: 12 }}>{error}</p>}

        <div style={{ display: 'flex', gap: 12 }}>
          <button className="btn-ghost" style={{ flex: 1, justifyContent: 'center' }} onClick={onClose}>Cancel</button>
          <button className="btn-primary" style={{ flex: 1, justifyContent: 'center' }} onClick={handleSubmit} disabled={loading}>
            {loading ? 'Submitting…' : 'Submit Review'}
          </button>
        </div>
      </div>
    </div>
  )
}

function RecordModal({ record, onClose }) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" style={{ maxWidth: 520 }} onClick={e => e.stopPropagation()}>
        <h2 className="text-h3" style={{ marginBottom: 4 }}>Medical Record</h2>
        <p className="text-caption text-on-surface-variant" style={{ marginBottom: 20 }}>Appointment #{record.appointmentId}</p>

        {record.diagnosis && (
          <div style={{ marginBottom: 16 }}>
            <p className="text-label-md" style={{ marginBottom: 4 }}>Diagnosis</p>
            <p className="text-body-md text-on-surface-variant">{record.diagnosis}</p>
          </div>
        )}
        {record.prescription && (
          <div style={{ marginBottom: 16 }}>
            <p className="text-label-md" style={{ marginBottom: 4 }}>Prescription</p>
            <p className="text-body-md text-on-surface-variant" style={{ whiteSpace: 'pre-wrap' }}>{record.prescription}</p>
          </div>
        )}
        {record.notes && (
          <div style={{ marginBottom: 16 }}>
            <p className="text-label-md" style={{ marginBottom: 4 }}>Clinical Notes</p>
            <p className="text-body-md text-on-surface-variant">{record.notes}</p>
          </div>
        )}
        {record.followUpDate && (
          <p style={{ color: '#f59e0b', fontSize: 13, marginBottom: 16 }}>
            Follow-up: {new Date(record.followUpDate).toLocaleDateString('en-IN')}
          </p>
        )}
        {record.attachmentUrl && (
          <a className="btn-secondary" href={record.attachmentUrl} target="_blank" rel="noreferrer"
            style={{ display: 'inline-flex', textDecoration: 'none', marginBottom: 16 }}>
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>download</span>
            Download Report
          </a>
        )}
        <button className="btn-ghost" style={{ width: '100%', justifyContent: 'center' }} onClick={onClose}>Close</button>
      </div>
    </div>
  )
}

export default function AppointmentsPage() {
  const navigate = useNavigate()
  const user = tokenStorage.getUser()
  const [activeTab, setActiveTab] = useState('upcoming')
  const [appointments, setAppointments] = useState([])
  const [providerNames, setProviderNames] = useState({}) // { providerId: name }
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [cancellingId, setCancellingId] = useState(null)
  const [reviewAppt, setReviewAppt] = useState(null)
  const [recordData, setRecordData] = useState(null)
  const [loadingRecord, setLoadingRecord] = useState(null)

  useEffect(() => {
    if (!user) { navigate('/login'); return }
    setLoading(true)
    appointmentApi.byPatient(user.userId)
      .then(async (data) => {
        const appts = Array.isArray(data) ? data : data?.content ?? []
        setAppointments(appts.map(normalizeAppointment))

        // Resolve provider names
        const providerIds = [...new Set(appts.map(a => a.providerId))]
        const names = {}
        await Promise.allSettled(
          providerIds.map(async pid => {
            try {
              const prov = normalizeProvider(await providerApi.get(pid))
              if (prov?.userId) {
                const profile = await authApi.getProfile(prov.userId)
                if (isRole(profile, 'PROVIDER')) {
                  names[pid] = profile.fullName || `Dr. #${pid}`
                  return
                }
              }
              names[pid] = `Dr. #${pid}`
            } catch {
              names[pid] = `Provider #${pid}`
            }
          })
        )
        setProviderNames(names)
      })
      .catch(err => setError(err.message || 'Could not load appointments.'))
      .finally(() => setLoading(false))
  }, [user?.userId])

  const filtered = appointments
    .filter(a => {
      if (activeTab === 'upcoming') return STATUS_UPCOMING.includes(a.status)
      if (activeTab === 'past') return STATUS_PAST.includes(a.status)
      if (activeTab === 'cancelled') return STATUS_CANCELLED.includes(a.status)
      return true
    })
    .sort((a, b) => {
      // Most recent first; upcoming: soonest first
      if (activeTab === 'upcoming') return (a.appointmentDate || '').localeCompare(b.appointmentDate || '')
      return (b.appointmentDate || '').localeCompare(a.appointmentDate || '')
    })

  const counts = {
    upcoming: appointments.filter(a => STATUS_UPCOMING.includes(a.status)).length,
    past: appointments.filter(a => STATUS_PAST.includes(a.status)).length,
    cancelled: appointments.filter(a => STATUS_CANCELLED.includes(a.status)).length,
  }

  const handleCancel = async (id) => {
    if (!confirm('Cancel this appointment? The time slot will be released and available for other patients.')) return
    setCancellingId(id)
    try {
      await appointmentApi.cancel(id, 'Cancelled by patient')
      // Update local state: move appointment to CANCELLED status
      setAppointments(prev => prev.map(a => a.appointmentId === id ? { ...a, status: 'CANCELLED' } : a))
      // Switch to the cancelled tab so the patient sees the updated status
      setActiveTab('cancelled')
    } catch (err) {
      // Surface the backend error message clearly (e.g. "Cannot cancel COMPLETED appointment")
      const msg = err?.message || 'Could not cancel appointment. Please try again.'
      alert('Cancellation failed: ' + msg)
    } finally { setCancellingId(null) }
  }

  const handleViewRecord = async (appt) => {
    setLoadingRecord(appt.appointmentId)
    try {
      const record = await recordApi.byAppointment(appt.appointmentId)
      if (!record) {
        alert('No prescription or medical record has been added by the doctor yet. Please check back after your appointment.')
        return
      }
      setRecordData(record)
    } catch (err) {
      if (err.message?.includes('404') || err.message?.includes('not found')) {
        alert('No prescription added yet. The doctor will add it after your appointment is completed.')
      } else {
        alert('Could not load medical record. Please try again.')
      }
    } finally { setLoadingRecord(null) }
  }

  const handleSubmitReview = async ({ rating, comment }) => {
    const u = tokenStorage.getUser()
    await reviewApi.add({
      appointmentId: reviewAppt.appointmentId,
      patientId: u.userId,
      providerId: reviewAppt.providerId,
      rating,
      comment,
      isAnonymous: false,
    })
  }

  const statusBadge = (status) => ({
    SCHEDULED: 'active', RESCHEDULED: 'pending',
    COMPLETED: 'completed', CANCELLED: 'inactive', NO_SHOW: 'inactive'
  })[status] ?? 'pending'

  return (
    <div className="page-container">
      <TopNav />
      <div className="page-content" style={{ paddingTop: '5.5rem' }}>
        <div className="appt-header">
          <div>
            <h1 className="text-h2 text-on-surface">My Appointments</h1>
            <p className="text-body-md text-on-surface-variant">Manage your upcoming and past medical consultations.</p>
          </div>
          <button className="btn-primary" onClick={() => navigate('/patient-dashboard')}>Book New</button>
        </div>
        <div className="appt-layout">
          <div className="appt-main">
            <div className="tabs-container" style={{ marginBottom: '1.5rem', display: 'inline-flex' }}>
              {[
                { key: 'upcoming', label: `Upcoming (${counts.upcoming})` },
                { key: 'past', label: `Past (${counts.past})` },
                { key: 'cancelled', label: `Cancelled (${counts.cancelled})` },
              ].map(tab => (
                <button key={tab.key} className={`tab-btn ${activeTab === tab.key ? 'active' : ''}`} onClick={() => setActiveTab(tab.key)}>
                  {tab.label}
                </button>
              ))}
            </div>

            {loading ? (
              <div style={{ textAlign: 'center', padding: '4rem', color: 'var(--color-on-surface-variant)' }}>
                <span className="material-symbols-outlined" style={{ fontSize: 40, display: 'block', marginBottom: 12, opacity: 0.4 }}>hourglass_empty</span>
                Loading…
              </div>
            ) : error ? (
              <div style={{ textAlign: 'center', padding: '4rem', color: '#dc2626' }}>{error}</div>
            ) : filtered.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '4rem', color: 'var(--color-on-surface-variant)' }}>
                <span className="material-symbols-outlined" style={{ fontSize: 40, display: 'block', marginBottom: 12, opacity: 0.4 }}>event_busy</span>
                No {activeTab} appointments.
              </div>
            ) : (
              <div className="appt-list fade-in">
                {filtered.map(appt => (
                  <div key={appt.appointmentId} className="appt-card">
                    <div className="appt-card-header">
                      <span className="text-caption text-on-surface-variant">
                        {formatDate(appt.appointmentDate)} • {formatTime(appt.startTime)}
                        {appt.appointmentDate === new Date().toLocaleDateString('en-CA') && (
                          <span style={{ marginLeft: 8, background: '#dbeafe', color: '#1d4ed8', borderRadius: 4, padding: '1px 6px', fontSize: 11, fontWeight: 600 }}>TODAY</span>
                        )}
                      </span>
                      <span className={`badge badge-${statusBadge(appt.status)}`}>{appt.status}</span>
                    </div>
                    <div className="appt-card-body">
                      <div style={{ width: '100%' }}>
                        <h3 className="text-h3" style={{ fontSize: 18 }}>Appointment #{appt.appointmentId}</h3>
                        <p className="text-label-md text-primary">
                          {providerNames[appt.providerId] || `Provider #${appt.providerId}`}
                        </p>
                        <div className="appt-mode">
                          <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                            {appt.modeOfConsultation === 'IN_PERSON' ? 'home_health' : 'videocam'}
                          </span>
                          <span className="text-caption">{appt.modeOfConsultation === 'IN_PERSON' ? 'In-Clinic' : 'Teleconsultation'}</span>
                          {appt.serviceType && (
                            <span className="text-caption" style={{ marginLeft: 8, color: 'var(--color-outline)' }}>• {appt.serviceType}</span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="appt-card-footer">
                      {activeTab === 'upcoming' ? (
                        <>
                          <button className="btn-ghost" style={{ flex: 1, justifyContent: 'center' }}
                            onClick={() => handleCancel(appt.appointmentId)}
                            disabled={cancellingId === appt.appointmentId}>
                            {cancellingId === appt.appointmentId ? 'Cancelling…' : 'Cancel'}
                          </button>
                          <button className="btn-secondary" style={{ flex: 1, justifyContent: 'center' }}
                            onClick={() => navigate(`/doctor/${appt.providerId}`)}>
                            {appt.modeOfConsultation === 'TELECONSULTATION' ? 'Join Call' : 'View Doctor'}
                          </button>
                        </>
                      ) : activeTab === 'past' ? (
                        <>
                          <button className="btn-ghost" style={{ flex: 1, justifyContent: 'center' }}
                            onClick={() => handleViewRecord(appt)}
                            disabled={loadingRecord === appt.appointmentId}>
                            {loadingRecord === appt.appointmentId ? 'Loading…' : 'View Prescription'}
                          </button>
                          <button className="btn-secondary" style={{ flex: 1, justifyContent: 'center' }}
                            onClick={() => setReviewAppt(appt)}>
                            Rate Visit
                          </button>
                        </>
                      ) : (
                        <button className="btn-secondary" style={{ flex: 1, justifyContent: 'center' }}
                          onClick={() => navigate(`/doctor/${appt.providerId}`)}>
                          Book Again
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="appt-sidebar">
            <div className="card" style={{ padding: '1.5rem' }}>
              <h3 className="text-h3" style={{ marginBottom: '1rem', fontSize: 18 }}>Guidelines</h3>
              <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {[
                  'Arrive 15 minutes before your appointment.',
                  'Carry past medical records and prescriptions.',
                  'Cancellations must be made 24 hours in advance.',
                ].map((tip, i) => (
                  <li key={i} style={{ display: 'flex', gap: '8px' }}>
                    <span className="material-symbols-outlined text-primary" style={{ fontSize: 18 }}>check_circle</span>
                    <span className="text-body-md text-on-surface-variant" style={{ fontSize: 14 }}>{tip}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {reviewAppt && (
          <ReviewModal appt={reviewAppt} onClose={() => setReviewAppt(null)} onSubmit={handleSubmitReview} />
        )}
        {recordData && (
          <RecordModal record={recordData} onClose={() => setRecordData(null)} />
        )}
      </div>
    </div>
  )
}
