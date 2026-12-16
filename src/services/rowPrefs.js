// Which built-in chats (Lyra, Amiko Hub) show at the top of the chat list.
const key = (n) => `amiko_hide_${n}`
export const isRowShown = (name) => { try { return localStorage.getItem(key(name)) !== '1' } catch { return true } }
export const setRowShown = (name, shown) => {
  try { if (shown) localStorage.removeItem(key(name)); else localStorage.setItem(key(name), '1') } catch { /* ignore */ }
  window.dispatchEvent(new Event('amiko:rows'))
}
