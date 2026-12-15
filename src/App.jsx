import { Suspense, lazy, useEffect, useState } from 'react'
import { Routes, Route, Navigate, useNavigate } from 'react-router-dom'
import { useSelector } from 'react-redux'
import './App.css'
import Navbar from './components/common/Navbar'
import Footer from './components/common/Footer'
import Home from './components/home/Home'
import SignupPage from './components/signup/SignupPage'
import Login from './components/login/Login'
import ToastContainer from './components/notifications/ToastContainer'
import { NotificationProvider } from './context/NotificationContext'
import { ToastProvider } from './context/ToastContext'

import ProtectedRoute from './components/common/ProtectedRoute'

const Dashboard = lazy(() => import('./components/dashboard/Dashboard'))
const Menu = lazy(() => import('./components/menu/Menu'))
const NutritionView = lazy(() => import('./components/nutrition/NutritionView'))
const NotificationCenter = lazy(() => import('./components/notifications/NotificationCenter'))
const HowToUse = lazy(() => import('./components/common/HowToUse'))
const ContactUs = lazy(() => import('./components/common/ContactUs'))
const BeyondThePlatePage = lazy(() => import('./components/beyondThePlate/BeyondThePlatePage'))
const AIAssistantLauncher = lazy(() => import('./components/ai/assistant/AIAssistantLauncher'))

export default function App() {
  const navigate = useNavigate()
  const user = useSelector((state) => state.auth.user)
  const [darkMode, setDarkMode] = useState(false)

  // Sync dark-mode preference
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', darkMode ? 'dark' : 'light')
    localStorage.setItem('plateSyncDark', darkMode)
  }, [darkMode])

  const toggleDark = () => setDarkMode(prev => !prev)

  return (
    <ToastProvider>
      <NotificationProvider user={user}>
        <div className="app-shell">
          <Navbar
            darkMode={darkMode}
            toggleDark={toggleDark}
          />
          <main>
            <Suspense fallback={<div className="page-container">Loading...</div>}>
              <Routes>
              {/* Public Pages */}
              <Route path="/" element={<Home />} />
              <Route path="/menu" element={<Menu onNavigate={(dest) => navigate(`/${dest === 'home' ? '' : dest}`)} />} />
              <Route path="/nutrition" element={<NutritionView onNavigate={(dest) => navigate(`/${dest === 'home' ? '' : dest}`)} />} />
              <Route path="/how-to-use" element={<HowToUse user={user} onNavigate={(dest) => navigate(`/${dest === 'home' ? '' : dest}`)} />} />
              <Route path="/beyond-the-plate" element={<BeyondThePlatePage />} />
              <Route path="/contact" element={<ContactUs user={user} onNavigate={(dest) => navigate(`/${dest === 'home' ? '' : dest}`)} />} />

              {/* Protected Notification Center: Requires logged in user */}
              <Route
                path="/notifications"
                element={
                  <ProtectedRoute>
                    <NotificationCenter onNavigate={(dest) => navigate(`/${dest === 'home' ? '' : dest}`)} />
                  </ProtectedRoute>
                }
              />

              {/* Authentication Routes: redirect to /dashboard if already logged in */}
              <Route
                path="/login"
                element={user ? <Navigate to="/dashboard" replace /> : <Login />}
              />
              <Route
                path="/signup"
                element={user ? <Navigate to="/dashboard" replace /> : <SignupPage />}
              />
              <Route
                path="/signup-page"
                element={<Navigate to="/signup" replace />}
              />

              {/* State-Aware Protected Route: redirects unauthenticated users to /login */}
              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute>
                    <Dashboard user={user} onHome={() => navigate('/')} />
                  </ProtectedRoute>
                }
              />

              {/* 404 Catch-All Fallback */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
            </Suspense>
          </main>
          <Footer onNavigate={(dest) => navigate(`/${dest === 'home' ? '' : dest}`)} />
          {/* Global toast container — renders on top of everything */}
          <ToastContainer />
          {/* Admin-only floating PlateSync AI Assistant */}
          <Suspense fallback={null}>
            <AIAssistantLauncher key={user?.email || 'guest'} user={user} />
          </Suspense>
        </div>
      </NotificationProvider>
    </ToastProvider>
  )
}
