import { useEffect, useRef, useState } from 'react'
import { Music2, Pause, Play, Upload } from 'lucide-react'

export default function MusicControl() {
  const input = useRef<HTMLInputElement>(null)
  const audio = useRef<HTMLAudioElement>(null)
  const [track, setTrack] = useState<{ url: string; name: string } | null>(null)
  const [playing, setPlaying] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => () => { if (track) URL.revokeObjectURL(track.url) }, [track])
  const toggle = async () => {
    if (!audio.current) return
    if (playing) { audio.current.pause(); return }
    try { await audio.current.play(); setError('') } catch { setError('无法播放这首音乐，请换一个 MP3、WAV 或 OGG 文件。') }
  }
  return <div className="music-control">
    <div className="music-track"><Music2 size={17} /><span>{track?.name || '给回忆选一首歌'}</span></div>
    <div className="music-actions"><button onClick={() => input.current?.click()}><Upload size={15} />{track ? '更换音乐' : '选择本地音乐'}</button>{track && <button onClick={toggle} aria-label={playing ? '暂停音乐' : '播放音乐'}>{playing ? <Pause size={16} /> : <Play size={16} />}{playing ? '暂停' : '播放'}</button>}</div>
    <input ref={input} type="file" accept="audio/mpeg,audio/wav,audio/ogg,.mp3,.wav,.ogg" hidden onChange={event => {
      const file = event.target.files?.[0]; event.target.value = ''; if (!file) return
      if (file.size > 40 * 1024 * 1024) { setError('请选择小于 40 MB 的音频。'); return }
      audio.current?.pause(); setPlaying(false); setError(''); setTrack({ url: URL.createObjectURL(file), name: file.name })
    }} />
    <audio ref={audio} src={track?.url} loop preload="metadata" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onError={() => { if (track) setError('此音频无法解码，请尝试 MP3 文件。') }} />
    <small>{error || '音乐仅在本机播放，刷新后需重新选择。'}</small>
  </div>
}
