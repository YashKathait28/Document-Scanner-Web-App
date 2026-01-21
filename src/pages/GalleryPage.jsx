import { onSnapshot } from 'firebase/firestore'
import { useEffect, useState } from 'react'
import { userUploadsQuery } from '../services/queries'
import { formatDate } from '../utils/format'
import AppLayout from '../components/AppLayout'

export default function GalleryPage({ user, profile }) {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState(null)

  function toMillis(value) {
    if (!value) return 0
    const date = value.toDate ? value.toDate() : new Date(value)
    return Number.isNaN(date.getTime()) ? 0 : date.getTime()
  }

  useEffect(() => {
    let alive = true
    if (!user?.uid) {
      setItems([])
      setLoading(false)
      setError('')
      return () => {}
    }

    setLoading(true)
    setError('')

    const q = userUploadsQuery(user.uid)
    const timeoutId = setTimeout(() => {
      if (!alive) return
      setLoading(false)
      setError('Still loading your gallery. Check your connection or refresh.')
    }, 7000)
    const unsub = onSnapshot(
      q,
      (snap) => {
        if (!alive) return
        clearTimeout(timeoutId)
        const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
        rows.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt))
        setItems(rows)
        setLoading(false)
        setError('')
      },
      (err) => {
        if (!alive) return
        clearTimeout(timeoutId)
        setError(err?.message || 'Failed to load uploads')
        setLoading(false)
      },
    )

    return () => {
      alive = false
      clearTimeout(timeoutId)
      unsub()
    }
  }, [user?.uid])

  const displayName = profile?.username || user?.displayName || user?.email || ''

  return (
    <AppLayout
      title="Gallery"
      subtitle={displayName ? `Signed in as ${displayName}` : 'Your previous scans'}
      right={
        selected ? (
          <button className="button secondary" onClick={() => setSelected(null)} type="button">
            Close
          </button>
        ) : null
      }
    >
      <div style={{ width: '100%', maxWidth: 900 }}>
        <div className="card" style={{ maxWidth: 900 }}>
          {error ? <div className="error">{error}</div> : null}

          <div className="caption" style={{ marginBottom: 10 }}>
            Files are stored privately in Firebase Storage (usage may incur costs).
          </div>

          {loading ? (
            <div className="statusRow">
              <span className="spinner" aria-hidden="true" />
              <div>
                <div className="statusTitle">Loading gallery</div>
                <div className="statusMeta">Fetching your uploads…</div>
              </div>
            </div>
          ) : items.length === 0 ? (
            <div className="muted">No uploads yet. Go back to Scan and upload a file.</div>
          ) : (
            <div className="list">
              {items.map((it) => (
                <button
                  key={it.id}
                  className="listItem"
                  onClick={() => setSelected(it)}
                  type="button"
                >
                  <div className="listItemTitle">{it.filename}</div>
                  <div className="listItemMeta">
                    {formatDate(it.createdAt)}
                    {it.status ? ` • ${it.status}` : ''}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {selected ? (
          <div className="card" style={{ maxWidth: 900, marginTop: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
              <div>
                <div style={{ fontWeight: 950 }}>{selected.filename}</div>
                <div className="muted" style={{ fontSize: 13 }}>
                  {formatDate(selected.createdAt)}
                </div>
              </div>
            </div>

            {selected.warning ? (
              <div style={{ marginTop: 12 }} className="alert warning">
                {selected.warning}
              </div>
            ) : null}

            <div className="previewSection">
              <div className="previewGrid">
                <div className="previewCard">
                  <div className="previewLabel muted">Before</div>
                  <div className="previewFrame">
                    <img src={selected.originalUrl} alt="before" />
                  </div>
                </div>
                <div className="previewCard">
                  <div className="previewLabel muted">After</div>
                  <div className="previewFrame">
                    <img src={selected.processedUrl} alt="after" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </AppLayout>
  )
}
