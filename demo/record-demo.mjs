// Records a feature-tour video of Amiko (website and/or the Windows app).
//   node record-demo.mjs web | desktop | both
// Needs: DEMO_EMAIL and DEMO_PASSWORD (use a demo account, not your real one).
// Optional: AMIKO_URL (default https://teenz-chatroom.vercel.app), AMIKO_EXE (path to the installed Amiko.exe).
import { chromium, _electron } from 'playwright'
import fs from 'fs'
import path from 'path'
import os from 'os'

const URL = process.env.AMIKO_URL || 'https://teenz-chatroom.vercel.app'
const EMAIL = process.env.DEMO_EMAIL
const PASS = process.env.DEMO_PASSWORD
const EXE = process.env.AMIKO_EXE || path.join(process.env.LOCALAPPDATA || os.homedir(), 'Programs', 'Amiko', 'Amiko.exe')
const OUT = path.resolve('out')
const mode = (process.argv[2] || 'both').toLowerCase()
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

if (!EMAIL || !PASS) { console.error('Set DEMO_EMAIL and DEMO_PASSWORD first (see README.md).'); process.exit(1) }
fs.mkdirSync(OUT, { recursive: true })

// a caption bar shown inside the video
const caption = async (page, text) => {
  await page.evaluate((t) => {
    let el = document.getElementById('demo-cap')
    if (!el) {
      el = document.createElement('div'); el.id = 'demo-cap'
      el.style.cssText = 'position:fixed;left:50%;bottom:26px;transform:translateX(-50%);z-index:2147483647;max-width:80vw;padding:12px 22px;border-radius:999px;background:rgba(10,10,30,.82);color:#fff;font:600 18px system-ui,sans-serif;letter-spacing:.2px;box-shadow:0 10px 40px rgba(0,0,0,.45);border:1px solid rgba(255,255,255,.18);pointer-events:none;transition:opacity .3s'
      document.body.appendChild(el)
    }
    el.textContent = t; el.style.opacity = t ? '1' : '0'
  }, text).catch(() => {})
}

// every step is allowed to fail without stopping the video
const step = async (page, title, fn, hold = 2200) => {
  try { await caption(page, title); await fn(); await wait(hold) }
  catch (e) { console.log(`  (skipped "${title}": ${String(e.message).split('\n')[0]})`) }
}
const clickText = (page, text, opts = {}) => page.getByText(text, { exact: false }).first().click({ timeout: 6000, ...opts })
const home = async (page) => {
  await page.keyboard.press('Escape').catch(() => {})
  const chats = page.locator('.bottom-nav-btn', { hasText: 'Chats' })
  if (await chats.count()) await chats.first().click({ timeout: 3000 }).catch(() => {})
}

const login = async (page) => {
  await page.waitForLoadState('domcontentloaded')
  await wait(2500)
  const email = page.locator('input[name="email"]')
  if (await email.count()) {
    await caption(page, 'Sign in')
    await email.fill(EMAIL); await wait(500)
    await page.locator('input[name="password"]').fill(PASS); await wait(500)
    const age = page.locator('input[type="checkbox"]').first()
    if (await age.count() && !(await age.isChecked())) await age.check().catch(() => {})
    await page.locator('button.auth-submit-btn').click()
  }
  await page.waitForSelector('.sidebar-bottom-nav, .conv-item', { timeout: 30000 })
  await wait(2500)
}

