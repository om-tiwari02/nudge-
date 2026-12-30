import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Mail,
  MapPin,
  ScanFace,
  ShieldCheck,
  Eye,
  LockKeyhole,
} from 'lucide-react'
import { Alert, Logo, Privacy, Row, Upload, api, useApp, IconButton } from './ui'

const readData = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = reject
    reader.readAsDataURL(blob)
  })
function Face({ fields, update, done }) {
  const { data, error, fail, busy, task } = useApp()
  const video = useRef(),
    stream = useRef(),
    recorder = useRef()
  const [prompt, setPrompt] = useState(null),
    [recording, setRecording] = useState(false),
    [camera, setCamera] = useState(false)
  function stop() {
    stream.current?.getTracks().forEach((t) => t.stop())
    stream.current = null
  }
  useEffect(
    () => () => {
      if (recorder.current) recorder.current.onstop = null
      stop()
    },
    [],
  )
  async function start() {
    const r = await api('challenge', { dob: fields.dob, adult: fields.adult, consent: fields.consent })
    setPrompt(r.challenge)
    if (data.demo) return
    try {
      const input = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      })
      if (!video.current) {
        input.getTracks().forEach((t) => t.stop())
        return
      }
      stream.current = input
      video.current.srcObject = input
      setCamera(true)
    } catch {
      fail('Camera access is required. Allow it in browser settings, then try again.')
    }
  }
  function record() {
    if (!window.MediaRecorder) return fail('Please use a browser with video recording support.')
    const rec = new MediaRecorder(stream.current, { videoBitsPerSecond: 900000 })
    recorder.current = rec
    const parts = []
    rec.ondataavailable = (e) => parts.push(e.data)
    rec.onstop = async () => {
      stop()
      setRecording(false)
      setCamera(false)
      const clip = await readData(new Blob(parts, { type: rec.mimeType }))
      done({ clip, nonce: prompt.nonce })
    }
    rec.start()
    setRecording(true)
    setTimeout(() => {
      if (rec.state === 'recording') rec.stop()
    }, 4500)
  }
  return (
    <>
      <h2>Face verification</h2>
      <p>
        Use a clear, front-facing photo of just you, without sunglasses. This photo will appear on your
        card.
      </p>
      <Upload profile src={fields.photo} onChange={(photo) => update({ photo })} />
      {data.demo ? (
        <>
          <div className="notice">
            Demo only. Age estimation, liveness, photo matching and duplicate checks are simulated. Use a
            test photo.
          </div>
          <button
            className="link"
            onClick={() =>
              task(async () =>
                update({ photo: await readData(await (await fetch('/p14.webp')).blob()) }),
              )
            }
          >
            Use a sample photo
          </button>
        </>
      ) : (
        <>
          <video muted autoPlay playsInline hidden={!camera} ref={video} />
          <p>
            {camera
              ? 'Look straight ahead, blink, then turn your head to the ' + prompt.motion + '.'
              : 'We’ll record a short silent clip to check liveness and age, match your photo and prevent duplicate accounts.'}
          </p>
        </>
      )}
      <Alert message={error} />
      {data.demo ? (
        <button
          disabled={!fields.photo || busy}
          className="primary wide"
          onClick={() =>
            task(async () => {
              const r = await api('challenge', fields)
              done({ nonce: r.challenge.nonce })
            })
          }
        >
          <ScanFace />
          Continue in demo
        </button>
      ) : (
        <button
          className="primary wide"
          disabled={!fields.photo || busy || recording}
          onClick={() => (camera ? record() : task(start))}
        >
          <Camera />
          {recording ? 'Recording…' : camera ? 'Record 4.5 seconds' : 'Enable camera'}
        </button>
      )}
    </>
  )
}

