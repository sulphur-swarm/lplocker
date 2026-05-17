import { signal } from '@preact/signals'

// Toast state — exported for use anywhere in the app
export const toasts = signal([])

let toastId = 0

export function addToast(message, type = 'info', duration = 5000) {
  const id = ++toastId
  toasts.value = [...toasts.value, { id, message, type }]
  if (duration > 0) {
    setTimeout(() => removeToast(id), duration)
  }
  return id
}

export function removeToast(id) {
  toasts.value = toasts.value.filter(t => t.id !== id)
}

export function ToastContainer() {
  return (
    <div class="toast-container" role="region" aria-live="polite" aria-label="Notifications">
      {toasts.value.map(toast => (
        <div key={toast.id} class={`toast toast--${toast.type}`} role="alert">
          <span class="toast__message">{toast.message}</span>
          <button
            class="toast__close"
            aria-label="Dismiss"
            onClick={() => removeToast(toast.id)}
          >
            ×
          </button>
        </div>
      ))}
    </div>
  )
}
