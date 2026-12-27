import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import { AuthProvider, useAuth } from './features/auth/AuthContext.jsx'
import { ContactsProvider } from './features/contacts/ContactsContext.jsx'
import ProtectedRoute from './components/auth/ProtectedRoute.jsx'
import LoginPage from './pages/LoginPage.jsx'
import SignupPage from './pages/SignupPage.jsx'
import ChatPage from './pages/ChatPage.jsx'
import LandingPage from './pages/LandingPage.jsx'
import DesktopLoginBridge from './components/auth/DesktopLoginBridge.jsx'
import DesktopWaitCard from './components/auth/DesktopWaitCard.jsx'
import SplashScreen from './components/ui/SplashScreen.jsx'
import './styles/global.css'
import './styles/redesign.css'
import { captureInvite, listenForAppLinks } from './services/inviteService.js'

captureInvite()
listenForAppLinks()

// The public homepage. The installed apps, signed-in people and special links (invites, desktop sign-in) go straight to the chat, as before.
const Home = () => {
  const { isAuthenticated, loading } = useAuth()
  const { search } = useLocation()
  const inApp = !!(window.Capacitor?.isNativePlatform?.() || window.teenzDesktop || window.matchMedia?.('(display-mode: standalone)').matches)
  if (inApp || search) return <Navigate to="/chat" replace />
  if (loading) return <SplashScreen />
  if (isAuthenticated) return <Navigate to="/chat" replace />
  return <LandingPage />
}

const App = () => {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ContactsProvider>
        <DesktopLoginBridge />
        <DesktopWaitCard />
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/chat" element={
            <ProtectedRoute><ChatPage /></ProtectedRoute>
          } />
          <Route path="/" element={<Home />} />
          <Route path="*" element={<Navigate to="/chat" replace />} />
        </Routes>
        </ContactsProvider>
        <Toaster
          position="top-center"
          toastOptions={{
            duration: 3500,
            style: {
              background: 'rgba(20, 16, 50, 0.97)',
              color: '#F0EEFF',
              border: '1px solid rgba(255,255,255,0.1)',
              borderRadius: '14px',
              fontSize: '0.9rem',
              padding: '12px 16px',
              boxShadow: '0 8px 24px rgba(0,0,0,0.35)',
            },
            success: {
              iconTheme: { primary: '#00E5FF', secondary: '#0F0C29' },
              style: {
                border: '1px solid rgba(0,229,255,0.35)',
                background: 'linear-gradient(135deg, rgba(20,16,50,0.97), rgba(0,60,70,0.5))',
              },
            },
            error: {
              iconTheme: { primary: '#FF6B6B', secondary: '#0F0C29' },
              style: {
                border: '1px solid rgba(255,107,107,0.4)',
                background: 'linear-gradient(135deg, rgba(20,16,50,0.97), rgba(60,20,20,0.5))',
              },
            },
          }}
        />
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App
