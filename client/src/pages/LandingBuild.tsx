import { useEffect, useRef, type ReactNode } from 'react'
import { progressFromPanels, sectionDrifted, type PanelPos } from './landingBuildMath'

/* Scroll-driven construction scene. The dashed outline is the projeto (what was
   budgeted); bricks are what got built (what was spent). Scroll progress through
   the section lays them, course by course, while a crane carries each one. */

const W = 600
const H = 660
const GROUND = 600
const BX0 = 100
const STEP = 31
const BW = 28
const COLS = 13
const BX1 = BX0 + COLS * STEP - 3
const CH = 15
const BH = 12
const COURSES = 12

const FOUND_TOP = GROUND - 22
const WALL1_TOP = FOUND_TOP - COURSES * CH
const SLAB1_TOP = WALL1_TOP - 14
const WALL2_TOP = SLAB1_TOP - COURSES * CH
const BEAM_TOP = WALL2_TOP - 12
const APEX = BEAM_TOP - 92
const MID = (BX0 + BX1) / 2

const C = {
  ink: '#0e1f39',
  muted: '#5a6676',
  brick: ['#a73a1b', '#9a3519', '#b2441f', '#8c2f1b', '#a9401c'],
  tile: '#c4521f',
  tileDark: '#a9441a',
  concrete: '#a2abb5',
  concreteDark: '#8a949f',
  mortar: '#d3d9df',
  glass: '#22385a',
  light: '#fcba43',
  door: '#5b2a17',
  amberLine: '#d75a21',
}

type Opening = { c0: number; c1: number; r0: number; r1: number }
const GROUND_OPENINGS: Opening[] = [
  { c0: 1, c1: 2, r0: 4, r1: 8 },
  { c0: 5, c1: 7, r0: 0, r1: 8 },
  { c0: 10, c1: 11, r0: 4, r1: 8 },
]
const UPPER_OPENINGS: Opening[] = [
  { c0: 1, c1: 2, r0: 3, r1: 8 },
  { c0: 5, c1: 7, r0: 3, r1: 8 },
  { c0: 10, c1: 11, r0: 3, r1: 8 },
]

type Piece = { x: number; y: number; w: number; h: number; color: string; lintel?: boolean }

const ox = (c: number) => BX0 + c * STEP
const oxEnd = (c: number) => BX0 + (c + 1) * STEP - 3

function subtract(x0: number, x1: number, holes: Array<[number, number]>): Array<[number, number]> {
  let segs: Array<[number, number]> = [[x0, x1]]
  for (const [h0, h1] of holes) {
    segs = segs.flatMap(([a, b]): Array<[number, number]> => {
      if (h1 <= a || h0 >= b) return [[a, b]]
      const out: Array<[number, number]> = []
      if (h0 - a > 3) out.push([a, h0])
      if (b - h1 > 3) out.push([h1, b])
      return out
    })
  }
  return segs
}

function wall(top: number, openings: Opening[], seed: number): Piece[] {
  const pieces: Piece[] = []
  for (let r = 0; r < COURSES; r++) {
    const y = top + (COURSES - 1 - r) * CH
    const holes: Array<[number, number]> = []
    const lintels: Array<[number, number]> = []
    for (const o of openings) {
      if (r >= o.r0 && r <= o.r1) holes.push([ox(o.c0) - 1.5, oxEnd(o.c1) + 1.5])
      if (r === o.r1 + 1) lintels.push([ox(o.c0) - 12, oxEnd(o.c1) + 12])
    }
    const blocked = [...holes, ...lintels]
    const raw: Array<[number, number]> = []
    if (r % 2 === 0) {
      for (let c = 0; c < COLS; c++) raw.push([ox(c), ox(c) + BW])
    } else {
      raw.push([BX0, BX0 + BW / 2 - 1.5])
      for (let c = 0; c < COLS - 1; c++) raw.push([BX0 + STEP / 2 + c * STEP, BX0 + STEP / 2 + c * STEP + BW])
      raw.push([BX1 - BW / 2 + 1.5, BX1])
    }
    // lintels are laid with the course they sit in, before its bricks
    for (const [a, b] of lintels) pieces.push({ x: a, y, w: b - a, h: BH, color: C.concrete, lintel: true })
    raw.forEach(([a, b], i) => {
      for (const [s0, s1] of subtract(a, b, blocked)) {
        const k = (seed + r * 17 + i * 7) % C.brick.length
        pieces.push({ x: s0, y, w: s1 - s0, h: BH, color: C.brick[k] })
      }
    })
  }
  return pieces
}

