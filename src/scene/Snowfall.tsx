import { useEffect, useState, type CSSProperties } from 'react'
import { randomSequence } from './layout'
import './snowfall.css'

// Stable seeds keep theme switches and photo dialogs from restarting the snowfall.
const random = randomSequence(1224)
const flakes = Array.from({ length: 44 }, (_, index) => ({
  '--snow-x': `${2 + random() * 96}%`,
  '--snow-size': `${index % 9 === 0 ? 2.6 : 1 + random() * 1.2}px`,
  '--snow-opacity': index % 9 === 0 ? .45 : .2 + random() * .3,
  '--snow-duration': `${26 + random() * 20}s`,
  '--snow-delay': `${-random() * 46}s`,
  '--snow-drift': `${5 + random() * 9}px`,
  '--snow-sway': `${6 + random() * 6}s`,
} as CSSProperties))

export default function Snowfall({ enabled, paused, reduced }: { enabled: boolean; paused: boolean; reduced: boolean }) {
  const [background, setBackground] = useState(() => document.hidden)
  useEffect(() => {
    const onVisibility = () => setBackground(document.hidden)
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  return <div className="snowfall" aria-hidden="true" hidden={!enabled || reduced} data-paused={paused || background}>
    {flakes.map((style, index) => <span key={index} className="snowfall-lane" style={style}><i /></span>)}
  </div>
}
