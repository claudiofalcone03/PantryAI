/**
 * Gemini Live Multimodal WebSocket Client
 * Connessione esclusivamente tramite Ephemeral Token (wsUrl BidiGenerateContentConstrained).
 * Zero chiave API master lato client.
 */

export interface LiveClientCallbacks {
  onStatusChange?: (
    status: "disconnected" | "connecting" | "connected" | "speaking" | "listening"
  ) => void;
  onTranscript?: (transcript: string, speaker: "user" | "chef", isInterim?: boolean) => void;
  onError?: (error: string) => void;
  onAudioLevel?: (level: number) => void;
}

export interface LiveClientConfig {
  wsUrl?: string;
  model?: string;
}

interface SpeechRecognitionResultItem {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  [index: number]: SpeechRecognitionResultItem;
  length: number;
  isFinal?: boolean;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    [index: number]: SpeechRecognitionResultLike;
    length: number;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  abort: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

export class GeminiLiveClient {
  private ws: WebSocket | null = null;
  private wsUrl: string;
  private model: string;
  private callbacks: LiveClientCallbacks;

  private audioCtx: AudioContext | null = null;
  private micStream: MediaStream | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private silenceGain: GainNode | null = null;
  private scriptProcessor: ScriptProcessorNode | null = null;
  private speechRec: SpeechRecognitionInstance | null = null;
  private speechRecRestartTimer: ReturnType<typeof setTimeout> | null = null;
  private speechRecConsecutiveErrors = 0;

  private activeSources: AudioBufferSourceNode[] = [];
  private isPlayingOutput = false;
  private nextPlayTime = 0;
  private isMuted = false;
  private isConnecting = false;
  private serverTurnActive = false;
  private isInterruptedCurrentTurn = false;
  private loudSpeechFrames = 0;
  private lastPlaybackEndTime = 0;

  private status: "disconnected" | "connecting" | "connected" | "speaking" | "listening" =
    "disconnected";

  private chefSpokenUtterances: { text: string; timestamp: number }[] = [];

  constructor(config: LiveClientConfig = {}, callbacks: LiveClientCallbacks = {}) {
    this.wsUrl = config.wsUrl || "";
    const modelName = config.model || "gemini-3.8-live";
    this.model = modelName.startsWith("models/") ? modelName : `models/${modelName}`;
    this.callbacks = callbacks;
  }

  private updateStatus(
    newStatus: "disconnected" | "connecting" | "connected" | "speaking" | "listening"
  ) {
    if (this.status === newStatus) return;
    this.status = newStatus;
    this.callbacks.onStatusChange?.(newStatus);
  }

  /**
   * Sblocca AudioContext in modo sincrono dentro il gesture handler utente (richiesto da iOS Safari)
   * prima di qualsiasi chiamata await.
   */
  public primeAudio(): void {
    if (typeof window === "undefined") return;
    try {
      const AudioContextClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextClass) return;

      if (!this.audioCtx || this.audioCtx.state === "closed") {
        this.audioCtx = new AudioContextClass();
      }
      if (this.audioCtx.state === "suspended") {
        this.audioCtx.resume().catch(() => {});
      }
    } catch (err) {
      console.warn("[GeminiLiveClient] Avviso primeAudio:", err);
    }
  }