export function Setup({ edit = false, finish }) {
  const { data, error, fail, busy, task, commit } = useApp()
  const me = edit ? data.me : null
  const [step, set] = useState(edit ? 'details' : 'age')
  const [fields, change] = useState({
    dob: '',
    adult: false,
    consent: false,
    username: me?.username || '',
    name: me?.name || '',
    bio: me?.bio || '',
  })
  const update = (patch) => change((old) => ({ ...old, ...patch }))
  function go(s) {
    fail('')
    set(s)
  }
  const input = (k) => ({ value: fields[k], onChange: (e) => update({ [k]: e.target.value }) })
  const check = (k) => ({ checked: fields[k], onChange: (e) => update({ [k]: e.target.checked }) })
  const locked = me?.nextChange > Date.now()
  if (step === 'policy')
    return (
      <>
        <Privacy />
        <button className="secondary wide" onClick={() => go('age')}>
          Back to consent
        </button>
      </>
    )
  if (step === 'age')
    return (
      <>
        <h2>Age & consent</h2>
        <label>
          Date of birth
          <input type="date" required {...input('dob')} />
        </label>
        <label className="check">
          <input type="checkbox" {...check('adult')} />I confirm I’m 18 or older.
        </label>
        <Row
          icon={Camera}
          title="Camera and face check"
          detail={
            data.demo
              ? 'Simulated here. No video or face template is collected.'
              : 'A provider checks your live video and photo. We keep an encrypted template for uniqueness and the chosen profile photo, not the video.'
          }
        />
        <Row
          icon={MapPin}
          title="Optional location"
          detail="Only while visible. We use a temporary rounded area and never show your exact location."
        />
        <Row
          icon={LockKeyhole}
          title="Your data"
          detail="We store your account details, connections, posts and messages. People nearby and anyone you nudge can see your photo, username and bio. Withdraw consent by deleting your account in Settings."
        />
        <button className="link" onClick={() => go('policy')}>
          Read privacy policy
        </button>
        <label className="check">
          <input type="checkbox" {...check('consent')} />I consent to the account and verification
          processing described above.
        </label>
        <Alert message={error} />
        <button
          className="primary wide"
          disabled={busy || !fields.dob || !fields.adult || !fields.consent}
          onClick={() =>
            task(async () => {
              await api('challenge', fields)
              go('face')
            })
          }
        >
          Continue <ArrowRight />
        </button>
      </>
    )
  if (step === 'face')
    return (
      <>
        {!busy && (
          <button className="link" onClick={() => go(edit ? 'details' : 'age')}>
            <ArrowLeft size={16} />
            Back
          </button>
        )}
        <Face
          fields={fields}
          update={update}
          done={(result) => {
            update(result)
            go('details')
          }}
        />
      </>
    )
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        task(async () => {
          const result = await api('profile', fields)
          commit(result)
          finish?.()
        })
      }}
    >
      {!edit && <h2>Make it yours</h2>}
      <button className="avatarEdit" type="button" onClick={() => go('face')}>
        <img src={fields.photo || me?.avatar} className="facePic" alt="Profile" />
        <Camera size={16} /> Change photo
      </button>
      <label>
        Username
        <input
          {...input('username')}
          required
          minLength={2}
          maxLength={20}
          placeholder="your.handle"
          autoComplete="username"
        />
      </label>
      <label>
        Real name
        <input
          {...input('name')}
          required
          minLength={2}
          maxLength={60}
          disabled={locked}
          placeholder="Your full name"
        />
        <small>
          {locked
            ? 'You can change this again on ' + new Date(me.nextChange).toLocaleDateString('en-IN')
            : 'You can change your name once every six months.'}
        </small>
      </label>
      <label>
        Bio
        <textarea {...input('bio')} maxLength={180} placeholder="A little about you…" rows={3} />
        <small>
          People nearby and anyone you nudge can open your bio. Keep personal contact details private.
        </small>
      </label>
      <Alert message={error} />
      <button className="primary wide" disabled={busy}>
        {busy ? 'Saving…' : edit ? 'Save changes' : 'Finish setup'}
      </button>
    </form>
  )
}

