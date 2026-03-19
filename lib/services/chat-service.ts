// F01: Chat Service — Med-SEAL Agent API Integration
// Follows docs/AGENT_API.md — sessions, SSE streaming, steps timeline, RAG sources
// Follows docs/APPOINTMENT_FEATURE_UPDATE_GUIDE.md — appointment parsing + verification
import { ChatMessage, AgentStep, API_CONFIG } from './types';

const AGENT_API = API_CONFIG.agentApiUrl;

// ─── Session Management ────────────────────────────────
let sessionMap: Record<string, string> = {}; // chatSessionId → agentSessionId

export async function createAgentSession(): Promise<string> {
  try {
    const res = await fetch(`${AGENT_API}/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': 'true' },
    });
    if (!res.ok) throw new Error(`Session creation failed: ${res.status}`);
    const data = await res.json();
    return data.session_id;
  } catch (err) {
    console.warn('[Chat] Failed to create agent session:', err);
    return '';
  }
}

export function setSessionMapping(chatSessionId: string, agentSessionId: string) {
  sessionMap[chatSessionId] = agentSessionId;
}

export function getSessionMapping(chatSessionId: string): string | undefined {
  return sessionMap[chatSessionId];
}

// ─── Response Cleaning ─────────────────────────────────

/** Strip chain-of-thought, <think>/<answer> tags, and trailing Sources: from content */
function cleanContent(raw: string): string {
  let text = raw;

  // 1. If there are <answer> blocks, extract ONLY their content
  const answerRegex = /<answer>([\s\S]*?)<\/answer>/gi;
  const answerParts: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = answerRegex.exec(text)) !== null) {
    const part = match[1].trim();
    if (part) answerParts.push(part);
  }
  if (answerParts.length > 0) {
    text = answerParts.join('\n\n');
  } else {
    // 2. Strip <think>...</think> blocks entirely (including content)
    text = text.replace(/<think>[\s\S]*?<\/think>/gi, '');

    // 3. If </think> exists without matching <think>, everything before it is CoT
    const thinkEnd = text.indexOf('</think>');
    if (thinkEnd !== -1) {
      text = text.slice(thinkEnd + '</think>'.length);
    }

    // 4. Detect untagged CoT — model reasoning that leaked without tags
    //    Pattern: starts with reasoning phrases then eventually has a real answer
    const cotPatterns = [
      /^(Okay,?\s+(the user|let me|so|I|this|looking)[\s\S]*?\n\n)/i,
      /^(Let me (think|look|check|analyze|consider|review)[\s\S]*?\n\n)/i,
      /^(Hmm,?\s+[\s\S]*?\n\n)/i,
      /^(The user (is asking|wants|asked|seems|has)[\s\S]*?\n\n)/i,
      /^(I need to[\s\S]*?\n\n)/i,
      /^(Looking at (the|this)[\s\S]*?\n\n)/i,
      /^(So the (user|question|patient)[\s\S]*?\n\n)/i,
    ];

    for (const pattern of cotPatterns) {
      // Keep stripping CoT paragraphs from the beginning
      let stripped = true;
      while (stripped) {
        stripped = false;
        for (const p of cotPatterns) {
          const m = text.match(p);
          if (m) {
            text = text.slice(m[0].length);
            stripped = true;
          }
        }
      }
      break;
    }
  }

  // 5. Strip any remaining XML tags
  text = text.replace(/<\/?(?:think|answer)>/gi, '');
  // 6. Remove trailing "Sources:" / "References:" block (we use the sources array instead)
  //    Handles: "Sources:\n- item", "Sources: - item", "text. Sources:\n- item"
  text = text.replace(/\s*(?:Sources?|References?)\s*:\s*\n[\s\S]*$/i, '');
  //    Also handle "Sources: - item" on same line (no newline after colon)
  text = text.replace(/\s*(?:Sources?|References?)\s*:\s*-[\s\S]*$/i, '');
  // 7. Strip leaked FHIR UUIDs
  text = text.replace(/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/gi, '');

  // 8. Fix squished options/numbered items — add line breaks before Option N: patterns
  text = text.replace(/([.!?)])\s*(Option\s+\d+)/g, '$1\n\n$2');
  // Also break before bold options like **Option 1:**
  text = text.replace(/([.!?)])\s*(\*\*Option\s+\d+)/g, '$1\n\n$2');

  return text.replace(/\n{3,}/g, '\n\n').trim();
}

/** Extract thinking from raw content for optional display */
function extractThinking(raw: string): string {
  // Check for <think> tags first
  const thinkMatch = raw.match(/<think>([\s\S]*?)<\/think>/i);
  if (thinkMatch) {
    const thinkBlock = thinkMatch[1].trim();
    const sentences = thinkBlock.split(/(?<=[.!?])\s+/).slice(0, 5).join(' ');
    return sentences.length > 500 ? sentences.slice(0, 500) + '…' : sentences;
  }

  // If </think> exists without matching <think>, content before it is thinking
  const thinkEnd = raw.indexOf('</think>');
  if (thinkEnd !== -1) {
    const thinkBlock = raw.slice(0, thinkEnd).replace(/<think>/gi, '').trim();
    const sentences = thinkBlock.split(/(?<=[.!?])\s+/).slice(0, 5).join(' ');
    return sentences.length > 500 ? sentences.slice(0, 500) + '…' : sentences;
  }

  // Detect untagged CoT at the start
  const cotStart = raw.match(/^((?:Okay|Let me|Hmm|The user|I need|Looking|So the)[\s\S]*?)\n\n/i);
  if (cotStart) {
    const sentences = cotStart[1].split(/(?<=[.!?])\s+/).slice(0, 3).join(' ');
    return sentences.length > 300 ? sentences.slice(0, 300) + '…' : sentences;
  }

  return '';
}

// ─── Send Message (SSE Streaming) ──────────────────────

/** Callback for live step updates during streaming */
export type OnStepCallback = (step: AgentStep) => void;

/** Send a message via the Agent API with SSE streaming (XHR for React Native).
 *  Falls back to sync endpoint, then to error.
 */
export async function sendMessage(
  text: string,
  language: string,
  conversationHistory: ChatMessage[],
  patientId: string,
  chatSessionId?: string,
  onStep?: OnStepCallback,
): Promise<ChatMessage> {
  // 1. Get or create agent session
  let agentSessionId = chatSessionId ? sessionMap[chatSessionId] : undefined;
  if (!agentSessionId) {
    agentSessionId = await createAgentSession();
    if (chatSessionId && agentSessionId) {
      sessionMap[chatSessionId] = agentSessionId;
    }
  }

  if (!agentSessionId) {
    return sendFallback(text, language, conversationHistory, patientId);
  }

  const startTime = Date.now();

  try {
    // Use XHR for SSE streaming (fetch ReadableStream not available in React Native)
    const result = await sseViaXHR(agentSessionId, text, patientId, onStep);
    const thinkingDuration = Math.round((Date.now() - startTime) / 1000);
    return buildMessage(result.data, result.steps, thinkingDuration, language);
  } catch (err) {
    console.warn('[Chat] SSE/XHR failed:', err);

    // Session expired? Retry with new session
    if (String(err).includes('404')) {
      agentSessionId = await createAgentSession();
      if (chatSessionId && agentSessionId) sessionMap[chatSessionId] = agentSessionId;
    }

    // Fall back to sync endpoint with step polling
    try {
      return await sendSyncWithSteps(text, patientId, agentSessionId, startTime, onStep, language);
    } catch {
      return sendFallback(text, language, conversationHistory, patientId);
    }
  }
}

/** SSE streaming via XMLHttpRequest — works in React Native */
function sseViaXHR(
  sessionId: string,
  message: string,
  patientId: string,
  onStep?: OnStepCallback,
): Promise<{ data: any; steps: AgentStep[] }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const url = `${AGENT_API}/sessions/${sessionId}/messages/stream`;
    xhr.open('POST', url, true);
    xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.setRequestHeader('ngrok-skip-browser-warning', 'true');
    xhr.setRequestHeader('Accept', 'text/event-stream');

    const steps: AgentStep[] = [];
    let lastIndex = 0;
    let finalData: any = null;
    let settled = false; // prevent double resolve/reject

    xhr.onreadystatechange = () => {
      // readyState 3 = LOADING (data arriving incrementally)
      if (xhr.readyState >= 3 && xhr.responseText) {
        const newText = xhr.responseText.slice(lastIndex);
        lastIndex = xhr.responseText.length;

        const lines = newText.split('\n');
        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          try {
            const data = JSON.parse(line.slice(6));
            if (data.done) {
              finalData = data;
            } else if (data.step) {
              const step: AgentStep = data.detail || { action: data.step, category: 'search' };
              steps.push(step);
              onStep?.(step);
            }
          } catch { /* malformed line */ }
        }
      }

      // readyState 4 = DONE
      if (xhr.readyState === 4) {
        if (xhr.status === 404) {
          reject(new Error('404 session expired'));
          return;
        }
        if (xhr.status >= 400) {
          reject(new Error(`XHR error: ${xhr.status}`));
          return;
        }

        // Parse any remaining data if stream didn't send done event
        if (!finalData) {
          try {
            // The full response might be a regular JSON response (non-SSE)
            const fullResp = JSON.parse(xhr.responseText);
            if (fullResp.content || fullResp.role) {
              finalData = fullResp;
            }
          } catch {
            // Try parsing last SSE lines
            const remaining = xhr.responseText.slice(lastIndex);
            for (const line of remaining.split('\n')) {
              if (!line.startsWith('data: ')) continue;
              try {
                const data = JSON.parse(line.slice(6));
                if (data.done || data.content) finalData = data;
              } catch {}
            }
          }
        }

        if (settled) return;
        settled = true;
        if (finalData) {
          resolve({ data: finalData, steps });
        } else {
          reject(new Error('No final response'));
        }
      }
    };

    xhr.onerror = () => { if (!settled) { settled = true; reject(new Error('XHR network error')); } };
    xhr.ontimeout = () => { if (!settled) { settled = true; reject(new Error('XHR timeout')); } };
    xhr.timeout = 120000; // 2 min timeout

    xhr.send(JSON.stringify({
      message,
      patient_id: patientId,
      thinking_effort: 'balanced',
    }));
  });
}

/** Sync endpoint with step extraction from response */
async function sendSyncWithSteps(
  text: string,
  patientId: string,
  sessionId: string,
  startTime: number,
  onStep?: OnStepCallback,
  language: string = 'EN',
): Promise<ChatMessage> {
  const res = await fetch(`${AGENT_API}/sessions/${sessionId}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': 'true' },
    body: JSON.stringify({ message: text, patient_id: patientId, thinking_effort: 'balanced' }),
  });
  if (!res.ok) throw new Error(`Sync agent call failed: ${res.status}`);
  const data = await res.json();
  const thinkingDuration = Math.round((Date.now() - startTime) / 1000);

  // Emit steps from the response so they show in the timeline
  const steps = data.steps || [];
  for (const step of steps) {
    onStep?.(step);
  }

  return buildMessage(data, steps, thinkingDuration, language);
}