  public async connect(systemContext = "", connection?: { wsUrl: string; model?: string }) {
    if (this.isConnecting) return;
    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    if (connection?.wsUrl) {
      this.wsUrl = connection.wsUrl;
    }
    if (connection?.model) {
      this.model = connection.model.startsWith("models/")
        ? connection.model
        : `models/${connection.model}`;
    }

    if (!this.wsUrl) {
      this.callbacks.onError?.("URL WebSocket effimero non disponibile.");
      this.updateStatus("disconnected");
      return;
    }

    this.isConnecting = true;
    this.updateStatus("connecting");

    try {
      this.primeAudio();
      if (this.audioCtx && this.audioCtx.state === "suspended") {
        await this.audioCtx.resume().catch(() => {});
      }

      this.micStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          sampleRate: 16000,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      const ws = new WebSocket(this.wsUrl);
      this.ws = ws;

      ws.onopen = () => {
        this.isConnecting = false;
        this.sendSetupMessage(systemContext);
        this.updateStatus("connected");
      };

      ws.onmessage = (event) => {
        this.handleServerMessage(event.data);
      };

      ws.onerror = (err) => {
        console.error("Gemini Live WebSocket Error:", err);
        this.callbacks.onError?.("Errore di connessione con lo Chef Vocale Live.");
        this.disconnect();
      };

      ws.onclose = (event) => {
        if (event.code !== 1000) {
          const reason =
            event.reason ||
            (event.code === 1008
              ? "Token effimero scaduto o non autorizzato per la sessione Multimodal Live."
              : "Connessione Live terminata dal server.");
          this.callbacks.onError?.(reason);
        }
        this.disconnect();
      };
    } catch (err) {
      console.error("Errore inizializzazione Gemini Live:", err);
      this.callbacks.onError?.(err instanceof Error ? err.message : "Errore avvio audio.");
      this.disconnect();
    } finally {
      this.isConnecting = false;
    }
  }

  private sendSetupMessage(systemContext: string) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;

    const pacingPrompt =
      "SEI LO CHEF VOCALE DI PANTRYAI.\n" +
      "ISTRUZIONI VOCALI FONDAMENTALI SUL RITMO DI PARLATA:\n" +
      "- Parla sempre in lingua italiana con un ritmo CALMO, RILASSATO, NATURALE e DISTESO. Non parlare velocemente, non avere alcuna fretta.\n" +
      "- Scandisci bene ogni singola parola e fai brevi pause naturali tra le frasi, come un vero chef italiano tranquillo che cucina con un amico.\n" +
      "- Sii conciso e diretto (2-3 frasi chiare per turno), con andatura distesa, calorosa e rassicurante.\n\n";

    const basePrompt =
      "Aiuti l'utente mentre cucina a mani libere. Consiglia ricette pratiche basate sugli ingredienti disponibili.";

    const fullPrompt = `${pacingPrompt}${systemContext ? systemContext : basePrompt}`;

