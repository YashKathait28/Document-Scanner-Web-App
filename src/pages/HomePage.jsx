import { useEffect, useRef, useState } from 'react'
import { signOut } from 'firebase/auth'
import { auth } from '../firebase'
import { pdfFirstPageToCanvas } from '../utils/pdf'
import { canvasToObjectUrl, fileToCanvas, resizeCanvasIfNeeded } from '../utils/image'
import { uploadUserFile } from '../services/storage'
import { createUploadRecord } from '../services/uploads'
import AppLayout from '../components/AppLayout'

export default function HomePage({ user, profile }) {
  const fileRef = useRef(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [warning, setWarning] = useState('')
  const [beforeUrl, setBeforeUrl] = useState('')
  const [afterUrl, setAfterUrl] = useState('')
  const [statusText, setStatusText] = useState('')
  const [uploadPct, setUploadPct] = useState(0)
  const [highQuality, setHighQuality] = useState(false)
  const urlRefs = useRef({ before: '', after: '' })
  const workerRef = useRef(null)

  function resetWorker() {
    if (workerRef.current) {
      workerRef.current.terminate()
      workerRef.current = null
    }
  }

  useEffect(() => {
    return () => {
      if (urlRefs.current.before) URL.revokeObjectURL(urlRefs.current.before)
      if (urlRefs.current.after) URL.revokeObjectURL(urlRefs.current.after)
      resetWorker()
    }
  }, [])

  useEffect(() => {
    let cancelled = false

    const warm = () => {
      if (cancelled) return
      ensureWorkerReady().catch(() => {})
    }

    if (typeof requestIdleCallback === 'function') {
      const id = requestIdleCallback(warm, { timeout: 2000 })
      return () => {
        cancelled = true
        cancelIdleCallback(id)
      }
    }

    const timer = setTimeout(warm, 500)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [])

  async function ensureWorkerReady() {
    if (!workerRef.current) {
      workerRef.current = new Worker(new URL('../workers/opencvWorker.js', import.meta.url), {
        type: 'classic',
      })
    }

    const worker = workerRef.current
    if (worker._ready) return

    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        cleanup()
        resetWorker()
        reject(new Error('Auto-crop worker failed to initialize'))
      }, 18000)

      function handleMessage(event) {
        const payload = event.data || {}
        if (payload.type === 'ready') {
          cleanup()
          worker._ready = true
          resolve()
          return
        }
        if (payload.type === 'error') {
          cleanup()
          resetWorker()
          reject(new Error(payload.error || 'Auto-crop worker failed to initialize'))
        }
      }

      function handleError() {
        cleanup()
        resetWorker()
        reject(new Error('Auto-crop worker failed to initialize'))
      }

      function cleanup() {
        clearTimeout(timeout)
        worker.removeEventListener('message', handleMessage)
        worker.removeEventListener('error', handleError)
      }

      worker.addEventListener('message', handleMessage)
      worker.addEventListener('error', handleError)
      worker.postMessage({ type: 'warmup' })
    })
  }

  async function runAutoCropWorker(canvas) {
    await ensureWorkerReady()

    return new Promise((resolve, reject) => {
      const worker = workerRef.current
      const timeoutMs = highQuality ? 16000 : 12000
      let active = true
      const timeout = setTimeout(() => {
        cleanup()
        resetWorker()
        reject(new Error('Auto-crop timed out. Showing the original image.'))
      }, timeoutMs)

      function handleMessage(event) {
        const payload = event.data || {}
        if (payload.type === 'ready') return
        if (payload.type === 'error') {
          cleanup()
          resetWorker()
          reject(new Error(payload.error || 'Auto-crop failed. Showing the original image.'))
          return
        }
        if (payload.type === 'result') {
          cleanup()
          resolve({ imageData: payload.imageData, warning: payload.warning })
        }
      }

      function handleError() {
        cleanup()
        resetWorker()
        reject(new Error('Auto-crop worker failed. Showing the original image.'))
      }

      function cleanup() {
        if (!active) return
        active = false
        clearTimeout(timeout)
        worker.removeEventListener('message', handleMessage)
        worker.removeEventListener('error', handleError)
      }

      function sendImageData() {
        if (!active) return
        try {
          const ctx = canvas.getContext('2d')
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height)
          worker.postMessage({ imageData }, [imageData.data.buffer])
        } catch (err) {
          cleanup()
          resetWorker()
          reject(err)
        }
      }

      worker.addEventListener('message', handleMessage)
      worker.addEventListener('error', handleError)

      const canUseBitmap =
        typeof createImageBitmap === 'function' && typeof OffscreenCanvas !== 'undefined'

      if (canUseBitmap) {
        createImageBitmap(canvas)
          .then((bitmap) => {
            if (!active) {
              if (bitmap.close) bitmap.close()
              return
            }
            try {
              worker.postMessage({ imageBitmap: bitmap }, [bitmap])
            } catch (err) {
              if (bitmap.close) bitmap.close()
              sendImageData()
            }
          })
          .catch((err) => {
            if (active) sendImageData()
            else reject(err)
          })
      } else {
        sendImageData()
      }
    })
  }

  function setPreviewUrl(type, url) {
    const prev = urlRefs.current[type]
    if (prev) URL.revokeObjectURL(prev)
    urlRefs.current[type] = url
    if (type === 'before') setBeforeUrl(url)
    if (type === 'after') setAfterUrl(url)
  }

  function pickFile() {
    fileRef.current?.click()
  }

  async function handleLogout() {
    await signOut(auth)
  }

  async function onFileChange(e) {
    const file = e.target.files?.[0]
    if (!file) return

    setBusy(true)
    setError('')
    setWarning('')
    setStatusText('Preparing…')
    setUploadPct(0)
    try {
      let inputCanvas

      const inputMax = highQuality ? 2000 : 1200
      const scanMax = highQuality ? 1200 : 700
      const previewMax = highQuality ? 1200 : 900

      if (file.type === 'application/pdf') {
        inputCanvas = await pdfFirstPageToCanvas(file, highQuality ? 1800 : 1200)
      } else {
        inputCanvas = await fileToCanvas(file, inputMax)
      }

      setStatusText('Detecting document…')
      await new Promise((resolve) => setTimeout(resolve, 0))
      const scanCanvas = resizeCanvasIfNeeded(inputCanvas, scanMax)
      let outputCanvas = inputCanvas
      let warn = ''

      try {
        const result = await runAutoCropWorker(scanCanvas)
        warn = result.warning || ''
        const outData = result.imageData
        outputCanvas = document.createElement('canvas')
        outputCanvas.width = outData.width
        outputCanvas.height = outData.height
        outputCanvas.getContext('2d').putImageData(outData, 0, 0)
      } catch (err) {
        warn = err?.message || 'Auto-crop failed. Showing original image.'
      }

      if (warn) setWarning(warn)

      setStatusText('Preparing preview…')
      await new Promise((resolve) => setTimeout(resolve, 0))
      const previewBefore = resizeCanvasIfNeeded(inputCanvas, previewMax)
      const previewAfter = resizeCanvasIfNeeded(outputCanvas, previewMax)
      const before = await canvasToObjectUrl(previewBefore, 'image/jpeg', 0.88)
      const after = await canvasToObjectUrl(previewAfter, 'image/jpeg', 0.88)
      setPreviewUrl('before', before)
      setPreviewUrl('after', after)

      if (!user?.uid) throw new Error('You must be logged in')

      setStatusText('Uploading…')
      const originalBlob = await new Promise((resolve) =>
        inputCanvas.toBlob((b) => resolve(b), 'image/jpeg', 0.92),
      )
      const processedBlob = await new Promise((resolve) =>
        outputCanvas.toBlob((b) => resolve(b), 'image/jpeg', 0.92),
      )

      const originalFile = new File([originalBlob], `${file.name}_original.jpg`, {
        type: 'image/jpeg',
      })
      const processedFile = new File([processedBlob], `${file.name}_processed.jpg`, {
        type: 'image/jpeg',
      })

      const originalUp = await uploadUserFile({
        userId: user.uid,
        file: originalFile,
        folder: 'originals',
        onProgress: (pct) => setUploadPct(Math.min(99, pct)),
      })
      const processedUp = await uploadUserFile({
        userId: user.uid,
        file: processedFile,
        folder: 'processed',
        onProgress: (pct) => setUploadPct(Math.min(99, pct)),
      })

      await createUploadRecord({
        userId: user.uid,
        filename: file.name,
        status: warn ? 'warning' : 'done',
        warning: warn,
        originalUrl: originalUp.url,
        processedUrl: processedUp.url,
        originalPath: originalUp.path,
        processedPath: processedUp.path,
      })
      setStatusText('Done')
      setUploadPct(100)
    } catch (err) {
      setError(err?.message || 'Something went wrong')
    } finally {
      setBusy(false)
      setStatusText('')
      e.target.value = ''
    }
  }

  const displayName = profile?.username || user?.displayName || user?.email || ''

  return (
    <AppLayout
      title="Scan"
      subtitle={displayName ? `Signed in as ${displayName}` : ''}
      right={
        <button className="button secondary" onClick={handleLogout} disabled={busy}>
          Logout
        </button>
      }
    >
      <div className="card" style={{ maxWidth: 900 }}>
        <h2 style={{ marginTop: 0 }}>Upload</h2>
        <p className="muted" style={{ marginTop: 6 }}>
          Upload a photo or PDF. We will auto-detect the document and fix perspective.
        </p>
        <p className="caption">Files are stored privately in Firebase Storage (usage may incur costs).</p>

        <div className="toggleRow">
          <label className="toggle">
            <input
              type="checkbox"
              checked={highQuality}
              onChange={(e) => setHighQuality(e.target.checked)}
              disabled={busy}
            />
            <span>High quality (slower)</span>
          </label>
          <span className="muted" style={{ fontSize: 12 }}>
            Fast mode is default to avoid freezing.
          </span>
        </div>

        {error ? <div className="error">{error}</div> : null}
        {warning ? (
          <div className="alert warning">
            <div className="alertTitle">Warning</div>
            <div className="muted">{warning}</div>
          </div>
        ) : null}

        {busy ? (
          <div className="statusPanel">
            <div className="statusRow">
              <span className="spinner" aria-hidden="true" />
              <div>
                <div className="statusTitle">{statusText || 'Processing…'}</div>
                <div className="statusMeta">
                  {uploadPct > 0 ? `Uploading ${uploadPct}%` : 'Working on it'}
                </div>
              </div>
            </div>
            {uploadPct > 0 ? (
              <div className="progressBar" role="progressbar" aria-valuenow={uploadPct}>
                <span style={{ width: `${uploadPct}%` }} />
              </div>
            ) : null}
          </div>
        ) : null}

        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,application/pdf"
          style={{ display: 'none' }}
          onChange={onFileChange}
        />

        <button className="button" onClick={pickFile} disabled={busy}>
          {busy ? 'Working…' : 'Choose file'}
        </button>

        {beforeUrl && afterUrl ? (
          <div className="previewSection">
            <h3 style={{ margin: '0 0 10px 0' }}>Before / After</h3>
            <div className="previewGrid">
              <div className="previewCard">
                <div className="previewLabel muted">Before</div>
                <div className="previewFrame">
                  <img src={beforeUrl} alt="before" />
                </div>
              </div>
              <div className="previewCard">
                <div className="previewLabel muted">After</div>
                <div className="previewFrame">
                  <img src={afterUrl} alt="after" />
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </AppLayout>
  )
}
