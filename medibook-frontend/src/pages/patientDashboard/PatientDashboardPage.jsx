import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import TopNav from '../../components/TopNav'
import { providerApi, tokenStorage, getFriendlyErrorMessage, authApi, asArray, normalizeProvider, isRole } from '../../components/api'
import './PatientDashboardPage.css'

function StarRating({ value }) {
  return (
    <div className="stars">
      <span className="material-symbols-outlined filled" style={{ fontSize: 16, color: '#f59e0b' }}>star</span>
      <span className="text-label-md" style={{ color: '#0b1c30' }}>{value?.toFixed(1) ?? '–'}</span>
    </div>
  )
}

function DoctorCard({ doctor }) {
  const navigate = useNavigate()
  const isAvailable = doctor.isAvailable
  return (
    <div className="doctor-card">
      <div className="doctor-card-img">
        <img
          src={doctor.profilePicUrl || `https://ui-avatars.com/api/?name=${encodeURIComponent(doctor.fullName || 'Doctor')}&size=400&background=e0f2fe&color=0369a1`}
          alt={doctor.fullName}
        />
        <div className="doctor-rating-badge">
          <StarRating value={doctor.avgRating} />
        </div>
      </div>
      <div className="doctor-card-body">
        <h4 className="text-h3" style={{ fontSize: 18 }}>{doctor.fullName || '—'}</h4>
        <p className="text-label-md text-primary" style={{ marginTop: 2 }}>{doctor.specialization}</p>
        <div className="doctor-meta">
          <div className="doctor-meta-row">
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>medical_services</span>
            <span className="text-body-md" style={{ fontSize: 14 }}>{doctor.experienceYears}+ Years</span>
          </div>
          <div className="doctor-meta-row">
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
              {isAvailable ? 'event_available' : 'event_busy'}
            </span>
            <span className="text-body-md" style={{ fontSize: 14, color: isAvailable ? '#16a34a' : 'var(--color-outline)' }}>
              {isAvailable ? 'Available' : 'Unavailable'}
            </span>
          </div>
          {doctor.consultationFee > 0 && (
            <div className="doctor-meta-row">
              <span className="material-symbols-outlined" style={{ fontSize: 18 }}>payments</span>
              <span className="text-body-md" style={{ fontSize: 14 }}>₹{doctor.consultationFee}</span>
            </div>
          )}
          {doctor.city && (
            <div className="doctor-meta-row">
              <span className="material-symbols-outlined" style={{ fontSize: 18 }}>location_on</span>
              <span className="text-body-md" style={{ fontSize: 14 }}>{doctor.city}</span>
            </div>
          )}
        </div>
        <button
          className="btn-secondary"
          style={{ width: '100%', justifyContent: 'center', marginTop: 'auto' }}
          onClick={() => navigate(`/doctor/${doctor.providerId}`)}
        >
          View Profile & Book
        </button>
      </div>
    </div>
  )
}

function SkeletonCard() {
  return (
    <div className="doctor-card" style={{ animation: 'pulse 1.5s ease-in-out infinite' }}>
      <div style={{ height: 180, background: '#e2e8f0', borderRadius: 12 }} />
      <div className="doctor-card-body" style={{ gap: 10 }}>
        <div style={{ height: 18, background: '#e2e8f0', borderRadius: 4, width: '80%' }} />
        <div style={{ height: 14, background: '#e2e8f0', borderRadius: 4, width: '60%' }} />
        <div style={{ height: 14, background: '#e2e8f0', borderRadius: 4, width: '40%' }} />
      </div>
    </div>
  )
}

