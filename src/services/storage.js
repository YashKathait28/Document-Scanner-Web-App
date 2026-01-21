import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage'
import { storage } from '../firebase'

export async function uploadUserFile({ userId, file, folder, onProgress }) {
  const safeName = (file.name || 'file').replace(/[^a-zA-Z0-9._-]/g, '_')
  const path = `${folder}/${userId}/${Date.now()}_${safeName}`

  const r = ref(storage, path)
  const task = uploadBytesResumable(r, file)

  return new Promise((resolve, reject) => {
    task.on(
      'state_changed',
      (snapshot) => {
        if (!onProgress) return
        const pct = Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100)
        onProgress(pct)
      },
      (err) => reject(err),
      async () => {
        const url = await getDownloadURL(task.snapshot.ref)
        resolve({ path, url })
      },
    )
  })
}
