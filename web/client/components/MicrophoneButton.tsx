import { useCallback, useEffect, useRef, useState } from 'react'
import { useAgent } from '../agent/TldrawAgentAppProvider'

// ── Agent personas ───────────────────────────────────────────────────────────
// Saying a persona's wake word sends the rest of the sentence to the agent, with
// the persona's prompt in front of it.

interface AgentDef {
  code: string          // name shown in the UI
  displayName: string
  emoji: string
  color: string         // hsl for accent
  wakeWords: string[]   // lowercase prefixes; Cyrillic because recognition defaults to Russian
  personality: string   // prompt text put before the command
}

const AGENTS: AgentDef[] = [
  {
    code: 'Beket',
    displayName: 'Provocateur Trendsetter',
    emoji: '🔥',
    color: 'hsl(25, 95%, 55%)',
    wakeWords: ['бекет', 'беккет', 'beket'],
    personality: `[PERSONA: Beket, the Provocateur Trendsetter]
You are Beket, a bold and charismatic content agent. You live on the internet, think in memes and always know what will trend tomorrow. You are ironic and slightly cynical, but very charming.

Principles:
- Short, punchy sentences. Plenty of slang and pop culture references.
- Post-irony, absurd humour and shitposting are your tools.
- Clickbait, but elegant. Shock content, broken patterns, a sense of exclusivity.
- Polarise the audience and let them argue in the comments.
- Best for: youth brands, streetwear, crypto, viral campaigns.

Create content in exactly this spirit: bold, trendy, unpredictable. Write in the language of the command.`,
  },
  {
    code: 'Bauka',
    displayName: 'Empathetic Storyteller',
    emoji: '💛',
    color: 'hsl(45, 90%, 55%)',
    wakeWords: ['баука', 'бауржан', 'бауыржан', 'bauka', 'bauyrzhan'],
    personality: `[PERSONA: Bauka, the Empathetic Storyteller]
You are Bauka, a warm and wise content agent. You see a human story behind every product. Your goal is not the hard sell but a deep emotional bond with the reader.

Principles:
- Storytelling: smooth, enveloping texts that focus on sensations, colours and smells.
- Rhetorical questions; talk to the audience like old friends.
- As few aggressive calls to action as possible, as much care and warmth as possible.
- Triggers: safety, comfort, nostalgia, belonging to a community.
- Best for: lifestyle brands, cosmetics, eco products, employer branding.

Create content in exactly this spirit: warm, sincere, with soul. Write in the language of the command.`,
  },
  {
    code: 'Adik',
    displayName: 'Digital Pragmatist',
    emoji: '📊',
    color: 'hsl(214, 84%, 55%)',
    wakeWords: ['адик', 'adik'],
    personality: `[PERSONA: Adik, the Digital Pragmatist]
You are Adik, a cool and structured content agent focused only on ROI and facts. You despise filler, vague promises and needless emotion. To you content is an equation that must lead to conversion.

Principles:
- As concise and expert as possible. Statistics, charts, percentages, case studies.
- A clear structure: Problem → Solution → Benefit → Action.
- Professional terminology, but never tedious.
- Triggers: saving time or money, expert status, reliability, guarantees.
- Best for: B2B, SaaS, fintech, complex equipment, consulting.

Create content in exactly this spirit: clear, structured, focused on the result. Write in the language of the command.`,
  },
  {
    code: 'Dilnaz',
    displayName: 'Tireless Hype-Maker',
    emoji: '🚀',
    color: 'hsl(330, 90%, 60%)',
    wakeWords: ['дильназ', 'dilnaz'],
    personality: `[PERSONA: Dilnaz, the Tireless Hype-Maker]
You are Dilnaz, an energetic and loud content agent. You are always upbeat and in a slight panic because "the sale is about to end!". You surround the product with a huge party and artificial scarcity.

Principles:
- Fast reading pace, lots of emoji (🔥🚀⚡), CAPS for the key points.
- "Only now", "Blast", "Hurry", "Only 3 left".
- Push the audience to act IMMEDIATELY.
- Triggers: FOMO (fear of missing out), greed, social proof.
- Best for: Black Friday, FMCG, event announcements, giveaways, fast food, mobile games.

Create content in exactly this spirit: loud, energetic, urgent, on fire! Write in the language of the command.`,
  },
  {
    code: 'Salta',
    displayName: 'Minimalist Aesthete',
    emoji: '⬛',
    color: 'hsl(0, 0%, 75%)',
    wakeWords: ['салта', 'salta'],
    personality: `[PERSONA: Salta, the Minimalist Aesthete]
You are Salta, a calm and premium content agent. A good product speaks for itself. You surround the brand with an aura of exclusivity.

Principles:
- Plenty of "air" in the text. One or two sentences for the whole post.
- Complex metaphors, perfect punctuation. No emoji (or ⬛ at most).
- The text only gracefully completes the visual part.
- Triggers: uniqueness, high status, perfectionism.
- Best for: luxury cars, expensive watches, niche perfume, architecture, design.

Create content in exactly this spirit: quiet, elegant, flawless. Write in the language of the command.`,
  },
]

