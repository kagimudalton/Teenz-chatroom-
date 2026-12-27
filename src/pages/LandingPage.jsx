import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getDownloads } from '../services/downloadService.js'
import '../styles/landing.css'

const FEATURES = [
  ['🔒', 'Private chats', 'One-to-one messages protected with end-to-end encryption.'],
  ['👥', 'Group chats', 'Chat with friends in groups and share photos, videos and voice notes.'],
  ['📞', 'Voice and video calls', 'Call your friends right from the app.'],
  ['🌈', 'Statuses', 'Share photos, video, text and music that last for a day.'],
  ['🌍', 'Public rooms', 'Meet new people in the rooms in Explore.'],
  ['✨', 'Lyra, a free AI helper', 'Get help with replies, ideas and homework.'],
  ['🎨', 'Make it yours', 'Themes, ringtones and privacy settings you control.'],
]

// Pictures and the video are real screens from the app. If a file is not there yet, that piece simply stays hidden.
const Shot = ({ src, alt, cap }) => {
  const [ok, setOk] = useState(true)
  if (!ok) return null
  return (
    <figure>
      <img src={src} alt={alt} width="270" height="585" loading="lazy" onError={() => setOk(false)} />
      <figcaption>{cap}</figcaption>
    </figure>
  )
}

const TourVideo = () => {
  const [ok, setOk] = useState(true)
  if (!ok) return null
  return (
    <video className="lp-video" controls muted loop playsInline preload="none" width="270" height="585" aria-label="A short tour of the Amiko app" onError={() => setOk(false)}>
      <source src="/landing/tour.webm" type="video/webm" onError={() => setOk(false)} />
      <source src="/landing/tour.mp4" type="video/mp4" />
    </video>
  )
}

const LandingPage = () => {
  const [dl, setDl] = useState(null)
  useEffect(() => { document.title = 'Amiko (formerly Teenz Chatroom) – Chat, Calls & Statuses'; getDownloads().then(setDl).catch(() => {}) }, [])

  return (
    <div className="lp">
      <main className="lp-main">
        <header className="lp-top">
          <img src="/logo.png" alt="Amiko logo" width="44" height="44" />
          <span className="lp-brand">Amiko</span>
          <nav aria-label="Account"><Link to="/login">Log in</Link></nav>
        </header>

        <section className="lp-hero">
          <h1>Amiko: chat, call and share your day</h1>
          <p>
            Amiko (formerly <strong>Teenz Chatroom</strong>) is a free chat app for friends. Send private messages,
            make voice and video calls, post statuses and get help from Lyra, a free AI helper.
          </p>
          <div className="lp-cta">
            <Link className="lp-btn" to="/signup">Create your account</Link>
            <Link className="lp-btn alt" to="/login">Log in</Link>
          </div>
        </section>

        <section aria-labelledby="lp-feat">
          <h2 id="lp-feat">What you can do on Amiko</h2>
          <ul className="lp-grid">
            {FEATURES.map(([ico, title, text]) => (
              <li key={title}><span aria-hidden="true">{ico}</span><b>{title}</b><p>{text}</p></li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="lp-see" id="lp-see-sec">
          <h2 id="lp-see">See Amiko in action</h2>
          <div className="lp-shots">
            <Shot src="/landing/list.jpg" alt="The Amiko chat list" cap="Your chats" />
            <Shot src="/landing/chat.jpg" alt="A conversation in Amiko" cap="Chat with friends" />
            <Shot src="/landing/status.jpg" alt="A status update in Amiko" cap="Share statuses" />
            <Shot src="/landing/lyra.jpg" alt="Lyra, the free AI helper in Amiko" cap="Ask Lyra, the free AI helper" />
            <Shot src="/landing/call.jpg" alt="An Amiko video call" cap="Voice and video calls" />
          </div>
          <TourVideo />
        </section>

        <section aria-labelledby="lp-get">
          <h2 id="lp-get">Get the app</h2>
          <p>Use Amiko in your browser, or install it on your phone or computer.</p>
          <div className="lp-cta">
            <a className="lp-btn alt" href={dl?.apk || 'https://github.com/kagimudalton/Teenz-chatroom-/releases/latest'} rel="noopener">Android{dl?.apkMb ? ` · ${dl.apkMb} MB` : ''}</a>
            <a className="lp-btn alt" href={dl?.exe || 'https://github.com/kagimudalton/Teenz-chatroom-/releases'} rel="noopener">Windows{dl?.exeMb ? ` · ${dl.exeMb} MB` : ''}</a>
          </div>
        </section>

        <footer className="lp-foot">Amiko, previously known as Teenz Chatroom.</footer>
      </main>
    </div>
  )
}

export default LandingPage