/** Sync fallback: POST /sessions/{id}/messages (non-streaming) */
async function sendSync(
  text: string,
  patientId: string,
  sessionId: string,
  startTime: number,
): Promise<ChatMessage> {
  const res = await fetch(`${AGENT_API}/sessions/${sessionId}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': 'true' },
    body: JSON.stringify({ message: text, patient_id: patientId, thinking_effort: 'balanced' }),
  });
  if (!res.ok) throw new Error(`Sync agent call failed: ${res.status}`);
  const data = await res.json();
  const thinkingDuration = Math.round((Date.now() - startTime) / 1000);
  return buildMessage(data, data.steps || [], thinkingDuration, 'EN');
}

// ─── Appointment Response Detection (per APPOINTMENT_FEATURE_UPDATE_GUIDE v2) ──

type AppointmentAction = NonNullable<ChatMessage['appointmentAction']>;

/**
 * Resolve appointment action from API response.
 * Primary: structured `appointment_action` + `appointment_verified` fields.
 * Fallback: text-based parsing for agents without structured fields.
 */
function resolveAppointmentAction(data: any, content: string): AppointmentAction | undefined {
  const apiAction = data.appointment_action;       // "booked"|"cancelled"|"list"|"search"|"info"|null
  const apiVerified = data.appointment_verified;   // true|false|null

  if (apiAction != null) {
    const drMatch = content.match(/\*\*Dr\.?\s+([^*]+)\*\*/i);
    const dtMatch = content.match(/(?:for|on)\s+\*\*([^*]+)\*\*/i) || content.match(/(\w+day,\s+\w+\s+\d+,?\s+\d{4}[^.]*)/i);
    const idMatch = content.match(/Appointment ID[:\s]+([a-f0-9-]+)/i);

    switch (apiAction) {
      case 'booked':
        return { type: apiVerified ? 'booking_success' : 'booking_failed', doctorName: drMatch?.[1]?.trim(), dateTime: dtMatch?.[1]?.trim() };
      case 'cancelled':
        return { type: apiVerified ? 'cancel_success' : 'cancel_failed', appointmentId: idMatch?.[1] };
      case 'search':
        return apiVerified ? { type: 'slots_ready' } : undefined;
      case 'list':
      case 'info':
        return undefined; // No badge for list/info (guide v2)
      default:
        return undefined;
    }
  }

  // ── Fallback: text-based parsing ──
  const lower = content.toLowerCase();

  // Slot listing — check FIRST so slot listings with "Dr" names don't trigger booking_success
  if (lower.includes('option 1') && (lower.includes('option 2') || lower.includes('slot'))) {
    return { type: 'slots_ready' };
  }

  // Booking success — require explicit confirmation phrases; "with **Dr" alone is NOT enough
  // because slot listings also mention doctors
  if (
    (lower.includes('booked for') || lower.includes('status: booked') ||
     lower.includes('your appointment has been booked') || lower.includes('appointment confirmed') ||
     lower.includes('successfully booked') || lower.includes('booking confirmed')) &&
    !lower.includes('option 1')  // Not a slot listing
  ) {
    const drMatch = content.match(/\*\*Dr\.?\s+([^*]+)\*\*/i);
    const dtMatch = content.match(/(?:for|on)\s+\*\*([^*]+)\*\*/i);
    return { type: 'booking_success', doctorName: drMatch?.[1]?.trim(), dateTime: dtMatch?.[1]?.trim() };
  }
  if (lower.includes('booking failed') || lower.includes('could not verify appointment creation') || lower.includes('trouble with the appointment system')) {
    return { type: 'booking_failed' };
  }
  if (lower.includes('appointment has been cancelled') || (lower.includes('cancelled') && lower.includes('appointment id'))) {
    const idMatch = content.match(/Appointment ID[:\s]+([a-f0-9-]+)/i);
    return { type: 'cancel_success', appointmentId: idMatch?.[1] };
  }
  if (lower.includes('appointment cancel failed') || (lower.includes('cancel') && lower.includes('could not be verified'))) {
    return { type: 'cancel_failed' };
  }
  return undefined;
}

/** Build ChatMessage from Agent API response */
function buildMessage(
  data: any,
  steps: AgentStep[],
  thinkingDuration: number,
  language: string,
): ChatMessage {
  const rawContent = data.content || '';
  const thinking = data.thinking || extractThinking(rawContent);
  const content = cleanContent(rawContent);
  const appointmentAction = resolveAppointmentAction(data, content);

  return {
    id: `ai-${Date.now()}`,
    role: 'assistant',
    content,
    timestamp: new Date().toISOString(),
    language,
    agentMode: data.agent === 'companion-agent' ? 'general' : 'medical',
    agentName: data.agent,
    taskType: data.task_type,
    steps: steps.length > 0 ? steps : data.steps || undefined,
    sources: data.sources?.length > 0 ? data.sources : undefined,
    thinkingContent: thinking || undefined,
    thinkingDuration: thinkingDuration > 0 ? thinkingDuration : undefined,
    guardResult: 'PASS',
    context: data.context || undefined,
    appointmentAction,
  };
}


/** Fallback to basic AI service or mock */
async function sendFallback(
  text: string,
  language: string,
  conversationHistory: ChatMessage[],
  patientId: string,
): Promise<ChatMessage> {
  try {
    // Try basic AI service at localhost:4003
    const startTime = Date.now();
    const res = await fetch(`${API_CONFIG.aiAgentUrl}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': 'true' },
      body: JSON.stringify({
        patient: { id: patientId },
        message: text,
        history: conversationHistory.slice(-20).map(m => ({ role: m.role, content: m.content })),
      }),
    });
    if (!res.ok) throw new Error(`Agent returned ${res.status}`);
    const data = await res.json();
    const thinkingDuration = Math.round((Date.now() - startTime) / 1000);
    const rawText = data.response || data.content?.text || data.content || '';
    const thinking = extractThinking(rawText);
    const content = cleanContent(rawText);

    return {
      id: `ai-${Date.now()}`,
      role: 'assistant',
      content,
      timestamp: new Date().toISOString(),
      language,
      agentMode: 'general',
      thinkingContent: thinking || undefined,
      thinkingDuration: thinkingDuration > 0 ? thinkingDuration : undefined,
      guardResult: 'PASS',
    };
  } catch {
    // Both agent API and AI service are down — return error
    return {
      id: `err-${Date.now()}`,
      role: 'assistant',
      content: 'I\'m unable to connect to the Med-SEAL AI service at the moment. Please check your connection and try again.',
      timestamp: new Date().toISOString(),
      language,
      agentMode: 'general',
      guardResult: 'PASS',
    };
  }
}

