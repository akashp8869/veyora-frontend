
import { useEffect, useRef, useState } from 'react'
import './App.css'

const API = import.meta.env.VITE_API_BASE_URL || '/voice'
const SILENCE_DURATION = 2000
const SPEECH_THRESHOLD = 0.025
const MIN_SPEECH_DURATION = 400

function App() {
  const [status, setStatus] = useState('idle')
  const [active, setActive] = useState(false)
  const [threadId, setThreadId] = useState('')
  const [answer, setAnswer] = useState('')
  const [error, setError] = useState('')
  const [audioUrl, setAudioUrl] = useState('')
  const [transcript, setTranscript] = useState('')
  const [canRetry, setCanRetry] = useState(false)

  const audioRef = useRef(null)
  const streamRef = useRef(null)
  const recorderRef = useRef(null)
  const audioContextRef = useRef(null)
  const animationRef = useRef(null)
  const chunksRef = useRef([])
  const threadIdRef = useRef('')
  const activeRef = useRef(false)
  const sendingRef = useRef(false)
  const speechStartedRef = useRef(false)
  const speechStartTimeRef = useRef(0)
  const lastSoundTimeRef = useRef(0)
  const audioUrlRef = useRef('')
  const deleteUrlRef = useRef('')

  useEffect(() => {
    return () => {
      activeRef.current = false
      stopResources()
      deleteAudio()
    }
  }, [])
  useEffect(() => {
  if (!audioUrl || !activeRef.current) return

  const audio = audioRef.current

  if (audio) {
    audio.play().catch(err => {
      console.error('Autoplay blocked:', err)
      setError('Autoplay blocked. Press Play to hear the response.')
    })
  }
}, [audioUrl])

  function stopResources() {
    if (animationRef.current) {
      cancelAnimationFrame(animationRef.current)
      animationRef.current = null
    }

    if (recorderRef.current?.state === 'recording') {
      recorderRef.current.onstop = null
      recorderRef.current.stop()
    }

    recorderRef.current = null

    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop())
      streamRef.current = null
    }

    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {})
      audioContextRef.current = null
    }
  }

  async function deleteAudio() {
    const url = deleteUrlRef.current
    deleteUrlRef.current = ''

    if (!url) return

    try {
      await fetch(url, { method: 'DELETE' })
    } catch (err) {
      console.error('Audio cleanup failed:', err)
    }
  }
  async function retryConversation() {
    if (activeRef.current) return

    setError('')
    setCanRetry(false)

    activeRef.current = true
    setActive(true)

    await startListening()
  }

  async function startConversation() {
    if (activeRef.current) return

    activeRef.current = true
    setActive(true)
    setError('')
    setAnswer('')
    setThreadId('')
    setTranscript('')
    setCanRetry(false)  
    threadIdRef.current = ''

    await startListening()
  }

  async function startListening() {
    if (!activeRef.current || sendingRef.current) return

    try {
      setStatus('listening')
      setError('')

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      })

      if (!activeRef.current) {
        stream.getTracks().forEach(track => track.stop())
        return
      }

      streamRef.current = stream
      chunksRef.current = []

      const audioContext = new (
        window.AudioContext || window.webkitAudioContext
      )()

      audioContextRef.current = audioContext

      await audioContext.resume()

      const source = audioContext.createMediaStreamSource(stream)
      const analyser = audioContext.createAnalyser()

      analyser.fftSize = 2048
      source.connect(analyser)

      const data = new Uint8Array(analyser.fftSize)

      const mimeType = MediaRecorder.isTypeSupported(
        'audio/webm;codecs=opus',
      )
        ? 'audio/webm;codecs=opus'
        : 'audio/webm'

      const recorder = new MediaRecorder(
        stream,
        MediaRecorder.isTypeSupported(mimeType)
          ? { mimeType }
          : undefined,
      )

      recorderRef.current = recorder

      recorder.ondataavailable = event => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data)
        }
      }

      recorder.onstop = async () => {
        if (animationRef.current) {
          cancelAnimationFrame(animationRef.current)
          animationRef.current = null
        }

        if (audioContextRef.current) {
          await audioContextRef.current.close().catch(() => {})
          audioContextRef.current = null
        }

        if (streamRef.current) {
          streamRef.current.getTracks().forEach(track => track.stop())
          streamRef.current = null
        }

        recorderRef.current = null

        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        })

        chunksRef.current = []

        if (!activeRef.current) return

        if (blob.size === 0) {
          startListening()
          return
        }

        await sendAudio(blob)
      }

      speechStartedRef.current = false
      speechStartTimeRef.current = 0
      lastSoundTimeRef.current = 0

      recorder.start(250)

      let speechFrames = 0
      const calibratedThreshold = 0.02

      function detectSpeech() {
        if (!activeRef.current || recorder.state !== 'recording') return

        analyser.getByteTimeDomainData(data)

        let sum = 0

        for (let i = 0; i < data.length; i++) {
          const normalized = (data[i] - 128) / 128
          sum += normalized * normalized
        }

        const rms = Math.sqrt(sum / data.length)
        const now = Date.now()
        if (!window.lastMicDebug || now - window.lastMicDebug > 500) {
            console.log(
              'Microphone RMS:',
              rms.toFixed(4),
              '| Detection threshold:',
              calibratedThreshold.toFixed(4)
            )
            window.lastMicDebug = now
          }


        if (rms > calibratedThreshold) {
          speechFrames++

          // Require several consecutive frames before accepting speech.
          if (speechFrames >= 3) {
            if (!speechStartedRef.current) {
              speechStartedRef.current = true
              speechStartTimeRef.current = now
            }

            lastSoundTimeRef.current = now
          }
        } else {
          speechFrames = 0
        }

        // Submit only after actual speech followed by 2 seconds of silence.
        if (
          speechStartedRef.current &&
          now - speechStartTimeRef.current >= 700 &&
          now - lastSoundTimeRef.current >= SILENCE_DURATION
        ) {
          if (recorder.state === 'recording') {
            recorder.stop()
          }
          return
        }

        animationRef.current = requestAnimationFrame(detectSpeech)
      }

      detectSpeech()
    } catch (err) {
      console.error('Microphone error:', err)
      setError('Could not access microphone. Please check browser permissions.')
      setStatus('idle')
      activeRef.current = false
      setActive(false)
      stopResources()
    }
  }

  
