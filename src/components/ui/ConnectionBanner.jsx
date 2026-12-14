const TEXT = {
  offline: 'Waiting for network…',
  connecting: 'Connecting…',
  checking: 'Checking for new messages…',
}

/** The thin strip at the top that says what the connection is doing. */
const ConnectionBanner = ({ state, className = '' }) => {
  if (state === 'ok') return null
  return (
    <div className={`conn-banner ${state} ${className}`} role="status" aria-live="polite">
      <span className="conn-dot" />{TEXT[state]}
    </div>
  )
}
export default ConnectionBanner
