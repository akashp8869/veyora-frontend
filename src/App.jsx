import { useEffect, useRef, useState, useMemo } from 'react'
import './App.css'

const API = import.meta.env.VITE_API_BASE_URL || '/voice'
const SILENCE_DURATION = 3500    // bumped for slow number reading

// ─── Scenario metadata ─────────────────────────────────────
const SCENARIO_TAGS = {
  'in-warranty':      { label: 'In-Warranty',     cls: 'green',  icon: 'fa-shield-halved' },
  'out-of-warranty':  { label: 'Out-of-Warranty', cls: 'red',    icon: 'fa-shield-xmark' },
  'multi-appliance':  { label: 'Multi-Appliance', cls: 'purple', icon: 'fa-layer-group' },
  'out-for-delivery': { label: 'Out for Delivery',cls: 'blue',   icon: 'fa-truck-fast' },
  'dispatched':       { label: 'Dispatched',      cls: 'blue',   icon: 'fa-truck' },
  'placed':           { label: 'Order Placed',    cls: 'slate',  icon: 'fa-clock' },
  'empty':            { label: 'Empty Account',   cls: 'slate',  icon: 'fa-user-slash' },
  'existing-ticket':  { label: 'Existing Ticket', cls: 'amber',  icon: 'fa-ticket' },
}

const FILTERS = [
  { key: 'all',              label: 'All Customers',  icon: 'fa-users' },
  { key: 'in-warranty',      label: 'In-Warranty',    icon: 'fa-shield-halved' },
  { key: 'out-of-warranty',  label: 'Out-of-Warranty',icon: 'fa-shield-xmark' },
  { key: 'multi-appliance',  label: 'Multi-Appliance',icon: 'fa-layer-group' },
  { key: 'in-transit',       label: 'In-Transit',     icon: 'fa-truck-fast' },
  { key: 'empty',            label: 'Empty Account',  icon: 'fa-user-slash' },
  { key: 'existing-ticket',  label: 'With Ticket',    icon: 'fa-ticket' },
]

// 'in-transit' is a derived filter → match any of these scenarios
const FILTER_SCENARIO_MAP = {
  'in-transit': ['out-for-delivery', 'dispatched', 'placed'],
}