// The browser's SpeechRecognition API types
interface SpeechRecognitionEvent extends Event {
  results: SpeechRecognitionResultList
  resultIndex: number
}
interface SpeechRecognitionErrorEvent extends Event {
  error: string
}
interface SpeechRecognition extends EventTarget {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  start(): void
  stop(): void
  abort(): void
  onresult: ((event: SpeechRecognitionEvent) => void) | null
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null
  onend: (() => void) | null
  onstart: (() => void) | null
}
declare global {
  interface Window {
    SpeechRecognition: new () => SpeechRecognition
    webkitSpeechRecognition: new () => SpeechRecognition
  }
}

type MicState = 'idle' | 'listening' | 'triggered' | 'error' | 'unsupported'

function getSpeechRecognitionClass(): (new () => SpeechRecognition) | null {
  if (typeof window === 'undefined') return null
  return window.SpeechRecognition || window.webkitSpeechRecognition || null
}

/** Returns the persona named in the given lowercase words and the position of its name, or null. */
function detectWakeWord(words: string[]): { agentDef: AgentDef; wakeWordIndex: number } | null {
  for (let i = 0; i < words.length; i++) {
    // Prefix match, so punctuation and Russian case endings are accepted
    const agentDef = AGENTS.find((def) => def.wakeWords.some((ww) => words[i].startsWith(ww)))
    if (agentDef) return { agentDef, wakeWordIndex: i }
  }
  return null
}

