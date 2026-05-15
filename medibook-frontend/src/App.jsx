import { Routes, Route, Navigate } from 'react-router-dom'
import { tokenStorage } from './components/api'
import LoginPage from './pages/login/LoginPage'
import RegisterPage from './pages/register/RegisterPage'
import PatientDashboardPage from './pages/patientDashboard/PatientDashboardPage'
import DoctorProfilePage from './pages/doctorProfile/DoctorProfilePage'
import PaymentPage from './pages/payment/PaymentPage'
import AppointmentsPage from './pages/appointments/AppointmentsPage'
import MedicalRecordsPage from './pages/medicalRecord/MedicalRecordsPage'
import ProviderDashboardPage from './pages/providerDashboard/ProviderDashboardPage'
import AdminDashboardPage from './pages/adminDashboard/AdminDashboardPage'
import OAuth2RedirectHandler from './pages/oauth2/OAuth2RedirectHandler'

/** Redirect already-logged-in users away from public pages */
function Public({ children }) {
  const user = tokenStorage.getUser()
  const token = tokenStorage.getAccess()
  if (token && user) {
    if (user.role === 'PROVIDER') return <Navigate to="/provider-dashboard" replace />
    if (user.role === 'ADMIN') return <Navigate to="/admin-dashboard" replace />
    return <Navigate to="/patient-dashboard" replace />
  }
  return children
}

/** Require login; optionally require a specific role */
function Protected({ children, roles }) {
  const user = tokenStorage.getUser()
  const token = tokenStorage.getAccess()

  if (!token || !user) return <Navigate to="/login" replace />

  // Wrong role → redirect to the user's own dashboard
  if (roles && !roles.includes(user.role)) {
    if (user.role === 'PROVIDER') return <Navigate to="/provider-dashboard" replace />
    if (user.role === 'ADMIN') return <Navigate to="/admin-dashboard" replace />
    return <Navigate to="/patient-dashboard" replace />
  }

  return children
}

export default function App() {
  return (
    <Routes>
      {/* Public routes */}
      <Route path="/" element={<Public><Navigate to="/login" replace /></Public>} />
      <Route path="/login" element={<Public><LoginPage /></Public>} />
      <Route path="/register" element={<Public><RegisterPage /></Public>} />

      {/* OAuth2 callback — no auth check, handles its own redirect */}
      <Route path="/oauth2/redirect" element={<OAuth2RedirectHandler />} />

      {/* Patient routes */}
      <Route path="/patient-dashboard" element={<Protected roles={['PATIENT']}><PatientDashboardPage /></Protected>} />
      <Route path="/doctor/:id" element={<Protected roles={['PATIENT']}><DoctorProfilePage /></Protected>} />
      <Route path="/payment" element={<Protected roles={['PATIENT']}><PaymentPage /></Protected>} />
      <Route path="/appointments" element={<Protected roles={['PATIENT']}><AppointmentsPage /></Protected>} />

      {/* Medical records — accessible by both PATIENT and PROVIDER */}
      <Route path="/medical-records" element={<Protected roles={['PATIENT', 'PROVIDER']}><MedicalRecordsPage /></Protected>} />

      {/* Provider routes */}
      <Route path="/provider-dashboard" element={<Protected roles={['PROVIDER']}><ProviderDashboardPage /></Protected>} />

      {/* Admin routes */}
      <Route path="/admin-dashboard" element={<Protected roles={['ADMIN']}><AdminDashboardPage /></Protected>} />

      {/* Catch-all */}
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  )
}
