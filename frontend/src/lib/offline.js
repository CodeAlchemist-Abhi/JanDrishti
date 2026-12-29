const OFFLINE_KEY = 'jandrishti_offline_lite_v1'

export function saveOfflineBundle(bundle) {
  try {
    window.localStorage.setItem(
      OFFLINE_KEY,
      JSON.stringify({ ...bundle, saved_locally_at: new Date().toISOString() })
    )
    return true
  } catch {
    return false
  }
}

export function loadOfflineBundle() {
  try {
    const raw = window.localStorage.getItem(OFFLINE_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function clearOfflineBundle() {
  try {
    window.localStorage.removeItem(OFFLINE_KEY)
  } catch {
    // Ignore storage errors
  }
}