export default function PatientDashboardPage() {
  const user = tokenStorage.getUser()
  const [search, setSearch] = useState('')
  const [location, setLocation] = useState('')
  const [currentPage, setCurrentPage] = useState(0)
  const [ratingFilter, setRatingFilter] = useState([])
  const [sortBy, setSortBy] = useState('Highest Rated')

  const [allDoctors, setAllDoctors] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const PAGE_SIZE = 9

  // Load all providers ONCE (with names resolved via authApi)
  useEffect(() => {
    setLoading(true)
    setError('')

    providerApi.list()
      .then(async (data) => {
        const normalized = asArray(data).map(normalizeProvider)
        // Fetch names in parallel (limit concurrency to avoid rate limiting)
        const withNames = await Promise.allSettled(
          normalized.map(async doc => {
            try {
              const profile = await authApi.getProfile(doc.userId)
              if (!isRole(profile, 'PROVIDER')) return null
              return { ...doc, fullName: profile?.fullName || 'Physician' }
            } catch {
              // If profile fetch fails, still show with fallback name
              return { ...doc, fullName: doc.name || 'Physician' }
            }
          })
        )
        const doctors = withNames
          .filter(r => r.status === 'fulfilled' && r.value !== null)
          .map(r => r.value)
          .filter(d => d.isVerified)
        setAllDoctors(doctors)
      })
      .catch(err => setError(getFriendlyErrorMessage(err, 'Could not load doctors. Make sure the backend is running.')))
      .finally(() => setLoading(false))
  }, [])

  // Client-side filtering + sorting + pagination
  const filtered = allDoctors
    .filter(doc =>
      !search || [doc.fullName, doc.specialization, doc.clinicName, doc.city]
        .some(v => v?.toLowerCase().includes(search.toLowerCase()))
    )
    .filter(doc => !location || doc.city?.toLowerCase().includes(location.toLowerCase()))
    .filter(doc => {
      if (ratingFilter.includes('4.5 & Up')) return (doc.avgRating ?? 0) >= 4.5
      if (ratingFilter.includes('4.0 & Up')) return (doc.avgRating ?? 0) >= 4.0
      return true
    })
    .sort((a, b) => {
      if (sortBy === 'Highest Rated') return (b.avgRating ?? 0) - (a.avgRating ?? 0)
      if (sortBy === 'Most Experienced') return (b.experienceYears ?? 0) - (a.experienceYears ?? 0)
      return 0
    })

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const paged = filtered.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE)

  // Reset page on filter change
  const handleSearch = (e) => { e.preventDefault(); setCurrentPage(0) }

  return (
    <div className="page-container">
      <TopNav />
      <button className="fab" title="Chat Support">
        <span className="material-symbols-outlined filled">chat_bubble</span>
      </button>

      <div className="page-content" style={{ paddingTop: '5.5rem' }}>
        <section className="find-hero">
          <h1 className="text-h1">
            Welcome{user?.fullName ? `, ${user.fullName.split(' ')[0]}` : ''}!
          </h1>
          <p className="text-body-lg text-on-surface-variant" style={{ maxWidth: 600, marginTop: 8 }}>
            Find your healthcare provider from certified specialists near your location.
          </p>
          <form className="search-bar" onSubmit={handleSearch}>
            <div className="search-input-wrap">
              <span className="material-symbols-outlined" style={{ color: 'var(--color-outline)' }}>search</span>
              <input
                type="text" className="search-input"
                placeholder="Search specialization, doctor name…"
                value={search} onChange={e => { setSearch(e.target.value); setCurrentPage(0) }}
              />
            </div>
            <div className="search-input-wrap">
              <span className="material-symbols-outlined" style={{ color: 'var(--color-outline)' }}>location_on</span>
              <input
                type="text" className="search-input" placeholder="City"
                value={location} onChange={e => { setLocation(e.target.value); setCurrentPage(0) }}
              />
            </div>
            <button type="submit" className="btn-primary" style={{ whiteSpace: 'nowrap', padding: '0.75rem 2rem' }}>
              Search Now
            </button>
          </form>
        </section>

        <div className="find-layout">
          <aside className="filter-panel">
            <div className="card" style={{ padding: '1.5rem' }}>
              <div className="filter-header">
                <span className="text-label-md text-outline" style={{ textTransform: 'uppercase', letterSpacing: '0.08em' }}>Filters</span>
                <button className="text-label-md text-primary btn-link" onClick={() => { setRatingFilter([]); setCurrentPage(0) }}>Clear all</button>
              </div>

              <div className="filter-section">
                <p className="text-label-md text-on-surface" style={{ marginBottom: 12 }}>Rating</p>
                {['4.5 & Up', '4.0 & Up'].map(r => (
                  <label key={r} className="filter-checkbox">
                    <input
                      type="checkbox"
                      checked={ratingFilter.includes(r)}
                      onChange={() => {
                        setRatingFilter(prev => prev.includes(r) ? prev.filter(x => x !== r) : [...prev, r])
                        setCurrentPage(0)
                      }}
                    />
                    <span className="text-body-md text-on-surface-variant">
                      {r} <span className="material-symbols-outlined filled" style={{ fontSize: 14, color: '#f59e0b' }}>star</span>
                    </span>
                  </label>
                ))}
              </div>

              <div className="filter-section">
                <p className="text-label-md text-on-surface" style={{ marginBottom: 12 }}>Sort By</p>
                <select value={sortBy} onChange={e => { setSortBy(e.target.value); setCurrentPage(0) }}
                  className="input-field" style={{ padding: '0.5rem 0.75rem', fontSize: 14 }}>
                  <option>Highest Rated</option>
                  <option>Most Experienced</option>
                </select>
              </div>
            </div>

            <div className="promo-card">
              <div className="promo-content">
                <h4 style={{ fontSize: 20, fontWeight: 700 }}>MediBook Plus</h4>
                <p style={{ fontSize: 14, opacity: 0.9, margin: '8px 0 16px' }}>
                  Get priority booking and 24/7 tele-health access.
                </p>
                <button style={{ background: '#fff', color: 'var(--color-primary)', border: 'none', borderRadius: 8, padding: '8px 16px', fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'var(--font-family)' }}>
                  Upgrade Now
                </button>
              </div>
              <span className="material-symbols-outlined promo-icon">verified_user</span>
            </div>
          </aside>

          <div className="results-area">
            <div className="results-header">
              <p className="text-body-md text-on-surface-variant">
                {loading ? 'Loading…' : error ? (
                  <span style={{ color: '#dc2626' }}>{error}</span>
                ) : (
                  <>Showing <strong style={{ color: 'var(--color-on-surface)' }}>{filtered.length}</strong> verified doctors</>
                )}
              </p>
            </div>

            {loading ? (
              <div className="doctors-grid">
                {Array.from({ length: 6 }).map((_, i) => <SkeletonCard key={i} />)}
              </div>
            ) : error ? (
              <div style={{ textAlign: 'center', padding: '4rem 2rem', color: 'var(--color-on-surface-variant)' }}>
                <span className="material-symbols-outlined" style={{ fontSize: 48, display: 'block', marginBottom: 16, opacity: 0.4 }}>cloud_off</span>
                <p>Could not connect to the backend. Start your microservices and try again.</p>
              </div>
            ) : paged.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '4rem 2rem', color: 'var(--color-on-surface-variant)' }}>
                <span className="material-symbols-outlined" style={{ fontSize: 48, display: 'block', marginBottom: 16, opacity: 0.4 }}>search_off</span>
                <p>No doctors found. Try a different search or clear filters.</p>
              </div>
            ) : (
              <div className="doctors-grid">
                {paged.map(doc => <DoctorCard key={doc.providerId} doctor={doc} />)}
              </div>
            )}

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="pagination">
                <button className="page-btn" disabled={currentPage === 0} onClick={() => setCurrentPage(p => p - 1)}>
                  <span className="material-symbols-outlined">chevron_left</span>
                </button>
                {Array.from({ length: Math.min(totalPages, 5) }).map((_, i) => (
                  <button key={i} className={`page-btn ${currentPage === i ? 'active' : ''}`} onClick={() => setCurrentPage(i)}>
                    {i + 1}
                  </button>
                ))}
                {totalPages > 5 && <span className="page-dots">…</span>}
                <button className="page-btn" disabled={currentPage >= totalPages - 1} onClick={() => setCurrentPage(p => p + 1)}>
                  <span className="material-symbols-outlined">chevron_right</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
