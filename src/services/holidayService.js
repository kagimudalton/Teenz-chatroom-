// Detects the current holiday/season based on today's date and returns
// a lightweight decorative theme (particle emoji + accent) for the app to
// overlay on top of the user's chosen theme — never replacing their colors.

const HOLIDAYS = [
  { key: 'christmas', name: 'Christmas', particle: '❄️', from: [12, 20], to: [12, 26] },
  { key: 'newyear', name: 'New Year', particle: '🎉', from: [12, 31], to: [1, 2] },
  { key: 'valentines', name: "Valentine's Day", particle: '💖', from: [2, 12], to: [2, 14] },
  { key: 'halloween', name: 'Halloween', particle: '🎃', from: [10, 25], to: [10, 31] },
]

const inRange = (month, day, from, to) => {
  const val = month * 100 + day
  const fromVal = from[0] * 100 + from[1]
  const toVal = to[0] * 100 + to[1]
  if (fromVal <= toVal) return val >= fromVal && val <= toVal
  // Wraps across year boundary (e.g. Dec 31 -> Jan 2)
  return val >= fromVal || val <= toVal
}

export const getActiveHoliday = () => {
  const now = new Date()
  const month = now.getMonth() + 1
  const day = now.getDate()
  return HOLIDAYS.find(h => inRange(month, day, h.from, h.to)) || null
}

const STORAGE_KEY = 'teenz_holiday_theme_enabled'

export const isHolidayThemeEnabled = () => {
  const stored = localStorage.getItem(STORAGE_KEY)
  return stored === null ? true : stored === 'true'
}

export const setHolidayThemeEnabled = (enabled) => {
  localStorage.setItem(STORAGE_KEY, String(enabled))
}

// ---- Daily greeting (shown + spoken once per day) ----
const GREET_KEY = 'teenz_greeting_enabled'
const SEEN_KEY = 'teenz_greeting_seen'
export const isGreetingEnabled = () => { try { return localStorage.getItem(GREET_KEY) !== 'false' } catch { return true } }
export const setGreetingEnabled = (v) => { try { localStorage.setItem(GREET_KEY, String(v)) } catch { /* ignore */ } }

export const getGreeting = () => {
  const now = new Date()
  const today = now.toDateString()
  try { if (localStorage.getItem(SEEN_KEY) === today) return null } catch { /* ignore */ }
  const m = now.getMonth() + 1, d = now.getDate(), dow = now.getDay()
  let g = null
  if (m === 12 && d >= 24 && d <= 26) g = { emoji: '🎄', text: 'Ho ho ho! Merry Christmas from Teenz Chat!', speech: 'Ho, ho, ho! Merry Christmas!' }
  else if ((m === 12 && d === 31) || (m === 1 && d === 1)) g = { emoji: '🎉', text: 'Happy New Year! Let’s make it a big one.', speech: 'Happy New Year!' }
  else if (m === 10 && d === 9) g = { emoji: '🇺🇬', text: 'Happy Independence Day!', speech: 'Happy Independence Day!' }
  else if (m === 5 && d === 1) g = { emoji: '🛠️', text: 'Happy Labour Day!', speech: 'Happy Labour Day!' }
  else if (m === 2 && d === 14) g = { emoji: '💖', text: 'Happy Valentine’s Day!', speech: 'Happy Valentine’s Day!' }
  else if (d === 1) g = { emoji: '🗓️', text: 'Fresh new month — welcome in!', speech: 'Fresh new month! Welcome in!' }
  else if (dow === 1) g = { emoji: '🚀', text: 'Fresh new week. Let’s go!', speech: 'Fresh new week! Let’s go!' }
  else if (dow === 5 || dow === 6 || dow === 0) g = { emoji: '🎈', text: 'Welcome to the weekend!', speech: 'Welcome to the weekend!' }
  if (g) { try { localStorage.setItem(SEEN_KEY, today) } catch { /* ignore */ } }
  return g
}