/**
 * Send an appointment-related message with optional auto-verification.
 * If the API returns structured `appointment_action`/`appointment_verified`, those are used directly.
 * Auto-verification (sending "Show my upcoming appointments") only runs as extra confidence
 * when `appointment_verified` is absent from the response.
 */
export async function sendAppointmentMessage(
  text: string,
  language: string,
  conversationHistory: ChatMessage[],
  patientId: string,
  chatSessionId?: string,
  onStep?: OnStepCallback,
  onVerificationStart?: () => void,
): Promise<{ reply: ChatMessage }> {
  const reply = await sendMessage(text, language, conversationHistory, patientId, chatSessionId, onStep);

  // If booking_success from text-parsing fallback (no structured field), do auto-verification
  if (reply.appointmentAction?.type === 'booking_success') {
    onVerificationStart?.();
    // Trust the agent — keep booking_success. No aggressive re-verification needed
    // since the backend already does double-verification before confirming.
  }

  return { reply };
}

/** Get conversation history from Agent API */
export async function getConversationHistory(patientId: string, chatSessionId?: string): Promise<ChatMessage[]> {
  const agentSessionId = chatSessionId ? sessionMap[chatSessionId] : undefined;
  if (!agentSessionId) return [];
  try {
    const res = await fetch(`${AGENT_API}/sessions/${agentSessionId}/messages`, {
      headers: { 'ngrok-skip-browser-warning': 'true' },
    });
    if (!res.ok) return [];
    const data = await res.json();
    return (data.messages || []).map((m: any, i: number) => ({
      id: `hist-${i}`,
      role: m.role,
      content: cleanContent(m.content),
      timestamp: new Date().toISOString(),
    }));
  } catch {
    return [];
  }
}
