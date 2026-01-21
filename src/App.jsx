import { useEffect, useState } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { subscribeToAuth } from './auth'
import ProtectedRoute from './components/ProtectedRoute'
import GalleryPage from './pages/GalleryPage'
import HomePage from './pages/HomePage'
import LoginPage from './pages/LoginPage'
import { ensureUserProfile, getUserProfile } from './services/profile'

function App() {
  const [user, setUser] = useState(null)
  const [checking, setChecking] = useState(true)
  const [profile, setProfile] = useState(null)

  useEffect(() => {
    const unsub = subscribeToAuth((u) => {
      setUser(u)
      setChecking(false)
    })
    return () => unsub()
  }, [])

  useEffect(() => {
    let alive = true

    async function load() {
      if (!user?.uid) {
        setProfile(null)
        return
      }
      try {
        await ensureUserProfile(user)
        const p = await getUserProfile(user.uid)
        if (alive) setProfile(p)
      } catch {
        if (alive) setProfile(null)
      }
    }

    load()
    return () => {
      alive = false
    }
  }, [user?.uid])

  if (checking) {
    return (
      <div className="page">
        <div className="card">
          <div className="statusRow">
            <span className="spinner" aria-hidden="true" />
            <div>
              <div className="statusTitle">Checking session</div>
              <div className="statusMeta">Signing you in...</div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <Routes>
      <Route
        path="/"
        element={
          <ProtectedRoute user={user}>
            <HomePage user={user} profile={profile} />
          </ProtectedRoute>
        }
      />
      <Route
        path="/gallery"
        element={
          <ProtectedRoute user={user}>
            <GalleryPage user={user} profile={profile} />
          </ProtectedRoute>
        }
      />
      <Route
        path="/login"
        element={user ? <Navigate to="/" replace /> : <LoginPage />}
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default App