async function sendAudio(blob) {
    if (sendingRef.current) return

    sendingRef.current = true
    setStatus('processing')

    try {
      const formData = new FormData()

      formData.append('audio', blob, 'recording.webm')

      if (threadIdRef.current) {
        formData.append('thread_id', threadIdRef.current)
      }

      const response = await fetch(`${API}/chat/voice`, {
        method: 'POST',
        body: formData,
      })

      if (!response.ok) {
        let errorMessage = ''

        try {
          const errorData = await response.json()
          errorMessage = errorData.detail || ''
        } catch {
          errorMessage = ''
        }

        const err = new Error(
          errorMessage || `Voice service returned ${response.status}`
        )

        err.status = response.status
        throw err
      }

      const data = await response.json()

      if (!activeRef.current) return

      const newThreadId = data.thread_id || ''

      threadIdRef.current = newThreadId
      setThreadId(newThreadId)

      setAnswer(data.answer || 'No response received.')
      setTranscript(data.transcript || '')

      if (data.audio_url) {
        const fullAudioUrl = `${API}${data.audio_url}`

        audioUrlRef.current = fullAudioUrl
        deleteUrlRef.current = fullAudioUrl

        setStatus('speaking')
        setAudioUrl(fullAudioUrl)
      } else {
        sendingRef.current = false
        await startListening()
      }

    } catch (err) {
      console.error('Voice request failed:', err)

      sendingRef.current = false

      if (!activeRef.current) return

      const isRateLimit =
        err.status === 429 ||
        /rate limit|request limit/i.test(err.message)

      setError(
        isRateLimit
          ? 'The AI service has reached its request limit. Please try again in 10–15 minutes. Your conversation is preserved.'
          : err.message || 'The service is temporarily unavailable. Please try again.'
      )

      // Stop the microphone instead of repeatedly sending requests.
      activeRef.current = false
      setActive(false)
      setStatus('idle')
      setCanRetry(true)

      stopResources()
    }
  }


  async function handleAudioEnded() {
    await deleteAudio()

    audioUrlRef.current = ''
    sendingRef.current = false

    if (activeRef.current) {
      await startListening()
    }
  }

  async function endConversation() {
    activeRef.current = false
    sendingRef.current = false

    setActive(false)
    setStatus('idle')
    setCanRetry(false)

    stopResources()

    if (audioRef.current) {
      audioRef.current.pause()
      audioRef.current.removeAttribute('src')
      audioRef.current.load()
    }

    await deleteAudio()

    audioUrlRef.current = ''
    setError('')
  }

  const statusText = {
    idle: 'Start a conversation with Veyora',
    listening: 'Listening... Speak now',
    processing: 'Understanding your request...',
    speaking: 'Veyora is speaking...',
  }

  return (
    <main className="app">
      <div className="card">
        <div className="logo">V</div>

        <h1>Veyora Support</h1>

        <p className="subtitle">
          Your AI-powered appliance voice assistant
        </p>

        <div className={`microphone ${status}`}>
          {status === 'listening' ? '🎙️' :
            status === 'processing' ? '⏳' :
              status === 'speaking' ? '🔊' : '🎤'}
        </div>

        <p className="status">{statusText[status]}</p>

        {active ? (
        <button
          onClick={endConversation}
          className="stop-btn"
        >
          End Conversation
        </button>
        ) : (
          <button
            onClick={canRetry ? retryConversation : startConversation}
            className="record-btn"
          >
            {canRetry ? 'Try Again' : 'Start Conversation'}
          </button>
        )}

        {status === 'processing' && <div className="loader" />}
        {transcript && (
          <section className="transcript">
            <h3>You said</h3>
            <p>{transcript}</p>
          </section>
        )}

        {answer && (
          <section className="response">
            <h3>Veyora Response</h3>
            <p>{answer}</p>

            <audio
              ref={audioRef}
              src={audioUrl}
              onEnded={handleAudioEnded}
              onError={() => {
                if (activeRef.current && audioUrlRef.current) {
                  setError('Could not play the voice response.')
                }
              }}
              controls
            />
          </section>
        )}

        {threadId && (
          <p className="thread-info">
            Conversation active
          </p>
        )}

        {error && <p className="error">{error}</p>}

        <p className="footer">Powered by Veyora AI</p>
      </div>
    </main>
  )
}

export default App
