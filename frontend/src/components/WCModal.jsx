// frontend/src/components/WCModal.jsx
import { signal } from '@preact/signals'
import { useEffect, useRef } from 'preact/hooks'

export const wcUri = signal(null)
export const wcModalOpen = signal(false)

export function WCModal() {
  const canvasRef = useRef(null)

  useEffect(() => {
    if (wcUri.value && canvasRef.current) {
      import('qrcode').then((QRCode) => {
        QRCode.toCanvas(canvasRef.current, wcUri.value, {
          width: 256,
          color: { dark: '#e6edf3', light: '#161b22' },
        })
      })
    }
  }, [wcUri.value])

  if (!wcModalOpen.value) return null

  function handleClose() {
    wcModalOpen.value = false
    wcUri.value = null
  }

  function copyUri() {
    if (wcUri.value) {
      navigator.clipboard.writeText(wcUri.value).catch(() => {})
    }
  }

  return (
    <div class="wc-modal-overlay" onClick={handleClose}>
      <div class="wc-modal" onClick={(e) => e.stopPropagation()}>
        <button class="wc-modal-close" onClick={handleClose} aria-label="Close">✕</button>
        <h2>WalletConnect</h2>
        <p>Scan with your mobile wallet app</p>
        {wcUri.value ? (
          <div class="wc-qr-placeholder">
            <canvas ref={canvasRef} />
            <p class="wc-uri-text">{wcUri.value.slice(0, 40)}…</p>
            <button class="btn btn-secondary" onClick={copyUri}>Copy URI</button>
          </div>
        ) : (
          <p class="wc-loading">Connecting…</p>
        )}
      </div>
    </div>
  )
}
