import { useEffect, useRef } from 'react'
import { useMotionPreferences } from '../context/MotionContext'

interface NodeParticle {
  x: number
  y: number
  vx: number
  vy: number
  radius: number
  hue: 'cyan' | 'violet' | 'magenta'
}

export function TemporalBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const { backgroundPaused, prefersReducedMotion, visualIntensity } = useMotionPreferences()
  const animateMotion = !backgroundPaused && !prefersReducedMotion && visualIntensity === 'balanced'

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let animationId = 0
    let width = window.innerWidth
    let height = window.innerHeight
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5)

    const resize = () => {
      width = window.innerWidth
      height = window.innerHeight
      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    window.addEventListener('resize', resize)

    const count = visualIntensity === 'minimal' ? 16 : 28
    const hues: Array<'cyan' | 'violet' | 'magenta'> = ['cyan', 'violet', 'magenta']
    const nodes: NodeParticle[] = Array.from({ length: count }, (_, idx) => ({
      x: ((idx * 137.5) % 100) * 0.01 * width,
      y: ((idx * 79.3) % 100) * 0.01 * height,
      vx: (idx % 2 === 0 ? 1 : -1) * (0.12 + (idx % 5) * 0.03),
      vy: (idx % 3 === 0 ? 1 : -1) * (0.1 + (idx % 4) * 0.03),
      radius: 1.8 + (idx % 3) * 0.7,
      hue: hues[idx % hues.length],
    }))

    let tick = 0

    const drawFrame = () => {
      ctx.clearRect(0, 0, width, height)
      tick += 0.015

      // Connect nearby database nodes with flowing cyan/violet data lines
      const maxDist = Math.min(220, Math.max(140, width * 0.16))
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i]
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j]
          const dx = b.x - a.x
          const dy = b.y - a.y
          const dist = Math.hypot(dx, dy)
          if (dist < maxDist) {
            const alpha = (1 - dist / maxDist) * 0.22
            const grad = ctx.createLinearGradient(a.x, a.y, b.x, b.y)
            grad.addColorStop(0, `rgba(0, 240, 255, ${alpha})`)
            grad.addColorStop(1, `rgba(139, 92, 246, ${alpha})`)
            ctx.strokeStyle = grad
            ctx.lineWidth = 1
            ctx.beginPath()
            ctx.moveTo(a.x, a.y)
            ctx.lineTo(b.x, b.y)
            ctx.stroke()

            // Subtle light trail packet traveling along select edges
            if ((i + j) % 5 === 0) {
              const t = (tick * 0.55 + (i * 0.17)) % 1
              const px = a.x + dx * t
              const py = a.y + dy * t
              ctx.fillStyle = `rgba(0, 240, 255, ${alpha * 2.4})`
              ctx.beginPath()
              ctx.arc(px, py, 1.5, 0, Math.PI * 2)
              ctx.fill()
            }
          }
        }
      }

      // Draw glowing nodes
      for (const n of nodes) {
        if (animateMotion) {
          n.x += n.vx
          n.y += n.vy
          if (n.x < 0 || n.x > width) n.vx *= -1
          if (n.y < 0 || n.y > height) n.vy *= -1
        }

        const colorMap = {
          cyan: 'rgba(0, 240, 255, 0.72)',
          violet: 'rgba(139, 92, 246, 0.72)',
          magenta: 'rgba(236, 72, 153, 0.62)',
        }
        const glowMap = {
          cyan: 'rgba(0, 240, 255, 0.14)',
          violet: 'rgba(139, 92, 246, 0.14)',
          magenta: 'rgba(236, 72, 153, 0.12)',
        }

        ctx.fillStyle = glowMap[n.hue]
        ctx.beginPath()
        ctx.arc(n.x, n.y, n.radius * 4.2, 0, Math.PI * 2)
        ctx.fill()

        ctx.fillStyle = colorMap[n.hue]
        ctx.beginPath()
        ctx.arc(n.x, n.y, n.radius, 0, Math.PI * 2)
        ctx.fill()
      }

      if (animateMotion) {
        animationId = requestAnimationFrame(drawFrame)
      }
    }

    drawFrame()

    return () => {
      cancelAnimationFrame(animationId)
      window.removeEventListener('resize', resize)
    }
  }, [animateMotion, visualIntensity])

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#050814]"
    >
      {/* Slowly drifting cyan / violet / magenta gradient meshes */}
      <div
        className={`ambient-mesh absolute -top-32 -left-32 h-[38rem] w-[38rem] rounded-full bg-[radial-gradient(circle,rgba(0,240,255,0.13)_0%,transparent_68%)] ${
          animateMotion ? 'is-playing' : ''
        }`}
      />
      <div
        className={`ambient-mesh absolute top-1/3 -right-24 h-[36rem] w-[36rem] rounded-full bg-[radial-gradient(circle,rgba(139,92,246,0.16)_0%,transparent_68%)] ${
          animateMotion ? 'is-playing' : ''
        }`}
        style={{ animationDelay: '-7s' }}
      />
      <div
        className={`ambient-mesh absolute -bottom-40 left-1/3 h-[34rem] w-[34rem] rounded-full bg-[radial-gradient(circle,rgba(236,72,153,0.11)_0%,transparent_68%)] ${
          animateMotion ? 'is-playing' : ''
        }`}
        style={{ animationDelay: '-14s' }}
      />

      {/* Faint geometric grid */}
      <div
        className="absolute inset-0 opacity-[0.14]"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(56, 189, 248, 0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(139, 92, 246, 0.12) 1px, transparent 1px)',
          backgroundSize: '56px 56px',
        }}
      />

      {/* Subtle temporal orbital rings */}
      <svg
        className="absolute right-[-140px] top-[-120px] h-[540px] w-[540px] opacity-25"
        viewBox="0 0 400 400"
        fill="none"
      >
        <g
          className={`temporal-ring-spin origin-center ${animateMotion ? 'is-playing' : ''}`}
          style={{ transformOrigin: '200px 200px' }}
        >
          <circle
            cx="200"
            cy="200"
            r="160"
            stroke="url(#ringCyan)"
            strokeWidth="1"
            strokeDasharray="8 10"
          />
        </g>
        <g
          className={`temporal-ring-spin-reverse origin-center ${animateMotion ? 'is-playing' : ''}`}
          style={{ transformOrigin: '200px 200px' }}
        >
          <circle
            cx="200"
            cy="200"
            r="120"
            stroke="url(#ringViolet)"
            strokeWidth="1"
            strokeDasharray="4 14"
          />
        </g>
        <defs>
          <linearGradient id="ringCyan" x1="0" y1="0" x2="400" y2="400">
            <stop offset="0%" stopColor="#00f0ff" />
            <stop offset="100%" stopColor="#8b5cf6" />
          </linearGradient>
          <linearGradient id="ringViolet" x1="400" y1="0" x2="0" y2="400">
            <stop offset="0%" stopColor="#ec4899" />
            <stop offset="100%" stopColor="#00f0ff" />
          </linearGradient>
        </defs>
      </svg>

      {/* Connected database node constellation canvas */}
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full opacity-90" />

      {/* Vignette to preserve crisp foreground contrast */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_20%,transparent_25%,rgba(5,8,20,0.72)_100%)]" />
    </div>
  )
}
