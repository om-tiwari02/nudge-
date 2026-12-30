import { createRoot } from 'react-dom/client'
import { useState, useEffect, useRef } from 'react'
import { WifiOff, CircleAlert, LoaderCircle, CheckCircle2, ArrowRight } from 'lucide-react'
import { AppContext, api, Logo } from './ui'
import { Account } from './account'
import { Dashboard } from './dashboard'
import './style.css'

let boot
async function initial() {
  const result = await api('init')
  if (
    result.demo &&
    result.welcome &&
    !localStorage.getItem('welcome') &&
    location.pathname === '/' &&
    !location.search.includes('signup')
  )
    return api('demo')
  return result
}
function App() {
  const [data, setData] = useState(null),
    [error, fail] = useState(''),
    [busy, setBusy] = useState(false),
    [toast, setToast] = useState(''),
    [tick, setTick] = useState(Date.now())
  const [problem, setProblem] = useState(''),
    [offline, setOffline] = useState(!navigator.onLine)
  const shift = useRef(0),
    timer = useRef(),
    pending = useRef(false),
    latest = useRef(null)
  function say(message) {
    clearTimeout(timer.current)
    setToast(message)
    timer.current = setTimeout(() => setToast(''), 3500)
  }
  function commit(r) {
    const old = latest.current
    if (old && r.now < old.now) return
    if (
      old?.me?.id &&
      old.me.id === r.me?.id &&
      old.me.notify &&
      !old.nearby.length &&
      r.nearby.length
    ) {
      say('Someone new is nearby!')
      if (window.Notification?.permission === 'granted')
        try {
          new Notification('Nudge', { body: 'Someone new is nearby!' })
        } catch {}
    }
    latest.current = r
    shift.current = r.now - Date.now()
    setTick(Date.now())
    setData(r)
    setProblem('')
    if (r.me) document.documentElement.dataset.theme = r.me.theme
    else delete document.documentElement.dataset.theme
  }
  async function sync() {
    try {
      commit(await api('init'))
    } catch (e) {
      setProblem(e.message)
    }
  }
  async function task(fn) {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    fail('')
    try {
      await fn()
    } catch (e) {
      fail(e.message)
      if (e instanceof TypeError && !navigator.onLine) setOffline(true)
    } finally {
      pending.current = false
      setBusy(false)
    }
  }
  const logout = () =>
    task(async () => {
      localStorage.setItem('welcome', '1')
      commit(await api('logout'))
    })
  useEffect(() => {
    boot ??= initial()
    boot.then(commit).catch((e) => setProblem(e.message))
    const clock = setInterval(() => setTick(Date.now()), 1000)
    const on = () => {
        setOffline(false)
        sync()
      },
      off = () => setOffline(true)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      clearInterval(clock)
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])
  useEffect(() => {
    if (!data?.me) return
    const events = new EventSource('/events')
    events.onmessage = sync
    events.onopen = sync
    const timer = setInterval(sync, 45000)
    window.addEventListener('focus', sync)
    return () => {
      events.close()
      window.removeEventListener('focus', sync)
      clearInterval(timer)
    }
  }, [data?.me?.id])
  const now = tick + shift.current
  return (
    <AppContext.Provider value={{ data, now, error, fail, task, busy, commit, say, sync, logout }}>
      {offline || problem ? (
        <div className="account">
          <Logo />
          <div className="panel auth">
            {offline ? <WifiOff size={44} /> : <CircleAlert size={44} />}
            <h2>{offline ? 'No internet' : 'Couldn’t reach Nudge'}</h2>
            <p>
              {offline
                ? 'Reconnect to continue. Your visibility timer still runs while you’re offline.'
                : problem}
            </p>
            <button
              className="primary"
              onClick={() => {
                setOffline(!navigator.onLine)
                sync()
              }}
            >
              Try again <ArrowRight />
            </button>
          </div>
        </div>
      ) : !data ? (
        <div className="loading">
          <LoaderCircle className="spin" /> Opening Nudge…
        </div>
      ) : data.me ? (
        <Dashboard key={data.me.id} />
      ) : (
        <Account key={data.setup ? 'setup' : 'welcome'} />
      )}
      {toast && (
        <div className="toast" role="status">
          <CheckCircle2 />
          {toast}
        </div>
      )}
    </AppContext.Provider>
  )
}
createRoot(document.getElementById('root')).render(<App />)