// ─── 20 customers (IDs 51–70) ─────────────────────────────
const demoCustomers = [
  {
    id: '51', name: 'Akash Sharma', phone: '7900085051', email: 'akash51@example.com',
    city: 'Bengaluru',
    appliances: [
      { product: 'CoolMax 350L Refrigerator', sku: 'SKU-REF-001', order: 'ORD-9101', orderStatus: 'Delivered', asset: 'AST-5101', warranty: 'In warranty', warrantyEnd: '700 days remaining' },
    ],
    scenarios: ['in-warranty'],
    prompt: 'My phone is 7900085051 and my customer ID is 51. Check my order status.',
  },
  {
    id: '52', name: 'Pooja Verma', phone: '7900085052', email: 'pooja52@example.com',
    city: 'Mumbai',
    appliances: [
      { product: 'BreezeCool 1.5T Inverter AC', sku: 'SKU-AC-001', order: 'ORD-9102', orderStatus: 'Out for delivery', asset: 'AST-5201', warranty: 'In warranty', warrantyEnd: '720 days remaining' },
    ],
    scenarios: ['out-for-delivery', 'in-warranty'],
    prompt: 'My phone is 7900085052 and my customer ID is 52. Where is my AC delivery?',
  },
  {
    id: '53', name: 'Rohan Mehta', phone: '7900085053', email: 'rohan53@example.com',
    city: 'Chennai',
    appliances: [
      { product: 'AquaWash 7kg Front-Load', sku: 'SKU-WM-001', order: 'ORD-9103', orderStatus: 'Delivered', asset: 'AST-5301', warranty: 'Warranty expired', warrantyEnd: 'Expired 70 days ago' },
    ],
    scenarios: ['out-of-warranty', 'existing-ticket'],
    prompt: 'My phone is 7900085053 and my customer ID is 53. My washing machine is not draining water.',
  },
  {
    id: '54', name: 'Priya Nair', phone: '7900085054', email: 'priya54@example.com',
    city: 'Hyderabad',
    appliances: [
      { product: 'CoolMax 350L Refrigerator', sku: 'SKU-REF-001', order: 'ORD-9104', orderStatus: 'Delivered', asset: 'AST-5401', warranty: 'In warranty', warrantyEnd: '670 days remaining' },
      { product: 'QuickHeat 25L Convection', sku: 'SKU-MW-001', order: 'ORD-9105', orderStatus: 'Delivered', asset: 'AST-5402', warranty: 'In warranty', warrantyEnd: '350 days remaining' },
    ],
    scenarios: ['multi-appliance', 'in-warranty'],
    prompt: 'My phone is 7900085054 and my customer ID is 54. Check warranty for both my appliances.',
  },
  {
    id: '55', name: 'Sneha Iyer', phone: '7900085055', email: 'sneha55@example.com',
    city: 'Kolkata',
    appliances: [],
    scenarios: ['empty'],
    prompt: 'My phone is 7900085055 and my customer ID is 55. Where is my order?',
  },
  {
    id: '56', name: 'Arjun Reddy', phone: '7900085056', email: 'arjun56@example.com',
    city: 'Hyderabad',
    appliances: [
      { product: 'SparkleWash 13 Place Dishwasher', sku: 'SKU-DW-001', order: 'ORD-9106', orderStatus: 'Delivered', asset: 'AST-5601', warranty: 'In warranty', warrantyEnd: '710 days remaining' },
    ],
    scenarios: ['in-warranty'],
    prompt: 'My phone is 7900085056 and my customer ID is 56. Check my dishwasher warranty.',
  },
  {
    id: '57', name: 'Kavya Menon', phone: '7900085057', email: 'kavya57@example.com',
    city: 'Kochi',
    appliances: [
      { product: 'BreezeCool 1.5T Inverter AC', sku: 'SKU-AC-001', order: 'ORD-9107', orderStatus: 'Delivered', asset: 'AST-5701', warranty: 'Warranty expired', warrantyEnd: 'Expired 70 days ago' },
    ],
    scenarios: ['out-of-warranty'],
    prompt: 'My phone is 7900085057 and my customer ID is 57. My AC is not cooling.',
  },
  {
    id: '58', name: 'Vikram Singh', phone: '7900085058', email: 'vikram58@example.com',
    city: 'New Delhi',
    appliances: [
      { product: 'AquaWash 7kg Front-Load', sku: 'SKU-WM-001', order: 'ORD-9108', orderStatus: 'Delivered', asset: 'AST-5801', warranty: 'In warranty', warrantyEnd: '685 days remaining' },
    ],
    scenarios: ['in-warranty'],
    prompt: 'My phone is 7900085058 and my customer ID is 58. My washing machine is making a loud noise.',
  },
  {
    id: '59', name: 'Ananya Das', phone: '7900085059', email: 'ananya59@example.com',
    city: 'Kolkata',
    appliances: [
      { product: 'QuickHeat 25L Convection', sku: 'SKU-MW-001', order: 'ORD-9109', orderStatus: 'Delivered', asset: 'AST-5901', warranty: 'In warranty', warrantyEnd: '340 days remaining' },
    ],
    scenarios: ['in-warranty'],
    prompt: 'My phone is 7900085059 and my customer ID is 59. My microwave is not heating.',
  },
  {
    id: '60', name: 'Rajesh Kumar', phone: '7900085060', email: 'rajesh60@example.com',
    city: 'Pune',
    appliances: [
      { product: 'BreezeCool 1.5T Inverter AC', sku: 'SKU-AC-001', order: 'ORD-9110', orderStatus: 'Delivered', asset: 'AST-6001', warranty: 'In warranty', warrantyEnd: '640 days remaining' },
      { product: 'AquaWash 7kg Front-Load', sku: 'SKU-WM-001', order: 'ORD-9111', orderStatus: 'Delivered', asset: 'AST-6002', warranty: 'In warranty', warrantyEnd: '660 days remaining' },
    ],
    scenarios: ['multi-appliance', 'in-warranty'],
    prompt: 'My phone is 7900085060 and my customer ID is 60. Check warranty for both my AC and washing machine.',
  },
  {
    id: '61', name: 'Deepika Rao', phone: '7900085061', email: 'deepika61@example.com',
    city: 'Bengaluru',
    appliances: [
      { product: 'CoolMax 350L Refrigerator', sku: 'SKU-REF-001', order: 'ORD-9112', orderStatus: 'Dispatched', asset: null, warranty: null, warrantyEnd: null },
    ],
    scenarios: ['dispatched'],
    prompt: 'My phone is 7900085061 and my customer ID is 61. Where is my fridge delivery?',
  },
  {
    id: '62', name: 'Suresh Patel', phone: '7900085062', email: 'suresh62@example.com',
    city: 'Ahmedabad',
    appliances: [
      { product: 'CoolMax 350L Refrigerator', sku: 'SKU-REF-001', order: 'ORD-9113', orderStatus: 'Delivered', asset: 'AST-6201', warranty: 'Warranty expired', warrantyEnd: 'Expired 20 days ago' },
    ],
    scenarios: ['out-of-warranty'],
    prompt: 'My phone is 7900085062 and my customer ID is 62. My fridge is not cooling properly.',
  },
  {
    id: '63', name: 'Neha Gupta', phone: '7900085063', email: 'neha63@example.com',
    city: 'Chandigarh',
    appliances: [
      { product: 'BreezeCool 1.5T Inverter AC', sku: 'SKU-AC-001', order: 'ORD-9114', orderStatus: 'Placed', asset: null, warranty: null, warrantyEnd: null },
    ],
    scenarios: ['placed'],
    prompt: 'My phone is 7900085063 and my customer ID is 63. When will my AC be delivered?',
  },
  {
    id: '64', name: 'Karthik Nair', phone: '7900085064', email: 'karthik64@example.com',
    city: 'Kochi',
    appliances: [
      { product: 'AquaWash 7kg Front-Load', sku: 'SKU-WM-001', order: 'ORD-9115', orderStatus: 'Delivered', asset: 'AST-6401', warranty: 'In warranty', warrantyEnd: '680 days remaining' },
    ],
    scenarios: ['existing-ticket', 'in-warranty'],
    prompt: 'My phone is 7900085064 and my customer ID is 64. Check status of my existing ticket.',
  },
  {
    id: '65', name: 'Meera Joshi', phone: '7900085065', email: 'meera65@example.com',
    city: 'Pune',
    appliances: [
      { product: 'SparkleWash 13 Place Dishwasher', sku: 'SKU-DW-001', order: 'ORD-9116', orderStatus: 'Delivered', asset: 'AST-6501', warranty: 'In warranty', warrantyEnd: '690 days remaining' },
    ],
    scenarios: ['in-warranty'],
    prompt: 'My phone is 7900085065 and my customer ID is 65. My dishwasher is not draining.',
  },
  {
    id: '66', name: 'Aditya Sharma', phone: '7900085066', email: 'aditya66@example.com',
    city: 'New Delhi',
    appliances: [
      { product: 'QuickHeat 25L Convection', sku: 'SKU-MW-001', order: 'ORD-9117', orderStatus: 'Out for delivery', asset: 'AST-6601', warranty: 'In warranty', warrantyEnd: '350 days remaining' },
    ],
    scenarios: ['out-for-delivery', 'in-warranty'],
    prompt: 'My phone is 7900085066 and my customer ID is 66. Where is my microwave delivery?',
  },
  {
    id: '67', name: 'Divya Kumar', phone: '7900085067', email: 'divya67@example.com',
    city: 'Chennai',
    appliances: [
      { product: 'SparkleWash 13 Place Dishwasher', sku: 'SKU-DW-001', order: 'ORD-9118', orderStatus: 'Delivered', asset: 'AST-6701', warranty: 'Warranty expired', warrantyEnd: 'Expired 120 days ago' },
    ],
    scenarios: ['out-of-warranty'],
    prompt: 'My phone is 7900085067 and my customer ID is 67. My dishwasher is not cleaning properly.',
  },
  {
    id: '68', name: 'Rahul Verma', phone: '7900085068', email: 'rahul68@example.com',
    city: 'Lucknow',
    appliances: [
      { product: 'QuickHeat 25L Convection', sku: 'SKU-MW-001', order: 'ORD-9119', orderStatus: 'Delivered', asset: 'AST-6801', warranty: 'In warranty', warrantyEnd: '330 days remaining' },
    ],
    scenarios: ['in-warranty'],
    prompt: 'My phone is 7900085068 and my customer ID is 68. My microwave is sparking.',
  },
  {
    id: '69', name: 'Shruti Bhat', phone: '7900085069', email: 'shruti69@example.com',
    city: 'Pune',
    appliances: [],
    scenarios: ['empty'],
    prompt: 'My phone is 7900085069 and my customer ID is 69. Show my orders.',
  },
  {
    id: '70', name: 'Manish Tiwari', phone: '7900085070', email: 'manish70@example.com',
    city: 'Kolkata',
    appliances: [
      { product: 'CoolMax 350L Refrigerator', sku: 'SKU-REF-001', order: 'ORD-9120', orderStatus: 'Delivered', asset: 'AST-7001', warranty: 'In warranty', warrantyEnd: '675 days remaining' },
      { product: 'BreezeCool 1.5T Inverter AC', sku: 'SKU-AC-001', order: 'ORD-9121', orderStatus: 'Delivered', asset: 'AST-7002', warranty: 'In warranty', warrantyEnd: '710 days remaining' },
    ],
    scenarios: ['multi-appliance', 'in-warranty'],
    prompt: 'My phone is 7900085070 and my customer ID is 70. Check warranty for both my fridge and AC.',
  },
]

