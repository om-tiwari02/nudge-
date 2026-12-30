import { useContext, createContext, useEffect, useRef } from 'react'
import {
  X,
  BadgeCheck,
  Camera,
  MapPin,
  ShieldCheck,
  Ghost,
  Clock3,
  LockKeyhole,
  ChevronRight,
  ArrowLeft,
} from 'lucide-react'
export const AppContext = createContext({})
export const useApp = () => useContext(AppContext)
export async function api(action, params = {}) {
  const r = await fetch('/api', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...params }),
  })
  const data = await r.json()
  if (!r.ok) throw Error(data.error)
  return data
}
export function Logo() {
  return (
    <span className="logo">
      <img src="/nudge.svg" alt="" />
      nudge
    </span>
  )
}
export const time = (s) => [Math.floor(s / 60), s % 60].map((n) => String(n).padStart(2, '0')).join(':')
export const stamp = (t) =>
  new Date(t).toLocaleString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    day: 'numeric',
    month: 'short',
  })
export function Verified() {
  return (
    <BadgeCheck
      className="verified"
      size={19}
      fill="#409bff"
      stroke="white"
      aria-label="Verified"
      strokeWidth={2.3}
    />
  )
}
export function Avatar({ p, size = 48 }) {
  return <img className="avatar" src={p.avatar} alt="" width={size} height={size} />
}
export function Identity({ p, children }) {
  return (
    <div className="identity">
      <Avatar p={p} />
      <div>
        <b>
          {p.name || '@' + p.username} <Verified />
        </b>
        {children || (p.name && <small>@{p.username}</small>)}
      </div>
    </div>
  )
}
export const IconButton = ({ label, children, ...props }) => (
  <button type="button" className="icon" aria-label={label} title={label} {...props}>
    {children}
  </button>
)
export function Row({ icon: Icon, title, detail, children, onClick, danger }) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag className={'row ' + (danger ? 'danger' : '')} onClick={onClick}>
      {Icon && <Icon />}
      <span>
        <strong>{title}</strong>
        {detail && <small>{detail}</small>}
      </span>
      {children || (onClick && <ChevronRight size={18} />)}
    </Tag>
  )
}
export function Modal({ title, children, onClose, back }) {
  const dialog = useRef(null)
  useEffect(() => {
    const el = dialog.current
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={dialog}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === dialog.current) onClose()
      }}
    >
      <div className="modal">
        <div className="line modalTop">
          {back && (
            <IconButton label="Back" onClick={back}>
              <ArrowLeft />
            </IconButton>
          )}
          <h2>{title}</h2>
          <IconButton label="Close" onClick={onClose}>
            <X />
          </IconButton>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function Alert({ message }) {
  return message ? (
    <div role="alert" className="error">
      {message}
    </div>
  ) : null
}
export function Privacy() {
  const {
    data: { demo, contact },
  } = useApp()
  return (
    <div className="policy">
      <p>
        {demo
          ? 'Local preview with fictional people. Use test details only. There is no biometric verification or email delivery here.'
          : 'This service is for adults aged 18 and older.'}
      </p>
      <h3>Account and verification</h3>
      <p>
        We use your email to sign you in, a session cookie to keep you signed in, and your birth date and
        consent time for the age gate. Your chosen profile photo is stored separately from camera checks.{' '}
        {demo
          ? 'The camera preview stays on your device. No face template is created.'
          : 'A verification provider processes your live video and profile image for age estimation, liveness, face matching and photo quality. We retain an encrypted face template to detect duplicate accounts. We do not save the live clip.'}
      </p>
      <h3>Discovery and connections</h3>
      <p>
        When visible, your device sends a rounded location to match nearby members. Only the latest cell
        stays in memory until you hide or time runs out. A distance range is the same for everyone. We
        retain profile views for 24 hours to avoid repeats. Your photo and handle appear on cards and
        nudges. People viewing your nearby card and people you nudge can also open your bio. Only
        accepted friends can see your real name, life posts and stories. Stories expire after 24 hours.
      </p>
      <p>
        We store messages, request records, blocks, reports and preferences to deliver chats, limit
        contact and address abuse. A nudge reveals your card to its recipient even if you’re invisible.
        Reports include the reason and accounts involved.
      </p>
      <h3>Your choices</h3>
      <p>
        Hide anytime on Nearby. View or correct profile details in My profile. In Settings, withdraw
        consent by deleting your account. This removes your account, photos, posts, messages,
        relationships and any face template from the app. Others may have made copies.
      </p>
      <p>
        {contact
          ? 'For data access, corrections, nomination, deletion help or grievances, contact ' +
            contact +
            '.'
          : 'This local build has no public grievance desk. Contact the developer running this preview for help.'}{' '}
        You can also raise unresolved complaints with the Data Protection Board of India under the
        applicable process.
      </p>
    </div>
  )
}
export function Guide() {
  return (
    <>
      <Row
        icon={Ghost}
        title="Start in ghost mode"
        detail="Stay invisible and chat with friends. Turn on visibility to let people nearby find you."
      />
      <Row
        icon={Clock3}
        title="Choose your time"
        detail="Share for 15, 30 or 60 minutes. Hide again whenever you want."
      />
      <Row
        icon={MapPin}
        title="Meet up to five people"
        detail="Your exact position stays private. Refresh every 30 seconds, up to 10 times a day. Cards won’t repeat for 24 hours."
      />
      <Row
        icon={LockKeyhole}
        title="One nudge per pair"
        detail="Tap a photo to see a bio. Send up to 10 nudges a day. Accepting unlocks real names, posts and chat."
      />
      <Row
        icon={ShieldCheck}
        title="You’re in control"
        detail="Decline privately, block or report. A declined connection stays hidden."
      />
    </>
  )
}
export function Upload({ src, onChange, profile = false }) {
  const { fail } = useApp()
  async function select(e) {
    const f = e.target.files[0]
    e.target.value = ''
    if (!f) return
    try {
      if (f.size > 12000000 || !['image/png', 'image/jpeg', 'image/webp'].includes(f.type)) throw Error()
      const img = await createImageBitmap(f)
      const c = document.createElement('canvas'),
        s = Math.min(1, 1050 / Math.max(img.width, img.height))
      c.width = img.width * s
      c.height = img.height * s
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
      img.close()
      if (Math.min(c.width, c.height) < 128) throw Error()
      onChange(c.toDataURL('image/jpeg', 0.88))
    } catch {
      fail('Use a clear JPG, PNG or WebP under 12 MB, at least 128 pixels on both sides.')
    }
  }
  return (
    <label className="upload">
      {src ? (
        <img className={profile ? 'facePic' : 'postPic'} src={src} alt="Selected photo" />
      ) : (
        <Camera />
      )}
      <span>{src ? 'Change photo' : profile ? 'Choose profile photo' : 'Add an image'}</span>
      <input type="file" accept="image/jpeg,image/png,image/webp" onChange={select} />
    </label>
  )
}
