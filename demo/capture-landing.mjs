// Takes REAL phone-size screenshots and a short real video of the Amiko website for the homepage.
//   node capture-landing.mjs        (needs DEMO_EMAIL and DEMO_PASSWORD, ideally a demo account)
// Output: demo/out/landing/*.jpg and tour.webm  -> copy them into public/landing/
import { chromium, devices } from 'playwright'
import fs from 'fs'
import path from 'path'

const URL = process.env.AMIKO_URL || 'https://teenz-chatroom.vercel.app'
const EMAIL = process.env.DEMO_EMAIL, PASS = process.env.DEMO_PASSWORD
const OUT = path.resolve('out', 'landing')
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
if (!EMAIL || !PASS) { console.error('Set DEMO_EMAIL and DEMO_PASSWORD first.'); process.exit(1) }
fs.mkdirSync(OUT, { recursive: true })

const browser = await chromium.launch({ headless: false })
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
  userAgent: devices['Pixel 7'].userAgent,
  recordVideo: { dir: OUT, size: { width: 390, height: 844 } },
})
const page = await ctx.newPage()
const shot = async (name) => { await page.screenshot({ path: path.join(OUT, name + '.jpg'), type: 'jpeg', quality: 82 }); console.log('saved', name + '.jpg') }
const step = async (name, fn) => { try { await fn() } catch (e) { console.log(`  (skipped "${name}": ${String(e.message).split('\n')[0]})`) } }

await page.goto(URL + '/login')
await wait(2500)
await step('login', async () => {
  await page.locator('input[name="email"]').fill(EMAIL)
  await page.locator('input[name="password"]').fill(PASS)
  const age = page.locator('input[type="checkbox"]').first()
  if (await age.count() && !(await age.isChecked())) await age.check().catch(() => {})
  await page.locator('button.auth-submit-btn').click()
})
await page.waitForSelector('.conv-item', { timeout: 30000 })
await wait(3000)
await page.keyboard.press('Escape').catch(() => {})
// close the "get the app" card if it is showing, so it does not cover the chat list
await step('close card', async () => { await page.getByRole('button', { name: /close|not now|later|✕/i }).first().click({ timeout: 2500 }) })

await step('list', async () => { await shot('list') })

await step('chat', async () => {
  await page.locator('.conv-item:not(.ai-row)').first().click()
  await wait(2500)
  await shot('chat')
  await page.goBack().catch(() => {}); await wait(1000)
})

await step('lyra', async () => {
  await page.locator('.conv-item.ai-row', { hasText: 'Lyra' }).first().click()
  await wait(1200)
  const box = page.locator('textarea, input[type="text"]').last()
  await box.fill('Help me reply to: "wanna hang out later?"')
  await page.keyboard.press('Enter')
  await wait(7000)
  await shot('lyra')
  await page.keyboard.press('Escape'); await wait(800)
})

await step('status', async () => {
  await page.locator('.bottom-nav-btn', { hasText: 'Updates' }).click()
  await wait(1500)
  await page.locator('.story-item:not(.skeleton)').first().click()
  await wait(3500)
  await shot('status')
  await wait(3000)
  await page.keyboard.press('Escape')
})

await step('settings', async () => {
  await page.locator('.bottom-nav-btn', { hasText: 'You' }).click()
  await wait(1800)
  await shot('settings')
})

await wait(1500)
const vid = page.video()
await ctx.close(); await browser.close()
try { fs.renameSync(await vid.path(), path.join(OUT, 'tour.webm')); console.log('saved tour.webm') } catch { /* ignore */ }
console.log(`Done. Copy ${OUT}\\*.jpg and tour.webm into public/landing/ (a call screenshot, call.jpg, you take on your phone during a call).`)
