import { useState, useEffect } from 'react'
import SideNav from '../../components/SideNav'
import {
  providerApi, appointmentApi, tokenStorage, authApi, asArray, normalizeProvider, isRole,
} from '../../components/api'
import './AdminDashboardPage.css'

export default function AdminDashboardPage() {
  const user = tokenStorage.getUser()
  const [pendingProviders, setPendingProviders] = useState([])
  const [allAppointments, setAllAppointments] = useState([])
  const [loading, setLoading] = useState(true)
  const [actionId, setActionId] = useState(null)

  useEffect(() => {
    async function load() {
      try {
        const [pendingData, apptData] = await Promise.all([
          providerApi.pending().catch(() => []),
          appointmentApi.all().catch(() => []),
        ])

        const pending = asArray(pendingData).map(normalizeProvider)
        const appts = asArray(apptData)

        // Resolve provider names for pending list
        const pendingWithNames = await Promise.allSettled(
          pending.map(async p => {
            try {
              const profile = await authApi.getProfile(p.userId)
              if (!isRole(profile, 'PROVIDER')) return null
              return { ...p, fullName: profile?.fullName || `Provider #${p.providerId}` }
            } catch {
              return { ...p, fullName: `Provider #${p.providerId}` }
            }
          })
        )

        // Resolve patient + provider names for appointments (top 10 only)
        const apptsWithNames = await Promise.allSettled(
          appts.slice(0, 10).map(async a => {
            const [patientProfile, prov] = await Promise.allSettled([
              authApi.getProfile(a.patientId),
              providerApi.get(a.providerId),
            ])
            const patientName = patientProfile.status === 'fulfilled' && patientProfile.value?.fullName
              ? patientProfile.value.fullName : `Patient #${a.patientId}`
            const provNorm = prov.status === 'fulfilled' ? normalizeProvider(prov.value) : null
            let providerName = `Provider #${a.providerId}`
            if (provNorm?.userId) {
              try {
                const provProfile = await authApi.getProfile(provNorm.userId)
                if (isRole(provProfile, 'PROVIDER')) providerName = provProfile.fullName || providerName
              } catch { }
            }
            return { ...a, patientName, providerName }
          })
        )

        setPendingProviders(
          pendingWithNames
            .filter(r => r.status === 'fulfilled' && r.value !== null)
            .map(r => r.value)
            .filter(p => !p.isVerified)
        )
        setAllAppointments(
          apptsWithNames
            .filter(r => r.status === 'fulfilled')
            .map(r => r.value)
        )
      } finally { setLoading(false) }
    }
    load()
  }, [])

  const handleVerify = async (providerId) => {
    setActionId(providerId)
    try {
      await providerApi.verify(providerId)
      setPendingProviders(prev => prev.filter(p => p.providerId !== providerId))
    } catch (err) { alert(err.message || 'Could not verify provider.') }
    finally { setActionId(null) }
  }

  const handleReject = async (providerId) => {
    if (!confirm('Reject this provider? This cannot be undone.')) return
    setActionId(providerId)
    try {
      await providerApi.reject(providerId)
      setPendingProviders(prev => prev.filter(p => p.providerId !== providerId))
    } catch (err) { alert(err.message || 'Could not reject provider.') }
    finally { setActionId(null) }
  }

  const completionRate = allAppointments.length
    ? Math.round((allAppointments.filter(a => a.status === 'COMPLETED').length / allAppointments.length) * 100)
    : 0

  return (
    <div className="main-with-sidebar bg-background">
      <SideNav variant="admin" />

      <div style={{ flex: 1, overflowY: 'auto' }}>
        <header className="dash-header">
          <div>
            <h1 className="text-h2 text-on-surface">Admin Dashboard</h1>
            <p className="text-body-md text-on-surface-variant">Welcome, {user?.fullName ?? 'Admin'}. System overview.</p>
          </div>
          <div className="dash-header-actions">
            <div className="user-profile">
              <img src={`https://ui-avatars.com/api/?name=${encodeURIComponent(user?.fullName || 'A')}&size=100&background=e0f2fe&color=0369a1`} alt="Admin" />
              <div className="user-info">
                <p className="text-label-md">{user?.fullName ?? 'Admin'}</p>
                <p className="text-caption text-on-surface-variant">Administrator</p>
              </div>
            </div>
          </div>
        </header>

        <div className="dash-content">
          {/* Stats */}
          <div className="bento-grid dash-analytics">
            <div className="stat-card">
              <div className="stat-icon" style={{ background: 'rgba(0,80,203,0.1)' }}>
                <span className="material-symbols-outlined text-primary">book_online</span>
              </div>
              <div>
                <p className="text-caption text-on-surface-variant" style={{ textTransform: 'uppercase', letterSpacing: '0.05em' }}>Total Bookings</p>
                <p className="text-h2">{loading ? '…' : allAppointments.length}</p>
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-icon" style={{ background: 'rgba(22,163,74,0.1)' }}>
                <span className="material-symbols-outlined" style={{ color: '#16a34a' }}>check_circle</span>
              </div>
              <div>
                <p className="text-caption text-on-surface-variant" style={{ textTransform: 'uppercase', letterSpacing: '0.05em' }}>Completion Rate</p>
                <p className="text-h2">{loading ? '…' : `${completionRate}%`}</p>
              </div>
            </div>
            <div className="stat-card revenue-card" style={{ gridColumn: 'span 2' }}>
              <div>
                <p className="text-h3">Pending Verifications: {pendingProviders.length}</p>
                <p className="text-caption text-on-surface-variant">
                  {allAppointments.filter(a => a.status === 'CANCELLED').length} cancellations •{' '}
                  {allAppointments.filter(a => a.status === 'COMPLETED').length} completed
                </p>
              </div>
            </div>
          </div>

          <div className="dash-main-grid">
            {/* Appointments table */}
            <div className="card schedule-panel">
              <div className="panel-header" style={{ padding: '1.5rem', borderBottom: '1px solid #e2e8f0' }}>
                <div>
                  <h3 className="text-h3">All Appointments</h3>
                  <p className="text-caption text-on-surface-variant">Platform-wide booking overview (latest 10)</p>
                </div>
              </div>
              <div className="table-responsive">
                {loading ? (
                  <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--color-on-surface-variant)' }}>Loading…</div>
                ) : allAppointments.length === 0 ? (
                  <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--color-on-surface-variant)' }}>No appointments found.</div>
                ) : (
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>ID</th>
                        <th>Patient</th>
                        <th>Provider</th>
                        <th>Date</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {allAppointments.map(a => (
                        <tr key={a.appointmentId}>
                          <td className="text-label-md">#{a.appointmentId}</td>
                          <td className="text-body-md">{a.patientName}</td>
                          <td className="text-body-md">{a.providerName}</td>
                          <td className="text-body-md text-on-surface-variant">{a.appointmentDate}</td>
                          <td>
                            <span className={`badge badge-${a.status === 'COMPLETED' ? 'completed' :
                              a.status === 'SCHEDULED' ? 'active' :
                                a.status === 'CANCELLED' ? 'inactive' : 'pending'
                              }`}>{a.status}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>

            {/* Provider verification */}
            <div className="dash-sidebar">
              <div className="verification-header">
                <h3 className="text-h3">Provider Verification</h3>
                <span className="badge badge-pending">{pendingProviders.length} PENDING</span>
              </div>

              {loading ? (
                <div style={{ padding: '1rem', color: 'var(--color-on-surface-variant)', fontSize: 14 }}>Loading…</div>
              ) : pendingProviders.length === 0 ? (
                <div className="card" style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--color-on-surface-variant)', fontSize: 14 }}>
                  <span className="material-symbols-outlined" style={{ fontSize: 36, display: 'block', marginBottom: 8, opacity: 0.4 }}>verified_user</span>
                  No pending verifications.
                </div>
              ) : pendingProviders.map(p => (
                <div key={p.providerId} className="card verify-card">
                  <div className="verify-info">
                    <div style={{
                      width: 48, height: 48, borderRadius: '50%',
                      background: '#e0f2fe', color: '#0369a1',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontWeight: 700, fontSize: 18, flexShrink: 0
                    }}>
                      {(p.qualification || 'P').slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <p className="text-label-md">{p.fullName}</p>
                      <p className="text-caption text-on-surface-variant">{p.specialization} • {p.experienceYears}y exp</p>
                      <p className="text-caption text-outline">{p.city} • ₹{p.consultationFee}</p>
                      {p.registrationNumber && <p className="text-caption text-outline">Reg: {p.registrationNumber}</p>}
                    </div>
                  </div>
                  <div className="verify-actions">
                    <button className="btn-primary" style={{ flex: 1, padding: 8, fontSize: 12 }}
                      onClick={() => handleVerify(p.providerId)}
                      disabled={actionId === p.providerId}>
                      {actionId === p.providerId ? '…' : 'Approve'}
                    </button>
                    <button className="btn-ghost" style={{ flex: 1, padding: 8, fontSize: 12 }}
                      onClick={() => handleReject(p.providerId)}
                      disabled={actionId === p.providerId}>
                      Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
