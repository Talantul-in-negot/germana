/**
 * The little 3D robot (ported from the Romanian app). three.js is loaded lazily; when WebGL is
 * unavailable the caller's `fallback` (the zone animal) is shown instead.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { AnimalMood } from '../art'

type BotMood = 'ok' | 'happy' | 'worry'
const botMood = (m: AnimalMood): BotMood => (m === 'happy' || m === 'celebrate' ? 'happy' : m === 'encourage' ? 'worry' : 'ok')

interface BotHandle {
  el: HTMLCanvasElement
  setMood: (m: BotMood) => void
  hop: (t: number) => void
  look: (x: number, y: number) => void
  tick: (t: number) => void
  dispose: () => void
}

async function makeBot(w: number, h: number): Promise<BotHandle | null> {
  const T = await import('three')
  let ren: InstanceType<typeof T.WebGLRenderer>
  try {
    ren = new T.WebGLRenderer({ antialias: true, alpha: true })
  } catch {
    return null
  }
  ren.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
  ren.setSize(w, h)
  const scene = new T.Scene()
  const cam = new T.PerspectiveCamera(28, w / h, 0.1, 50)
  cam.position.set(0, 0.35, 7.2)
  cam.lookAt(0, 0.15, 0)
  // light intensities ×π: three ≥ r155 dropped the legacy light scaling the original was tuned for
  scene.add(new T.HemisphereLight(0xffffff, 0x5a6a85, 0.9 * Math.PI))
  const key = new T.DirectionalLight(0xffffff, 0.9 * Math.PI)
  key.position.set(-3, 4, 5)
  scene.add(key)
  const rim = new T.DirectionalLight(0x9cc8ff, 0.6 * Math.PI)
  rim.position.set(3, 1, -3)
  scene.add(rim)

  const std = (c: number, r: number, m = 0) => new T.MeshStandardMaterial({ color: c, roughness: r, metalness: m })
  const g = new T.Group()
  scene.add(g)
  const head = new T.Group()
  g.add(head)
  const shell = new T.Mesh(new T.SphereGeometry(1, 40, 30), std(0x3f86d8, 0.32, 0.15))
  shell.scale.set(1.08, 0.95, 0.92)
  head.add(shell)
  const screen = new T.Mesh(new T.SphereGeometry(1, 40, 30), std(0x0f2440, 0.18, 0.3))
  screen.scale.set(0.8, 0.6, 0.42)
  screen.position.set(0, 0.02, 0.6)
  head.add(screen)
  const glow = new T.MeshStandardMaterial({ color: 0x8ff0ff, emissive: 0x4fdcff, emissiveIntensity: 1.1, roughness: 0.3 })
  const eyes = [-0.3, 0.3].map((x) => {
    const e = new T.Mesh(new T.SphereGeometry(1, 24, 18), glow)
    e.scale.set(0.12, 0.17, 0.06)
    e.position.set(x, 0.08, 1.0)
    head.add(e)
    return e
  })
  const mouth = new T.Mesh(new T.TorusGeometry(0.15, 0.035, 12, 32, Math.PI), glow)
  mouth.position.set(0, -0.2, 1.0)
  mouth.rotation.z = Math.PI
  head.add(mouth)
  for (const s of [-1, 1]) {
    const ear = new T.Mesh(new T.CylinderGeometry(0.2, 0.2, 0.14, 24), std(0x1c4f8f, 0.35, 0.2))
    ear.rotation.z = Math.PI / 2
    ear.position.set(s * 1.07, 0.02, 0)
    head.add(ear)
  }
  const stalk = new T.Mesh(new T.CylinderGeometry(0.035, 0.035, 0.42, 16), std(0x1c4f8f, 0.4))
  stalk.position.y = 1.08
  head.add(stalk)
  const tipMat = new T.MeshStandardMaterial({ color: 0xffd54f, emissive: 0xffb300, emissiveIntensity: 0.8, roughness: 0.3 })
  const tip = new T.Mesh(new T.SphereGeometry(0.13, 24, 18), tipMat)
  tip.position.y = 1.34
  head.add(tip)
  const arms = [-1, 1].map((s) => {
    const a = new T.Mesh(new T.SphereGeometry(1, 24, 18), std(0x2f6fb8, 0.35, 0.1))
    a.scale.set(0.16, 0.24, 0.16)
    a.position.set(s * 1.0, -0.62, 0.15)
    g.add(a)
    return a
  })

  let mood: BotMood = 'ok'
  let hopAt = -9
  let lookX = 0
  let lookY = 0
  const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  const self: BotHandle = {
    el: ren.domElement,
    setMood(m) {
      mood = m
      tipMat.color.set(m === 'worry' ? 0xff8a65 : 0xffd54f)
      tipMat.emissive.set(m === 'worry' ? 0xff5722 : 0xffb300)
      mouth.scale.set(m === 'happy' ? 1.7 : 1, m === 'happy' ? 1.7 : 1, 1)
      mouth.position.y = m === 'happy' ? -0.24 : -0.2
    },
    hop(t) {
      hopAt = t
    },
    look(x, y) {
      lookX = x
      lookY = y
    },
    tick(t) {
      const a = still ? 0 : 1
      const dt = t - hopAt
      const hop = dt < 0.6 ? Math.sin((dt / 0.6) * Math.PI) * 0.35 : 0
      const cheer = mood === 'happy' && dt < 2.2 ? (dt / 2.2) * Math.PI * 2 : 0
      g.position.y = a * (Math.sin(t * 1.8) * 0.07 + hop)
      g.rotation.y = a * (Math.sin(t * 0.6) * 0.2 + lookX * 0.75) + cheer * a
      head.rotation.x = a * lookY * 0.5
      head.rotation.z = a * (mood === 'worry' ? Math.sin(t * 1.3) * 0.08 : Math.sin(t * 0.9) * 0.04)
      const blink = t % 4.3 < 0.13 ? 0.15 : 1
      eyes.forEach((e, i) => {
        e.scale.y = 0.17 * blink
        e.position.x = (i ? 0.3 : -0.3) + a * lookX * 0.1
        e.position.y = 0.08 - a * lookY * 0.08
      })
      arms.forEach((arm, i) => {
        arm.rotation.z = a * (mood === 'happy' && dt < 2.2 ? (i ? -1 : 1) * Math.sin(t * 9) * 0.6 : Math.sin(t * 1.8 + i) * 0.15)
      })
      tipMat.emissiveIntensity = 0.6 + 0.4 * Math.sin(t * 3.5)
      ren.render(scene, cam)
    },
    dispose() {
      scene.traverse((o) => {
        const m = o as import('three').Mesh
        if (m.geometry) m.geometry.dispose()
        const mat = m.material
        if (mat) (Array.isArray(mat) ? mat : [mat]).forEach((x) => x.dispose())
      })
      ren.dispose()
    },
  }
  return self
}

/** Renders the robot into a `w`×`h` box; `mood` makes it hop (and cheer / worry). */
export function Bot3D({ mood, w = 48, h = 53, fallback }: { mood: AnimalMood; w?: number; h?: number; fallback: ReactNode }) {
  const host = useRef<HTMLDivElement>(null)
  const bot = useRef<BotHandle | null>(null)
  const clock = useRef<() => number>(() => 0)
  const [failed, setFailed] = useState(false)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let dead = false
    let raf = 0
    const t0 = performance.now()
    clock.current = () => (performance.now() - t0) / 1000
    makeBot(w, h)
      .then((b) => {
        if (!b) return setFailed(true)
        if (dead || !host.current) return b.dispose()
        bot.current = b
        host.current.replaceChildren(b.el)
        b.el.style.display = 'block'
        setReady(true)
        const loop = () => {
          if (!document.hidden) b.tick(clock.current())
          raf = requestAnimationFrame(loop)
        }
        loop()
      })
      .catch(() => setFailed(true))
    return () => {
      dead = true
      cancelAnimationFrame(raf)
      bot.current?.dispose()
      bot.current = null
    }
  }, [w, h])

  // the eyes and head follow the finger / mouse
  useEffect(() => {
    const aim = (e: PointerEvent) => {
      const b = bot.current
      const r = host.current?.getBoundingClientRect()
      if (!b || !r || r.width === 0) return
      b.look(Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / 350)), Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / 300)))
    }
    window.addEventListener('pointermove', aim, { passive: true })
    window.addEventListener('pointerdown', aim, { passive: true })
    return () => {
      window.removeEventListener('pointermove', aim)
      window.removeEventListener('pointerdown', aim)
    }
  }, [])

  useEffect(() => {
    const b = bot.current
    if (!b) return
    b.setMood(botMood(mood))
    if (mood !== 'idle') b.hop(clock.current())
  }, [mood])

  if (failed) return <>{fallback}</>
  return (
    <>
      {!ready && fallback}
      <div ref={host} style={{ width: w, height: h, display: ready ? 'block' : 'none' }} data-testid="bot3d" />
    </>
  )
}