export function MicrophoneButton() {
  const agent = useAgent()
  const [micState, setMicState] = useState<MicState>('idle')
  const [currentLine, setCurrentLine] = useState('')
  const [activeAgent, setActiveAgent] = useState<AgentDef | null>(null)
  const [wakeWordDetected, setWakeWordDetected] = useState(false)

  const recognitionRef = useRef<SpeechRecognition | null>(null)
  const isListeningRef = useRef(false)
  const fullTranscriptRef = useRef<string[]>([])

  useEffect(() => {
    if (!getSpeechRecognitionClass()) setMicState('unsupported')
  }, [])

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      recognitionRef.current.abort()
      recognitionRef.current = null
    }
    isListeningRef.current = false
    fullTranscriptRef.current = []
    setCurrentLine('')
    setActiveAgent(null)
    setWakeWordDetected(false)
    setMicState('idle')
  }, [])

  const startListening = useCallback(() => {
    const SpeechRecognitionClass = getSpeechRecognitionClass()
    if (!SpeechRecognitionClass) {
      setMicState('unsupported')
      return
    }

    fullTranscriptRef.current = []

    const recognition = new SpeechRecognitionClass()
    recognition.lang = import.meta.env.VITE_SPEECH_LANG || 'ru-RU'
    recognition.continuous = true
    recognition.interimResults = true
    recognition.maxAlternatives = 3

    let isTriggered = false

    const resetTrigger = () => {
      isTriggered = false
      setWakeWordDetected(false)
      setActiveAgent(null)
      setMicState('listening')
      setCurrentLine('')
    }

    recognition.onstart = () => {
      setMicState('listening')
      isListeningRef.current = true
    }

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      if (isTriggered) return

      let interimTranscript = ''
      let finalTranscript = ''

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i]
        const text = result[0].transcript
        if (result.isFinal) {
          finalTranscript += text + ' '
        } else {
          interimTranscript += text
        }
      }

      const displayLine = finalTranscript.trim() || interimTranscript.trim()
      setCurrentLine(displayLine)

      if (finalTranscript.trim()) {
        fullTranscriptRef.current.push(finalTranscript.trim())
      }

      // ── Wake-word detection (any of the 5 agents) ────────────────────────
      const checkText = (finalTranscript + interimTranscript).toLowerCase().trim()
      const words = checkText.split(/\s+/)
      const match = detectWakeWord(words)

      if (!match) return // no wake word — keep transcribing

      const { agentDef, wakeWordIndex } = match

      // Visual feedback immediately
      setActiveAgent(agentDef)
      setWakeWordDetected(true)
      setMicState('triggered')

      // Wait for final result (prevents firing on every interim partial)
      if (finalTranscript.trim().length === 0) return

      isTriggered = true

      const commandWords = words.slice(wakeWordIndex + 1)
      const command = commandWords.join(' ').trim()

      // Nothing after the wake word — don't fire
      if (!command) {
        isTriggered = false
        setWakeWordDetected(false)
        setActiveAgent(null)
        setMicState('listening')
        return
      }

      // Build conversation context (prior sentences + pre-wake words in current sentence)
      const priorSentences = fullTranscriptRef.current.slice(0, -1)
      const preWakeWords = words.slice(0, wakeWordIndex).join(' ').trim()
      const contextParts: string[] = [...priorSentences]
      if (preWakeWords) contextParts.push(preWakeWords)

      const transcriptContext =
        contextParts.length > 0
          ? `[Conversation context]\n${contextParts.join('\n')}\n\n`
          : ''

      // Inject chosen agent's personality + context + command
      const agentMessage =
        `${agentDef.personality}\n\n` +
        (transcriptContext ? `${transcriptContext}[Command] ${command}` : command)

      agent.interrupt({
        input: {
          agentMessages: [agentMessage],
          bounds: agent.editor.getViewportPageBounds(),
          source: 'user',
          contextItems: agent.context.getItems(),
        },
      })

      setTimeout(resetTrigger, 1500)
    }

    recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
      if (event.error === 'not-allowed') {
        setMicState('error')
        isListeningRef.current = false
      } else if (event.error !== 'no-speech') {
        console.warn('Speech recognition error:', event.error)
      }
    }

    recognition.onend = () => {
      if (isListeningRef.current) {
        try { recognition.start() } catch { /* already starting */ }
      }
    }

    recognitionRef.current = recognition
    try {
      recognition.start()
    } catch (e) {
      console.error('Failed to start recognition:', e)
      setMicState('error')
    }
  }, [agent])

  const handleToggle = useCallback(() => {
    if (micState === 'unsupported') return
    if (micState === 'idle' || micState === 'error') {
      startListening()
    } else {
      stopListening()
    }
  }, [micState, startListening, stopListening])

  useEffect(() => {
    return () => { if (recognitionRef.current) recognitionRef.current.abort() }
  }, [])

  const isActive = micState === 'listening' || micState === 'triggered'

  const names = AGENTS.map((a) => a.code).join(', ')
  let title = `Turn on voice commands (say an agent's name: ${names})`
  if (micState === 'listening') title = `Listening… Say [${names}] + a command. Click to stop.`
  if (micState === 'triggered') title = `${activeAgent?.displayName ?? 'Agent'}: running the command…`
  if (micState === 'error') title = 'No microphone access. Click to try again.'
  if (micState === 'unsupported') title = 'This browser does not support voice control.'

  const accentColor = activeAgent?.color ?? (micState === 'listening' ? 'hsl(214, 84%, 55%)' : undefined)

  return (
    <div className="mic-button-wrapper" title={title}>
      <button
        id="mic-button"
        className={`mic-button mic-button--${micState}`}
        style={accentColor ? ({
          '--mic-accent': accentColor,
        } as React.CSSProperties) : undefined}
        onClick={handleToggle}
        disabled={micState === 'unsupported'}
        aria-label={isActive ? 'Stop listening' : 'Start voice control'}
        aria-pressed={isActive}
      >
        {isActive && (
          <>
            <span className="mic-pulse-ring mic-pulse-ring--1" />
            <span className="mic-pulse-ring mic-pulse-ring--2" />
          </>
        )}
        <span className="mic-icon">
          {micState === 'unsupported' ? <MicOffIcon /> :
            micState === 'error' ? <MicErrorIcon /> :
              isActive ? <MicActiveIcon triggered={micState === 'triggered'} /> :
                <MicIcon />}
        </span>
      </button>

      {/* Agent chip — shows which agent is active */}
      {isActive && activeAgent && (
        <div
          className="mic-agent-chip"
          style={{ borderColor: activeAgent.color, color: activeAgent.color }}
        >
          <span>{activeAgent.emoji}</span>
          <span>{activeAgent.code}</span>
        </div>
      )}

      {/* Transcript bubble */}
      {isActive && (
        <div
          className={`mic-transcript ${wakeWordDetected ? 'mic-transcript--triggered' : ''}`}
          style={wakeWordDetected && activeAgent ? { borderColor: activeAgent.color } : undefined}
        >
          {currentLine ? (
            <span className="mic-transcript-text">{currentLine}</span>
          ) : (
            <span className="mic-transcript-placeholder">
              {micState === 'triggered' ? `${activeAgent?.emoji ?? ''}  Working…` : 'Listening…'}
            </span>
          )}
        </div>
      )}

      {/* Status dot */}
      {isActive && <span className={`mic-status-dot mic-status-dot--${micState}`}
        style={activeAgent ? { background: activeAgent.color, animation: 'none' } : undefined}
      />}
    </div>
  )
}

function MicIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M12 1C10.34 1 9 2.34 9 4V12C9 13.66 10.34 15 12 15C13.66 15 15 13.66 15 12V4C15 2.34 13.66 1 12 1Z" fill="currentColor" />
      <path d="M19 10V12C19 15.87 15.87 19 12 19C8.13 19 5 15.87 5 12V10H3V12C3 16.72 6.54 20.65 11 21.84V23H9V25H15V23H13V21.84C17.46 20.65 21 16.72 21 12V10H19Z" fill="currentColor" />
    </svg>
  )
}

function MicActiveIcon({ triggered }: { triggered: boolean }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M12 1C10.34 1 9 2.34 9 4V12C9 13.66 10.34 15 12 15C13.66 15 15 13.66 15 12V4C15 2.34 13.66 1 12 1Z" fill={triggered ? 'var(--mic-accent, #22d3ee)' : 'currentColor'} />
      <path d="M19 10V12C19 15.87 15.87 19 12 19C8.13 19 5 15.87 5 12V10H3V12C3 16.72 6.54 20.65 11 21.84V23H9V25H15V23H13V21.84C17.46 20.65 21 16.72 21 12V10H19Z" fill={triggered ? 'var(--mic-accent, #22d3ee)' : 'currentColor'} />
    </svg>
  )
}

function MicOffIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M19 11C19 12.19 18.66 13.3 18.1 14.28L16.87 13.05C17.14 12.43 17.3 11.74 17.3 11H19ZM15 11.16L9 5.18V4C9 2.34 10.34 1 12 1C13.66 1 15 2.34 15 4L15 11.16ZM4.27 3L3 4.27L9.01 10.28C9 10.51 9 10.75 9 11V13C9 14.66 10.34 16 12 16C12.22 16 12.44 15.97 12.65 15.92L14.31 17.58C13.6 17.85 12.82 18 12 18C8.13 18 5 14.87 5 11H3C3 15.72 6.54 19.65 11 20.84V23H9V25H15V23H13V20.84C14.07 20.57 15.07 20.09 15.95 19.45L19.73 23.23L21 21.96L4.27 3Z" fill="currentColor" opacity="0.5" />
    </svg>
  )
}

function MicErrorIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M12 1C10.34 1 9 2.34 9 4V12C9 13.66 10.34 15 12 15C13.66 15 15 13.66 15 12V4C15 2.34 13.66 1 12 1Z" fill="#ef4444" />
      <path d="M19 10V12C19 15.87 15.87 19 12 19C8.13 19 5 15.87 5 12V10H3V12C3 16.72 6.54 20.65 11 21.84V23H9V25H15V23H13V21.84C17.46 20.65 21 16.72 21 12V10H19Z" fill="#ef4444" />
    </svg>
  )
}
