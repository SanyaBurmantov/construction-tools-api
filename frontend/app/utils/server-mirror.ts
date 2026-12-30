import { readJson, removeStored, writeJson } from '~/utils/safe-storage'

/** Pause before mirroring edits up, so a quantity stepper or a burst of toggles is one request. */
const PUSH_DEBOUNCE_MS = 800

/** Edits made while a sync is in flight are carried over; the bound only stops a customer clicking non-stop. */
const MAX_SYNC_ROUNDS = 3

/**
 * Keeps an account's server-side copy of a localStorage list in step with the
 * local one — the cart (`plugins/cart-sync.client.ts`) and the favourites /
 * comparison (`plugins/lists-sync.client.ts`) share this machine.
 *
 * When a session appears (a sign-in, or a page load restoring one):
 * - if the local state still is what this device last synced, the **stored
 *   copy wins** and replaces it. A plain page load used to *merge* instead —
 *   so a phone's week-old cart put back on the account the lines that had
 *   just been ordered (and emptied) from the desktop;
 * - if it was synced and edited since (a reload before the push, a push that
 *   failed), **only those edits** are carried over to the stored copy
 *   (`utils/rebase-edits.ts`) — a merge takes the larger quantity, so a
 *   lowered or removed line used to come back;
 * - if this device never synced, things were picked as a guest: they are
 *   *merged* into the stored copy, the result replacing the local state. That
 *   keeps "pick as a guest, then log in" and restores a cart on a new device.
 * On every later change the local state is pushed up as-is (last write wins):
 * it is edited on one device at a time. On sign-out the local copy is
 * cleared — on a shared computer the next visitor must not get it.
 *
 * Every call is best-effort: a failed sync leaves the local state untouched,
 * because the local copy is what the UI renders and checkout submits.
 *
 * Must be called synchronously from a plugin's setup: it reads the session
 * through `useAuth()`, and `onNuxtReady` callbacks run outside the app context.
 */
export function mirrorToAccount<P, R>(options: {
  /** Restores the local state from storage before anything is compared. */
  load: () => void
  /** What counts as a change (ids and quantities — a price refresh is not one). */
  key: () => string
  payload: () => P
  merge: (payload: P) => Promise<R>
  replace: (payload: P) => Promise<R>
  /** The stored copy with the edits made here since `base` (an earlier `key()`). */
  rebase: (base: string, stored: R) => P
  /** Writes the server's merged answer into the local state. */
  apply: (result: R) => void
  /** The account's stored copy, as `merge` answers it. */
  fetch: () => Promise<R>
  /** Empties the local state (sign-out). */
  reset: () => void
  /** Names this mirror's «last synced» record in localStorage. */
  name: string
}) {
  const { isAuthenticated } = useAuth()
  const syncedKey = `mirror:${options.name}:synced`
  const markSynced = (key: string) => writeJson(syncedKey, key)

  // While applying the server's answer the local state changes — without this
  // the watcher below would push that straight back up.
  let applying = false
  let merging = false
  // Grows on sign-out: an answer to the previous session's request must not
  // bring that account's cart back.
  let session = 0
  let pushTimer: ReturnType<typeof setTimeout> | undefined

  async function syncSession() {
    if (merging) return
    merging = true
    const current = session
    try {
      const synced = readJson<string>(syncedKey)
      let base = synced ?? options.key()
      let result = synced === null
        ? await options.merge(options.payload())
        : await options.fetch()
      for (let round = 0; round < MAX_SYNC_ROUNDS && current === session && options.key() !== base; round += 1) {
        const payload = options.rebase(base, result)
        base = options.key()
        result = await options.replace(payload)
      }
      if (current !== session) return
      applying = true
      options.apply(result)
      await nextTick()
      markSynced(options.key())
    } catch {
      // Offline, or the session expired — the local state still works.
    } finally {
      // Applying changes the local state, which queues the watcher below. The
      // flags have to outlive that flush, or the merged state would be pushed
      // straight back up as a "change".
      await nextTick()
      applying = false
      merging = false
      // Signed out and in again meanwhile: that session's sync was skipped.
      if (current !== session && isAuthenticated.value) void syncSession()
    }
  }

  function schedulePush() {
    if (pushTimer) clearTimeout(pushTimer)
    pushTimer = setTimeout(() => {
      const sent = options.key()
      const current = session
      options
        .replace(options.payload())
        .then(() => {
          if (current === session) markSynced(sent)
        })
        .catch(() => undefined)
    }, PUSH_DEBOUNCE_MS)
  }

  onNuxtReady(() => {
    // Guests get their local state back too — this is the only loader.
    options.load()
    // The session is restored by plugins/auth.client.ts, which may finish
    // after this; the watcher below covers that case.
    if (isAuthenticated.value) void syncSession()

    watch(isAuthenticated, (signedIn, wasSignedIn) => {
      if (signedIn && !wasSignedIn) void syncSession()
      if (!signedIn && wasSignedIn) {
        if (pushTimer) clearTimeout(pushTimer)
        session += 1
        applying = true
        options.reset()
        removeStored(syncedKey)
        void nextTick(() => {
          applying = false
        })
      }
    })

    watch(options.key, () => {
      if (!isAuthenticated.value || applying || merging) return
      schedulePush()
    })
  })
}
