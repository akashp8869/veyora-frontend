
import { useEffect, useRef, useState } from 'react'
import './App.css'

const API = import.meta.env.VITE_API_BASE_URL || '/voice'

const SILENCE_DURATION = 2000

const demoCustomers = [
  {
    id: 'CUST-001',
    name: 'Asha Rao',
    phone: '+919800000001',
    email: 'asha@example.com',
    city: 'Bengaluru',
    address: '12 MG Road, Bengaluru 560001',
    product: 'CoolMax 350L Refrigerator',
    sku: 'SKU-REF-001',
    order: 'ORD-9081',
    orderStatus: 'Delivered',
    asset: 'AST-1001',
    warranty: 'In warranty',
    warrantyEnd: '700 days remaining',
    prompt: 'Check the order status and warranty for customer CUST-001.',
  },
  {
    id: 'CUST-002',
    name: 'Vikram Shah',
    phone: '+919800000002',
    email: 'vikram@example.com',
    city: 'Mumbai',
    address: '45 Marine Drive, Mumbai 400002',
    product: 'BreezeCool 1.5T Inverter AC',
    sku: 'SKU-AC-001',
    order: 'ORD-9082',
    orderStatus: 'Out for delivery',
    asset: 'AST-1002',
    warranty: 'In warranty',
    warrantyEnd: '720 days remaining',
    prompt: 'Check delivery status and warranty for customer CUST-002.',
  },
  {
    id: 'CUST-003',
    name: 'Priya Nair',
    phone: '+919800000003',
    email: 'priya@example.com',
    city: 'Chennai',
    address: '78 Anna Nagar, Chennai 600040',
    product: 'AquaWash 7kg Front-Load',
    sku: 'SKU-WM-001',
    order: 'ORD-9083',
    orderStatus: 'Delivered',
    asset: 'AST-1003',
    warranty: 'Warranty expired',
    warrantyEnd: 'Expired 70 days ago',
    prompt: 'Check whether customer CUST-003 washing machine is still under warranty.',
  },
]

const demoProducts = [
  {
    sku: 'SKU-REF-001',
    name: 'CoolMax 350L Refrigerator',
    brand: 'Voltas',
    price: 45999,
  },
  {
    sku: 'SKU-WM-001',
    name: 'AquaWash 7kg Front-Load',
    brand: 'Bosch',
    price: 32999,
  },
  {
    sku: 'SKU-AC-001',
    name: 'BreezeCool 1.5T Inverter AC',
    brand: 'LG',
    price: 38999,
  },
  {
    sku: 'SKU-MW-001',
    name: 'QuickHeat 25L Convection',
    brand: 'Samsung',
    price: 12999,
  },
  {
    sku: 'SKU-DW-001',
    name: 'SparkleWash 13 Place Dishwasher',
    brand: 'Bosch',
    price: 45999,
  },
]

