import { onAuthStateChanged } from 'firebase/auth'
import { auth } from './firebase'

export function subscribeToAuth(callback) {
  return onAuthStateChanged(auth, callback)
}