const tour = async (page, label) => {
  await login(page)
  await step(page, `Amiko ${label}: chat, calls, statuses and an AI friend in one place`, async () => {}, 3500)

  await step(page, 'Your chats — private, with real previews', async () => {
    await page.locator('.conv-item').first().hover()
  }, 3000)

  await step(page, 'Meet Lyra, the free AI who helps you reply', async () => {
    await page.locator('.conv-item.ai-row', { hasText: 'Lyra' }).first().click({ timeout: 6000 })
    await wait(1500)
    const box = page.locator('textarea, input[type="text"]').last()
    await box.fill('Give me a fun reply to: "wanna hang out later?"'); await wait(700)
    await page.keyboard.press('Enter')
    await wait(7000)
  }, 2500)
  await home(page)
  await wait(800)

  await step(page, 'Open any chat — smooth, calm and quick', async () => {
    const row = page.locator('.conv-item:not(.ai-row)').first()
    await row.click({ timeout: 6000 })
    await wait(2200)
  }, 2500)

  await step(page, '✨ Improve what you write with Lyra', async () => {
    const input = page.locator('textarea.msg-input')
    await input.click()
    await input.pressSequentially('hey r u free tmrw we shud link up', { delay: 55 })
    await wait(800)
    await page.locator('.rw-pill').first().click({ timeout: 5000 })
  }, 3500)

  await step(page, 'The + menu: photos, videos, voice notes, polls and more', async () => {
    await page.keyboard.press('Escape').catch(() => {})
    await page.locator('textarea.msg-input').fill('')
    await page.locator('.msg-input-bar button').first().click({ timeout: 5000 })
  }, 3500)
  await page.keyboard.press('Escape').catch(() => {})
  await home(page)

  await step(page, 'Updates: statuses with music, likes and video', async () => {
    await page.locator('.bottom-nav-btn', { hasText: 'Updates' }).click({ timeout: 5000 })
  }, 2500)

  // your own statuses are played if you have any; a status is only posted when there is none (set DEMO_POST_STATUS=1 to always post)
  const hasOwn = (await page.locator('.story-circle.has-story').first().count()) > 0 && (await page.locator('.story-item').first().locator('.no-story').count()) === 0
  if (!hasOwn || process.env.DEMO_POST_STATUS === '1') {
    await step(page, 'Post a status in seconds', async () => {
      await page.locator('.story-add-fab').first().click({ timeout: 5000 })
      await page.locator('.story-add-menu-item').nth(2).click({ timeout: 4000 }) // Text
      const box = page.locator('textarea[placeholder*="status" i]').first()
      await box.fill('Good vibes only ✨ Amiko demo day')
      await wait(1800)
      await page.locator('.text-story-post-btn').click({ timeout: 4000 })
      await wait(2500)
    }, 2500)
  }

  await step(page, 'Your statuses: photos, video and music, even offline', async () => {
    await page.locator('.story-item').first().click({ timeout: 5000 }) // My story
    await wait(Number(process.env.DEMO_STATUS_SECONDS || 9) * 1000)
    await page.keyboard.press('Escape')
  }, 1500)

  await step(page, 'Friends\' statuses: like and reply', async () => {
    const others = page.locator('.story-item:not(.skeleton)')
    if ((await others.count()) > 1) { await others.nth(1).click({ timeout: 5000 }); await wait(6000); await page.keyboard.press('Escape') }
  }, 1500)

  await step(page, 'Explore public rooms and meet new people', async () => {
    await page.locator('.bottom-nav-btn', { hasText: 'Explore' }).click({ timeout: 5000 })
  }, 3500)
  await home(page)

  await step(page, 'Settings: themes, glass, ringtones, privacy', async () => {
    await page.locator('.bottom-nav-btn', { hasText: 'You' }).click({ timeout: 5000 })
    await wait(1800)
    for (const t of ['Appearance', 'Notifications']) {
      await clickText(page, t, { timeout: 4000 }).catch(() => {})
      await wait(2600)
      await page.locator('.set-back').click({ timeout: 3000 }).catch(() => {})
      await wait(900)
    }
  }, 2000)
  await home(page)

  await caption(page, 'Amiko — chat your way')
  await wait(3500)
  await caption(page, '')
}

const done = (name) => console.log(`Saved: ${path.join(OUT, name)}`)

const runWeb = async () => {
  console.log('Recording the website…')
  const browser = await chromium.launch({ headless: false, args: ['--use-fake-ui-for-media-stream'] })
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: { dir: OUT, size: { width: 1280, height: 720 } } })
  const page = await ctx.newPage()
  await page.goto(URL)
  await tour(page, 'on the web')
  const vid = page.video()
  await ctx.close(); await browser.close()
  const p = await vid.path(); const to = path.join(OUT, 'amiko-web-demo.webm')
  fs.renameSync(p, to); done('amiko-web-demo.webm')
}

const runDesktop = async () => {
  console.log('Recording the Windows app…')
  if (!fs.existsSync(EXE)) { console.error(`Could not find Amiko.exe at ${EXE}\nSet AMIKO_EXE to its full path.`); return }
  const app = await _electron.launch({ executablePath: EXE, recordVideo: { dir: OUT, size: { width: 1180, height: 780 } } })
  const page = await app.firstWindow()
  await tour(page, 'for Windows')
  const vid = page.video()
  await app.close()
  const p = await vid.path(); const to = path.join(OUT, 'amiko-windows-demo.webm')
  fs.renameSync(p, to); done('amiko-windows-demo.webm')
}

if (mode === 'web' || mode === 'both') await runWeb()
if (mode === 'desktop' || mode === 'both') await runDesktop()
console.log('Finished. Tip: ffmpeg -i out/amiko-web-demo.webm -c:v libx264 -pix_fmt yuv420p amiko-web-demo.mp4 makes an mp4 for sharing.')
