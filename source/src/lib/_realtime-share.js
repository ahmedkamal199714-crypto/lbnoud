// Realtime-resync stub: on Firestore every snapshot is already live,
// so there is no dropped-connection resync signal to relay.
export function onRealtimeResync(cb) {
  return () => {}
}