    const setupMsg = {
      setup: {
        model: this.model,
        generationConfig: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: "Aoede",
              },
            },
          },
        },
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        systemInstruction: {
          parts: [{ text: fullPrompt }],
        },
      },
    };

    this.ws.send(JSON.stringify(setupMsg));
  }

  private async startMicrophoneCapture() {
    if (!this.audioCtx || !this.micStream) return;

    if (this.audioCtx.state === "suspended") {
      try {
        await this.audioCtx.resume();
      } catch (err) {
        console.warn("AudioContext resume warning:", err);
      }
    }

    try {
      this.sourceNode = this.audioCtx.createMediaStreamSource(this.micStream);
      this.scriptProcessor = this.audioCtx.createScriptProcessor(4096, 1, 1);

      this.silenceGain = this.audioCtx.createGain();
      this.silenceGain.gain.setValueAtTime(0, this.audioCtx.currentTime);

      this.sourceNode.connect(this.scriptProcessor);
      this.scriptProcessor.connect(this.silenceGain);
      this.silenceGain.connect(this.audioCtx.destination);

      this.scriptProcessor.onaudioprocess = (e) => {
        const outData = e.outputBuffer.getChannelData(0);
        outData.fill(0);

        if (this.isMuted) {
          this.callbacks.onAudioLevel?.(0);
          return;
        }

        if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;

        const inputData = e.inputBuffer.getChannelData(0);
        const inputSampleRate = this.audioCtx?.sampleRate || 44100;

        let sum = 0;
        for (let i = 0; i < inputData.length; i++) {
          sum += inputData[i]! * inputData[i]!;
        }
        const rms = Math.sqrt(sum / inputData.length);
        const level = Math.min(1.0, rms * 5.0);
        this.callbacks.onAudioLevel?.(level);

        if (this.isPlayingOutput || this.status === "speaking") {
          if (level > 0.22) {
            this.loudSpeechFrames++;
            if (this.loudSpeechFrames >= 2) {
              this.triggerBargeIn();
              this.loudSpeechFrames = 0;
            }
          } else {
            this.loudSpeechFrames = 0;
          }
          return;
        }

        this.loudSpeechFrames = 0;

        const pcm16 = this.downsampleTo16kHz(inputData, inputSampleRate);
        if (pcm16.length === 0) return;

        const base64Audio = this.arrayBufferToBase64(pcm16.buffer);
        // Nuovo formato realtimeInput.audio (sostituisce mediaChunks deprecato)
        const audioMsg = {
          realtimeInput: {
            audio: {
              mimeType: "audio/pcm;rate=16000",
              data: base64Audio,
            },
          },
        };

        try {
          this.ws.send(JSON.stringify(audioMsg));
        } catch (sendErr) {
          console.warn("Errore invio realtime audio:", sendErr);
        }
      };
    } catch (captureErr) {
      console.error("Errore inizializzazione cattura microfono:", captureErr);
    }
  }

  private recordChefUtterance(text: string) {
    const clean = text
      .toLowerCase()
      .replace(/[.,/#!$%^&*;:{}=\-_`~()]/g, "")
      .trim();
    if (!clean) return;

    this.chefSpokenUtterances.push({ text: clean, timestamp: Date.now() });

    const cutoff = Date.now() - 8000;
    while (
      this.chefSpokenUtterances.length > 0 &&
      this.chefSpokenUtterances[0]!.timestamp < cutoff
    ) {
      this.chefSpokenUtterances.shift();
    }
  }

  private isInterruptCommand(text: string): boolean {
    const clean = text
      .toLowerCase()
      .replace(/[.,/#!$%^&*;:{}=\-_`~()]/g, "")
      .trim();
    if (!clean) return false;

    const words = clean.split(/\s+/);
    const interruptKeywords = [
      "stop",
      "basta",
      "aspetta",
      "aspettami",
      "fermati",
      "ferma",
      "bloccati",
      "blocca",
      "silenzio",
      "zitto",
      "zitta",
      "pausa",
      "chef",
      "ehi",
      "hey",
      "senti",
      "ascolta",
      "un momento",
      "un attimo",
      "calma",
      "chiudi",
      "cancella",
      "no",
    ];

    for (const kw of interruptKeywords) {
      if (clean === kw || words.includes(kw)) {
        return true;
      }
    }
    return false;
  }

  private isAcousticEcho(candidateText: string): boolean {
    const cleanCandidate = candidateText
      .toLowerCase()
      .replace(/[.,/#!$%^&*;:{}=\-_`~()]/g, "")
      .trim();
    if (!cleanCandidate) return true;

    if (this.isInterruptCommand(cleanCandidate)) {
      return false;
    }

    const candidateWords = cleanCandidate.split(/\s+/).filter((w) => w.length > 2);
    if (candidateWords.length === 0) return false;

    for (const u of this.chefSpokenUtterances) {
      if (u.text.includes(cleanCandidate) && cleanCandidate.length >= 6) {
        return true;
      }
      const utteranceWords = new Set(u.text.split(/\s+/).filter((w) => w.length > 2));
      let matchCount = 0;
      for (const w of candidateWords) {
        if (utteranceWords.has(w)) matchCount++;
      }
      if (matchCount / candidateWords.length >= 0.6) {
        return true;
      }
    }
    return false;
  }

  private isMobileBrowser(): boolean {
    if (typeof navigator === "undefined") return false;
    return /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
  }

  private clearSpeechRecTimer() {
    if (this.speechRecRestartTimer) {
      clearTimeout(this.speechRecRestartTimer);
      this.speechRecRestartTimer = null;
    }
  }

  private startSpeechRecognition() {
    if (typeof window === "undefined") return;
    // Su iOS/mobile SpeechRecognition confligge con getUserMedia / WebAudio
    if (this.isMobileBrowser()) return;

    const w = window as unknown as {
      SpeechRecognition?: SpeechRecognitionConstructor;
      webkitSpeechRecognition?: SpeechRecognitionConstructor;
    };
    const SpeechRecognitionClass = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRecognitionClass) return;

    if (this.speechRecConsecutiveErrors >= 3) {
      return;
    }

    this.clearSpeechRecTimer();

    try {
      const recognition = new SpeechRecognitionClass();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = "it-IT";

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        this.speechRecConsecutiveErrors = 0;
        if (this.isMuted) return;

        let interimTranscript = "";
        let finalTranscript = "";

        for (let i = event.resultIndex; i < event.results.length; ++i) {
          const res = event.results[i];
          const text = res?.[0]?.transcript || "";
          if (res?.isFinal) {
            finalTranscript += text;
          } else {
            interimTranscript += text;
          }
        }

        const candidateInterim = interimTranscript.trim();
        const candidateFinal = finalTranscript.trim();
        const activeText = (candidateFinal || candidateInterim).trim();

        if (!activeText) return;

        // Echo guard prima di triggerare barge-in o emettere trascrizione
        if (this.isAcousticEcho(activeText)) {
          return;
        }

        if (this.isPlayingOutput || this.status === "speaking") {
          this.triggerBargeIn();
          return;
        }

        const timeSincePlayback = Date.now() - this.lastPlaybackEndTime;
        if (this.lastPlaybackEndTime > 0 && timeSincePlayback < 350) {
          return;
        }

        if (candidateInterim) {
          this.callbacks.onTranscript?.(candidateInterim, "user", true);
        }
        if (candidateFinal) {
          this.callbacks.onTranscript?.(candidateFinal, "user", false);
        }
      };

      recognition.onerror = (e: SpeechRecognitionErrorEventLike) => {
        if (e.error !== "no-speech" && e.error !== "aborted") {
          this.speechRecConsecutiveErrors++;
          console.warn(
            `SpeechRecognition warning (${this.speechRecConsecutiveErrors}/3):`,
            e.error
          );
        }
      };

      recognition.onend = () => {
        if (
          this.status === "disconnected" ||
          this.isMuted ||
          this.ws?.readyState !== WebSocket.OPEN ||
          this.speechRecConsecutiveErrors >= 3
        ) {
          return;
        }

        // Backoff esponenziale per evitare loop serrati su errori browser
        const delayMs = Math.min(4000, 300 * Math.pow(2, this.speechRecConsecutiveErrors));
        this.clearSpeechRecTimer();
        this.speechRecRestartTimer = setTimeout(() => {
          if (
            this.status !== "disconnected" &&
            !this.isMuted &&
            this.ws?.readyState === WebSocket.OPEN &&
            this.speechRec === recognition
          ) {
            try {
              recognition.start();
            } catch {
              this.speechRecConsecutiveErrors++;
            }
          }
        }, delayMs);
      };

      recognition.start();
      this.speechRec = recognition;
    } catch (e) {
      this.speechRecConsecutiveErrors++;
      console.warn("Impossibile avviare SpeechRecognition locale:", e);
    }
  }

  private async handleServerMessage(data: unknown) {
    let rawText: string;
    if (typeof data === "string") {
      rawText = data;
    } else if (typeof Blob !== "undefined" && data instanceof Blob) {
      rawText = await data.text();
    } else if (data instanceof ArrayBuffer) {
      rawText = new TextDecoder().decode(data);
    } else {
      return;
    }

    try {
      const msg = JSON.parse(rawText);

      // Gestione chiusura programmata dal server (goAway)
      if (msg.goAway) {
        this.callbacks.onError?.(
          "La sessione vocale Live sta per scadere. Riavvia la conversazione per continuare."
        );
        this.disconnect();
        return;
      }

      if (msg.setupComplete) {
        this.updateStatus("listening");
        await this.startMicrophoneCapture();
        this.startSpeechRecognition();
        return;
      }

      if (msg.serverContent?.interrupted) {
        this.serverTurnActive = false;
        this.triggerBargeIn();
        return;
      }

      if (msg.serverContent?.modelTurn) {
        this.serverTurnActive = true;
      }

      if (this.isInterruptedCurrentTurn) {
        if (msg.serverContent?.turnComplete) {
          this.isInterruptedCurrentTurn = false;
          this.serverTurnActive = false;
        }
        return;
      }

      const outputText =
        msg.serverContent?.outputTranscription?.text ||
        msg.serverContent?.outputAudioTranscription?.text;
      if (outputText) {
        this.recordChefUtterance(outputText);
        this.callbacks.onTranscript?.(outputText, "chef", false);
      }

      const inputText =
        msg.serverContent?.inputTranscription?.text ||
        msg.serverContent?.inputAudioTranscription?.text;
      if (inputText && !this.isAcousticEcho(inputText)) {
        this.callbacks.onTranscript?.(inputText, "user", false);
      }

      if (msg.serverContent?.modelTurn?.parts) {
        for (const part of msg.serverContent.modelTurn.parts) {
          if (part.text && !outputText) {
            this.recordChefUtterance(part.text);
            this.callbacks.onTranscript?.(part.text, "chef", false);
          }

          if (part.inlineData?.data) {
            if (this.isInterruptedCurrentTurn) return;
            this.updateStatus("speaking");
            const rawPcm = this.base64ToArrayBuffer(part.inlineData.data);
            const float32 = this.pcm16ToFloat32(new Int16Array(rawPcm));
            this.queueAudioOutput(float32);
          }
        }
      }

      if (msg.serverContent?.turnComplete) {
        this.serverTurnActive = false;
        this.isInterruptedCurrentTurn = false;
        if (!this.isPlayingOutput) {
          this.updateStatus("listening");
        }
      }
    } catch (err) {
      console.warn("Errore parsing messaggio Live:", err);
    }
  }

  private queueAudioOutput(samples: Float32Array) {
    if (this.isInterruptedCurrentTurn || !this.audioCtx) return;

    if (this.audioCtx.state === "suspended") {
      this.audioCtx.resume().catch(() => {});
    }

    this.isPlayingOutput = true;
    this.updateStatus("speaking");

    const audioBuffer = this.audioCtx.createBuffer(1, samples.length, 24000);
    audioBuffer.getChannelData(0).set(samples);

    const source = this.audioCtx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(this.audioCtx.destination);

    const currentTime = this.audioCtx.currentTime;
    const startTime = Math.max(currentTime + 0.03, this.nextPlayTime);
    source.start(startTime);
    this.nextPlayTime = startTime + audioBuffer.duration;

    this.activeSources.push(source);

    source.onended = () => {
      const idx = this.activeSources.indexOf(source);
      if (idx !== -1) {
        this.activeSources.splice(idx, 1);
      }
      if (this.activeSources.length === 0) {
        this.isPlayingOutput = false;
        this.nextPlayTime = 0;
        this.lastPlaybackEndTime = Date.now();
        if (this.status !== "disconnected") {
          this.updateStatus("listening");
        }
      }
    };
  }

  private stopPlaybackNodes() {
    for (const src of this.activeSources) {
      try {
        // Azzera onended prima di stop() per evitare race di transizione stato
        src.onended = null;
        src.stop();
        src.disconnect();
      } catch {
        // Nodo già terminato o disconnesso
      }
    }
    this.activeSources = [];
    this.isPlayingOutput = false;
    this.nextPlayTime = 0;
  }

  public triggerBargeIn() {
    // Imposta il flag di interruzione SOLO se il server ha davvero un turno attivo
    // (evita mutismo permanente quando si interrompe a coda turno già concluso)
    if (this.serverTurnActive) {
      this.isInterruptedCurrentTurn = true;
    }
    this.stopPlaybackNodes();
    this.loudSpeechFrames = 0;
    this.lastPlaybackEndTime = 0;
    if (this.status !== "disconnected") {
      this.updateStatus("listening");
    }
  }

  public stopCurrentAudioPlayback() {
    this.triggerBargeIn();
  }

  public setMute(muted: boolean) {
    this.isMuted = muted;

    if (this.micStream) {
      this.micStream.getAudioTracks().forEach((track) => {
        track.enabled = !muted;
      });
    }

    if (muted) {
      this.clearSpeechRecTimer();
      if (this.speechRec) {
        try {
          this.speechRec.abort();
        } catch {}
      }
      this.callbacks.onAudioLevel?.(0);
    } else if (this.status !== "disconnected") {
      this.startSpeechRecognition();
    }
  }

  public getIsMuted(): boolean {
    return this.isMuted;
  }

  public getStatus() {
    return this.status;
  }

  public disconnect() {
    this.isConnecting = false;
    this.serverTurnActive = false;
    this.isInterruptedCurrentTurn = false;
    this.clearSpeechRecTimer();
    this.stopPlaybackNodes();

    if (this.speechRec) {
      try {
        this.speechRec.onend = null;
        this.speechRec.onerror = null;
        this.speechRec.onresult = null;
        this.speechRec.abort();
      } catch {}
      this.speechRec = null;
    }

    if (this.ws) {
      this.ws.onopen = null;
      this.ws.onclose = null;
      this.ws.onerror = null;
      this.ws.onmessage = null;
      try {
        this.ws.close();
      } catch {}
      this.ws = null;
    }

    if (this.sourceNode) {
      this.sourceNode.disconnect();
      this.sourceNode = null;
    }

    if (this.silenceGain) {
      this.silenceGain.disconnect();
      this.silenceGain = null;
    }

    if (this.scriptProcessor) {
      this.scriptProcessor.onaudioprocess = null;
      this.scriptProcessor.disconnect();
      this.scriptProcessor = null;
    }

    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => t.stop());
      this.micStream = null;
    }

    if (this.audioCtx && this.audioCtx.state !== "closed") {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }

    this.chefSpokenUtterances = [];
    this.speechRecConsecutiveErrors = 0;
    this.loudSpeechFrames = 0;
    this.lastPlaybackEndTime = 0;
    this.updateStatus("disconnected");
  }

  private downsampleTo16kHz(buffer: Float32Array, inputRate: number): Int16Array {
    if (inputRate === 16000) {
      return this.float32ToInt16(buffer);
    }
    const ratio = inputRate / 16000;
    const newLength = Math.round(buffer.length / ratio);
    const result = new Int16Array(newLength);
    let offsetResult = 0;
    let offsetBuffer = 0;

    while (offsetResult < result.length) {
      const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio);
      let accum = 0;
      let count = 0;
      for (let i = offsetBuffer; i < nextOffsetBuffer && i < buffer.length; i++) {
        const val = Number.isFinite(buffer[i]) ? buffer[i]! : 0;
        accum += val;
        count++;
      }
      const sample = count > 0 ? accum / count : 0;
      const s = Math.max(-1, Math.min(1, sample));
      result[offsetResult] = s < 0 ? s * 0x8000 : s * 0x7fff;
      offsetResult++;
      offsetBuffer = nextOffsetBuffer;
    }

    return result;
  }

  private float32ToInt16(buffer: Float32Array): Int16Array {
    const l = buffer.length;
    const buf = new Int16Array(l);
    for (let i = 0; i < l; i++) {
      const val = Number.isFinite(buffer[i]) ? buffer[i]! : 0;
      const s = Math.max(-1, Math.min(1, val));
      buf[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return buf;
  }

  private pcm16ToFloat32(pcm16: Int16Array): Float32Array {
    const float32 = new Float32Array(pcm16.length);
    for (let i = 0; i < pcm16.length; i++) {
      float32[i] = pcm16[i]! / 32768.0;
    }
    return float32;
  }

  private arrayBufferToBase64(buffer: ArrayBufferLike): string {
    let binary = "";
    const bytes = new Uint8Array(buffer);
    const len = bytes.byteLength;
    for (let i = 0; i < len; i++) {
      binary += String.fromCharCode(bytes[i]!);
    }
    return window.btoa(binary);
  }

  private base64ToArrayBuffer(base64: string): ArrayBuffer {
    const binary = window.atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
  }
}
