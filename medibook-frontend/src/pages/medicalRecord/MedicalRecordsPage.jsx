import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import TopNav from '../../components/TopNav'
import SideNav from '../../components/SideNav'
import { recordApi, providerApi, tokenStorage } from '../../components/api'
import './MedicalRecordsPage.css'

const TYPE_META = {
  default: { icon: 'description', color: '#8b5cf6', bgColor: '#ede9fe' },
  prescription: { icon: 'medication', color: '#10b981', bgColor: '#d1fae5' },
  lab: { icon: 'science', color: '#0ea5e9', bgColor: '#e0f2fe' },
  radiology: { icon: 'radiology', color: '#f59e0b', bgColor: '#fef3c7' },
}

function inferType(record) {
  const text = `${record.diagnosis ?? ''} ${record.notes ?? ''} ${record.prescription ?? ''}`.toLowerCase()
  if (record.prescription) return 'prescription'
  if (text.includes('x-ray') || text.includes('mri') || text.includes('scan') || text.includes('ct')) return 'radiology'
  if (text.includes('lab') || text.includes('blood') || text.includes('cbc') || text.includes('test')) return 'lab'
  return 'default'
}

function RecordDetailModal({ record, onClose }) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" style={{ maxWidth: 560 }} onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 }}>
          <div>
            <h2 className="text-h3">Medical Record #{record.recordId}</h2>
            <p className="text-caption text-on-surface-variant">Appointment #{record.appointmentId}</p>
          </div>
          <button onClick={onClose} aria-label="Close modal" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-on-surface-variant)' }}>
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        {record.diagnosis && (
          <div style={{ marginBottom: 16 }}>
            <p className="text-label-md" style={{ marginBottom: 6 }}>Diagnosis</p>
            <div style={{ background: 'var(--color-surface-variant)', borderRadius: 8, padding: '12px 14px' }}>
              <p className="text-body-md text-on-surface-variant">{record.diagnosis}</p>
            </div>
          </div>
        )}

        {record.prescription && (
          <div style={{ marginBottom: 16 }}>
            <p className="text-label-md" style={{ marginBottom: 6 }}>Prescription</p>
            <div style={{ background: '#f0fdf4', border: '1px solid #86efac', borderRadius: 8, padding: '12px 14px' }}>
              <p className="text-body-md text-on-surface-variant" style={{ whiteSpace: 'pre-wrap' }}>{record.prescription}</p>
            </div>
          </div>
        )}

        {record.notes && (
          <div style={{ marginBottom: 16 }}>
            <p className="text-label-md" style={{ marginBottom: 6 }}>Clinical Notes</p>
            <p className="text-body-md text-on-surface-variant">{record.notes}</p>
          </div>
        )}

        {record.followUpDate && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 8, marginBottom: 16 }}>
            <span className="material-symbols-outlined" style={{ color: '#f59e0b', fontSize: 18 }}>event</span>
            <span className="text-label-md" style={{ color: '#92400e' }}>
              Follow-up: {new Date(record.followUpDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}
            </span>
          </div>
        )}

        <div style={{ display: 'flex', gap: 12, marginTop: 4 }}>
          {record.attachmentUrl && (
            <a className="btn-secondary" href={record.attachmentUrl} target="_blank" rel="noreferrer"
              style={{ flex: 1, justifyContent: 'center', textDecoration: 'none' }}>
              <span className="material-symbols-outlined" style={{ fontSize: 18 }}>download</span>
              Download Report
            </a>
          )}
          <button className="btn-ghost" style={{ flex: 1, justifyContent: 'center' }} onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  )
}

