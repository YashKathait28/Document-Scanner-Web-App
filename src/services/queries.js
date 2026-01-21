import { collection, query, where } from 'firebase/firestore'
import { db } from '../firebase'

export function userUploadsQuery(userId) {
  return query(collection(db, 'uploads'), where('userId', '==', userId))
}
