// Small, crisp line icons (inline SVG) so buttons never depend on layered CSS backgrounds.
const P = {
  phone: <path d="M5 4h3.5l1.6 4-2 1.3a11 11 0 0 0 5.6 5.6l1.3-2 4 1.6V18a2 2 0 0 1-2 2A15 15 0 0 1 3 6a2 2 0 0 1 2-2z" />,
  video: <><rect x="3" y="6" width="12" height="12" rx="3" /><path d="M15 10.5l6-3.5v10l-6-3.5" /></>,
  more: <><circle cx="12" cy="5.5" r="1.3" fill="currentColor" /><circle cx="12" cy="12" r="1.3" fill="currentColor" /><circle cx="12" cy="18.5" r="1.3" fill="currentColor" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  smile: <><circle cx="12" cy="12" r="9" /><path d="M8.5 14.2c.9 1.2 2 1.8 3.5 1.8s2.6-.6 3.5-1.8" /><path d="M9 9.6h.01M15 9.6h.01" /></>,
  sticker: <><path d="M14 3H8a5 5 0 0 0-5 5v8a5 5 0 0 0 5 5h5l8-8V8a5 5 0 0 0-5-5z" /><path d="M21 13h-4a3 3 0 0 0-3 3v5" /></>,
  send: <path d="M4 12l16-8-6 16-3-7z" />,
  back: <path d="M15 5l-7 7 7 7" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
}
const Ico = ({ name, size = 22 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ display: 'block', flexShrink: 0 }}>{P[name]}</svg>
)
export default Ico
