import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import TopNav from '../../components/TopNav'
import { providerApi, scheduleApi, reviewApi, appointmentApi, tokenStorage, getFriendlyErrorMessage, authApi, asArray, normalizeProvider, normalizeSlot, isRole } from '../../components/api'
import './DoctorProfilePage.css'

function formatTime(timeStr) {
  if (!timeStr) return ''
  const [h, m] = timeStr.split(':')
  const hour = parseInt(h, 10)
  return `${hour % 12 || 12}:${m} ${hour < 12 ? 'AM' : 'PM'}`
}

export default function DoctorProfilePage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const user = tokenStorage.getUser()

  const [provider, setProvider] = useState(null)
  const [slots, setSlots] = useState([])
  const [reviews, setReviews] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [consultMode, setConsultMode] = useState('IN_PERSON')
  const [selectedSlot, setSelectedSlot] = useState(null)
  const [selectedDate, setSelectedDate] = useState(null)
  const [booking, setBooking] = useState(false)
  const [bookError, setBookError] = useState('')

  const dates = Array.from({ length: 7 }, (_, i) => {
    const d = new Date()
    d.setDate(d.getDate() + i)
    return d.toISOString().split('T')[0]
  })

  useEffect(() => {
    setSelectedDate(dates[0])
    async function load() {
      setLoading(true)
      setError('')
      try {
        const [provData, revData] = await Promise.all([
          providerApi.get(id),
          reviewApi.byProvider(id).catch(() => []),
        ])
        const prov = normalizeProvider(provData)
        const profile = await authApi.getProfile(prov.userId).catch(() => null)
        if (!isRole(profile, 'PROVIDER')) {
          throw new Error('Doctor profile is not available.')
        }

        setProvider({ ...prov, fullName: profile?.fullName || 'Doctor' })
        setReviews(asArray(revData))
      } catch (err) {
        setError(getFriendlyErrorMessage(err, 'Could not load doctor profile.'))
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [id])

  useEffect(() => {
    if (!selectedDate || !id) return
    scheduleApi.available(id, selectedDate)
      .then(data => setSlots(asArray(data).map(normalizeSlot)))
      .catch(() => setSlots([]))
  }, [id, selectedDate])

  const handleBook = async () => {
    if (!selectedSlot) { setBookError('Please select a time slot.'); return }
    if (!user) { navigate('/login'); return }
    setBookError('')
    setBooking(true)
    try {
      const appt = await appointmentApi.book({
        patientId: user.userId,
        providerId: parseInt(id, 10),
        slotId: selectedSlot.slotId,
        serviceType: 'CONSULTATION',
        modeOfConsultation: consultMode,
        patientNotes: '',
      })
      navigate('/payment', { state: { appointmentId: appt.appointmentId, provider, slot: selectedSlot, mode: consultMode } })
    } catch (err) {
      const rawMsg = err?.message || ''
      // Provide a clear, user-friendly message for the two key conflict scenarios
      if (rawMsg.toLowerCase().includes('already have an appointment at')) {
        // Patient is trying to double-book the same time slot with a different provider
        setBookError('⚠️ You already have an appointment at this time. Please choose a different slot.')
      } else if (rawMsg.toLowerCase().includes('already booked')) {
        // Slot was taken by another patient between the patient viewing and clicking Book
        setBookError('This slot was just taken by another patient. Please select a different slot.')
        // Refresh the slot list so the UI reflects current availability
        scheduleApi.available(id, selectedDate)
          .then(data => { setSlots(asArray(data).map(normalizeSlot)); setSelectedSlot(null) })
          .catch(() => { })
      } else {
        setBookError(getFriendlyErrorMessage(err, 'Booking failed. Please try again.'))
      }
    } finally {
      setBooking(false)
    }
  }

  if (loading) return (
    <div className="page-container">
      <TopNav />
      <div className="page-content" style={{ paddingTop: '8rem', textAlign: 'center', color: 'var(--color-on-surface-variant)' }}>
        <span className="material-symbols-outlined" style={{ fontSize: 48, display: 'block', marginBottom: 16, opacity: 0.4 }}>hourglass_empty</span>
        Loading doctor profile…
      </div>
    </div>
  )

  if (error || !provider) return (
    <div className="page-container">
      <TopNav />
      <div className="page-content" style={{ paddingTop: '8rem', textAlign: 'center', color: 'var(--color-on-surface-variant)' }}>
        <span className="material-symbols-outlined" style={{ fontSize: 48, display: 'block', marginBottom: 16, opacity: 0.4 }}>error</span>
        {error || 'Doctor not found.'}
      </div>
    </div>
  )

  const feeInPerson = provider.consultationFee ?? 0
  const feeOnline = Math.round(feeInPerson * 0.75)

  return (
    <div className="page-container">
      <TopNav />
      <div className="page-content" style={{ paddingTop: '5.5rem' }}>
        <div className="profile-layout">
          {/* Left Column */}
          <div className="profile-main">
            <div className="profile-card">
              <div className="profile-header-content">
                <div className="profile-img-container">
                  <img
                    src={provider.profilePicUrl || `https://ui-avatars.com/api/?name=${encodeURIComponent(provider.fullName || 'Doctor')}&size=400&background=e0f2fe&color=0369a1`}
                    alt={provider.fullName}
                  />
                </div>
                <div className="profile-info">
                  <div className="profile-title-row">
                    <h1 className="text-h1">{provider.fullName}</h1>
                    {provider.isVerified && (
                      <span className="badge badge-active">
                        <span className="material-symbols-outlined filled" style={{ fontSize: 14 }}>verified</span>
                        Verified
                      </span>
                    )}
                  </div>
                  <p className="text-label-md text-primary" style={{ marginBottom: 16 }}>
                    {provider.specialization}{provider.qualification ? ` • ${provider.qualification}` : ''}
                  </p>
                  <div className="profile-stats">
                    <div className="stat-item">
                      <span className="material-symbols-outlined filled" style={{ color: '#f59e0b' }}>star</span>
                      <span className="text-label-md text-h3">{provider.avgRating?.toFixed(1) ?? '—'}</span>
                      <span className="text-caption text-on-surface-variant">({provider.totalReviews ?? 0} reviews)</span>
                    </div>
                    <div className="stat-item">
                      <span className="material-symbols-outlined text-primary">work</span>
                      <span className="text-label-md text-h3">{provider.experienceYears}+ Years Experience</span>
                    </div>
                    {provider.city && (
                      <div className="stat-item">
                        <span className="material-symbols-outlined text-primary">location_on</span>
                        <span className="text-label-md text-h3">{provider.city}</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="bento-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))' }}>
              {provider.bio && (
                <div className="profile-card" style={{ gridColumn: '1 / -1' }}>
                  <h2 className="text-h3" style={{ marginBottom: 16 }}>About Physician</h2>
                  <p className="text-body-md text-on-surface-variant">{provider.bio}</p>
                </div>
              )}
              {provider.clinicName && (
                <div className="profile-card">
                  <h2 className="text-h3" style={{ marginBottom: 16 }}>Clinic Information</h2>
                  <div className="clinic-info-row">
                    <div className="clinic-icon"><span className="material-symbols-outlined text-primary">location_on</span></div>
                    <div>
                      <p className="text-label-md">{provider.clinicName}</p>
                      {provider.clinicAddress && <p className="text-caption text-on-surface-variant">{provider.clinicAddress}</p>}
                    </div>
                  </div>
                </div>
              )}
              {provider.languagesSpoken && (
                <div className="profile-card">
                  <h2 className="text-h3" style={{ marginBottom: 16 }}>Languages Spoken</h2>
                  <div className="specialty-tags">
                    {provider.languagesSpoken.split(',').map(l => <span key={l}>{l.trim()}</span>)}
                  </div>
                </div>
              )}
            </div>

            <div className="profile-card">
              <div className="reviews-header">
                <h2 className="text-h3">Patient Reviews</h2>
              </div>
              {reviews.length === 0 ? (
                <p className="text-body-md text-on-surface-variant">No reviews yet.</p>
              ) : reviews.map(rv => (
                <div key={rv.reviewId} className="review-card">
                  <div className="review-card-header">
                    <div className="review-user">
                      <div className="review-avatar">{rv.patientName?.slice(0, 2).toUpperCase() ?? 'P'}</div>
                      <div>
                        <p className="text-label-md">{rv.patientName ?? 'Patient'}</p>
                        <p className="text-caption text-on-surface-variant">
                          {rv.createdAt ? new Date(rv.createdAt).toLocaleDateString() : ''}
                        </p>
                      </div>
                    </div>
                    <div className="stars">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <span key={i} className="material-symbols-outlined filled" style={{ fontSize: 16, color: i < rv.rating ? '#f59e0b' : '#e2e8f0' }}>star</span>
                      ))}
                    </div>
                  </div>
                  {rv.comment && <p className="text-body-md text-on-surface-variant" style={{ fontStyle: 'italic' }}>"{rv.comment}"</p>}
                </div>
              ))}
            </div>
          </div>

          {/* Right Column – Booking */}
          <div className="profile-sidebar">
            <div className="sticky-sidebar">
              <div className="profile-card booking-card">
                <h2 className="text-h3" style={{ marginBottom: 24 }}>Book Appointment</h2>

                <div style={{ marginBottom: 24 }}>
                  <p className="text-label-md" style={{ marginBottom: 8 }}>Consultation Mode</p>
                  <div className="mode-grid">
                    <label className="mode-label">
                      <input type="radio" name="mode" value="IN_PERSON" checked={consultMode === 'IN_PERSON'} onChange={() => setConsultMode('IN_PERSON')} className="hidden-radio" />
                      <div className="mode-box">
                        <span className="material-symbols-outlined mode-icon">home_health</span>
                        <span className="text-caption">In-Clinic</span>
                        <span className="text-caption text-primary" style={{ fontWeight: 700 }}>₹{feeInPerson}</span>
                      </div>
                    </label>
                    <label className="mode-label">
                      <input type="radio" name="mode" value="TELECONSULTATION" checked={consultMode === 'TELECONSULTATION'} onChange={() => setConsultMode('TELECONSULTATION')} className="hidden-radio" />
                      <div className="mode-box">
                        <span className="material-symbols-outlined mode-icon">videocam</span>
                        <span className="text-caption">Online</span>
                        <span className="text-caption text-primary" style={{ fontWeight: 700 }}>₹{feeOnline}</span>
                      </div>
                    </label>
                  </div>
                </div>

                <div style={{ marginBottom: 24 }}>
                  <p className="text-label-md" style={{ marginBottom: 8 }}>Select Date</p>
                  <div className="date-scroll">
                    {dates.map(d => {
                      const dt = new Date(d)
                      return (
                        <div key={d} className={`date-item ${selectedDate === d ? 'active' : ''}`}
                          onClick={() => { setSelectedDate(d); setSelectedSlot(null) }}>
                          <span className="text-caption">{dt.toLocaleDateString('en', { weekday: 'short' })}</span>
                          <span style={{ fontWeight: 700 }}>{dt.getDate()}</span>
                        </div>
                      )
                    })}
                  </div>
                </div>

                <div style={{ marginBottom: 32 }}>
                  <p className="text-label-md" style={{ marginBottom: 8 }}>Available Slots</p>
                  {slots.length === 0 ? (
                    <p className="text-caption text-on-surface-variant">No slots available for this date.</p>
                  ) : (
                    <div className="slots-grid">
                      {slots.map(slot => (
                        <button
                          key={slot.slotId}
                          className={`slot-btn ${slot.isBooked || slot.isBlocked ? 'disabled' : ''} ${selectedSlot?.slotId === slot.slotId ? 'active' : ''}`}
                          disabled={slot.isBooked || slot.isBlocked}
                          onClick={() => setSelectedSlot(slot)}
                        >
                          {formatTime(slot.startTime)}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {bookError && <p style={{ color: '#dc2626', fontSize: 13, marginBottom: 12 }}>{bookError}</p>}

                <button
                  className="btn-primary"
                  style={{ width: '100%', justifyContent: 'center', padding: '1rem', fontSize: 16 }}
                  onClick={handleBook}
                  disabled={booking || !selectedSlot}
                >
                  {booking ? 'Booking…' : 'Book Appointment'}
                </button>
                <p className="text-caption text-on-surface-variant text-center" style={{ marginTop: 12 }}>
                  No payment required until confirmation
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <footer className="simple-footer">
        <div className="footer-content">
          <div className="footer-brand">
            <span style={{ fontSize: 18, fontWeight: 700, color: '#0f172a' }}>MediBook</span>
            <span className="text-caption text-on-surface-variant">© 2024 MediBook Healthcare Systems.</span>
          </div>
          <div className="footer-links">
            <a href="#">Privacy Policy</a>
            <a href="#">Terms of Service</a>
            <a href="#">Contact Support</a>
          </div>
        </div>
      </footer>
    </div>
  )
}
