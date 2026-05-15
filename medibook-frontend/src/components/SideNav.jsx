import { Link, useLocation } from 'react-router-dom'
import { authApi, tokenStorage } from './api'
import './SideNav.css'

const providerNavItems = [
  { icon: 'dashboard', label: 'Dashboard', to: '/provider-dashboard' },
  { icon: 'folder_shared', label: 'Medical Records', to: '/medical-records' },
]

const adminNavItems = [
  { icon: 'admin_panel_settings', label: 'Admin Dashboard', to: '/admin-dashboard' },
]

export default function SideNav({ variant = 'provider' }) {
  const location = useLocation()
  const navItems = variant === 'admin' ? adminNavItems : providerNavItems

  const handleLogout = (e) => {
    e.preventDefault()
    authApi.logout()
    tokenStorage.clear()
    window.location.href = '/login'
  }

  return (
    <aside className="sidenav">
      <div className="sidenav-brand">
        <div className="sidenav-brand-icon">
          <span className="material-symbols-outlined filled">medical_services</span>
        </div>
        <div>
          <div className="sidenav-brand-name">MediBook {variant === 'admin' ? 'Admin' : 'Pro'}</div>
          <div className="sidenav-brand-sub">{variant === 'admin' ? 'Admin Panel' : 'Healthcare Portal'}</div>
        </div>
      </div>

      <nav className="sidenav-nav">
        {navItems.map((item) => (
          <Link
            key={item.label}
            to={item.to}
            className={`sidenav-link ${location.pathname === item.to ? 'active' : ''}`}
          >
            <span className="material-symbols-outlined">{item.icon}</span>
            <span>{item.label}</span>
          </Link>
        ))}
      </nav>

      <div className="sidenav-footer">
        <Link to="#" className="sidenav-link">
          <span className="material-symbols-outlined">settings</span>
          <span>Settings</span>
        </Link>
        <button onClick={handleLogout} className="sidenav-link danger" style={{ background: 'none', border: 'none', width: '100%', textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit' }}>
          <span className="material-symbols-outlined">logout</span>
          <span>Logout</span>
        </button>
      </div>
    </aside>
  )
}