const WALL1 = wall(WALL1_TOP, GROUND_OPENINGS, 0)
const WALL2 = wall(WALL2_TOP, UPPER_OPENINGS, 3)

const WINDOWS = [
  ...GROUND_OPENINGS.filter((o) => o.r0 > 0).map((o) => ({ o, top: WALL1_TOP })),
  ...UPPER_OPENINGS.map((o) => ({ o, top: WALL2_TOP })),
]
const DOOR = GROUND_OPENINGS.find((o) => o.r0 === 0)!

function openingRect(o: Opening, top: number) {
  const x = ox(o.c0) - 1.5
  const w = oxEnd(o.c1) + 1.5 - x
  const y = top + (COURSES - 1 - o.r1) * CH
  const h = (o.r1 - o.r0 + 1) * CH - 3
  return { x, y, w, h }
}

/* Phase ranges inside overall progress 0..1 */
const PH = {
  found: [0.03, 0.19],
  wall1: [0.23, 0.4],
  slab1: [0.4, 0.44],
  wall2: [0.46, 0.62],
  beam: [0.62, 0.66],
  roof: [0.68, 0.86],
  finish: [0.9, 0.99],
} as const

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const phase = (p: number, [a, b]: readonly [number, number]) => clamp((p - a) / (b - a))
const easeOut = (t: number) => 1 - Math.pow(1 - t, 4)

const PHASE_LABELS: Array<[number, string]> = [
  [0, 'Projeto aprovado'],
  [PH.found[0], 'Fundação'],
  [PH.wall1[0], 'Alvenaria do térreo'],
  [PH.slab1[0], 'Laje do térreo'],
  [PH.wall2[0], 'Alvenaria do 1º pavimento'],
  [PH.beam[0], 'Laje de cobertura'],
  [PH.roof[0], 'Telhado'],
  [PH.finish[0], 'Acabamento'],
  [PH.finish[1], 'Obra entregue'],
]

function drawScene(ctx: CanvasRenderingContext2D, p: number) {
  ctx.clearRect(0, 0, W, H)

  // earth, in section hatching
  ctx.save()
  ctx.strokeStyle = C.ink
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(10, GROUND)
  ctx.lineTo(W - 10, GROUND)
  ctx.stroke()
  ctx.globalAlpha = 0.25
  ctx.lineWidth = 1
  ctx.beginPath()
  for (let x = 14; x < W - 10; x += 10) {
    ctx.moveTo(x, GROUND + 4)
    ctx.lineTo(x - 8, GROUND + 14)
  }
  ctx.stroke()
  ctx.restore()

  const done = p >= PH.finish[1]
  drawBlueprint(ctx, done ? 0.14 : 0.42)
  drawLevels(ctx, p)

  // foundation (baldrame): rises out of the ground
  const f = easeOut(phase(p, PH.found))
  if (f > 0) {
    const h = 22 * f
    ctx.fillStyle = C.concrete
    ctx.fillRect(BX0 - 10, GROUND - h, BX1 - BX0 + 20, h)
    ctx.fillStyle = C.concreteDark
    ctx.fillRect(BX0 - 10, GROUND - h, BX1 - BX0 + 20, 3)
  }

  let target = { x: MID, y: FOUND_TOP - 10 }
  target = layPieces(ctx, WALL1, phase(p, PH.wall1)) ?? target
  if (phase(p, PH.wall1) >= 1) target = { x: MID, y: SLAB1_TOP }
  slab(ctx, SLAB1_TOP, 14, phase(p, PH.slab1))
  const t2 = layPieces(ctx, WALL2, phase(p, PH.wall2))
  if (t2) target = t2
  if (phase(p, PH.wall2) >= 1) target = { x: MID, y: BEAM_TOP }
  slab(ctx, BEAM_TOP, 12, phase(p, PH.beam))
  const r = phase(p, PH.roof)
  if (r > 0) target = roof(ctx, r)

  finish(ctx, phase(p, PH.finish))
  crane(ctx, done || p < PH.found[0] ? { x: 470, y: 150 } : target)
}