function App() {
  const [status, setStatus] = useState('idle')
  const [active, setActive] = useState(false)
  const [threadId, setThreadId] = useState('')
  const [answer, setAnswer] = useState('')
  const [error, setError] = useState('')
  const [audioUrl, setAudioUrl] = useState('')
  const [transcript, setTranscript] = useState('')
  const [canRetry, setCanRetry] = useState(false)

  const [selectedCustomer, setSelectedCustomer] = useState(demoCustomers[0])
  const [demoPrompt, setDemoPrompt] = useState('')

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
            calibratedThreshold.toFixed(4),
          )

          window.lastMicDebug = now
        }

        if (rms > calibratedThreshold) {
          speechFrames++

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
          errorMessage || `Voice service returned ${response.status}`,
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
          : err.message || 'The service is temporarily unavailable. Please try again.',
      )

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
    setAudioUrl('')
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
      <header className="dashboard-header">
        <div className="brand">
          <div className="logo">V</div>

          <div>
            <h1>Veyora Support</h1>
            <p>AI-powered appliance support platform</p>
          </div>
        </div>

        <span className="demo-badge">DEMO ENVIRONMENT</span>
      </header>

      <section className="dashboard">
        {/* Voice Assistant */}
        <div className="voice-card">
          <h2>Voice Assistant</h2>

          <p className="subtitle">
            Talk naturally with your AI appliance support assistant.
          </p>

          <div className={`microphone ${status}`}>
            {status === 'listening'
              ? '🎙️'
              : status === 'processing'
                ? '⏳'
                : status === 'speaking'
                  ? '🔊'
                  : '🎤'}
          </div>

          <p className="status">{statusText[status]}</p>

          {active ? (
            <button onClick={endConversation} className="stop-btn">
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

          {demoPrompt && (
            <div className="demo-prompt">
              <strong>Suggested question</strong>
              <p>{demoPrompt}</p>

              <button
                className="secondary-btn"
                onClick={() => setDemoPrompt('')}
              >
                Clear question
              </button>
            </div>
          )}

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
            <p className="thread-info">Conversation active</p>
          )}

          {error && <p className="error">{error}</p>}

          <p className="footer">Powered by Veyora AI</p>
        </div>

        {/* Demo Playground */}
        <div className="playground">
          <div className="section-heading">
            <div>
              <h2>Demo Playground</h2>
              <p>Explore sample appliance support scenarios.</p>
            </div>

            <span className="sample-label">Sample Data</span>
          </div>

          <div className="stats-grid">
            <div className="stat-card">
              <strong>3</strong>
              <span>Customers</span>
            </div>

            <div className="stat-card">
              <strong>5</strong>
              <span>Products</span>
            </div>

            <div className="stat-card">
              <strong>3</strong>
              <span>Orders</span>
            </div>

            <div className="stat-card">
              <strong>3</strong>
              <span>Warranties</span>
            </div>
          </div>

          <h3 className="subheading">Select a sample customer</h3>

          <div className="customer-list">
            {demoCustomers.map(customer => (
              <button
                key={customer.id}
                className={`customer-option ${
                  selectedCustomer.id === customer.id ? 'selected' : ''
                }`}
                onClick={() => {
                  setSelectedCustomer(customer)
                  setDemoPrompt(customer.prompt)
                }}
              >
                <span className="customer-avatar">
                  {customer.name.charAt(0)}
                </span>

                <span className="customer-name">
                  <strong>{customer.name}</strong>
                  <small>
                    {customer.id} · {customer.city}
                  </small>
                </span>

                <span className="customer-arrow">›</span>
              </button>
            ))}
          </div>

          <div className="customer-details">
            <div className="detail-heading">
              <div>
                <span className="eyebrow">CUSTOMER DETAILS</span>
                <h3>{selectedCustomer.name}</h3>
              </div>

              <span className="sample-label">Demo</span>
            </div>

            <div className="detail-grid">
              <div>
                <small>Customer ID</small>
                <strong>{selectedCustomer.id}</strong>
              </div>

              <div>
                <small>Phone</small>
                <strong>{selectedCustomer.phone}</strong>
              </div>

              <div>
                <small>Email</small>
                <strong>{selectedCustomer.email}</strong>
              </div>

              <div>
                <small>Location</small>
                <strong>{selectedCustomer.city}</strong>
              </div>
            </div>

            <div className="info-block">
              <span>APPLIANCE</span>
              <strong>{selectedCustomer.product}</strong>
              <small>{selectedCustomer.sku}</small>
            </div>

            <div className="info-block">
              <span>ORDER INFORMATION</span>
              <strong>{selectedCustomer.order}</strong>
              <small>
                Delivery status: {selectedCustomer.orderStatus}
              </small>
            </div>

            <div className="info-block">
              <span>WARRANTY INFORMATION</span>
              <strong>{selectedCustomer.asset}</strong>

              <span
                className={`warranty-status ${
                  selectedCustomer.warranty === 'In warranty'
                    ? 'valid'
                    : 'expired'
                }`}
              >
                {selectedCustomer.warranty}
              </span>

              <small>{selectedCustomer.warrantyEnd}</small>
            </div>

            <button
              className="use-scenario-btn"
              onClick={() => setDemoPrompt(selectedCustomer.prompt)}
            >
              Use this test scenario
            </button>
          </div>

          <h3 className="subheading">Product Catalogue</h3>

          <div className="product-list">
            {demoProducts.map(product => (
              <div className="product-item" key={product.sku}>
                <div>
                  <strong>{product.name}</strong>
                  <small>
                    {product.brand} · {product.sku}
                  </small>
                </div>

                <strong>
                  ₹{product.price.toLocaleString('en-IN')}
                </strong>
              </div>
            ))}
          </div>

          <div className="testing-note">
            <strong>How to test Veyora</strong>

            <p>
              Select a customer, start the voice assistant and ask the
              suggested question aloud. Veyora will process the request
              through its backend.
            </p>
          </div>
        </div>
      </section>
    </main>
  )
}

export default App