export default function MedicalRecordsPage() {
  const navigate = useNavigate()
  const user = tokenStorage.getUser()
  const isProvider = user?.role === 'PROVIDER'

  const [records, setRecords] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [activeTab, setActiveTab] = useState('all')
  const [viewRecord, setViewRecord] = useState(null)
  const [resolvedProviderId, setResolvedProviderId] = useState(null)

  useEffect(() => {
    if (!user) { navigate('/login'); return }
    setLoading(true)

    if (isProvider) {
      // For providers: must resolve providerId from userId first.
      // recordApi.byProvider() expects providerId (from provider_db),
      // NOT userId (from auth_db) — these are different IDs.
      providerApi.byUserId(user.userId)
        .then(prov => {
          const pid = prov?.providerId
          setResolvedProviderId(pid)
          return pid ? recordApi.byProvider(pid) : []
        })
        .then(data => setRecords(Array.isArray(data) ? data : data?.content ?? []))
        .catch(err => setError(err.message || 'Could not load medical records.'))
        .finally(() => setLoading(false))
    } else {
      recordApi.byPatient(user.userId)
        .then(data => setRecords(Array.isArray(data) ? data : data?.content ?? []))
        .catch(err => setError(err.message || 'Could not load medical records.'))
        .finally(() => setLoading(false))
    }
  }, [user?.userId])

  const filtered = records.filter(r => {
    if (activeTab === 'all') return true
    if (activeTab === 'prescriptions') return !!r.prescription
    if (activeTab === 'lab') return inferType(r) === 'lab'
    if (activeTab === 'notes') return !r.prescription && inferType(r) === 'default'
    return true
  })

  const content = (
    <div className="page-content" style={{ paddingTop: isProvider ? 0 : '5.5rem' }}>
      <div className="records-header">
        <div>
          <h1 className="text-h2 text-on-surface">Medical Records</h1>
          <p className="text-body-md text-on-surface-variant">
            {isProvider ? 'Records you have created for your patients.' : 'Your prescriptions, lab results, and consultation notes.'}
          </p>
        </div>
      </div>

      <div className="tabs-container" style={{ marginBottom: '2rem', display: 'inline-flex' }}>
        {[
          { key: 'all', label: `All (${records.length})` },
          { key: 'prescriptions', label: 'Prescriptions' },
          { key: 'lab', label: 'Lab Results' },
          { key: 'notes', label: 'Notes' },
        ].map(tab => (
          <button key={tab.key} className={`tab-btn ${activeTab === tab.key ? 'active' : ''}`} onClick={() => setActiveTab(tab.key)}>
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: '4rem', color: 'var(--color-on-surface-variant)' }}>
          <span className="material-symbols-outlined" style={{ fontSize: 40, display: 'block', marginBottom: 12, opacity: 0.4 }}>hourglass_empty</span>
          Loading records…
        </div>
      ) : error ? (
        <div style={{ textAlign: 'center', padding: '4rem', color: '#dc2626' }}>
          <span className="material-symbols-outlined" style={{ fontSize: 40, display: 'block', marginBottom: 12 }}>error</span>
          {error}
        </div>
      ) : filtered.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '4rem', color: 'var(--color-on-surface-variant)' }}>
          <span className="material-symbols-outlined" style={{ fontSize: 40, display: 'block', marginBottom: 12, opacity: 0.4 }}>folder_open</span>
          No {activeTab === 'all' ? '' : activeTab + ' '}records found.
        </div>
      ) : (
        <div className="records-grid fade-in">
          {filtered.map(record => {
            const type = inferType(record)
            const meta = TYPE_META[type]
            const title = record.diagnosis
              ? `${record.diagnosis.slice(0, 60)}${record.diagnosis.length > 60 ? '…' : ''}`
              : record.prescription
                ? `Prescription #${record.recordId}`
                : `Consultation Note #${record.recordId}`

            return (
              <div key={record.recordId} className="record-card" onClick={() => setViewRecord(record)} style={{ cursor: 'pointer' }}>
                <div className="record-icon-wrapper" style={{ backgroundColor: meta.bgColor, color: meta.color }}>
                  <span className="material-symbols-outlined">{meta.icon}</span>
                </div>
                <div className="record-details">
                  <h3 className="text-label-md text-on-surface" style={{ fontSize: 15 }}>{title}</h3>
                  <div className="record-meta">
                    <span className="text-caption text-on-surface-variant">Appt #{record.appointmentId}</span>
                    {record.createdAt && (
                      <>
                        <span className="text-caption text-outline">•</span>
                        <span className="text-caption text-on-surface-variant">
                          {new Date(record.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                        </span>
                      </>
                    )}
                  </div>
                  {record.followUpDate && (
                    <p className="text-caption" style={{ color: '#f59e0b', marginTop: 4 }}>
                      Follow-up: {new Date(record.followUpDate).toLocaleDateString('en-IN')}
                    </p>
                  )}
                </div>
                <div className="record-hover-actions" onClick={e => e.stopPropagation()}>
                  <button className="action-btn" title="View" aria-label="View record" onClick={() => setViewRecord(record)}>
                    <span className="material-symbols-outlined">visibility</span>
                  </button>
                  {record.attachmentUrl && (
                    <a className="action-btn" title="Download" href={record.attachmentUrl} target="_blank" rel="noreferrer">
                      <span className="material-symbols-outlined">download</span>
                    </a>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {viewRecord && <RecordDetailModal record={viewRecord} onClose={() => setViewRecord(null)} />}
    </div>
  )

  // Providers see this inside their sidebar layout; patients see it with TopNav
  if (isProvider) {
    return (
      <div className="main-with-sidebar bg-background">
        <SideNav variant="provider" />
        <div style={{ flex: 1, overflowY: 'auto', padding: '2rem' }}>{content}</div>
      </div>
    )
  }

  return (
    <div className="page-container">
      <TopNav />
      {content}
    </div>
  )
}
