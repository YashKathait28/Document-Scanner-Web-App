import * as pdfjsLib from 'pdfjs-dist'

export async function pdfFirstPageToCanvas(file, maxSide = 1800) {
  const arrayBuffer = await file.arrayBuffer()

  pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url,
  ).toString()

  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise
  const page = await pdf.getPage(1)

  const baseViewport = page.getViewport({ scale: 1 })
  const maxDim = Math.max(baseViewport.width, baseViewport.height)
  const scale = Math.min(2, Math.max(0.6, maxSide / maxDim))
  const viewport = page.getViewport({ scale })
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  canvas.width = Math.floor(viewport.width)
  canvas.height = Math.floor(viewport.height)

  await page.render({ canvasContext: ctx, viewport }).promise

  return canvas
}