export function Account() {
  const { data, task, busy, error, fail, commit, logout, now } = useApp()
  const [step, set] = useState('welcome'),
    [email, setEmail] = useState(''),
    [code, setCode] = useState(''),
    [sent, setSent] = useState({})
  const [deleting, confirmDelete] = useState(false)
  const timer = Math.max(0, Math.ceil((sent.resend - now) / 1000))
  function go(page) {
    fail('')
    set(page)
  }
  function send() {
    task(async () => {
      const res = await api('otp', { email })
      setSent(res)
      setCode('')
      go('otp')
    })
  }
  return (
    <div className="account">
      <Logo />
      <div className="panel auth">
        {data.banned ? (
          <>
            <h2>Account suspended</h2>
            <p>
              This account has been suspended following multiple reports.{' '}
              {data.contact && 'Contact ' + data.contact + ' for help.'}
            </p>
          </>
        ) : data.setup ? (
          <Setup />
        ) : step === 'privacy' ? (
          <>
            <Privacy />
            <button className="secondary wide" onClick={() => go('welcome')}>
              Back
            </button>
          </>
        ) : step === 'welcome' ? (
          <>
            <div className="cover" />
            <h1>A little nudge.</h1>
            <p>Meet people nearby, one hello at a time.</p>
            <button className="primary wide" onClick={() => go('email')}>
              Continue with email <ArrowRight />
            </button>
            {data.demo && (
              <button
                className="secondary wide"
                disabled={busy}
                onClick={() => task(async () => commit(await api('demo')))}
              >
                <Eye />
                Explore the demo
              </button>
            )}
            <button className="link" onClick={() => go('privacy')}>
              <ShieldCheck size={17} />
              Privacy policy
            </button>
          </>
        ) : (
          <>
            <IconButton label="Back" onClick={() => go(step === 'otp' ? 'email' : 'welcome')}>
              <ArrowLeft />
            </IconButton>
            {step === 'email' ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  send()
                }}
              >
                <h2>Sign up or log in</h2>
                <p>
                  {data.demo
                    ? 'Local preview. Use a fictional email. Your code will appear here.'
                    : 'We’ll email you a six-digit code.'}
                </p>
                <label>
                  Email address
                  <input
                    autoFocus
                    type="email"
                    required
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </label>
                <button className="primary wide" disabled={busy}>
                  <Mail />
                  Get code
                </button>
              </form>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  task(async () => commit(await api('login', { email, code })))
                }}
              >
                <h2>Enter your code</h2>
                <p>Use the six-digit code for {email}.</p>
                {sent.preview && (
                  <div className="notice">
                    Demo code <strong>{sent.preview}</strong>
                  </div>
                )}
                <input
                  autoFocus
                  className="code"
                  inputMode="numeric"
                  aria-label="Six-digit code"
                  autoComplete="one-time-code"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                />
                <button className="primary wide" disabled={busy || code.length !== 6}>
                  Verify email
                </button>
                <button className="link" type="button" disabled={timer > 0 || busy} onClick={send}>
                  {timer > 0 ? 'Resend in ' + timer + 's' : 'Resend code'}
                </button>
              </form>
            )}
          </>
        )}
        {!data.setup && <Alert message={error} />}
        {(data.setup || data.banned) && (
          <>
            <button className="link" onClick={logout}>
              Sign out
            </button>
            {deleting ? (
              <div className="notice">
                Delete this account and all data permanently?
                <div className="group">
                  <button className="link" onClick={() => confirmDelete(false)}>
                    Cancel
                  </button>
                  <button
                    className="link danger"
                    onClick={() =>
                      task(async () => {
                        localStorage.setItem('welcome', '1')
                        commit(await api('delete'))
                      })
                    }
                  >
                    Yes, delete
                  </button>
                </div>
              </div>
            ) : (
              <button
                className="link danger"
                style={{ marginLeft: 20 }}
                onClick={() => confirmDelete(true)}
              >
                Delete account
              </button>
            )}
          </>
        )}
      </div>
    </div>
  )
}