function drawBlueprint(ctx: CanvasRenderingContext2D, alpha: number) {
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.strokeStyle = C.ink
  ctx.lineWidth = 1.25
  ctx.setLineDash([5, 5])
  ctx.strokeRect(BX0 - 10, FOUND_TOP, BX1 - BX0 + 20, 22)
  ctx.strokeRect(BX0, WALL1_TOP, BX1 - BX0, FOUND_TOP - WALL1_TOP)
  ctx.strokeRect(BX0 - 12, SLAB1_TOP, BX1 - BX0 + 24, 14)
  ctx.strokeRect(BX0, WALL2_TOP, BX1 - BX0, SLAB1_TOP - WALL2_TOP)
  ctx.strokeRect(BX0 - 12, BEAM_TOP, BX1 - BX0 + 24, 12)
  ctx.beginPath()
  ctx.moveTo(BX0 - 34, BEAM_TOP)
  ctx.lineTo(MID, APEX)
  ctx.lineTo(BX1 + 34, BEAM_TOP)
  ctx.stroke()
  for (const { o, top } of [...WINDOWS, { o: DOOR, top: WALL1_TOP }]) {
    const q = openingRect(o, top)
    ctx.strokeRect(q.x, q.y, q.w, q.h)
  }
  ctx.restore()
}

function drawLevels(ctx: CanvasRenderingContext2D, p: number) {
  const levels: Array<[number, string, number]> = [
    [FOUND_TOP, '+0,00', PH.found[1]],
    [SLAB1_TOP, '+3,00', PH.slab1[1]],
    [BEAM_TOP, '+6,00', PH.beam[1]],
    [APEX, '+7,40', PH.roof[1]],
  ]
  const x = 18
  ctx.save()
  ctx.font = '600 12px Archivo, system-ui, sans-serif'
  ctx.textBaseline = 'middle'
  for (const [y, label, at] of levels) {
    const reached = p >= at
    ctx.fillStyle = reached ? C.amberLine : C.muted
    ctx.strokeStyle = reached ? C.amberLine : C.muted
    ctx.globalAlpha = reached ? 1 : 0.6
    ctx.beginPath()
    ctx.moveTo(x, y - 7)
    ctx.lineTo(x + 10, y - 7)
    ctx.lineTo(x + 5, y)
    ctx.closePath()
    ctx.fill()
    ctx.lineWidth = 1
    ctx.setLineDash([2, 3])
    ctx.beginPath()
    ctx.moveTo(x + 14, y)
    ctx.lineTo(BX0 - 16, y)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.fillText(label, x + 14, y - 9)
  }
  ctx.restore()
}

function layPieces(ctx: CanvasRenderingContext2D, pieces: Piece[], f: number) {
  if (f <= 0) return null
  const n = f * pieces.length
  const full = Math.floor(n)
  for (let i = 0; i < Math.min(full, pieces.length); i++) piece(ctx, pieces[i], 0, 1)
  if (full < pieces.length) {
    const t = easeOut(n - full)
    const pc = pieces[full]
    const dy = -(1 - t) * 34
    piece(ctx, pc, dy, t)
    return { x: pc.x + pc.w / 2, y: pc.y + dy }
  }
  return null
}

function piece(ctx: CanvasRenderingContext2D, pc: Piece, dy: number, alpha: number) {
  ctx.globalAlpha = alpha
  ctx.fillStyle = pc.color
  ctx.fillRect(pc.x, pc.y + dy, pc.w, pc.h)
  if (!pc.lintel) {
    ctx.fillStyle = 'rgba(255,255,255,0.10)'
    ctx.fillRect(pc.x, pc.y + dy, pc.w, 2)
  }
  ctx.globalAlpha = 1
}

function slab(ctx: CanvasRenderingContext2D, top: number, h: number, f: number) {
  if (f <= 0) return
  const w = (BX1 - BX0 + 24) * easeOut(f)
  ctx.fillStyle = C.concrete
  ctx.fillRect(BX0 - 12, top, w, h)
  ctx.fillStyle = C.concreteDark
  ctx.fillRect(BX0 - 12, top + h - 3, w, 3)
}

