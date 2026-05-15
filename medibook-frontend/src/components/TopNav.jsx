import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useState, useEffect, useRef } from 'react'
import { tokenStorage, notificationApi, authApi } from './api'
import './TopNav.css'

export default function TopNav() {
    const location = useLocation()
    const navigate = useNavigate()
    const isActive = (path) => location.pathname === path
    const user = tokenStorage.getUser()

    const [unreadCount, setUnreadCount] = useState(0)
    const [notifications, setNotifications] = useState([])
    const [showNotifs, setShowNotifs] = useState(false)
    const [showUserMenu, setShowUserMenu] = useState(false)
    const notifRef = useRef(null)
    const userRef = useRef(null)

    // Load unread count
    useEffect(() => {
        if (!user?.userId) return
        notificationApi.unreadCount(user.userId)
            .then(data => setUnreadCount(data?.unreadCount ?? 0))
            .catch(() => { })
    }, [user?.userId])

    // Close dropdowns on outside click
    useEffect(() => {
        const handler = (e) => {
            if (notifRef.current && !notifRef.current.contains(e.target)) setShowNotifs(false)
            if (userRef.current && !userRef.current.contains(e.target)) setShowUserMenu(false)
        }
        document.addEventListener('mousedown', handler)
        return () => document.removeEventListener('mousedown', handler)
    }, [])

    const openNotifs = async () => {
        if (!showNotifs && user?.userId) {
            const data = await notificationApi.unread(user.userId).catch(() => [])
            setNotifications(Array.isArray(data) ? data : [])
        }
        setShowNotifs(v => !v)
        setShowUserMenu(false)
    }

    const handleMarkRead = async (id) => {
        await notificationApi.markRead(id).catch(() => { })
        setNotifications(prev => prev.filter(n => n.notificationId !== id))
        setUnreadCount(c => Math.max(0, c - 1))
    }

    const handleLogout = (e) => {
        e.preventDefault()
        authApi.logout() // Fire and forget
        tokenStorage.clear()
        window.location.href = '/login'
    }

    const avatarUrl = user?.profilePicUrl ||
        `https://ui-avatars.com/api/?name=${encodeURIComponent(user?.fullName || 'U')}&size=100&background=e0f2fe&color=0369a1`

    return (
        <header className="topnav">
            <div className="topnav-left">
                <Link to={
                    user?.role === 'PROVIDER' ? '/provider-dashboard' :
                    user?.role === 'ADMIN'    ? '/admin-dashboard'    :
                    '/patient-dashboard'
                } className="topnav-logo">MediBook</Link>
                <nav className="topnav-links-desktop">
                    <Link to="/patient-dashboard" className={isActive('/patient-dashboard') ? 'active' : ''}>Find Doctors</Link>
                    <Link to="/appointments" className={isActive('/appointments') ? 'active' : ''}>Appointments</Link>
                    <Link to="/medical-records" className={isActive('/medical-records') ? 'active' : ''}>Medical Records</Link>
                </nav>
            </div>

            <div className="topnav-actions">
                {/* Notification bell */}
                <div style={{ position: 'relative' }} ref={notifRef}>
                    <button className="icon-btn" title="Notifications" onClick={openNotifs}>
                        <span className="material-symbols-outlined">notifications</span>
                        {unreadCount > 0 && (
                            <span style={{
                                position: 'absolute', top: 4, right: 4,
                                background: '#dc2626', color: '#fff',
                                borderRadius: '50%', width: 16, height: 16,
                                fontSize: 10, fontWeight: 700,
                                display: 'flex', alignItems: 'center', justifyContent: 'center'
                            }}>{unreadCount > 9 ? '9+' : unreadCount}</span>
                        )}
                    </button>
                    {showNotifs && (
                        <div style={{
                            position: 'absolute', right: 0, top: '110%', width: 320, maxHeight: 400,
                            overflowY: 'auto', background: 'var(--color-surface)',
                            border: '0.5px solid var(--color-border-tertiary)',
                            borderRadius: 'var(--border-radius-lg)', boxShadow: 'var(--shadow-md)', zIndex: 100
                        }}>
                            <div style={{ padding: '12px 16px', borderBottom: '0.5px solid var(--color-border-tertiary)', display: 'flex', justifyContent: 'space-between' }}>
                                <span style={{ fontWeight: 600, fontSize: 14 }}>Notifications</span>
                                {notifications.length > 0 && (
                                    <button style={{ fontSize: 12, color: 'var(--color-primary)', background: 'none', border: 'none', cursor: 'pointer' }}
                                        onClick={async () => {
                                            await notificationApi.markAllRead(user.userId)
                                            setNotifications([])
                                            setUnreadCount(0)
                                        }}>Mark all read</button>
                                )}
                            </div>
                            {notifications.length === 0 ? (
                                <div style={{
                                    padding: '24px', textAlign: 'center', color: 'var(--color-on-surface-variant)', fontSize: 13
                                }}>
                                    You're all caught up!
                                </div>
                            ) : notifications.map(n => (
                                <div key={n.notificationId} style={{
                                    padding: '12px 16px', borderBottom: '0.5px solid var(--color-border-tertiary)',
                                    display: 'flex', gap: 10, alignItems: 'flex-start',
                                    background: n.isRead ? 'transparent' : 'rgba(0,80,203,0.04)'
                                }}>
                                    <span className="material-symbols-outlined" style={{ fontSize: 18, color: 'var(--color-primary)', flexShrink: 0 }}>notifications</span>
                                    <div style={{ flex: 1 }}>
                                        <p style={{ fontSize: 13, fontWeight: 600, margin: 0 }}>{n.title}</p>
                                        <p style={{ fontSize: 12, color: 'var(--color-on-surface-variant)', margin: '2px 0 0' }}>{n.message}</p>
                                    </div>
                                    <button style={{
                                        background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-outline)'
                                    }}
                                        onClick={() => handleMarkRead(n.notificationId)}>
                                        <span className="material-symbols-outlined" style={{ fontSize: 16 }}>close</span>
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* User avatar + dropdown */}
                <div style={{ position: 'relative' }} ref={userRef}>
                    <img
                        src={avatarUrl} alt={user?.fullName}
                        className="avatar" style={{ cursor: 'pointer' }}
                        onClick={() => { setShowUserMenu(v => !v); setShowNotifs(false) }}
                    />
                    {showUserMenu && (
                        <div style={{
                            position: 'absolute', right: 0, top: '110%', minWidth: 200,
                            background: 'var(--color-surface)',
                            border: '0.5px solid var(--color-border-tertiary)',
                            borderRadius: 'var(--border-radius-lg)', boxShadow: 'var(--shadow-md)', zIndex: 100
                        }}>
                            <div style={{ padding: '12px 16px', borderBottom: '0.5px solid var(--color-border-tertiary)' }}>
                                <p style={{ fontWeight: 600, fontSize: 14 }}>{user?.fullName}</p>
                                <p style={{ fontSize: 12, color: 'var(--color-on-surface-variant)' }}>{user?.email}</p>
                                <span style={{ fontSize: 10, background: '#e0f2fe', color: '#0369a1', padding: '2px 6px', borderRadius: 4, fontWeight: 600 }}>{user?.role}</span>
                            </div>
                            {user?.role === 'PROVIDER' && (
                                <button style={{
                                    width: '100%', padding: '10px 16px', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left', fontSize: 14, display: 'flex', gap: 8
                                }}
                                    onClick={() => {
                                        navigate('/provider-dashboard'); setShowUserMenu(false)
                                    }}>
                                    <span className="material-symbols-outlined" style={{ fontSize: 18 }}>dashboard</span>
                                    Dashboard
                                </button>
                            )}
                            {user?.role === 'ADMIN' && (
                                <button style={{
                                    width: '100%', padding: '10px 16px', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left', fontSize: 14, display: 'flex', gap: 8
                                }}
                                    onClick={() => {
                                        navigate('/admin-dashboard'); setShowUserMenu(false)
                                    }}>
                                    <span className="material-symbols-outlined" style={{ fontSize: 18 }}>admin_panel_settings</span>
                                    Admin Panel
                                </button>
                            )}
                            <button style={{
                                width: '100%', padding: '10px 16px', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left', fontSize: 14, color: '#dc2626', display: 'flex', gap: 8
                            }}
                                onClick={handleLogout}>
                                <span className="material-symbols-outlined" style={{ fontSize: 18 }}>logout</span>
                                Sign out
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </header>
    )
}