import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore'
import { updateProfile } from 'firebase/auth'
import { auth, db } from '../firebase'

export async function ensureUserProfile(user) {
  if (!user?.uid) return null

  const ref = doc(db, 'profiles', user.uid)
  const snap = await getDoc(ref)

  if (snap.exists()) return { id: snap.id, ...snap.data() }

  const profile = {
    userId: user.uid,
    email: user.email || '',
    username: user.displayName || (user.email ? user.email.split('@')[0] : ''),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }

  await setDoc(ref, profile)
  return profile
}

export async function setUsername(userId, username) {
  const cleaned = String(username || '').trim()
  if (cleaned.length < 3) throw new Error('Username must be at least 3 characters')

  const ref = doc(db, 'profiles', userId)
  await setDoc(
    ref,
    {
      username: cleaned,
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  )

  if (auth.currentUser && auth.currentUser.uid === userId) {
    await updateProfile(auth.currentUser, { displayName: cleaned })
  }
}

export async function getUserProfile(userId) {
  const ref = doc(db, 'profiles', userId)
  const snap = await getDoc(ref)
  if (!snap.exists()) return null
  return { id: snap.id, ...snap.data() }
}