function roof(ctx: CanvasRenderingContext2D, f: number) {
  const rows = 9
  const rowH = (BEAM_TOP - APEX) / rows
  const n = f * rows
  let target = { x: MID, y: APEX }
  for (let i = 0; i < rows; i++) {
    const t = clamp(n - i)
    if (t <= 0) break
    const yB = BEAM_TOP - i * rowH
    const yT = yB - rowH
    const half = (y: number) => ((y - APEX) / (BEAM_TOP - APEX)) * (MID - (BX0 - 34))
    const hb = half(yB)
    const ht = half(yT)
    const a = easeOut(t)
    ctx.globalAlpha = a
    ctx.fillStyle = i % 2 ? C.tileDark : C.tile
    ctx.beginPath()
    ctx.moveTo(MID - hb, yB)
    ctx.lineTo(MID + hb, yB)
    ctx.lineTo(MID + ht, yT)
    ctx.lineTo(MID - ht, yT)
    ctx.closePath()
    ctx.fill()
    // tile joints
    ctx.strokeStyle = 'rgba(0,0,0,0.14)'
    ctx.lineWidth = 1
    ctx.beginPath()
    for (let x = MID - hb + (i % 2 ? 9 : 0); x < MID + hb; x += 18) {
      ctx.moveTo(x, yB)
      ctx.lineTo(x + (MID - x) * (rowH / (yB - APEX)), yT)
    }
    ctx.stroke()
    ctx.globalAlpha = 1
    target = { x: MID, y: yT }
  }
  return target
}

function finish(ctx: CanvasRenderingContext2D, f: number) {
  if (f <= 0) return
  const glass = clamp(f / 0.35)
  WINDOWS.forEach(({ o, top }, i) => {
    const q = openingRect(o, top)
    ctx.globalAlpha = glass
    ctx.fillStyle = C.glass
    ctx.fillRect(q.x + 2, q.y + 2, q.w - 4, q.h - 4)
    const lit = clamp((f - 0.4 - i * 0.1) / 0.12)
    if (lit > 0) {
      ctx.globalAlpha = lit
      ctx.fillStyle = C.light
      ctx.fillRect(q.x + 5, q.y + 5, q.w - 10, q.h - 10)
    }
    ctx.globalAlpha = glass
    ctx.fillStyle = C.mortar
    ctx.fillRect(q.x + q.w / 2 - 1, q.y + 2, 2, q.h - 4)
    ctx.globalAlpha = 1
  })
  const d = openingRect(DOOR, WALL1_TOP)
  ctx.globalAlpha = clamp((f - 0.2) / 0.3)
  ctx.fillStyle = C.door
  ctx.fillRect(d.x + 8, d.y + 3, d.w - 16, d.h - 3)
  ctx.fillStyle = C.light
  ctx.beginPath()
  ctx.arc(d.x + d.w - 16, d.y + d.h / 2 + 10, 2.5, 0, Math.PI * 2)
  ctx.fill()
  ctx.globalAlpha = 1
}

function crane(ctx: CanvasRenderingContext2D, target: { x: number; y: number }) {
  const mastX = 560
  const jibY = 46
  ctx.save()
  ctx.strokeStyle = C.ink
  ctx.lineWidth = 1.5
  // mast lattice
  ctx.beginPath()
  ctx.moveTo(mastX - 7, GROUND)
  ctx.lineTo(mastX - 7, jibY)
  ctx.moveTo(mastX + 7, GROUND)
  ctx.lineTo(mastX + 7, jibY)
  for (let y = GROUND; y > jibY + 14; y -= 14) {
    ctx.moveTo(mastX - 7, y)
    ctx.lineTo(mastX + 7, y - 14)
  }
  ctx.stroke()
  // jib + counter-jib
  ctx.beginPath()
  ctx.moveTo(60, jibY)
  ctx.lineTo(W - 6, jibY)
  ctx.moveTo(60, jibY + 8)
  ctx.lineTo(mastX - 7, jibY + 8)
  for (let x = 60; x < mastX - 14; x += 16) {
    ctx.moveTo(x, jibY + 8)
    ctx.lineTo(x + 8, jibY)
    ctx.lineTo(x + 16, jibY + 8)
  }
  ctx.moveTo(mastX, jibY)
  ctx.lineTo(mastX, jibY - 26)
  ctx.lineTo(80, jibY)
  ctx.moveTo(mastX, jibY - 26)
  ctx.lineTo(W - 6, jibY)
  ctx.stroke()
  ctx.fillStyle = C.ink
  ctx.fillRect(W - 26, jibY + 2, 20, 16)
  ctx.fillStyle = C.amberLine
  ctx.fillRect(mastX - 12, jibY + 10, 24, 16)
  // trolley, cable, hook
  const tx = clamp(target.x, 70, mastX - 20)
  const hookY = Math.max(jibY + 30, target.y - 20)
  ctx.fillStyle = C.ink
  ctx.fillRect(tx - 7, jibY + 8, 14, 6)
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(tx, jibY + 14)
  ctx.lineTo(tx, hookY)
  ctx.stroke()
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(tx, hookY + 5, 5, -Math.PI / 2, Math.PI * 0.9)
  ctx.stroke()
  ctx.restore()
}

