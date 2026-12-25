import { useEffect, useRef } from 'react'

// Decorative generative print. Render at display resolution once, never in a frame loop.
function draw(surface) {
  const c = surface.getContext('2d')
  if (!c) return
  const scale = Math.min(2.2, window.devicePixelRatio || 1) * Math.min(1.4, surface.clientWidth / 840)
  if (scale <= 0 || surface.dataset.rendered === String(Math.round(840 * scale))) return
  surface.width = Math.round(840 * scale)
  surface.dataset.rendered = String(surface.width)
  surface.height = Math.round(520 * scale)
  c.scale(scale, scale)
  let state = 9241
  const random = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296)
  const PI = Math.PI
  function halo(x, y, radius, rgb, alpha, aspect = 1) {
    c.save()
    c.translate(x, y)
    c.scale(1, aspect)
    const g = c.createRadialGradient(0, 0, 0, 0, 0, radius)
    g.addColorStop(0, 'rgba(' + rgb + ',' + alpha + ')')
    g.addColorStop(0.4, 'rgba(' + rgb + ',' + alpha * 0.37 + ')')
    g.addColorStop(1, 'rgba(' + rgb + ',0)')
    c.fillStyle = g
    c.fillRect(-radius, -radius, radius * 2, radius * 2)
    c.restore()
  }
  c.globalCompositeOperation = 'lighter'
  halo(464, 256, 410, '49,88,165', 0.28, 0.65)
  c.translate(424, 254)
  c.rotate(-0.34)
  halo(-140, -25, 240, '68,192,222', 0.24, 0.65)
  halo(145, 5, 275, '106,83,241', 0.26, 0.74)
  for (let i = 0; i < 1800; i++) {
    const x = (random() - 0.5) * 940
    const y = (random() - 0.5) * 660
    const d = random() ** 5
    c.fillStyle = 'rgba(167,208,255,' + (0.15 + d * 0.62) + ')'
    c.fillRect(x, y, 0.55 + d, 0.55 + d)
  }
  for (let i = 0; i < 7; i++) {
    c.beginPath()
    c.ellipse(0, 0, 275 + i * 24, 161 + i * 12, i * 0.017, 0, Math.PI * 2)
    c.setLineDash(i % 3 === 0 ? [1.5, 6] : [])
    c.strokeStyle = 'rgba(151,188,240,' + (i % 3 === 0 ? 0.35 : 0.088) + ')'
    c.lineWidth = 0.63
    c.stroke()
  }
  c.setLineDash([])
  // A twisted annular sheet seen from just above its equator.
  function point(theta, u, noise = 0) {
    const v = u * PI * 2
    const wave = 2 * theta + 0.95 * Math.sin(v + theta) + 0.55
    const r = 176 + 58 * Math.cos(v + 0.4 * Math.sin(theta * 3)) + 13 * Math.sin(wave) + noise
    const z = 64 * Math.sin(v + 0.5 * Math.cos(2 * theta)) + 45 * Math.sin(wave) + 12 * Math.sin(3 * theta - 0.26 * v)
    return [1.14 * r * Math.cos(theta), 0.55 * r * Math.sin(theta) + z * 0.93]
  }
  const g = c.createLinearGradient(-260, -90, 248, 72)
  for (const [x, rgb] of [[0,'#35aacf'],[0.22,'#7fffe3'],[0.46,'#81e2ff'],[0.68,'#7c9aff'],[0.89,'#9377ff'],[1,'#b3acff']]) g.addColorStop(x, rgb)
  c.strokeStyle = g
  for (let row = 0; row < 165; row++) {
    const u = row / 165
    c.globalAlpha = 0.12 + 0.22 * random()
    c.lineWidth = row % 8 === 0 ? 0.86 : 0.45
    c.beginPath()
    for (let j = 0; j <= 560; j++) {
      const [x,y] = point(j * PI / 280, u)
      if (!j) c.moveTo(x,y)
      else c.lineTo(x,y)
    }
    c.stroke()
  }
  c.fillStyle = g
  for (let i = 0; i < 35000; i++) {
    const phase = random() * 2 * PI
    const diffuse = random() ** 8
    const [x, y] = point(phase, random(), diffuse * random() * 92)
    const w = random() ** 4
    c.globalAlpha = (0.28 + 0.65 * random()) * (1 - 0.65 * diffuse)
    c.fillRect(x, y + (random() - 0.5) * (2 + diffuse * 150), 0.65 + w, 0.65 + w)
  }
  c.globalAlpha = 1
  for (const [x, y, size] of [[-257, 97, 2.5], [174, -166, 1.8], [320, 5, 2], [-314, -108, 1.1]]) {
    halo(x,y,21,'120,195,255',0.45)
    c.fillStyle = '#c1edff'
    c.beginPath()
    c.arc(x, y, size, 0, PI * 2)
    c.fill()
  }
}

export default function Orbit() {
  const graphic = useRef(null)
  useEffect(() => {
    const node = graphic.current
    draw(node)
    const observer = new ResizeObserver(() => draw(node))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  return <canvas aria-hidden="true" className="orbit" ref={graphic} width="840" height="520" />
}
