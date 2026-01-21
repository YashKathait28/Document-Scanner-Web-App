import { useMemo, useState } from 'react'
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth'
import { auth } from '../firebase'
import { ensureUserProfile, setUsername } from '../services/profile'

export default function LoginPage() {
  const [mode, setMode] = useState('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [username, setUsernameValue] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const isLogin = useMemo(() => mode === 'login', [mode])

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      if (isLogin) {
        await signInWithEmailAndPassword(auth, email, password)
      } else {
        const cred = await createUserWithEmailAndPassword(auth, email, password)
        const cleaned = String(username || '').trim()
        if (cleaned) {
          await updateProfile(cred.user, { displayName: cleaned })
        }
        await ensureUserProfile(cred.user)
        if (cleaned) {
          await setUsername(cred.user.uid, cleaned)
        }
      }
    } catch (err) {
      setError(err?.message || 'Authentication failed')
    } finally {
      setLoading(false)
    }
  }

  async function handleGoogleLogin() {
    setError('')
    setLoading(true)
    try {
      const provider = new GoogleAuthProvider()
      const cred = await signInWithPopup(auth, provider)
      await ensureUserProfile(cred.user)
    } catch (err) {
      setError(err?.message || 'Google sign-in failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="authPage">
      <div className="authCard">
        <div className="authHeader">
          <div className="authLogo">DS</div>
          <div>
            <h1 className="authTitle">Doc Scanner</h1>
            <p className="authSub">Scan documents with auto-crop + perspective correction.</p>
          </div>
        </div>

        <button className="button secondary" onClick={handleGoogleLogin} disabled={loading} type="button">
          Continue with Google
        </button>

        <div className="authDivider">
          <span>or</span>
        </div>

        <form onSubmit={handleSubmit} className="form">
          {!isLogin ? (
            <label className="label">
              Username
              <input
                className="input"
                type="text"
                value={username}
                onChange={(e) => setUsernameValue(e.target.value)}
                required
                placeholder="yourname"
                autoComplete="nickname"
                minLength={3}
              />
            </label>
          ) : null}

          <label className="label">
            Email
            <input
              className="input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              placeholder="you@example.com"
              autoComplete="email"
            />
          </label>

          <label className="label">
            Password
            <input
              className="input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              placeholder="••••••••"
              autoComplete={isLogin ? 'current-password' : 'new-password'}
              minLength={6}
            />
          </label>

          {error ? <div className="error">{error}</div> : null}

          <button className="button" disabled={loading} type="submit">
            {loading ? 'Please wait…' : isLogin ? 'Login' : 'Create account'}
          </button>
        </form>

        <button
          className="linkButton"
          onClick={() => setMode(isLogin ? 'signup' : 'login')}
          type="button"
        >
          {isLogin ? "Don't have an account? Sign up" : 'Already have an account? Login'}
        </button>
      </div>
    </div>
  )
}