/* ── Meter numbers ────────────────────────────────────────────────────────── */
const CONTRACT = 486200
const PLANNED = 391500
const FINAL_COST = 395281.4
const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

export type Chapter = { level: string; title: string; text: ReactNode; aside: ReactNode }

export function LandingBuild({ chapters }: { chapters: Chapter[] }) {
  const sectionRef = useRef<HTMLElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const meterRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const section = sectionRef.current
    const canvas = canvasRef.current
    const meter = meterRef.current
    if (!section || !canvas || !meter) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    const panels = Array.from(section.querySelectorAll<HTMLElement>('[data-chapter]'))
    const phaseEl = meter.querySelector<HTMLElement>('[data-phase]')!
    const costEl = meter.querySelector<HTMLElement>('[data-cost]')!
    const barEl = meter.querySelector<HTMLElement>('[data-bar]')!
    const recvEl = meter.querySelector<HTMLElement>('[data-recv]')!
    const marginEl = meter.querySelector<HTMLElement>('[data-margin]')!
    const marginLabelEl = meter.querySelector<HTMLElement>('[data-margin-label]')!

    let scale = 1
    let offX = 0
    let offY = 0
    let dpr = 1
    let last = -1
    let raf = 0
    let visible = false
    // Document-relative top/height of each chapter panel, read once (on load,
    // resize or font swap) instead of on every scroll frame: getBoundingClientRect
    // forces a synchronous layout recalculation, and the scroll handler used to
    // call it on all panels every animation frame while this section was in view.
    let panelPos: PanelPos[] = []
    // Document-relative top of the section itself, cached the same way. Checked
    // (one read, not the 5 panels) at the start of every scroll frame: content
    // ABOVE the section growing/shrinking (a late image or font, for instance)
    // moves the section without resizing the canvas or the section itself, so
    // neither ResizeObserver below would notice on its own.
    let sectionTop = 0

    const measureAll = () => {
      const r = section.getBoundingClientRect()
      sectionTop = r.top + window.scrollY
      panelPos = panels.map((el) => {
        const pr = el.getBoundingClientRect()
        return { top: pr.top + window.scrollY, height: pr.height }
      })
    }

    const size = () => {
      const box = canvas.parentElement!.getBoundingClientRect()
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(box.width * dpr)
      canvas.height = Math.round(box.height * dpr)
      scale = Math.min(box.width / W, box.height / H)
      offX = (box.width - W * scale) / 2
      offY = box.height - H * scale
      last = -1
      measureAll()
    }

    const checkDrift = () => {
      const freshTop = section.getBoundingClientRect().top + window.scrollY
      if (sectionDrifted(sectionTop, freshTop)) measureAll()
    }

    const render = () => {
      raf = 0
      checkDrift()
      const { p, active } = progressFromPanels(panelPos, window.scrollY, window.innerHeight, reduced.matches)
      if (Math.abs(p - last) < 0.0005) return
      last = p
      ctx.setTransform(dpr * scale, 0, 0, dpr * scale, offX * dpr, offY * dpr)
      drawScene(ctx, p)

      let label = PHASE_LABELS[0][1]
      for (const [at, name] of PHASE_LABELS) if (p >= at) label = name
      phaseEl.textContent = label
      const done = p >= PH.finish[1]
      const cost = done ? FINAL_COST : FINAL_COST * clamp((p - PH.found[0]) / (PH.finish[1] - PH.found[0]))
      costEl.textContent = brl.format(cost)
      barEl.style.transform = `scaleX(${Math.min(1, cost / PLANNED)})`
      barEl.classList.toggle('is-over', cost > PLANNED)
      recvEl.textContent = brl.format(done ? CONTRACT : Math.round(CONTRACT * clamp(p * 1.05) / 100) * 100)
      marginLabelEl.textContent = done ? 'Margem real' : 'Margem projetada'
      marginEl.textContent = done ? '18,7%' : '19,5%'

      panels.forEach((el, i) => el.classList.toggle('is-active', i === active))
    }

    const schedule = () => {
      if (visible && !raf) raf = requestAnimationFrame(render)
    }

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      schedule()
    }, { rootMargin: '200px 0px' })
    const ro = new ResizeObserver(() => {
      size()
      schedule()
    })
    // Catches content above the section growing/shrinking the page (the
    // ResizeObserver above only watches the canvas's own box).
    const bodyRo = new ResizeObserver(() => {
      measureAll()
      schedule()
    })
    const remeasure = () => {
      measureAll()
      last = -1
      schedule()
    }

    size()
    io.observe(section)
    ro.observe(canvas.parentElement!)
    bodyRo.observe(document.body)
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('load', remeasure)
    // 'load' on <img>/<link> doesn't bubble, so this has to be a capture listener.
    document.addEventListener('load', remeasure, true)
    reduced.addEventListener('change', schedule)
    document.fonts?.ready.then(remeasure)

    return () => {
      io.disconnect()
      ro.disconnect()
      bodyRo.disconnect()
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('load', remeasure)
      document.removeEventListener('load', remeasure, true)
      reduced.removeEventListener('change', schedule)
      if (raf) cancelAnimationFrame(raf)
    }
  }, [])

  return (
    <section className="lp-build" id="obra" ref={sectionRef} aria-labelledby="lp-build-title">
      <div className="lp-build__stage">
        <div className="lp-build__meter" ref={meterRef} aria-hidden="true">
          <p className="lp-build__cell lp-build__cell--phase"><span>Etapa</span><b data-phase>Projeto aprovado</b></p>
          <div className="lp-build__cell lp-build__cell--cost">
            <span>Custo realizado</span>
            <b data-cost>R$ 0,00</b>
            <div className="lp-build__bar"><i data-bar /></div>
            <small>previsto {brl.format(PLANNED)}</small>
          </div>
          <p className="lp-build__cell lp-build__cell--recv"><span>Recebido</span><b data-recv>R$ 0,00</b></p>
          <p className="lp-build__cell lp-build__cell--margin"><span data-margin-label>Margem projetada</span><b data-margin>19,5%</b></p>
        </div>
        <div className="lp-build__canvas">
          <canvas
            ref={canvasRef}
            role="img"
            aria-label="Ilustração de uma casa sendo construída conforme a página rola: fundação, paredes, lajes, telhado e acabamento."
          />
        </div>
        <p className="lp-build__legend" aria-hidden="true">
          <span className="lp-build__key lp-build__key--plan" /> projeto (orçado)
          <span className="lp-build__key lp-build__key--real" /> obra (realizado)
        </p>
      </div>

      <div className="lp-build__chapters">
        <h2 id="lp-build-title" className="lp-build__title">
          Role a página. <span>A obra sobe, e você sabe quanto ela custa a cada fiada.</span>
        </h2>
        <p className="lp-build__example-tag">
          <span className="lp-pill lp-pill--note">Exemplo ilustrativo</span>
          Obra, valores e nomes fictícios, só para mostrar como o Cantrus funciona.
        </p>
        {chapters.map((ch, i) => (
          <article className="lp-build__chapter" data-chapter key={ch.level}>
            <p className="lp-build__level">
              <b>{String(i + 1).padStart(2, '0')}</b> {ch.level}
            </p>
            <h3>{ch.title}</h3>
            <div className="lp-build__text">{ch.text}</div>
            {ch.aside}
          </article>
        ))}
      </div>
    </section>
  )
}
