import { useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import TopNav from '../../components/TopNav'
import { paymentApi, tokenStorage } from '../../components/api'
import './PaymentPage.css'

// Maps UI method id → backend PaymentMode enum
const MODE_MAP = { card: 'CARD', netbanking: 'NET_BANKING', upi: 'UPI', cash: 'CASH' }

export default function PaymentPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const user = tokenStorage.getUser()

  const { appointmentId, provider, slot, mode } = location.state || {}

  const [method, setMethod] = useState('card')
  const [showConfirm, setShowConfirm] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [paymentResult, setPaymentResult] = useState(null)

  // Guard: if arrived with no state (e.g. page refresh) go back to dashboard
  if (!appointmentId || !provider) {
    return (
      <div className="page-container">
        <TopNav />
        <div className="page-content" style={{ paddingTop: '8rem', textAlign: 'center', color: 'var(--color-on-surface-variant)' }}>
          <span className="material-symbols-outlined" style={{ fontSize: 48, display: 'block', marginBottom: 16, opacity: 0.4 }}>error</span>
          <p>No booking information found.</p>
          <button className="btn-primary" style={{ marginTop: 16 }} onClick={() => navigate('/patient-dashboard')}>
            Back to Dashboard
          </button>
        </div>
      </div>
    )
  }

  const feeInPerson = provider?.consultationFee ?? 0
  const fee = mode === 'TELECONSULTATION' ? Math.round(feeInPerson * 0.75) : feeInPerson
  const tax = Math.round(fee * 0.1)
  const total = fee + tax

  const handlePay = async () => {
    setError('')
    setLoading(true)
    try {
      const payMode = MODE_MAP[method] ?? 'CARD'
      const result = await paymentApi.create({
        appointmentId,
        patientId: user?.userId,
        providerId: provider?.providerId,
        amount: total,
        mode: payMode,
        currency: 'INR',
        notes: `Consultation with ${provider?.fullName ?? 'Doctor'}`,
      })
      setPaymentResult(result)
      setShowConfirm(true)
    } catch (err) {
      setError(err.message || 'Payment failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const formatTime = (t) => {
    if (!t) return ''
    const [h, m] = t.split(':')
    const hour = parseInt(h, 10)
    return `${hour % 12 || 12}:${m} ${hour < 12 ? 'AM' : 'PM'}`
  }

  const formatSlotDate = (slot) => {
    const d = slot?.slotDate || slot?.date
    if (!d) return null
    return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
  }

  return (
    <div className="page-container" style={{ background: '#f8fafc' }}>
      <TopNav />
      <div className="page-content" style={{ paddingTop: '5.5rem', maxWidth: 800 }}>

        <div className="step-indicator">
          <div className="step">
            <div className="step-circle done"><span className="material-symbols-outlined" style={{ fontSize: 16 }}>check</span></div>
            <span className="text-label-md" style={{ color: 'var(--color-primary)' }}>Details</span>
          </div>
          <div className="step-line" style={{ background: 'var(--color-primary)' }} />
          <div className="step">
            <div className="step-circle active">2</div>
            <span className="text-label-md" style={{ color: 'var(--color-primary)' }}>Payment</span>
          </div>
          <div className="step-line" />
          <div className="step">
            <div className="step-circle inactive">3</div>
            <span className="text-label-md text-on-surface-variant">Done</span>
          </div>
        </div>

        <div className="payment-layout">
          <div className="payment-main">
            <div className="card" style={{ padding: '1.5rem' }}>
              <h2 className="text-h3" style={{ marginBottom: 24 }}>Payment Method</h2>

              {error && (
                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, padding: '0.75rem 1rem', marginBottom: '1rem', color: '#dc2626', fontSize: 14 }}>
                  {error}
                </div>
              )}

              <div className="method-options">
                {[
                  { id: 'card', icon: 'credit_card', label: 'Credit / Debit Card' },
                  { id: 'netbanking', icon: 'account_balance', label: 'Net Banking' },
                  { id: 'upi', icon: 'qr_code_2', label: 'UPI' },
                  { id: 'cash', icon: 'payments', label: 'Cash (Pay at Clinic)' },
                ].map(m => (
                  <label key={m.id} className="method-label">
                    <input type="radio" name="pay-method" value={m.id} checked={method === m.id} onChange={() => setMethod(m.id)} className="hidden-radio" />
                    <div className="method-box">
                      <div className="method-info">
                        <span className="material-symbols-outlined" style={{ color: method === m.id ? 'var(--color-primary)' : 'var(--color-on-surface-variant)' }}>{m.icon}</span>
                        <span className="text-label-md">{m.label}</span>
                      </div>
                      <div className="custom-radio" />
                    </div>
                  </label>
                ))}
              </div>

              {method === 'card' && (
                <div className="card-form scale-in">
                  <div className="field-group" style={{ marginBottom: 16 }}>
                    <label className="text-label-md text-on-surface-variant">Cardholder Name</label>
                    <input type="text" className="input-field" placeholder={user?.fullName || 'John Doe'} />
                  </div>
                  <div className="field-group" style={{ marginBottom: 16 }}>
                    <label className="text-label-md text-on-surface-variant">Card Number</label>
                    <div className="input-with-icon">
                      <span className="material-symbols-outlined input-icon">credit_card</span>
                      <input type="text" className="input-field" placeholder="0000 0000 0000 0000" maxLength={19} style={{ paddingLeft: '2.5rem' }} />
                    </div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                    <div className="field-group">
                      <label className="text-label-md text-on-surface-variant">Expiry</label>
                      <input type="text" className="input-field" placeholder="MM/YY" maxLength={5} />
                    </div>
                    <div className="field-group">
                      <label className="text-label-md text-on-surface-variant">CVV</label>
                      <input type="password" className="input-field" placeholder="•••" maxLength={4} />
                    </div>
                  </div>
                </div>
              )}

              {method === 'upi' && (
                <div className="card-form scale-in">
                  <div className="field-group">
                    <label className="text-label-md text-on-surface-variant">UPI ID</label>
                    <div className="input-with-icon">
                      <span className="material-symbols-outlined input-icon">alternate_email</span>
                      <input type="text" className="input-field" placeholder="name@upi" style={{ paddingLeft: '2.5rem' }} />
                    </div>
                  </div>
                </div>
              )}

              {method === 'netbanking' && (
                <div className="card-form scale-in">
                  <div className="field-group">
                    <label className="text-label-md text-on-surface-variant">Select Bank</label>
                    <select className="input-field">
                      <option>State Bank of India</option>
                      <option>HDFC Bank</option>
                      <option>ICICI Bank</option>
                      <option>Axis Bank</option>
                      <option>Kotak Mahindra Bank</option>
                      <option>Other Bank</option>
                    </select>
                  </div>
                </div>
              )}

              {method === 'cash' && (
                <div className="method-note scale-in">
                  <span className="material-symbols-outlined text-primary">info</span>
                  <p className="text-body-md text-on-surface-variant">Pay in cash at the clinic reception before your appointment starts.</p>
                </div>
              )}
            </div>
          </div>

          {/* Order Summary */}
          <div className="payment-sidebar">
            <div className="card" style={{ padding: '1.5rem', position: 'sticky', top: '6rem' }}>
              <h2 className="text-h3" style={{ marginBottom: 24 }}>Order Summary</h2>

              <div className="summary-doctor">
                <img
                  src={provider?.profilePicUrl || `https://ui-avatars.com/api/?name=${encodeURIComponent(provider?.fullName || 'Doctor')}&size=100&background=e0f2fe&color=0369a1`}
                  alt="Doctor"
                />
                <div>
                  <p className="text-label-md">{provider?.fullName ?? '—'}</p>
                  <p className="text-caption text-on-surface-variant">{provider?.specialization ?? 'Consultation'}</p>
                </div>
              </div>

              <div className="summary-details">
                {formatSlotDate(slot) && (
                  <div className="summary-row">
                    <span className="text-body-md text-on-surface-variant">Date</span>
                    <span className="text-label-md">{formatSlotDate(slot)}</span>
                  </div>
                )}
                {slot?.startTime && (
                  <div className="summary-row">
                    <span className="text-body-md text-on-surface-variant">Time</span>
                    <span className="text-label-md">{formatTime(slot.startTime)}</span>
                  </div>
                )}
                <div className="summary-row">
                  <span className="text-body-md text-on-surface-variant">Mode</span>
                  <span className="text-label-md">{mode === 'TELECONSULTATION' ? 'Online' : 'In-Clinic'}</span>
                </div>
                <div className="summary-row">
                  <span className="text-body-md text-on-surface-variant">Appt. ID</span>
                  <span className="text-label-md">#{appointmentId}</span>
                </div>
              </div>

              <div className="summary-costs">
                <div className="summary-row">
                  <span className="text-body-md text-on-surface-variant">Consultation Fee</span>
                  <span className="text-label-md">₹{fee}</span>
                </div>
                <div className="summary-row">
                  <span className="text-body-md text-on-surface-variant">Service Tax (10%)</span>
                  <span className="text-label-md">₹{tax}</span>
                </div>
                <div className="summary-row total">
                  <span className="text-label-md text-on-surface">Total Amount</span>
                  <span className="text-h3 text-primary">₹{total}</span>
                </div>
              </div>

              <button
                className="btn-primary"
                style={{ width: '100%', justifyContent: 'center', padding: '1rem', fontSize: 16 }}
                onClick={handlePay}
                disabled={loading}
              >
                {loading ? 'Processing…' : `Pay ₹${total}`}
              </button>
              <p className="text-caption text-on-surface-variant text-center" style={{ marginTop: 12 }}>
                Secured by 256-bit SSL encryption
              </p>
            </div>
          </div>
        </div>
      </div>

      {showConfirm && (
        <div className="modal-overlay">
          <div className="modal-content text-center" style={{ padding: '3rem 2rem', maxWidth: 420 }}>
            <div className="success-icon-wrap">
              <span className="material-symbols-outlined">check_circle</span>
            </div>
            <h2 className="text-h2" style={{ marginBottom: 8 }}>Payment Successful!</h2>
            <p className="text-body-md text-on-surface-variant" style={{ marginBottom: 8 }}>
              Your appointment with {provider?.fullName ?? 'the doctor'} is confirmed.
            </p>
            {paymentResult?.paymentId && (
              <p className="text-caption text-on-surface-variant" style={{ marginBottom: 24 }}>
                Payment ID: #{paymentResult.paymentId}
              </p>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <button className="btn-primary" style={{ width: '100%', justifyContent: 'center' }} onClick={() => navigate('/appointments')}>
                View My Appointments
              </button>
              <button className="btn-ghost" style={{ width: '100%', justifyContent: 'center' }} onClick={() => navigate('/patient-dashboard')}>
                Back to Dashboard
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
