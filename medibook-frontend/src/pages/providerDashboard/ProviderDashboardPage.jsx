import { useState, useEffect, useCallback } from 'react'
import SideNav from '../../components/SideNav'
import {
  appointmentApi, providerApi, scheduleApi, recordApi, paymentApi, authApi,
  tokenStorage, asArray, normalizeProvider, normalizeSlot, normalizeAppointment
} from '../../components/api'
import './ProviderDashboardPage.css'

function formatTime(t) {
  if (!t) return ''
  let hour, min
  if (Array.isArray(t)) {
    [hour, min] = t
  } else {
    const parts = String(t).split(':')
    hour = parseInt(parts[0], 10)
    min = parts[1] ?? '00'
  }
  hour = parseInt(hour, 10)
  min = String(min).padStart(2, '0')
  return `${hour % 12 || 12}:${min} ${hour < 12 ? 'AM' : 'PM'}`
}

function formatDate(val) {
  if (!val) return '—'
  const d = typeof val === 'string' ? val.split('T')[0] : val
  try {
    return new Date(d + 'T00:00:00').toLocaleDateString('en-IN', {
      day: 'numeric', month: 'short', year: 'numeric'
    })
  } catch { return String(d) }
}

// ── Add Slot Modal ──────────────────────────────────────────────────────────
function AddSlotModal({ providerId, onClose, onAdded }) {
  const [tab, setTab] = useState('single')
  const [form, setForm] = useState({ date: '', startTime: '', endTime: '', recurrence: 'NONE' })
  const [recurring, setRecurring] = useState({
    startDate: '', endDate: '', startTime: '09:00', endTime: '17:00',
    durationMinutes: 30, recurrence: 'WEEKDAYS'
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const set = f => e => setForm(p => ({ ...p, [f]: e.target.value }))
  const setR = f => e => setRecurring(p => ({ ...p, [f]: e.target.value }))

  const handleSingle = async () => {
    if (!form.date || !form.startTime || !form.endTime) { setError('All fields required.'); return }
    setLoading(true); setError('')
    try {
      await scheduleApi.add({ providerId, date: form.date, startTime: form.startTime, endTime: form.endTime, recurrence: form.recurrence })
      setSuccess('Slot added successfully!')
      onAdded()
      setTimeout(onClose, 1200)
    } catch (err) { setError(err.message || 'Failed to add slot.') }
    finally { setLoading(false) }
  }

  const handleRecurring = async () => {
    if (!recurring.startDate || !recurring.endDate) { setError('Date range required.'); return }
    setLoading(true); setError('')
    try {
      const result = await scheduleApi.addRecurring({
        providerId, startDate: recurring.startDate, endDate: recurring.endDate,
        startTime: recurring.startTime, endTime: recurring.endTime,
        durationMinutes: parseInt(recurring.durationMinutes, 10), recurrence: recurring.recurrence,
      })
      setSuccess(`${result?.slotsCreated ?? 'Multiple'} slots generated!`)
      onAdded()
      setTimeout(onClose, 1500)
    } catch (err) { setError(err.message || 'Failed to generate slots.') }
    finally { setLoading(false) }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" style={{ maxWidth: 540 }} onClick={e => e.stopPropagation()}>
        <h2 className="text-h3" style={{ marginBottom: 16 }}>Add Availability Slots</h2>
        <div style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
          {['single', 'recurring'].map(t => (
            <button key={t} onClick={() => setTab(t)}
              className={tab === t ? 'btn-primary' : 'btn-ghost'}
              style={{ flex: 1, justifyContent: 'center', padding: '8px 12px', fontSize: 13 }}>
              {t === 'single' ? 'Single Slot' : 'Recurring Slots'}
            </button>
          ))}
        </div>
        {error && <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, padding: '10px 14px', marginBottom: 16, color: '#dc2626', fontSize: 13 }}>{error}</div>}
        {success && <div style={{ background: '#f0fdf4', border: '1px solid #86efac', borderRadius: 8, padding: '10px 14px', marginBottom: 16, color: '#16a34a', fontSize: 13 }}>{success}</div>}
        {tab === 'single' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <label htmlFor="slot-date" className="text-label-md text-on-surface-variant" style={{ display: 'block', marginBottom: 6 }}>Date *</label>
              <input id="slot-date" type="date" className="input-field" style={{ width: '100%' }}
                value={form.date} onChange={set('date')}
                min={new Date(Date.now() + 86400000).toISOString().split('T')[0]} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <label htmlFor="slot-start" className="text-label-md text-on-surface-variant" style={{ display: 'block', marginBottom: 6 }}>Start Time *</label>
                <input id="slot-start" type="time" className="input-field" style={{ width: '100%' }} value={form.startTime} onChange={set('startTime')} />
              </div>
              <div>
                <label htmlFor="slot-end" className="text-label-md text-on-surface-variant" style={{ display: 'block', marginBottom: 6 }}>End Time *</label>
                <input id="slot-end" type="time" className="input-field" style={{ width: '100%' }} value={form.endTime} onChange={set('endTime')} />
              </div>
            </div>
            <div>
              <label htmlFor="slot-recurrence" className="text-label-md text-on-surface-variant" style={{ display: 'block', marginBottom: 6 }}>Recurrence Label</label>
              <select id="slot-recurrence" className="input-field" style={{ width: '100%' }} value={form.recurrence} onChange={set('recurrence')}>
                {['NONE', 'DAILY', 'WEEKDAYS', 'WEEKLY', 'MON_WED_FRI', 'TUE_THU', 'WEEKENDS'].map(r => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>
            <div style={{ display: 'flex', gap: 12, marginTop: 4 }}>
              <button className="btn-ghost" style={{ flex: 1, justifyContent: 'center' }} onClick={onClose}>Cancel</button>
              <button className="btn-primary" style={{ flex: 1, justifyContent: 'center' }} onClick={handleSingle} disabled={loading}>
                {loading ? 'Adding…' : 'Add Slot'}
              </button>
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <label htmlFor="rec-start-date" className="text-label-md text-on-surface-variant" style={{ display: 'block', marginBottom: 6 }}>From Date *</label>
                <input id="rec-start-date" type="date" className="input-field" style={{ width: '100%' }}
                  value={recurring.startDate} onChange={setR('startDate')}
                  min={new Date(Date.now() + 86400000).toISOString().split('T')[0]} />
              </div>
              <div>
                <label htmlFor="rec-end-date" className="text-label-md text-on-surface-variant" style={{ display: 'block', marginBottom: 6 }}>To Date *</label>
                <input id="rec-end-date" type="date" className="input-field" style={{ width: '100%' }} value={recurring.endDate} onChange={setR('endDate')} />
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <label htmlFor="rec-start-time" className="text-label-md text-on-surface-variant" style={{ display: 'block', marginBottom: 6 }}>Daily Start</label>
                <input id="rec-start-time" type="time" className="input-field" style={{ width: '100%' }} value={recurring.startTime} onChange={setR('startTime')} />
              </div>
              <div>
                <label htmlFor="rec-end-time" className="text-label-md text-on-surface-variant" style={{ display: 'block', marginBottom: 6 }}>Daily End</label>
                <input id="rec-end-time" type="time" className="input-field" style={{ width: '100%' }} value={recurring.endTime} onChange={setR('endTime')} />
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <label htmlFor="rec-duration" className="text-label-md text-on-surface-variant" style={{ display: 'block', marginBottom: 6 }}>Slot Duration (min)</label>
                <select id="rec-duration" className="input-field" style={{ width: '100%' }} value={recurring.durationMinutes} onChange={setR('durationMinutes')}>
                  {[15, 20, 30, 45, 60].map(d => <option key={d} value={d}>{d} min</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="rec-pattern" className="text-label-md text-on-surface-variant" style={{ display: 'block', marginBottom: 6 }}>Pattern</label>
                <select id="rec-pattern" className="input-field" style={{ width: '100%' }} value={recurring.recurrence} onChange={setR('recurrence')}>
                  {['DAILY', 'WEEKDAYS', 'WEEKLY', 'MON_WED_FRI', 'TUE_THU', 'WEEKENDS'].map(r => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 12, marginTop: 4 }}>
              <button className="btn-ghost" style={{ flex: 1, justifyContent: 'center' }} onClick={onClose}>Cancel</button>
              <button className="btn-primary" style={{ flex: 1, justifyContent: 'center' }} onClick={handleRecurring} disabled={loading}>
                {loading ? 'Generating…' : 'Generate Slots'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// ── Create Record Modal ─────────────────────────────────────────────────────
function CreateRecordModal({ appt, providerId, onClose, onCreated }) {
  const [form, setForm] = useState({ diagnosis: '', prescription: '', notes: '', followUpDate: '' })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const set = f => e => setForm(p => ({ ...p, [f]: e.target.value }))

  const handleSubmit = async () => {
    if (!form.diagnosis.trim()) { setError('Diagnosis is required.'); return }
    setLoading(true); setError('')
    try {
      await recordApi.create({
        appointmentId: appt.appointmentId,
        patientId: appt.patientId,
        providerId,
        diagnosis: form.diagnosis,
        prescription: form.prescription || null,
        notes: form.notes || null,
        followUpDate: form.followUpDate || null,
      })
      onCreated()   // ← refresh records in parent
      onClose()
    } catch (err) { setError(err.message || 'Could not create record.') }
    finally { setLoading(false) }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" style={{ maxWidth: 540 }} onClick={e => e.stopPropagation()}>
        <h2 className="text-h3" style={{ marginBottom: 4 }}>Create Medical Record</h2>
        <p className="text-caption text-on-surface-variant" style={{ marginBottom: 20 }}>
          Appointment #{appt.appointmentId} • Patient #{appt.patientId}
        </p>
        {error && <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, padding: '10px 14px', marginBottom: 16, color: '#dc2626', fontSize: 13 }}>{error}</div>}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label className="text-label-md text-on-surface-variant" style={{ display: 'block', marginBottom: 6 }}>Diagnosis *</label>
            <textarea className="input-field" style={{ width: '100%', minHeight: 80, resize: 'vertical' }}
              placeholder="Patient diagnosis…" value={form.diagnosis} onChange={set('diagnosis')} />
          </div>
          <div>
            <label className="text-label-md text-on-surface-variant" style={{ display: 'block', marginBottom: 6 }}>Prescription</label>
            <textarea className="input-field" style={{ width: '100%', minHeight: 80, resize: 'vertical' }}
              placeholder="Medicines, dosage, duration…" value={form.prescription} onChange={set('prescription')} />
          </div>
          <div>
            <label className="text-label-md text-on-surface-variant" style={{ display: 'block', marginBottom: 6 }}>Clinical Notes</label>
            <textarea className="input-field" style={{ width: '100%', minHeight: 60, resize: 'vertical' }}
              placeholder="Observations, instructions…" value={form.notes} onChange={set('notes')} />
          </div>
          <div>
            <label className="text-label-md text-on-surface-variant" style={{ display: 'block', marginBottom: 6 }}>Follow-up Date</label>
            <input type="date" className="input-field" style={{ width: '100%' }} value={form.followUpDate} onChange={set('followUpDate')} />
          </div>
        </div>
        <div style={{ display: 'flex', gap: 12, marginTop: 20 }}>
          <button className="btn-ghost" style={{ flex: 1, justifyContent: 'center' }} onClick={onClose}>Cancel</button>
          <button className="btn-primary" style={{ flex: 1, justifyContent: 'center' }} onClick={handleSubmit} disabled={loading}>
            {loading ? 'Saving…' : 'Save Record'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── View Record Modal ───────────────────────────────────────────────────────
function ViewRecordModal({ record, patientName, onClose, onEdit }) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" style={{ maxWidth: 560 }} onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 }}>
          <div>
            <h2 className="text-h3">Medical Record #{record.recordId}</h2>
            <p className="text-caption text-on-surface-variant">
              Appointment #{record.appointmentId} • {patientName || `Patient #${record.patientId}`}
            </p>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-on-surface-variant)' }}>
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
              Follow-up: {new Date(record.followUpDate + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}
            </span>
          </div>
        )}

        <p className="text-caption text-on-surface-variant" style={{ marginBottom: 16 }}>
          Created: {record.createdAt ? new Date(record.createdAt).toLocaleString('en-IN') : '—'}
          {record.updatedAt && record.updatedAt !== record.createdAt
            ? ` • Updated: ${new Date(record.updatedAt).toLocaleString('en-IN')}`
            : ''}
        </p>

        <div style={{ display: 'flex', gap: 12 }}>
          {record.attachmentUrl && (
            <a className="btn-secondary" href={record.attachmentUrl} target="_blank" rel="noreferrer"
              style={{ flex: 1, justifyContent: 'center', textDecoration: 'none' }}>
              <span className="material-symbols-outlined" style={{ fontSize: 18 }}>download</span>
              Download
            </a>
          )}
          {onEdit && (
            <button className="btn-primary" style={{ flex: 1, justifyContent: 'center' }} onClick={() => onEdit(record)}>
              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>edit</span>
              Edit Record
            </button>
          )}
          <button className="btn-ghost" style={{ flex: 1, justifyContent: 'center' }} onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  )
}

// ── Edit Record Modal ───────────────────────────────────────────────────────
function EditRecordModal({ record, onClose, onUpdated }) {
  const [form, setForm] = useState({
    diagnosis: record.diagnosis || '',
    prescription: record.prescription || '',
    notes: record.notes || '',
    followUpDate: record.followUpDate || '',
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const set = f => e => setForm(p => ({ ...p, [f]: e.target.value }))

  const handleSubmit = async () => {
    if (!form.diagnosis.trim()) { setError('Diagnosis is required.'); return }
    setLoading(true); setError('')
    try {
      await recordApi.update(record.recordId, {
        diagnosis: form.diagnosis,
        prescription: form.prescription || null,
        notes: form.notes || null,
        followUpDate: form.followUpDate || null,
      })
      onUpdated()
      onClose()
    } catch (err) { setError(err.message || 'Could not update record.') }
    finally { setLoading(false) }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" style={{ maxWidth: 540 }} onClick={e => e.stopPropagation()}>
        <h2 className="text-h3" style={{ marginBottom: 4 }}>Edit Medical Record #{record.recordId}</h2>
        <p className="text-caption text-on-surface-variant" style={{ marginBottom: 20 }}>
          Changes allowed within 48 hours of creation.
        </p>
        {error && <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, padding: '10px 14px', marginBottom: 16, color: '#dc2626', fontSize: 13 }}>{error}</div>}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label className="text-label-md text-on-surface-variant" style={{ display: 'block', marginBottom: 6 }}>Diagnosis *</label>
            <textarea className="input-field" style={{ width: '100%', minHeight: 80, resize: 'vertical' }}
              value={form.diagnosis} onChange={set('diagnosis')} />
          </div>
          <div>
            <label className="text-label-md text-on-surface-variant" style={{ display: 'block', marginBottom: 6 }}>Prescription</label>
            <textarea className="input-field" style={{ width: '100%', minHeight: 80, resize: 'vertical' }}
              value={form.prescription} onChange={set('prescription')} />
          </div>
          <div>
            <label className="text-label-md text-on-surface-variant" style={{ display: 'block', marginBottom: 6 }}>Clinical Notes</label>
            <textarea className="input-field" style={{ width: '100%', minHeight: 60, resize: 'vertical' }}
              value={form.notes} onChange={set('notes')} />
          </div>
          <div>
            <label className="text-label-md text-on-surface-variant" style={{ display: 'block', marginBottom: 6 }}>Follow-up Date</label>
            <input type="date" className="input-field" style={{ width: '100%' }} value={form.followUpDate} onChange={set('followUpDate')} />
          </div>
        </div>
        <div style={{ display: 'flex', gap: 12, marginTop: 20 }}>
          <button className="btn-ghost" style={{ flex: 1, justifyContent: 'center' }} onClick={onClose}>Cancel</button>
          <button className="btn-primary" style={{ flex: 1, justifyContent: 'center' }} onClick={handleSubmit} disabled={loading}>
            {loading ? 'Saving…' : 'Update Record'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Slots Panel ─────────────────────────────────────────────────────────────
function SlotsPanel({ providerId }) {
  const [slots, setSlots] = useState([])
  const [loading, setLoading] = useState(true)
  const [showAddModal, setShowAddModal] = useState(false)
  const [filterDate, setFilterDate] = useState('')
  const [actionId, setActionId] = useState(null)

  const loadSlots = () => {
    if (!providerId) return
    scheduleApi.byProvider(providerId)
      .then(data => setSlots(asArray(data).map(normalizeSlot)))
      .catch(() => setSlots([]))
      .finally(() => setLoading(false))
  }

  useEffect(() => { loadSlots() }, [providerId])

  const handleBlock = async (slot) => {
    setActionId(slot.slotId)
    try {
      await (slot.isBlocked ? scheduleApi.unblock(slot.slotId) : scheduleApi.block(slot.slotId))
      setSlots(prev => prev.map(s => s.slotId === slot.slotId ? { ...s, isBlocked: !s.isBlocked } : s))
    } catch (err) { alert(err.message || 'Action failed.') }
    finally { setActionId(null) }
  }

  const handleDelete = async (slotId) => {
    if (!confirm('Delete this slot?')) return
    setActionId(slotId)
    try {
      await scheduleApi.delete(slotId)
      setSlots(prev => prev.filter(s => s.slotId !== slotId))
    } catch (err) { alert(err.message || 'Delete failed.') }
    finally { setActionId(null) }
  }

  const displayed = filterDate ? slots.filter(s => s.slotDate === filterDate || s.date === filterDate) : slots
  const upcoming = displayed.filter(s => {
    const d = s.slotDate || s.date
    return d >= new Date().toLocaleDateString('en-CA')
  }).slice(0, 20)

  return (
    <div className="card" style={{ padding: '1.5rem', marginTop: '1.5rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: 8 }}>
        <h3 className="text-h3">My Slots</h3>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <input type="date" className="input-field" style={{ padding: '6px 10px', fontSize: 13, width: 'auto' }}
            value={filterDate} onChange={e => setFilterDate(e.target.value)} />
          {filterDate && <button className="btn-ghost" style={{ padding: '6px 10px', fontSize: 12 }} onClick={() => setFilterDate('')}>Clear</button>}
          <button className="btn-primary" style={{ padding: '8px 16px', fontSize: 13 }} onClick={() => setShowAddModal(true)}>
            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>add</span>
            Add Slot
          </button>
        </div>
      </div>
      {loading ? (
        <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--color-on-surface-variant)' }}>Loading slots…</div>
      ) : upcoming.length === 0 ? (
        <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--color-on-surface-variant)' }}>
          No upcoming slots. Click "Add Slot" to create availability.
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 8 }}>
          {upcoming.map(slot => (
            <div key={slot.slotId} style={{
              display: 'flex', alignItems: 'center', gap: 12,
              padding: '10px 14px', background: 'var(--color-surface-variant)',
              borderRadius: 8, flexWrap: 'wrap'
            }}>
              <div style={{ flex: 1, minWidth: 120 }}>
                <p className="text-label-md" style={{ fontSize: 13 }}>{slot.slotDate || slot.date}</p>
                <p className="text-caption text-on-surface-variant">{formatTime(slot.startTime)} – {formatTime(slot.endTime)}</p>
              </div>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                {slot.isBooked && <span className="badge badge-active" style={{ fontSize: 11 }}>Booked</span>}
                {slot.isBlocked && <span className="badge badge-inactive" style={{ fontSize: 11 }}>Blocked</span>}
                {!slot.isBooked && !slot.isBlocked && <span className="badge badge-completed" style={{ fontSize: 11 }}>Available</span>}
              </div>
              {!slot.isBooked && (
                <div style={{ display: 'flex', gap: 6 }}>
                  <button className="btn-ghost" style={{ padding: '4px 10px', fontSize: 12 }}
                    onClick={() => handleBlock(slot)} disabled={actionId === slot.slotId}>
                    {actionId === slot.slotId ? '…' : slot.isBlocked ? 'Unblock' : 'Block'}
                  </button>
                  <button style={{ padding: '4px 10px', fontSize: 12, background: 'none', border: '1px solid #fecaca', color: '#dc2626', borderRadius: 6, cursor: 'pointer' }}
                    onClick={() => handleDelete(slot.slotId)} disabled={actionId === slot.slotId}>
                    Delete
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {showAddModal && (
        <AddSlotModal providerId={providerId} onClose={() => setShowAddModal(false)} onAdded={loadSlots} />
      )}
    </div>
  )
}

// ── Past Appointments & Records Panel ────────────────────────────────────────
function PastAppointmentsPanel({ completedAppts, records, patientNames, recordsLoading, onViewRecord, onEditRecord, onAddRecord }) {
  const [search, setSearch] = useState('')
  const [expandedId, setExpandedId] = useState(null)

  // Map records by appointmentId for quick lookup
  const recordByAppt = {}
  records.forEach(r => { recordByAppt[r.appointmentId] = r })

  const filtered = completedAppts.filter(a => {
    if (!search) return true
    const name = patientNames[a.patientId] || ''
    const q = search.toLowerCase()
    return (
      name.toLowerCase().includes(q) ||
      String(a.appointmentId).includes(q) ||
      String(a.patientId).includes(q) ||
      (a.appointmentDate || '').includes(q)
    )
  })

  return (
    <div className="card" style={{ padding: '1.5rem', marginTop: '1.5rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: 8 }}>
        <div>
          <h3 className="text-h3">Past Appointments & Records</h3>
          <p className="text-caption text-on-surface-variant" style={{ marginTop: 2 }}>
            {completedAppts.length} completed appointment{completedAppts.length !== 1 ? 's' : ''}
            {' • '}{records.length} medical record{records.length !== 1 ? 's' : ''}
          </p>
        </div>
        <input
          type="text"
          className="input-field"
          placeholder="Search patient or date…"
          style={{ padding: '6px 12px', fontSize: 13, width: 220 }}
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
      </div>

      {recordsLoading ? (
        <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--color-on-surface-variant)' }}>
          Loading records…
        </div>
      ) : filtered.length === 0 ? (
        <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--color-on-surface-variant)' }}>
          <span className="material-symbols-outlined" style={{ fontSize: 36, display: 'block', marginBottom: 8, opacity: 0.4 }}>history</span>
          {search ? 'No results found.' : 'No completed appointments yet.'}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {filtered.map(appt => {
            const rec = recordByAppt[appt.appointmentId]
            const isExpanded = expandedId === appt.appointmentId
            const patientName = patientNames[appt.patientId]
            const canEdit = rec && (() => {
              if (!rec.createdAt) return true
              const created = new Date(rec.createdAt)
              return (Date.now() - created.getTime()) < 48 * 60 * 60 * 1000
            })()

            return (
              <div key={appt.appointmentId} style={{
                border: '1px solid var(--color-outline-variant)',
                borderRadius: 10,
                overflow: 'hidden',
                transition: 'box-shadow 0.15s',
              }}>
                {/* Row header — always visible */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr auto',
                    alignItems: 'center',
                    gap: 12,
                    padding: '12px 16px',
                    cursor: 'pointer',
                    background: isExpanded ? 'var(--color-surface-variant)' : 'transparent',
                  }}
                  onClick={() => setExpandedId(isExpanded ? null : appt.appointmentId)}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
                    {/* Date + Time */}
                    <div style={{ minWidth: 110 }}>
                      <p className="text-label-md" style={{ fontSize: 13 }}>
                        {formatDate(appt.appointmentDate)}
                      </p>
                      <p className="text-caption text-on-surface-variant">
                        {formatTime(appt.startTime)}
                        {appt.endTime ? ` – ${formatTime(appt.endTime)}` : ''}
                      </p>
                    </div>

                    {/* Patient */}
                    <div style={{ minWidth: 140 }}>
                      <p className="text-label-md" style={{ fontSize: 13 }}>
                        {patientName || `Patient #${appt.patientId}`}
                      </p>
                      <p className="text-caption text-on-surface-variant">
                        {appt.serviceType ?? 'Consultation'} • {appt.modeOfConsultation ?? '—'}
                      </p>
                    </div>

                    {/* Record status badge */}
                    {rec ? (
                      <span style={{
                        padding: '3px 10px', borderRadius: 20, fontSize: 11, fontWeight: 600,
                        background: '#f0fdf4', color: '#16a34a', border: '1px solid #86efac'
                      }}>
                        ✓ Record Created
                      </span>
                    ) : (
                      <span style={{
                        padding: '3px 10px', borderRadius: 20, fontSize: 11, fontWeight: 600,
                        background: '#fef9c3', color: '#92400e', border: '1px solid #fde68a'
                      }}>
                        No Record Yet
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    {!rec && (
                      <button
                        className="btn-secondary"
                        style={{ padding: '4px 12px', fontSize: 12, whiteSpace: 'nowrap' }}
                        onClick={e => { e.stopPropagation(); onAddRecord(appt) }}
                        title="Create medical record"
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: 14 }}>note_add</span>
                        Add Record
                      </button>
                    )}
                    <span className="material-symbols-outlined" style={{
                      fontSize: 20, color: 'var(--color-on-surface-variant)',
                      transform: isExpanded ? 'rotate(180deg)' : 'none',
                      transition: 'transform 0.2s'
                    }}>expand_more</span>
                  </div>
                </div>

                {/* Expanded record detail */}
                {isExpanded && (
                  <div style={{ padding: '16px', borderTop: '1px solid var(--color-outline-variant)', background: 'var(--color-surface-container-lowest)' }}>
                    {rec ? (
                      <div>
                        {/* Diagnosis */}
                        <div style={{ marginBottom: 12 }}>
                          <p className="text-caption text-on-surface-variant" style={{ marginBottom: 4, textTransform: 'uppercase', letterSpacing: '0.05em', fontSize: 11 }}>Diagnosis</p>
                          <p className="text-body-md" style={{ background: 'var(--color-surface-variant)', padding: '10px 12px', borderRadius: 8 }}>
                            {rec.diagnosis}
                          </p>
                        </div>

                        {/* Prescription */}
                        {rec.prescription && (
                          <div style={{ marginBottom: 12 }}>
                            <p className="text-caption text-on-surface-variant" style={{ marginBottom: 4, textTransform: 'uppercase', letterSpacing: '0.05em', fontSize: 11 }}>Prescription</p>
                            <p className="text-body-md" style={{ background: '#f0fdf4', border: '1px solid #86efac', padding: '10px 12px', borderRadius: 8, whiteSpace: 'pre-wrap' }}>
                              {rec.prescription}
                            </p>
                          </div>
                        )}

                        {/* Clinical Notes */}
                        {rec.notes && (
                          <div style={{ marginBottom: 12 }}>
                            <p className="text-caption text-on-surface-variant" style={{ marginBottom: 4, textTransform: 'uppercase', letterSpacing: '0.05em', fontSize: 11 }}>Clinical Notes</p>
                            <p className="text-body-md text-on-surface-variant" style={{ padding: '10px 12px', borderRadius: 8, background: 'var(--color-surface-variant)' }}>
                              {rec.notes}
                            </p>
                          </div>
                        )}

                        {/* Follow-up */}
                        {rec.followUpDate && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 8, marginBottom: 12 }}>
                            <span className="material-symbols-outlined" style={{ color: '#f59e0b', fontSize: 16 }}>event</span>
                            <span className="text-caption" style={{ color: '#92400e' }}>
                              Follow-up: {new Date(rec.followUpDate + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}
                            </span>
                          </div>
                        )}

                        <p className="text-caption text-on-surface-variant" style={{ marginBottom: 12 }}>
                          Record #{rec.recordId} • Created {rec.createdAt ? new Date(rec.createdAt).toLocaleString('en-IN') : '—'}
                        </p>

                        {/* Action buttons */}
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          <button className="btn-ghost" style={{ padding: '6px 14px', fontSize: 13 }}
                            onClick={() => onViewRecord(rec, patientName)}>
                            <span className="material-symbols-outlined" style={{ fontSize: 15 }}>visibility</span>
                            View Full
                          </button>
                          {canEdit && (
                            <button className="btn-secondary" style={{ padding: '6px 14px', fontSize: 13 }}
                              onClick={() => onEditRecord(rec)}>
                              <span className="material-symbols-outlined" style={{ fontSize: 15 }}>edit</span>
                              Edit
                            </button>
                          )}
                          {rec.attachmentUrl && (
                            <a className="btn-ghost" href={rec.attachmentUrl} target="_blank" rel="noreferrer"
                              style={{ padding: '6px 14px', fontSize: 13, textDecoration: 'none' }}>
                              <span className="material-symbols-outlined" style={{ fontSize: 15 }}>download</span>
                              Download
                            </a>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div style={{ textAlign: 'center', padding: '1rem', color: 'var(--color-on-surface-variant)' }}>
                        <p className="text-body-md">No medical record created for this appointment yet.</p>
                        <button className="btn-primary" style={{ marginTop: 12, padding: '6px 18px', fontSize: 13 }}
                          onClick={() => onAddRecord(appt)}>
                          <span className="material-symbols-outlined" style={{ fontSize: 15 }}>note_add</span>
                          Create Record Now
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ── Provider Registration Form ───────────────────────────────────────────────
function ProviderRegisterForm({ userId, onRegistered }) {
  const [form, setForm] = useState({
    specialization: '', qualification: '', experienceYears: '', bio: '',
    clinicName: '', clinicAddress: '', city: '', consultationFee: '',
    languagesSpoken: '', registrationNumber: ''
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const set = f => e => setForm(p => ({ ...p, [f]: e.target.value }))

  const handleSubmit = async () => {
    if (!form.specialization || !form.qualification) { setError('Specialization and qualification are required.'); return }
    setLoading(true); setError('')
    try {
      await providerApi.register({
        userId,
        specialization: form.specialization,
        qualification: form.qualification,
        experienceYears: parseInt(form.experienceYears, 10) || 0,
        bio: form.bio,
        clinicName: form.clinicName,
        clinicAddress: form.clinicAddress,
        city: form.city,
        consultationFee: parseFloat(form.consultationFee) || 0,
        languagesSpoken: form.languagesSpoken,
        registrationNumber: form.registrationNumber,
      })
      onRegistered()
    } catch (err) { setError(err.message || 'Could not complete registration.') }
    finally { setLoading(false) }
  }

  return (
    <div className="card" style={{ padding: '2rem', maxWidth: 640, margin: '2rem auto' }}>
      <h2 className="text-h2" style={{ marginBottom: 8 }}>Complete Your Provider Profile</h2>
      <p className="text-body-md text-on-surface-variant" style={{ marginBottom: 24 }}>
        Fill in your professional details so patients can find you.
      </p>
      {error && <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, padding: '10px 14px', marginBottom: 16, color: '#dc2626', fontSize: 13 }}>{error}</div>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <div>
            <label className="text-label-md text-on-surface-variant" style={{ display: 'block', marginBottom: 6 }}>Specialization *</label>
            <input className="input-field" style={{ width: '100%' }} placeholder="e.g. Cardiology" value={form.specialization} onChange={set('specialization')} />
          </div>
          <div>
            <label className="text-label-md text-on-surface-variant" style={{ display: 'block', marginBottom: 6 }}>Qualification *</label>
            <input className="input-field" style={{ width: '100%' }} placeholder="e.g. MBBS, MD" value={form.qualification} onChange={set('qualification')} />
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <div>
            <label className="text-label-md text-on-surface-variant" style={{ display: 'block', marginBottom: 6 }}>Experience (years)</label>
            <input type="number" className="input-field" style={{ width: '100%' }} placeholder="10" value={form.experienceYears} onChange={set('experienceYears')} min="0" max="60" />
          </div>
          <div>
            <label className="text-label-md text-on-surface-variant" style={{ display: 'block', marginBottom: 6 }}>Consultation Fee (₹)</label>
            <input type="number" className="input-field" style={{ width: '100%' }} placeholder="500" value={form.consultationFee} onChange={set('consultationFee')} min="0" />
          </div>
        </div>
        <div>
          <label className="text-label-md text-on-surface-variant" style={{ display: 'block', marginBottom: 6 }}>Bio / About</label>
          <textarea className="input-field" style={{ width: '100%', minHeight: 80, resize: 'vertical' }}
            placeholder="Brief professional description…" value={form.bio} onChange={set('bio')} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <div>
            <label className="text-label-md text-on-surface-variant" style={{ display: 'block', marginBottom: 6 }}>Clinic Name</label>
            <input className="input-field" style={{ width: '100%' }} placeholder="City Heart Hospital" value={form.clinicName} onChange={set('clinicName')} />
          </div>
          <div>
            <label className="text-label-md text-on-surface-variant" style={{ display: 'block', marginBottom: 6 }}>City</label>
            <input className="input-field" style={{ width: '100%' }} placeholder="Mumbai" value={form.city} onChange={set('city')} />
          </div>
        </div>
        <div>
          <label className="text-label-md text-on-surface-variant" style={{ display: 'block', marginBottom: 6 }}>Clinic Address</label>
          <input className="input-field" style={{ width: '100%' }} placeholder="123 Main St, Floor 2" value={form.clinicAddress} onChange={set('clinicAddress')} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <div>
            <label className="text-label-md text-on-surface-variant" style={{ display: 'block', marginBottom: 6 }}>Languages Spoken</label>
            <input className="input-field" style={{ width: '100%' }} placeholder="English, Hindi" value={form.languagesSpoken} onChange={set('languagesSpoken')} />
          </div>
          <div>
            <label className="text-label-md text-on-surface-variant" style={{ display: 'block', marginBottom: 6 }}>Registration No.</label>
            <input className="input-field" style={{ width: '100%' }} placeholder="MCI-XXXXXX" value={form.registrationNumber} onChange={set('registrationNumber')} />
          </div>
        </div>
        <button className="btn-primary" style={{ width: '100%', justifyContent: 'center', padding: '0.75rem' }} onClick={handleSubmit} disabled={loading}>
          {loading ? 'Saving Profile…' : 'Complete Registration'}
        </button>
      </div>
    </div>
  )
}

// ── Main Dashboard ───────────────────────────────────────────────────────────
export default function ProviderDashboardPage() {
  const user = tokenStorage.getUser()
  const [providerProfile, setProviderProfile] = useState(null)
  const [profileLoading, setProfileLoading] = useState(true)
  const [noProfile, setNoProfile] = useState(false)
  const [appointments, setAppointments] = useState([])
  const [earnings, setEarnings] = useState(null)
  const [loading, setLoading] = useState(true)
  const [completingId, setCompletingId] = useState(null)
  const [recordAppt, setRecordAppt] = useState(null)       // create modal
  const [viewRec, setViewRec] = useState(null)             // view modal
  const [viewRecPatient, setViewRecPatient] = useState('') // patient name for view modal
  const [editRec, setEditRec] = useState(null)             // edit modal
  const [availToggling, setAvailToggling] = useState(false)

  // ── Records state ──────────────────────────────────────────────────────────
  const [records, setRecords] = useState([])
  const [recordsLoading, setRecordsLoading] = useState(false)
  // Map patientId → fullName, populated lazily
  const [patientNames, setPatientNames] = useState({})

  // ── Fetch provider records ─────────────────────────────────────────────────
  const loadRecords = useCallback(async (providerId) => {
    if (!providerId) return
    setRecordsLoading(true)
    try {
      const data = await recordApi.byProvider(providerId)
      setRecords(asArray(data))
    } catch {
      setRecords([])
    } finally {
      setRecordsLoading(false)
    }
  }, [])

  // ── Fetch patient names for completed appointments ─────────────────────────
  const enrichPatientNames = useCallback(async (appts) => {
    const completedAppts = appts.filter(a => a.status === 'COMPLETED')
    const unknownIds = [...new Set(completedAppts.map(a => a.patientId))]
      .filter(id => id && !patientNames[id])

    if (unknownIds.length === 0) return

    const results = await Promise.allSettled(
      unknownIds.map(id => authApi.getProfile(id))
    )
    const newNames = {}
    unknownIds.forEach((id, i) => {
      const r = results[i]
      if (r.status === 'fulfilled' && r.value?.fullName) {
        newNames[id] = r.value.fullName
      }
    })
    if (Object.keys(newNames).length > 0) {
      setPatientNames(prev => ({ ...prev, ...newNames }))
    }
  }, [patientNames])

  // ── Load dashboard data ────────────────────────────────────────────────────
  const loadProfile = async () => {
    if (!user?.userId) { setProfileLoading(false); return }
    try {
      const prov = normalizeProvider(await providerApi.byUserId(user.userId))
      setProviderProfile(prov)
      setNoProfile(false)
      if (prov?.providerId) {
        const todayISO = new Date().toLocaleDateString('en-CA')
        const [appts, todayApptsDirect, earn] = await Promise.all([
          appointmentApi.byProvider(prov.providerId).catch(() => []),
          appointmentApi.byProviderAndDate(prov.providerId, todayISO).catch(() => []),
          paymentApi.earnings(prov.providerId).catch(() => null),
        ])
        const normalizedAll = asArray(appts).map(normalizeAppointment)
        const normalizedToday = asArray(todayApptsDirect).map(normalizeAppointment)
        const todayIds = new Set(normalizedToday.map(a => a.appointmentId))
        const allMerged = [
          ...normalizedToday,
          ...normalizedAll.filter(a => !todayIds.has(a.appointmentId)),
        ]
        setAppointments(allMerged)
        setEarnings(earn)

        // Load records and patient names in parallel (non-blocking)
        loadRecords(prov.providerId)
        enrichPatientNames(allMerged)
      }
    } catch (err) {
      if (err.message?.includes('404') || err.message?.includes('not found') || err.message?.includes('No provider')) {
        setNoProfile(true)
      }
    } finally {
      setProfileLoading(false)
      setLoading(false)
    }
  }

  useEffect(() => { loadProfile() }, [user?.userId])

  // Re-enrich names when appointments change
  useEffect(() => {
    if (appointments.length > 0) enrichPatientNames(appointments)
  }, [appointments])

  const todayStr = new Date().toLocaleDateString('en-CA')

  const toDateStr = (val) => {
    if (!val) return ''
    if (typeof val === 'string') return val.split('T')[0]
    if (Array.isArray(val)) {
      const [y, m, d] = val
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    }
    return String(val)
  }

  const todayAppts = appointments.filter(a =>
    toDateStr(a.appointmentDate) === todayStr &&
    !['CANCELLED', 'NO_SHOW'].includes(a.status)
  ).sort((a, b) => {
    const toTimeStr = (t) => {
      if (!t) return ''
      if (typeof t === 'string') return t
      if (Array.isArray(t)) return `${String(t[0]).padStart(2, '0')}:${String(t[1]).padStart(2, '0')}`
      return String(t)
    }
    return toTimeStr(a.startTime).localeCompare(toTimeStr(b.startTime))
  })

  // Completed appointments sorted newest-first (for history panel)
  const completedAppts = appointments
    .filter(a => a.status === 'COMPLETED')
    .sort((a, b) => {
      const da = toDateStr(a.appointmentDate) || ''
      const db = toDateStr(b.appointmentDate) || ''
      if (db !== da) return db.localeCompare(da)
      // same date: sort by time descending
      const toT = t => {
        if (!t) return ''
        if (typeof t === 'string') return t
        if (Array.isArray(t)) return `${String(t[0]).padStart(2, '0')}:${String(t[1]).padStart(2, '0')}`
        return ''
      }
      return toT(b.startTime).localeCompare(toT(a.startTime))
    })

  const totalPatients = new Set(appointments.map(a => a.patientId)).size

  const handleComplete = async (appt) => {
    setCompletingId(appt.appointmentId)
    try {
      await appointmentApi.complete(appt.appointmentId)
      setAppointments(prev => prev.map(a =>
        a.appointmentId === appt.appointmentId ? { ...a, status: 'COMPLETED' } : a
      ))
      setRecordAppt({ ...appt, status: 'COMPLETED' })
    } catch (err) {
      alert(err.message || 'Could not complete appointment.')
    } finally { setCompletingId(null) }
  }

  const handleToggleAvailability = async () => {
    if (!providerProfile?.providerId) return
    setAvailToggling(true)
    try {
      const newVal = !providerProfile.isAvailable
      await providerApi.setAvailability(providerProfile.providerId, newVal)
      setProviderProfile(prev => ({ ...prev, isAvailable: newVal, available: newVal }))
    } catch (err) {
      alert(err.message || 'Could not update availability.')
    } finally { setAvailToggling(false) }
  }

  const handleRecordCreated = () => {
    if (providerProfile?.providerId) loadRecords(providerProfile.providerId)
  }

  const handleRecordUpdated = () => {
    if (providerProfile?.providerId) loadRecords(providerProfile.providerId)
  }

  if (profileLoading) return (
    <div className="main-with-sidebar bg-background">
      <SideNav variant="provider" />
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--color-on-surface-variant)' }}>
        Loading your dashboard…
      </div>
    </div>
  )

  if (noProfile) return (
    <div className="main-with-sidebar bg-background">
      <SideNav variant="provider" />
      <div style={{ flex: 1, overflowY: 'auto' }}>
        <ProviderRegisterForm userId={user.userId} onRegistered={loadProfile} />
      </div>
    </div>
  )

  return (
    <div className="main-with-sidebar bg-background">
      <SideNav variant="provider" />

      <div style={{ flex: 1, overflowY: 'auto' }}>
        <header className="dash-header">
          <div>
            <h1 className="text-h2 text-on-surface">Provider Dashboard</h1>
            <p className="text-body-md text-on-surface-variant">
              Welcome, {user?.fullName ?? 'Doctor'}. Here's your clinic overview.
            </p>
          </div>
          <div className="dash-header-actions">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span className="text-caption text-on-surface-variant">
                {providerProfile?.isAvailable ? 'Available' : 'Unavailable'}
              </span>
              <button
                aria-label={providerProfile?.isAvailable ? 'Go unavailable' : 'Go available'}
                onClick={handleToggleAvailability}
                disabled={availToggling}
                style={{
                  position: 'relative', width: 44, height: 24, borderRadius: 12,
                  border: 'none', cursor: availToggling ? 'wait' : 'pointer',
                  background: providerProfile?.isAvailable ? 'var(--color-primary)' : '#cbd5e1',
                  transition: 'background 0.2s'
                }}>
                <span style={{
                  position: 'absolute', top: 3, left: providerProfile?.isAvailable ? 22 : 3,
                  width: 18, height: 18, borderRadius: '50%', background: '#fff',
                  transition: 'left 0.2s', display: 'block'
                }} />
              </button>
            </div>
            <div className="user-profile">
              <img
                src={providerProfile?.profilePicUrl || `https://ui-avatars.com/api/?name=${encodeURIComponent(user?.fullName || 'D')}&size=100&background=e0f2fe&color=0369a1`}
                alt={user?.fullName}
              />
              <div className="user-info">
                <p className="text-label-md">{user?.fullName ?? '—'}</p>
                <p className="text-caption text-on-surface-variant">{providerProfile?.specialization ?? 'Provider'}</p>
              </div>
            </div>
          </div>
        </header>

        <div className="dash-content">
          {/* Stats */}
          <div className="bento-grid dash-analytics">
            <div className="stat-card">
              <div className="stat-icon" style={{ background: 'rgba(0,80,203,0.1)' }}>
                <span className="material-symbols-outlined text-primary">groups</span>
              </div>
              <div>
                <p className="text-caption text-on-surface-variant" style={{ textTransform: 'uppercase', letterSpacing: '0.05em' }}>Total Patients</p>
                <p className="text-h2">{loading ? '…' : totalPatients}</p>
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-icon" style={{ background: 'rgba(126,212,253,0.2)' }}>
                <span className="material-symbols-outlined text-secondary">calendar_today</span>
              </div>
              <div>
                <p className="text-caption text-on-surface-variant" style={{ textTransform: 'uppercase', letterSpacing: '0.05em' }}>Today's Appts</p>
                <p className="text-h2">{loading ? '…' : todayAppts.length}</p>
              </div>
            </div>

            <div className="stat-card" style={{ gridColumn: 'span 2' }}>
              <div style={{ flex: 1 }}>
                <p className="text-h3 text-on-surface">
                  ₹{earnings?.totalCollected?.toFixed(0) ?? '—'} collected
                </p>
                <p className="text-caption text-on-surface-variant">
                  ₹{earnings?.totalRefunded?.toFixed(0) ?? '0'} refunded •{' '}
                  ₹{earnings?.pendingAmount?.toFixed(0) ?? '0'} pending •{' '}
                  Rating: {providerProfile?.avgRating?.toFixed(1) ?? '—'}
                  <span className="material-symbols-outlined filled" style={{ color: '#f59e0b', fontSize: 14, verticalAlign: 'middle', marginLeft: 4 }}>star</span>
                </p>
              </div>
            </div>
          </div>

          <div className="dash-main-grid">
            {/* Today's schedule */}
            <div className="card schedule-panel">
              <div className="panel-header">
                <h3 className="text-h3">Today's Schedule</h3>
                <span className="text-caption text-on-surface-variant">
                  {new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}
                </span>
              </div>
              {loading ? (
                <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--color-on-surface-variant)' }}>Loading…</div>
              ) : todayAppts.length === 0 ? (
                <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--color-on-surface-variant)' }}>No appointments today.</div>
              ) : (
                <div className="schedule-list">
                  {todayAppts.map(appt => (
                    <div key={appt.appointmentId} className="appointment-row">
                      <div className="appt-time text-caption text-on-surface-variant font-bold">{formatTime(appt.startTime)}</div>
                      <div className="appt-details">
                        <p className="text-label-md text-on-surface">
                          {patientNames[appt.patientId] || `Patient #${appt.patientId}`}
                        </p>
                        <p className="text-caption text-outline">{appt.serviceType ?? 'Consultation'} • {appt.modeOfConsultation}</p>
                      </div>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <span className={`badge badge-${appt.status === 'SCHEDULED' ? 'active' : appt.status === 'COMPLETED' ? 'completed' : 'pending'}`}>{appt.status}</span>
                        {['SCHEDULED', 'RESCHEDULED'].includes(appt.status) && (() => {
                          const now = new Date()
                          const st = appt.startTime
                          const h = Array.isArray(st) ? st[0] : parseInt((st || '0').split(':')[0], 10)
                          const m = Array.isArray(st) ? st[1] : parseInt((st || '0:0').split(':')[1] || '0', 10)
                          const apptStart = new Date(now)
                          apptStart.setHours(h, m - 5, 0, 0)
                          const canMarkDone = now >= apptStart
                          return (
                            <button
                              className="btn-primary"
                              style={{ padding: '4px 12px', fontSize: 12, opacity: canMarkDone ? 1 : 0.5 }}
                              onClick={() => canMarkDone ? handleComplete(appt) : alert('Appointment has not started yet.')}
                              disabled={completingId === appt.appointmentId}
                              title={canMarkDone ? 'Mark as completed' : 'Available once appointment starts'}
                            >
                              {completingId === appt.appointmentId ? '…' : 'Mark Done'}
                            </button>
                          )
                        })()}
                        {appt.status === 'COMPLETED' && (
                          <button
                            className="btn-secondary"
                            style={{ padding: '4px 12px', fontSize: 12 }}
                            onClick={() => setRecordAppt(appt)}
                            title="Create or update medical record"
                          >
                            <span className="material-symbols-outlined" style={{ fontSize: 14 }}>note_add</span>
                            Add Record
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Right sidebar */}
            <div className="dash-sidebar">
              <div className="card" style={{ padding: '1.5rem', marginBottom: '1.5rem' }}>
                <h3 className="text-h3" style={{ marginBottom: '1rem' }}>Provider Info</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div>
                    <p className="text-caption text-on-surface-variant">Verification</p>
                    <p className="text-label-md">{providerProfile?.isVerified ? '✓ Verified' : '⏳ Pending verification'}</p>
                  </div>
                  <div>
                    <p className="text-caption text-on-surface-variant">Consultation Fee</p>
                    <p className="text-label-md">₹{providerProfile?.consultationFee ?? '—'}</p>
                  </div>
                  <div>
                    <p className="text-caption text-on-surface-variant">Specialization</p>
                    <p className="text-label-md">{providerProfile?.specialization ?? '—'}</p>
                  </div>
                  <div>
                    <p className="text-caption text-on-surface-variant">Total Appointments</p>
                    <p className="text-label-md">{appointments.length}</p>
                  </div>
                  <div>
                    <p className="text-caption text-on-surface-variant">Records Created</p>
                    <p className="text-label-md">{records.length}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Slots Panel */}
          {providerProfile?.providerId && (
            <SlotsPanel providerId={providerProfile.providerId} />
          )}

          {/* ── Past Appointments & Records Panel ── */}
          {providerProfile?.providerId && (
            <PastAppointmentsPanel
              completedAppts={completedAppts}
              records={records}
              patientNames={patientNames}
              recordsLoading={recordsLoading}
              onViewRecord={(rec, name) => { setViewRec(rec); setViewRecPatient(name || '') }}
              onEditRecord={rec => setEditRec(rec)}
              onAddRecord={appt => setRecordAppt(appt)}
            />
          )}
        </div>
      </div>

      {/* Create Record Modal */}
      {recordAppt && (
        <CreateRecordModal
          appt={recordAppt}
          providerId={providerProfile?.providerId}
          onClose={() => setRecordAppt(null)}
          onCreated={handleRecordCreated}
        />
      )}

      {/* View Record Modal */}
      {viewRec && (
        <ViewRecordModal
          record={viewRec}
          patientName={viewRecPatient}
          onClose={() => setViewRec(null)}
          onEdit={canEdit => { setViewRec(null); setEditRec(canEdit) }}
        />
      )}

      {/* Edit Record Modal */}
      {editRec && (
        <EditRecordModal
          record={editRec}
          onClose={() => setEditRec(null)}
          onUpdated={handleRecordUpdated}
        />
      )}
    </div>
  )
}
