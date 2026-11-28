// WhatsApp-style delivery ticks drawn as SVG: sent = 1 grey, delivered = 2 grey, read = 2 cyan.
const MessageTicks = ({ status }) => {
  const read = status === 'read'
  const double = status === 'delivered' || read
  const color = read ? '#00E5FF' : 'rgba(255,255,255,0.55)'
  if (status === 'sending') {
    return (
      <svg className="msg-ticks" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.4" strokeLinecap="round" aria-label="Sending">
        <circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" />
      </svg>
    )
  }
  return (
    <svg className={`msg-ticks ${read ? 'read' : ''}`} width="18" height="14" viewBox="0 0 24 16" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-label={read ? 'Read' : double ? 'Delivered' : 'Sent'}>
      <path d="M2 8.5l4.2 4.2L14 3.5" />
      {double && <path d="M9.5 12.5l1.2 1.2L19 3.5" />}
    </svg>
  )
}

export default MessageTicks
