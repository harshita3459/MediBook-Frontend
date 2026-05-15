import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { authApi, getFriendlyErrorMessage } from '../../components/api'
import './RegisterPage.css'

export default function RegisterPage() {
  const navigate = useNavigate()
  const [form, setForm] = useState({ fullName: '', email: '', password: '', phone: '', role: 'PATIENT' })
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const set = (field) => (e) => setForm(prev => ({ ...prev, [field]: e.target.value }))

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const data = await authApi.register(form.fullName, form.email, form.password, form.phone || null, form.role)
      const role = data.user?.role

      if (role === 'PROVIDER') {
        navigate('/provider-dashboard')
      } else {
        navigate('/patient-dashboard')
      }
    } catch (err) {
      setError(getFriendlyErrorMessage(err, 'Registration failed. Please try again.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="login-page">
      <div className="login-blob login-blob-1" />
      <div className="login-blob login-blob-2" />

      <main className="login-container fade-in">
        <div className="login-brand">
          <h1 className="login-logo">MediBook</h1>
          <p className="text-body-md text-on-surface-variant" style={{ marginTop: 4 }}>
            Healthcare efficiency, refined.
          </p>
        </div>

        <div className="login-card">
          <div className="login-card-header">
            <h2 className="text-h2 text-on-surface">Create an Account</h2>
            <p className="text-body-md text-on-surface-variant" style={{ marginTop: 4 }}>
              Enter your details to register.
            </p>
          </div>

          {error && (
            <div style={{
              background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8,
              padding: '0.75rem 1rem', marginBottom: '1rem',
              color: '#dc2626', fontSize: 14, display: 'flex', alignItems: 'center', gap: 8
            }}>
              <span className="material-symbols-outlined" style={{ fontSize: 18 }}>error</span>
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="login-form">
            {/* Role selector */}
            <div className="field-group">
              <label className="text-label-md text-on-surface-variant">I am registering as</label>
              <div style={{ display: 'flex', gap: 12, marginTop: 6 }}>
                {['PATIENT', 'PROVIDER'].map(r => (
                  <label key={r} style={{ flex: 1, cursor: 'pointer' }}>
                    <input type="radio" name="role" value={r} checked={form.role === r} onChange={set('role')} className="hidden-radio" />
                    <div style={{
                      border: `2px solid ${form.role === r ? 'var(--color-primary)' : 'var(--color-outline-variant)'}`,
                      borderRadius: 8, padding: '0.6rem 1rem', textAlign: 'center',
                      background: form.role === r ? 'rgba(0,80,203,0.06)' : 'transparent',
                      color: form.role === r ? 'var(--color-primary)' : 'var(--color-on-surface-variant)',
                      fontWeight: 600, fontSize: 14, transition: 'all 0.15s'
                    }}>
                      <span className="material-symbols-outlined" style={{ display: 'block', fontSize: 20, marginBottom: 2 }}>
                        {r === 'PATIENT' ? 'person' : 'medical_services'}
                      </span>
                      {r === 'PATIENT' ? 'Patient' : 'Doctor / Provider'}
                    </div>
                  </label>
                ))}
              </div>
            </div>

            <div className="field-group">
              <label className="text-label-md text-on-surface-variant" htmlFor="name">Full Name</label>
              <div className="input-with-icon">
                <span className="material-symbols-outlined input-icon">person</span>
                <input id="name" type="text" className="input-field" placeholder="John Doe"
                  value={form.fullName} onChange={set('fullName')}
                  style={{ paddingLeft: '2.5rem' }} required />
              </div>
            </div>

            <div className="field-group">
              <label className="text-label-md text-on-surface-variant" htmlFor="email">Email Address</label>
              <div className="input-with-icon">
                <span className="material-symbols-outlined input-icon">mail</span>
                <input id="email" type="email" className="input-field" placeholder="john.doe@example.com"
                  value={form.email} onChange={set('email')}
                  style={{ paddingLeft: '2.5rem' }} required />
              </div>
            </div>

            <div className="field-group">
              <label className="text-label-md text-on-surface-variant" htmlFor="phone">
                Phone Number <span style={{ opacity: 0.6 }}>(optional)</span>
              </label>
              <div className="input-with-icon">
                <span className="material-symbols-outlined input-icon">call</span>
                <input id="phone" type="tel" className="input-field" placeholder="9XXXXXXXXX"
                  value={form.phone} onChange={set('phone')}
                  style={{ paddingLeft: '2.5rem' }} />
              </div>
            </div>

            <div className="field-group">
              <label className="text-label-md text-on-surface-variant" htmlFor="password">Password</label>
              <div className="input-with-icon">
                <span className="material-symbols-outlined input-icon">lock</span>
                <input id="password" type={showPassword ? 'text' : 'password'} className="input-field"
                  placeholder="Min 8 chars, at least 1 letter & 1 number"
                  value={form.password} onChange={set('password')}
                  style={{ paddingLeft: '2.5rem', paddingRight: '2.5rem' }} required minLength={8} />
                <button type="button" className="input-icon-right" onClick={() => setShowPassword(!showPassword)} tabIndex={-1}>
                  <span className="material-symbols-outlined">{showPassword ? 'visibility_off' : 'visibility'}</span>
                </button>
              </div>
            </div>

            <button type="submit" className="btn-primary"
              style={{ width: '100%', justifyContent: 'center', padding: '0.75rem' }}
              disabled={loading}
            >
              {loading ? 'Creating account…' : 'Create Account'}
            </button>

            <div className="separator">
              <div className="sep-line" />
              <span className="text-caption text-outline">OR</span>
              <div className="sep-line" />
            </div>

            <a href={authApi.googleLoginUrl()} className="google-btn"
              style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              <svg width="20" height="20" viewBox="0 0 24 24">
                <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4" />
                <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
              </svg>
              Sign up with Google
            </a>
          </form>

          <div className="login-footer-link">
            <p className="text-body-md text-on-surface-variant">
              Already have an account?{' '}
              <Link to="/login" className="text-primary text-label-md">Sign in</Link>
            </p>
          </div>
        </div>

        <footer className="login-footer">
          <a href="#">Privacy Policy</a>
          <a href="#">Terms of Service</a>
          <a href="#">Help Center</a>
        </footer>
      </main>
    </div>
  )
}
