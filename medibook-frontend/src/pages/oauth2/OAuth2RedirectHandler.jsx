import { useEffect } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { tokenStorage } from '../../components/api'

export default function OAuth2RedirectHandler() {
  const navigate = useNavigate()
  const location = useLocation()

  useEffect(() => {
    const params = new URLSearchParams(location.search)
    const accessToken = params.get('accessToken')
    const refreshToken = params.get('refreshToken')
    const userId = params.get('userId')
    const role = params.get('role')
    const email = params.get('email')
    const fullName = params.get('fullName')

    if (accessToken) {
      const user = {
        userId: parseInt(userId, 10),
        role,
        email,
        fullName
      }

      // Save to local storage
      tokenStorage.set(accessToken, refreshToken, user)

      // Redirect based on role
      if (role === 'PROVIDER') navigate('/provider-dashboard', { replace: true })
      else if (role === 'ADMIN') navigate('/admin-dashboard', { replace: true })
      else navigate('/patient-dashboard', { replace: true })
    } else {
      // If token is missing, redirect to login with error
      navigate('/login?error=OAuth2_Failed', { replace: true })
    }
  }, [location, navigate])

  return (
    <div style={{ display: 'flex', height: '100vh', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ textAlign: 'center', color: 'var(--color-on-surface-variant)' }}>
        <span className="material-symbols-outlined" style={{ fontSize: 48, display: 'block', marginBottom: 16, animation: 'spin 1s linear infinite' }}>autorenew</span>
        <h2>Authenticating...</h2>
      </div>
    </div>
  )
}
