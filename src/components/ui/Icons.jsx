// One consistent icon set (outline, follows the text colour) so the app looks like an app, not a page of emoji.
const base = { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }
const I = (children) => function Icon({ size = 24, ...p }) { return <svg {...base} width={size} height={size} {...p}>{children}</svg> }

export const IconChat = I(<path d="M20 11.5a7.5 7.5 0 0 1-10.9 6.7L4 20l1.4-4.3A7.5 7.5 0 1 1 20 11.5Z" />)
export const IconUpdates = I(<><circle cx="12" cy="12" r="3.2" /><path d="M7.3 7.3a6.6 6.6 0 0 0 0 9.4M16.7 7.3a6.6 6.6 0 0 1 0 9.4M4.5 4.5a10.5 10.5 0 0 0 0 15M19.5 4.5a10.5 10.5 0 0 1 0 15" /></>)
export const IconCompass = I(<><circle cx="12" cy="12" r="9" /><path d="m15.6 8.4-2 5.2-5.2 2 2-5.2 5.2-2Z" /></>)
export const IconUser = I(<><circle cx="12" cy="8.3" r="3.8" /><path d="M4.5 20c.9-3.6 3.8-5.4 7.5-5.4s6.6 1.8 7.5 5.4" /></>)
export const IconSearch = I(<><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></>)
export const IconMore = I(<><circle cx="12" cy="5.5" r="1.1" fill="currentColor" /><circle cx="12" cy="12" r="1.1" fill="currentColor" /><circle cx="12" cy="18.5" r="1.1" fill="currentColor" /></>)
export const IconPencil = I(<path d="M4 20h4L19 9l-4-4L4 16v4Zm9.5-13.5 4 4" />)
export const IconClose = I(<path d="M6 6l12 12M18 6 6 18" />)
export const IconUsers = I(<><circle cx="9" cy="8.5" r="3.3" /><path d="M2.8 19.5c.8-3.2 3.1-4.8 6.2-4.8s5.4 1.6 6.2 4.8M16 5.4a3.3 3.3 0 0 1 0 6.2M18.4 14.9c1.5.7 2.4 2.1 2.8 4.6" /></>)
export const IconPalette = I(<path d="M12 3a9 9 0 1 0 0 18c1.4 0 2-1 1.5-2.1-.5-1.1.2-2.4 1.5-2.4H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3Zm-4.5 9a1 1 0 1 1 0-.01M9.5 7.8a1 1 0 1 1 0-.01m4 0a1 1 0 1 1 0-.01m3.2 3.2a1 1 0 1 1 0-.01" />)
export const IconSettings = I(<><circle cx="12" cy="12" r="3" /><path d="M19.4 14a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V20a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H4a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H10a1.7 1.7 0 0 0 1-1.5V4a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V10a1.7 1.7 0 0 0 1.5 1h.1a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" /></>)
export const IconArchive = I(<><rect x="3" y="4" width="18" height="4.5" rx="1.2" /><path d="M5 8.5V19a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8.5M10 13h4" /></>)
export const IconLock = I(<><rect x="5" y="11" width="14" height="9.5" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>)