const demoProducts = [
  { sku: 'SKU-REF-001', name: 'CoolMax 350L Refrigerator',       brand: 'Voltas',  price: 45999, icon: 'fa-snowflake' },
  { sku: 'SKU-WM-001',  name: 'AquaWash 7kg Front-Load',         brand: 'Bosch',   price: 32999, icon: 'fa-shirt' },
  { sku: 'SKU-AC-001',  name: 'BreezeCool 1.5T Inverter AC',     brand: 'LG',      price: 38999, icon: 'fa-fan' },
  { sku: 'SKU-MW-001',  name: 'QuickHeat 25L Convection',        brand: 'Samsung', price: 12999, icon: 'fa-fire' },
  { sku: 'SKU-DW-001',  name: 'SparkleWash 13 Place Dishwasher', brand: 'Bosch',   price: 45999, icon: 'fa-utensils' },
]

// ─── Helpers ────────────────────────────────────────────────
const initials = name =>
  name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()

const matchesFilter = (customer, filterKey) => {
  if (filterKey === 'all') return true
  const group = FILTER_SCENARIO_MAP[filterKey] || [filterKey]
  return group.some(s => customer.scenarios.includes(s))
}

// ─── Main App ───────────────────────────────────────────────
function App() {
  // Voice state
  const [status, setStatus] = useState('idle')
  const [active, setActive] = useState(false)
  const [threadId, setThreadId] = useState('')
  const [answer, setAnswer] = useState('')
  const [error, setError] = useState('')
  const [audioUrl, setAudioUrl] = useState('')
  const [transcript, setTranscript] = useState('')
  const [canRetry, setCanRetry] = useState(false)

  // UI state
  const [selectedCustomer, setSelectedCustomer] = useState(demoCustomers[0])
  const [demoPrompt, setDemoPrompt] = useState('')
  const [activeFilter, setActiveFilter] = useState('all')

  // Voice refs (unchanged)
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

  // Filtered list
  const visibleCustomers = useMemo(
    () => demoCustomers.filter(c => matchesFilter(c, activeFilter)),
    [activeFilter],
  )

  // Auto-select first customer when filter changes and current is hidden
  useEffect(() => {
    const visible = visibleCustomers.find(c => c.id === selectedCustomer.id)
    if (!visible && visibleCustomers.length > 0) {
      setSelectedCustomer(visibleCustomers[0])
      setDemoPrompt(visibleCustomers[0].prompt)
    }
  }, [activeFilter])

  // Stats (derived)
  const stats = {
    customers: demoCustomers.length,
    products: demoProducts.length,
    orders: demoCustomers.reduce(
      (s, c) => s + c.appliances.filter(a => a.order).length, 0
    ),
    warranties: demoCustomers.reduce(
      (s, c) => s + c.appliances.filter(a => a.asset).length, 0
    ),
  }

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
      streamRef.current.getTracks().forEach(t => t.stop())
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
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      })
      if (!activeRef.current) {
        stream.getTracks().forEach(t => t.stop())
        return
      }
      streamRef.current = stream
      chunksRef.current = []
      const audioContext = new (window.AudioContext || window.webkitAudioContext)()
      audioContextRef.current = audioContext
      await audioContext.resume()
      const source = audioContext.createMediaStreamSource(stream)
      const analyser = audioContext.createAnalyser()
      analyser.fftSize = 2048
      source.connect(analyser)
      const data = new Uint8Array(analyser.fftSize)
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : 'audio/webm'
      const recorder = new MediaRecorder(
        stream,
        MediaRecorder.isTypeSupported(mimeType) ? { mimeType } : undefined,
      )
      recorderRef.current = recorder
      recorder.ondataavailable = event => {
        if (event.data.size > 0) chunksRef.current.push(event.data)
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
          streamRef.current.getTracks().forEach(t => t.stop())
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
          if (recorder.state === 'recording') recorder.stop()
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
      if (threadIdRef.current) formData.append('thread_id', threadIdRef.current)
      const response = await fetch(`${API}/chat/voice`, {
        method: 'POST',
        body: formData,
      })
      if (!response.ok) {
        let errorMessage = ''
        try {
          const errorData = await response.json()
          errorMessage = errorData.detail || ''
        } catch { /* ignore */ }
        const err = new Error(errorMessage || `Voice service returned ${response.status}`)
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
      const isRateLimit = err.status === 429 || /rate limit|request limit/i.test(err.message)
      setError(
        isRateLimit
          ? 'The AI service has reached its request limit. Please try again in 10–15 minutes. Your conversation is preserved.'
          : err.message || 'The service is temporarily unavailable. Please try again.'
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
    if (activeRef.current) await startListening()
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
    idle: 'Ready to help',
    listening: 'Listening... Speak now',
    processing: 'Understanding your request...',
    speaking: 'Veyora is speaking...',
  }

  const statusIcon = {
    idle: 'fa-microphone',
    listening: 'fa-microphone-lines',
    processing: 'fa-circle-notch',
    speaking: 'fa-volume-high',
  }

  // ─── Render ─────────────────────────────────────────────
  return (
    <main className="app">
      <header className="app-header">
        <div className="brand">
          <div className="logo">
            <i className="fa-solid fa-robot"></i>
          </div>
          <div className="brand-text">
            <h1>Veyora Support</h1>
            <p>AI-Powered Appliance Support</p>
          </div>
        </div>
        <div className="header-right">
          <span className={`status-pill status-${status}`}>
            <i className={`fa-solid ${status === 'processing' ? 'fa-circle-notch fa-spin' : 'fa-circle'}`}></i>
            {status === 'idle' ? 'Online' : statusText[status]}
          </span>
          <span className="demo-pill">
            <i className="fa-solid fa-flask"></i> Demo
          </span>
        </div>
      </header>

      <section className="dashboard">
        {/* ─── Voice Assistant ─── */}
        <div className="voice-card">
          <div className="voice-header">
            <span className="eyebrow">
              <i className="fa-solid fa-waveform-lines"></i> Voice Interface
            </span>
            <h2>Talk to Veyora</h2>
            <p className="subtitle">Press the mic and speak naturally — I'll listen and respond.</p>
          </div>

          <div className={`mic-stage ${status}`}>
            <div className="mic-ring mic-ring-1"></div>
            <div className="mic-ring mic-ring-2"></div>
            <button
              className={`mic-btn mic-${status}`}
              onClick={active ? endConversation : (canRetry ? retryConversation : startConversation)}
              aria-label={active ? 'End conversation' : 'Start conversation'}
            >
              <i className={`fa-solid ${active ? 'fa-stop' : statusIcon[status]}`}></i>
            </button>
          </div>

          <p className="status-text">
            {active
              ? statusText[status]
              : canRetry
                ? 'Request failed — click to retry'
                : 'Click the mic to start a conversation'}
          </p>

          <div className="voice-actions">
            {active ? (
              <button onClick={endConversation} className="btn btn-danger">
                <i className="fa-solid fa-stop"></i> End Conversation
              </button>
            ) : (
              <button
                onClick={canRetry ? retryConversation : startConversation}
                className="btn btn-primary btn-lg"
              >
                <i className={`fa-solid ${canRetry ? 'fa-redo' : 'fa-play'}`}></i>
                {canRetry ? 'Try Again' : 'Start Conversation'}
              </button>
            )}
          </div>

          {demoPrompt && (
            <div className="prompt-card">
              <div className="prompt-header">
                <i className="fa-solid fa-lightbulb"></i>
                <span>Suggested question</span>
                <button
                  className="prompt-clear"
                  onClick={() => setDemoPrompt('')}
                  aria-label="Clear suggestion"
                >
                  <i className="fa-solid fa-xmark"></i>
                </button>
              </div>
              <p className="prompt-text">{demoPrompt}</p>
              <p className="prompt-hint">
                <i className="fa-solid fa-circle-info"></i>
                Read this aloud after clicking the mic
              </p>
            </div>
          )}

          {transcript && (
            <div className="conversation-bubble bubble-user">
              <div className="bubble-icon">
                <i className="fa-solid fa-user"></i>
              </div>
              <div className="bubble-body">
                <span className="bubble-label">You said</span>
                <p>{transcript}</p>
              </div>
            </div>
          )}

          {answer && (
            <div className="conversation-bubble bubble-assistant">
              <div className="bubble-icon">
                <i className="fa-solid fa-robot"></i>
              </div>
              <div className="bubble-body">
                <span className="bubble-label">Veyora responded</span>
                <p>{answer}</p>
                {audioUrl && (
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
                )}
              </div>
            </div>
          )}

          {threadId && (
            <p className="thread-info">
              <i className="fa-solid fa-circle-check"></i>
              Conversation active
            </p>
          )}

          {error && (
            <div className="error-box">
              <i className="fa-solid fa-triangle-exclamation"></i>
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* ─── Demo Playground ─── */}
        <div className="playground">
          <div className="playground-header">
            <div>
              <span className="eyebrow">
                <i className="fa-solid fa-database"></i> Sample Data
              </span>
              <h2>Demo Playground</h2>
              <p className="subtitle">Pick a customer to see their details and test scenario.</p>
            </div>
          </div>

          {/* Stats */}
          <div className="stats-grid">
            <div className="stat-card">
              <i className="fa-solid fa-users stat-icon"></i>
              <strong>{stats.customers}</strong>
              <span>Customers</span>
            </div>
            <div className="stat-card">
              <i className="fa-solid fa-box stat-icon"></i>
              <strong>{stats.products}</strong>
              <span>Products</span>
            </div>
            <div className="stat-card">
              <i className="fa-solid fa-receipt stat-icon"></i>
              <strong>{stats.orders}</strong>
              <span>Orders</span>
            </div>
            <div className="stat-card">
              <i className="fa-solid fa-shield-halved stat-icon"></i>
              <strong>{stats.warranties}</strong>
              <span>Warranties</span>
            </div>
          </div>

          {/* Filter tabs */}
          <div className="filter-tabs">
            {FILTERS.map(f => {
              const count = f.key === 'all'
                ? demoCustomers.length
                : demoCustomers.filter(c => matchesFilter(c, f.key)).length
              return (
                <button
                  key={f.key}
                  className={`filter-tab ${activeFilter === f.key ? 'active' : ''}`}
                  onClick={() => setActiveFilter(f.key)}
                >
                  <i className={`fa-solid ${f.icon}`}></i>
                  <span>{f.label}</span>
                  <span className="filter-count">{count}</span>
                </button>
              )
            })}
          </div>

          {/* Customer list */}
          <div className="customer-list">
            {visibleCustomers.map(customer => {
              const primary = SCENARIO_TAGS[customer.scenarios[0]] || SCENARIO_TAGS['in-warranty']
              return (
                <button
                  key={customer.id}
                  className={`customer-item ${selectedCustomer.id === customer.id ? 'selected' : ''}`}
                  onClick={() => {
                    setSelectedCustomer(customer)
                    setDemoPrompt(customer.prompt)
                  }}
                >
                  <span className={`customer-avatar avatar-${primary.cls}`}>
                    {initials(customer.name)}
                  </span>
                  <span className="customer-item-body">
                    <span className="customer-item-name">{customer.name}</span>
                    <span className="customer-item-meta">
                      ID {customer.id} · {customer.phone}
                    </span>
                  </span>
                  <span className={`scenario-badge badge-${primary.cls}`}>
                    <i className={`fa-solid ${primary.icon}`}></i>
                    {primary.label}
                  </span>
                </button>
              )
            })}
          </div>

          {/* Customer detail */}
          <div className="detail-card">
            <div className="detail-head">
              <div className="detail-head-left">
                <span className={`customer-avatar avatar-${(SCENARIO_TAGS[selectedCustomer.scenarios[0]] || SCENARIO_TAGS['in-warranty']).cls} avatar-lg`}>
                  {initials(selectedCustomer.name)}
                </span>
                <div>
                  <h3>{selectedCustomer.name}</h3>
                  <p className="detail-meta">
                    Customer ID <strong>{selectedCustomer.id}</strong> · {selectedCustomer.city}
                  </p>
                </div>
              </div>
              <div className="scenario-badges">
                {selectedCustomer.scenarios.map(s => {
                  const tag = SCENARIO_TAGS[s]
                  if (!tag) return null
                  return (
                    <span key={s} className={`scenario-badge badge-${tag.cls}`}>
                      <i className={`fa-solid ${tag.icon}`}></i>
                      {tag.label}
                    </span>
                  )
                })}
              </div>
            </div>

            <div className="detail-contact-grid">
              <div className="contact-item">
                <i className="fa-solid fa-phone"></i>
                <div>
                  <small>Phone</small>
                  <strong>{selectedCustomer.phone}</strong>
                </div>
              </div>
              <div className="contact-item">
                <i className="fa-solid fa-envelope"></i>
                <div>
                  <small>Email</small>
                  <strong>{selectedCustomer.email}</strong>
                </div>
              </div>
              <div className="contact-item">
                <i className="fa-solid fa-location-dot"></i>
                <div>
                  <small>City</small>
                  <strong>{selectedCustomer.city}</strong>
                </div>
              </div>
              <div className="contact-item">
                <i className="fa-solid fa-id-badge"></i>
                <div>
                  <small>Customer ID</small>
                  <strong>{selectedCustomer.id}</strong>
                </div>
              </div>
            </div>

            {selectedCustomer.appliances.length === 0 ? (
              <div className="empty-state">
                <i className="fa-solid fa-box-open"></i>
                <strong>No appliances registered</strong>
                <p>This customer has no orders or warranties yet — good for testing empty-account responses.</p>
              </div>
            ) : (
              <div className="appliance-list">
                <h4 className="subheading">
                  <i className="fa-solid fa-toolbox"></i>
                  Registered Appliances ({selectedCustomer.appliances.length})
                </h4>
                {selectedCustomer.appliances.map((app, idx) => (
                  <div key={idx} className="appliance-card">
                    <div className="appliance-row">
                      <span className="appliance-label">
                        <i className="fa-solid fa-box"></i> Appliance
                      </span>
                      <strong>{app.product}</strong>
                      <small>{app.sku}</small>
                    </div>
                    <div className="appliance-row">
                      <span className="appliance-label">
                        <i className="fa-solid fa-receipt"></i> Order
                      </span>
                      <strong>{app.order}</strong>
                      <small>Status: {app.orderStatus}</small>
                    </div>
                    <div className="appliance-row">
                      <span className="appliance-label">
                        <i className="fa-solid fa-shield-halved"></i> Warranty
                      </span>
                      {app.asset ? (
                        <>
                          <strong>{app.asset}</strong>
                          <span className={`warranty-pill ${app.warranty === 'In warranty' ? 'valid' : 'expired'}`}>
                            <i className={`fa-solid ${app.warranty === 'In warranty' ? 'fa-circle-check' : 'fa-circle-xmark'}`}></i>
                            {app.warranty}
                          </span>
                          <small>{app.warrantyEnd}</small>
                        </>
                      ) : (
                        <small className="muted-text">Not yet registered — awaiting delivery</small>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="test-scenario-card">
              <div className="test-scenario-header">
                <i className="fa-solid fa-flask"></i>
                <strong>Test this scenario</strong>
              </div>
              <p className="test-scenario-text">{selectedCustomer.prompt}</p>
              <button
                className="btn btn-primary"
                onClick={() => setDemoPrompt(selectedCustomer.prompt)}
              >
                <i className="fa-solid fa-microphone"></i> Use this question
              </button>
            </div>
          </div>

          {/* Product catalogue */}
          <h4 className="subheading">
            <i className="fa-solid fa-tags"></i> Product Catalogue
          </h4>
          <div className="product-grid">
            {demoProducts.map(product => (
              <div className="product-card" key={product.sku}>
                <div className="product-icon">
                  <i className={`fa-solid ${product.icon}`}></i>
                </div>
                <div className="product-body">
                  <strong>{product.name}</strong>
                  <small>{product.brand} · {product.sku}</small>
                </div>
                <div className="product-price">
                  ₹{product.price.toLocaleString('en-IN')}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="app-footer">
        <i className="fa-solid fa-bolt"></i> Powered by Veyora AI
      </footer>
    </main>
  )
}

export default App