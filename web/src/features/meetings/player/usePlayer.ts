import { type SyntheticEvent, useCallback, useEffect, useRef, useState } from 'react'

const TICK_SECONDS = 0.05

export function usePlayer(initialDuration: number) {
  const audioRef = useRef<HTMLAudioElement>(null)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(initialDuration)
  const [playing, setPlaying] = useState(false)
  const [started, setStarted] = useState(false)
  const [volume, setVolumeState] = useState(1)
  const [muted, setMuted] = useState(false)
  const [rate, setRateState] = useState(1)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!playing) {
      return
    }
    let frame = 0
    let last = -1
    const tick = () => {
      const audio = audioRef.current
      if (audio && Math.abs(audio.currentTime - last) >= TICK_SECONDS) {
        last = audio.currentTime
        setTime(audio.currentTime)
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [playing])

  const seek = useCallback(
    (seconds: number) => {
      const audio = audioRef.current
      const limit = Number.isFinite(audio?.duration) && audio ? audio.duration : duration
      const target = Math.min(Math.max(0, seconds), Math.max(0, limit))
      if (audio) {
        audio.currentTime = target
      }
      setTime(target)
      setStarted(true)
    },
    [duration],
  )

  const play = useCallback(() => {
    const audio = audioRef.current
    if (!audio) {
      return
    }
    setStarted(true)
    void audio.play().catch(() => setFailed(true))
  }, [])

  const toggle = useCallback(() => {
    const audio = audioRef.current
    if (!audio) {
      return
    }
    if (audio.paused) {
      play()
    } else {
      audio.pause()
    }
  }, [play])

  const skip = useCallback((delta: number) => seek((audioRef.current?.currentTime ?? 0) + delta), [seek])

  const setVolume = useCallback((value: number) => {
    const audio = audioRef.current
    const clamped = Math.min(1, Math.max(0, value))
    if (audio) {
      audio.volume = clamped
      audio.muted = clamped === 0
    }
    setVolumeState(clamped)
    setMuted(clamped === 0)
  }, [])

  const toggleMute = useCallback(() => {
    const audio = audioRef.current
    if (!audio) {
      return
    }
    audio.muted = !audio.muted
    if (!audio.muted && audio.volume === 0) {
      audio.volume = 1
      setVolumeState(1)
    }
    setMuted(audio.muted)
  }, [])

  const setRate = useCallback((value: number) => {
    if (audioRef.current) {
      audioRef.current.playbackRate = value
    }
    setRateState(value)
  }, [])

  const audioProps = {
    ref: audioRef,
    preload: 'metadata' as const,
    onLoadedMetadata: (event: SyntheticEvent<HTMLAudioElement>) => {
      const value = event.currentTarget.duration
      if (Number.isFinite(value) && value > 0) {
        setDuration(value)
      }
      event.currentTarget.playbackRate = rate
    },
    onTimeUpdate: (event: SyntheticEvent<HTMLAudioElement>) => {
      if (event.currentTarget.paused) {
        setTime(event.currentTarget.currentTime)
      }
    },
    onPlay: () => setPlaying(true),
    onPause: () => setPlaying(false),
    onEnded: () => setPlaying(false),
    onError: () => setFailed(true),
  }

  return {
    audioProps,
    time,
    duration,
    playing,
    started,
    volume,
    muted,
    rate,
    failed,
    seek,
    play,
    toggle,
    skip,
    setVolume,
    toggleMute,
    setRate,
  }
}
