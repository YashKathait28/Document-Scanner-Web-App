import { addDoc, collection, serverTimestamp } from 'firebase/firestore'
import { db } from '../firebase'

export async function createUploadRecord({
  userId,
  filename,
  originalUrl,
  processedUrl,
  originalPath,
  processedPath,
  status,
  warning,
}) {
  const ref = collection(db, 'uploads')
  const docRef = await addDoc(ref, {
    userId,
    filename,
    status,
    warning: warning || '',
    originalUrl,
    processedUrl,
    originalPath,
    processedPath,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
  return docRef.id
}
