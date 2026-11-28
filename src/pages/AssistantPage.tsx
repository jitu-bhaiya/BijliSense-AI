import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookmarkCheck,
  BookmarkPlus,
  ExternalLink,
  Globe,
  Languages,
  Loader2,
  MapPin,
  MessageSquarePlus,
  Mic,
  MicOff,
  PhoneCall,
  PhoneOff,
  Send,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.tsx';
import { useLanguage } from '../contexts/LanguageContext.tsx';
import { aiApi, creativeApi, getAuthToken } from '../services/api.ts';
import { saveEnergyNoteToCloud } from '../lib/firebase.ts';
import { translateCity } from '../utils/i18nHelpers.ts';
import type {
  AssistantLanguage,
  AssistantModelTier,
  ChatConversation,
  ChatMessage,
} from '../types/index.ts';

const LANGUAGE_OPTIONS: Array<{ code: AssistantLanguage; label: string; bcp47: string }> = [
  { code: 'en', label: 'English', bcp47: 'en-IN' },
  { code: 'hi', label: 'हिन्दी', bcp47: 'hi-IN' },
  { code: 'mr', label: 'मराठी', bcp47: 'mr-IN' },
  { code: 'ta', label: 'தமிழ்', bcp47: 'ta-IN' },
  { code: 'kn', label: 'ಕನ್ನಡ', bcp47: 'kn-IN' },
  { code: 'bn', label: 'বাংলা', bcp47: 'bn-IN' },
];

const MODEL_OPTIONS: Array<{
  id: AssistantModelTier;
  en: string;
  hi: string;
  hint: string;
}> = [
  { id: 'gemini-4-hydrogen', en: 'Gemini 4 Hydrogen', hi: 'जेमिनी 4 हाइड्रोजन (संतुलित)', hint: 'Balanced' },
  { id: 'gemini-4-carbon', en: 'Gemini 4 Carbon', hi: 'जेमिनी 4 कार्बन (गहन तर्क)', hint: 'Deep Reasoning' },
  { id: 'gemini-4-neon', en: 'Gemini 4 Neon', hi: 'जेमिनी 4 नियॉन (इंटरैक्टिव)', hint: 'Complex Tasks' },
  { id: 'gemini-3.1-flash-lite', en: 'Gemini 3.1 Flash-Lite', hi: 'जेमिनी 3.1 फ़्लैश-लाइट (तेज़)', hint: 'Fast' },
];

const LIVE_VOICES = ['Zephyr', 'Puck', 'Kore', 'Fenrir'] as const;

function getBcp47(lang: AssistantLanguage): string {
  return LANGUAGE_OPTIONS.find((o) => o.code === lang)?.bcp47 || 'en-IN';
}

const SUGGESTED_QUESTIONS: Record<AssistantLanguage, string[]> = {
  en: [
    'Why is my electricity bill high compared to earlier months?',
    'What are the latest DISCOM domestic tariff slabs and PM Surya Ghar subsidy?',
    'Find rooftop solar installers and electricity board offices near me',
    'How much can I save by setting my AC to 24°C with a BLDC ceiling fan?',
  ],
  hi: [
    'मेरा बिजली का बिल पिछले महीनों से ज़्यादा क्यों आया है?',
    'मेरे राज्य में बिजली टैरिफ स्लैब और पीएम सूर्य घर सब्सिडी नियम क्या हैं?',
    'मेरे पास के बिजली विभाग दफ्तर और सोलर इंस्टॉलर बताएं',
    'एसी को 24 डिग्री पर चलाने और बीएलडीसी पंखे के साथ कितनी बचत हो सकती है?',
  ],
  mr: [
    'मागील महिन्यांपेक्षा माझे वीज बिल जास्त का आले आहे?',
    'MSEDCL च्या सध्याच्या घरगुती वीज दराचे स्लॅब कोणते आहेत?',
    'माझ्या जवळील सोलर इंस्टॉलर आणि वीज कार्यालय शोधा',
    'PM सूर्य घर योजनेतून 3 kW सोलरसाठी किती अनुदान मिळते?',
  ],
  ta: [
    'முந்தைய மாதங்களை விட இந்த மாதம் மின் கட்டணம் அதிகமாக இருப்பது ஏன்?',
    'தமிழ்நாட்டில் TANGEDCO வீட்டு மின் கட்டண ஸ்லாப் விவரங்கள் என்ன?',
    'என் அருகில் உள்ள சோலார் நிறுவனர் மற்றும் மின் வாரிய அலுவலகங்கள்',
    'PM சூர்யா கர் திட்டத்தில் 3 kW சோலாருக்கு எவ்வளவு மானியம் கிடைக்கும்?',
  ],
  kn: [
    'ಹಿಂದಿನ ತಿಂಗಳುಗಳಿಗಿಂತ ಈ ತಿಂಗಳ ವಿದ್ಯುತ್ ಬಿಲ್ ಹೆಚ್ಚಾಗಲು ಕಾರಣವೇನು?',
    'BESCOM ಗೃಹಜ್ಯೋತಿ ಮತ್ತು ಇತ್ತೀಚಿನ ಟ್ಯಾರಿಫ್ ಸ್ಲ್ಯಾಬ್‌ಗಳು ಯಾವುವು?',
    'ನನ್ನ ಹತ್ತಿರದ ಸೋಲಾರ್ ಇನ್‌ಸ್ಟಾಲರ್ ಮತ್ತು ವಿದ್ಯುತ್ ಕಚೇರಿಗಳನ್ನು ಹುಡುಕಿ',
    'PM ಸೂರ್ಯ ಘರ್ ಯೋಜನೆಯಲ್ಲಿ 3 kW ಸೋಲಾರ್‌ಗೆ ಎಷ್ಟು ಸಬ್ಸಿಡಿ ಸಿಗುತ್ತದೆ?',
  ],
  bn: [
    'আগের মাসের তুলনায় এই মাসে ইলেকট্রিক বিল বেশি এসেছে কেন?',
    'পশ্চিমবঙ্গে ডোমেস্টিক ইলেকট্রিক ট্যারিফ স্ল্যাব কত?',
    'আমার কাছের সোলার ইনস্টলার এবং ইলেকট্রিক অফিস খুঁজুন',
    'PM সূর্য ঘর প্রকল্পে ৩ kW সোলারে কত ভর্তুকি পাওয়া যায়?',
  ],
};

function float32ToPcm16Base64(float32: Float32Array): string {
  const buf = new ArrayBuffer(float32.length * 2);
  const view = new DataView(buf);
  for (let i = 0; i < float32.length; i += 1) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function downsampleFloat32(buffer: Float32Array, inputRate: number, targetRate: number): Float32Array {
  if (!inputRate || inputRate === targetRate) return buffer;
  const ratio = inputRate / targetRate;
  const newLength = Math.max(1, Math.round(buffer.length / ratio));
  const result = new Float32Array(newLength);
  let offsetResult = 0;
  let offsetBuffer = 0;
  while (offsetResult < result.length) {
    const nextOffsetBuffer = Math.min(buffer.length, Math.round((offsetResult + 1) * ratio));
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer; i += 1) {
      accum += buffer[i];
      count += 1;
    }
    result[offsetResult] = count > 0 ? accum / count : 0;
    offsetResult += 1;
    offsetBuffer = nextOffsetBuffer;
  }
  return result;
}

function getCrossBrowserAudioContext(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext ||
    null
  );
}

function getPreferredRecorderMimeType(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/aac', 'audio/ogg;codecs=opus'];
  for (const type of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(type)) return type;
    } catch {
      // ignore unsupported check
    }
  }
  return '';
}

function pcm16Base64ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const count = Math.floor(bytes.byteLength / 2);
  const float32 = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    float32[i] = view.getInt16(i * 2, true) / 32768;
  }
  return float32;
}

export default function AssistantPage() {
  const { user, firebaseUser } = useAuth();
  const { language: appLanguage, t } = useLanguage();
  const [language, setLanguage] = useState<AssistantLanguage>(appLanguage || user?.preferredLanguage || 'en');
  const [modelTier, setModelTier] = useState<AssistantModelTier>('gemini-4-hydrogen');
  const [enableSearch, setEnableSearch] = useState(true);
  const [enableMaps, setEnableMaps] = useState(false);
  const [userCoords, setUserCoords] = useState<{ latitude: number; longitude: number } | null>(null);

  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | undefined>(undefined);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [loadingConv, setLoadingConv] = useState(false);

  // Audio transcription state (gemini-3.5-transcribe)
  const [recordingAudio, setRecordingAudio] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  // Live bidirectional voice conversation state (gemini-3.8-live)
  const [liveModeOpen, setLiveModeOpen] = useState(false);
  const [liveStatus, setLiveStatus] = useState<'idle' | 'connecting' | 'live' | 'error'>('idle');
  const [liveVoice, setLiveVoice] = useState<(typeof LIVE_VOICES)[number]>('Zephyr');
  const [liveTranscripts, setLiveTranscripts] = useState<Array<{ role: 'user' | 'assistant'; text: string }>>([]);
  const [liveError, setLiveError] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const inputAudioCtxRef = useRef<AudioContext | null>(null);
  const outputAudioCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);

  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [savedMsgIds, setSavedMsgIds] = useState<Record<string, boolean>>({});
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  const loadConversations = async () => {
    try {
      const res = await aiApi.conversations();
      setConversations(res.conversations);
      if (res.conversations.length > 0 && !activeConvId) {
        const firstId = res.conversations[0].id;
        setActiveConvId(firstId);
        const detail = await aiApi.getConversation(firstId);
        setMessages(detail.messages);
      }
    } catch {
      // ignore initial list failure
    }
  };

  useEffect(() => {
    loadConversations();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setLanguage((prev) => (prev === 'en' || prev === 'hi' ? appLanguage : prev));
  }, [appLanguage]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const stopLiveSession = () => {
    try {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'stop' }));
      }
      wsRef.current?.close();
    } catch {
      // ignore
    }
    wsRef.current = null;

    try {
      processorRef.current?.disconnect();
    } catch {
      // ignore
    }
    processorRef.current = null;

    micStreamRef.current?.getTracks().forEach((tr) => tr.stop());
    micStreamRef.current = null;

    inputAudioCtxRef.current?.close().catch(() => {});
    inputAudioCtxRef.current = null;

    activeSourcesRef.current.forEach((src) => {
      try {
        src.stop();
      } catch {
        // ignore
      }
    });
    activeSourcesRef.current = [];

    outputAudioCtxRef.current?.close().catch(() => {});
    outputAudioCtxRef.current = null;
    nextStartTimeRef.current = 0;

    setLiveStatus('idle');
  };

  useEffect(() => {
    return () => {
      stopLiveSession();
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const handleToggleMapsGrounding = () => {
    const next = !enableMaps;
    setEnableMaps(next);
    if (next && !userCoords && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setUserCoords({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
          });
        },
        () => {
          // Location is optional; Maps grounding still works with user city/state
        },
        { timeout: 6000 }
      );
    }
  };

  // Record mic audio and transcribe with Gemini 3.5 Transcribe
  const toggleTranscribeRecording = async () => {
    setError(null);
    if (recordingAudio) {
      mediaRecorderRef.current?.stop();
      setRecordingAudio(false);
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError(t('Microphone recording is not supported in this browser.', 'इस ब्राउज़र में माइक रिकॉर्डिंग उपलब्ध नहीं है।'));
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredMime = getPreferredRecorderMimeType();
      const recorder = preferredMime ? new MediaRecorder(stream, { mimeType: preferredMime }) : new MediaRecorder(stream);
      const resolvedMime = (recorder.mimeType || preferredMime || 'audio/mp4').split(';')[0];
      audioChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const blob = new Blob(audioChunksRef.current, { type: resolvedMime });
        if (blob.size < 200) return;

        setTranscribing(true);
        try {
          const base64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => {
              const res = typeof reader.result === 'string' ? reader.result : '';
              const comma = res.indexOf(',');
              resolve(comma >= 0 ? res.slice(comma + 1) : res);
            };
            reader.onerror = () => reject(new Error('Failed to encode audio.'));
            reader.readAsDataURL(blob);
          });

          const result = await creativeApi.transcribeAudio({
            audioBase64: base64,
            mimeType: resolvedMime,
            languageHint: LANGUAGE_OPTIONS.find((l) => l.code === language)?.label,
          });
          setInput((prev) => (prev ? `${prev} ${result.transcript}` : result.transcript));
        } catch (err) {
          setError(err instanceof Error ? err.message : t('Audio transcription failed.', 'ऑडियो ट्रांसक्रिप्शन विफल रहा।'));
        } finally {
          setTranscribing(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecordingAudio(true);
    } catch {
      setError(t('Microphone permission was denied. Please allow mic access.', 'माइक्रोफ़ोन अनुमति अस्वीकार की गई। कृपया माइक एक्सेस दें।'));
    }
  };

  // Start Gemini 3.8 Live bidirectional audio session
  const startLiveSession = async () => {
    setLiveError(null);
    setLiveModeOpen(true);
    setLiveStatus('connecting');
    setLiveTranscripts([]);

    const token = getAuthToken();
    if (!token) {
      setLiveError(t('Please sign in again to start Live Voice.', 'लाइव वॉइस के लिए कृपया पुनः साइन इन करें।'));
      setLiveStatus('error');
      return;
    }

    try {
      const AudioCtxCtor = getCrossBrowserAudioContext();
      if (!navigator.mediaDevices?.getUserMedia || !AudioCtxCtor) {
        setLiveError(t('Live Voice is not supported in this browser.', 'इस ब्राउज़र में लाइव वॉइस समर्थित नहीं है।'));
        setLiveStatus('error');
        return;
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
        },
      });
      micStreamRef.current = stream;

      let inputCtx: AudioContext;
      try {
        inputCtx = new AudioCtxCtor({ sampleRate: 16000 });
      } catch {
        inputCtx = new AudioCtxCtor();
      }
      if (inputCtx.state === 'suspended') {
        await inputCtx.resume().catch(() => {});
      }
      inputAudioCtxRef.current = inputCtx;

      let outputCtx: AudioContext;
      try {
        outputCtx = new AudioCtxCtor({ sampleRate: 24000 });
      } catch {
        outputCtx = new AudioCtxCtor();
      }
      if (outputCtx.state === 'suspended') {
        await outputCtx.resume().catch(() => {});
      }
      outputAudioCtxRef.current = outputCtx;
      nextStartTimeRef.current = outputCtx.currentTime;

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${proto}//${window.location.host}/ws/live?token=${encodeURIComponent(token)}&lang=${language === 'hi' ? 'hi' : 'en'}&voice=${encodeURIComponent(liveVoice)}`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as {
            type: string;
            data?: string;
            text?: string;
            message?: string;
          };

          if (msg.type === 'ready') {
            setLiveStatus('live');
            const source = inputCtx.createMediaStreamSource(stream);
            const processor = inputCtx.createScriptProcessor(4096, 1, 1);
            processorRef.current = processor;

            processor.onaudioprocess = (ev) => {
              if (ws.readyState !== WebSocket.OPEN) return;
              const rawChannel = ev.inputBuffer.getChannelData(0);
              const resampled = downsampleFloat32(rawChannel, inputCtx.sampleRate, 16000);
              const pcmBase64 = float32ToPcm16Base64(resampled);
              ws.send(
                JSON.stringify({
                  type: 'audio',
                  data: pcmBase64,
                  mimeType: 'audio/pcm;rate=16000',
                })
              );
            };

            source.connect(processor);
            processor.connect(inputCtx.destination);
          } else if (msg.type === 'audio' && msg.data && outputAudioCtxRef.current) {
            const ctx = outputAudioCtxRef.current;
            if (ctx.state === 'suspended') {
              ctx.resume().catch(() => {});
            }
            const samples = pcm16Base64ToFloat32(msg.data);
            const audioBuffer = ctx.createBuffer(1, samples.length, 24000);
            audioBuffer.getChannelData(0).set(samples);

            const source = ctx.createBufferSource();
            source.buffer = audioBuffer;
            source.connect(ctx.destination);

            const startAt = Math.max(ctx.currentTime + 0.02, nextStartTimeRef.current);
            source.start(startAt);
            nextStartTimeRef.current = startAt + audioBuffer.duration;
            activeSourcesRef.current.push(source);
            source.onended = () => {
              activeSourcesRef.current = activeSourcesRef.current.filter((s) => s !== source);
            };
          } else if (msg.type === 'interrupted') {
            activeSourcesRef.current.forEach((src) => {
              try {
                src.stop();
              } catch {
                // ignore
              }
            });
            activeSourcesRef.current = [];
            if (outputAudioCtxRef.current) {
              nextStartTimeRef.current = outputAudioCtxRef.current.currentTime;
            }
          } else if (msg.type === 'input_transcript' && msg.text) {
            setLiveTranscripts((prev) => {
              const last = prev[prev.length - 1];
              if (last && last.role === 'user') {
                return [...prev.slice(0, -1), { role: 'user', text: `${last.text}${msg.text}` }];
              }
              return [...prev, { role: 'user', text: msg.text! }];
            });
          } else if (msg.type === 'output_transcript' && msg.text) {
            setLiveTranscripts((prev) => {
              const last = prev[prev.length - 1];
              if (last && last.role === 'assistant') {
                return [...prev.slice(0, -1), { role: 'assistant', text: `${last.text}${msg.text}` }];
              }
              return [...prev, { role: 'assistant', text: msg.text! }];
            });
          } else if (msg.type === 'error') {
            setLiveError(msg.message || 'Live voice session error.');
            setLiveStatus('error');
          } else if (msg.type === 'closed') {
            setLiveStatus('idle');
          }
        } catch {
          // ignore malformed frame
        }
      };

      ws.onerror = () => {
        setLiveError(t('Unable to connect Live Voice WebSocket.', 'लाइव वॉइस कनेक्शन स्थापित नहीं हो सका।'));
        setLiveStatus('error');
      };

      ws.onclose = () => {
        if (wsRef.current === ws) {
          stopLiveSession();
        }
      };
    } catch (err) {
      setLiveError(
        err instanceof Error
          ? err.message
          : t('Microphone permission is required for Live Voice.', 'लाइव वॉइस के लिए माइक्रोफ़ोन अनुमति आवश्यक है।')
      );
      setLiveStatus('error');
      stopLiveSession();
    }
  };

  const toggleSpeakMessage = (msg: ChatMessage) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setError(t('Audio playback is not supported in this browser.', 'इस ब्राउज़र में ऑडियो प्लेबैक समर्थित नहीं है।'));
      return;
    }

    if (speakingId === msg.id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }

    window.speechSynthesis.cancel();
    const cleanText = msg.content.replace(/[*#_`]/g, '');
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = getBcp47(msg.language);
    utterance.onend = () => setSpeakingId(null);
    utterance.onerror = () => setSpeakingId(null);
    setSpeakingId(msg.id);
    window.speechSynthesis.speak(utterance);
  };

  const handleSaveCloudNote = async (msg: ChatMessage) => {
    if (!firebaseUser) {
      setError(t('Sign in with Google on the Login page to save insights to Firebase Cloud.', 'फ़ायरबेस क्लाउड में सहेजने के लिए लॉगिन पेज पर गूगल से साइन इन करें।'));
      return;
    }
    try {
      await saveEnergyNoteToCloud({
        title: msg.content.slice(0, 70).replace(/\n/g, ' '),
        summary: msg.content.slice(0, 1800),
        category: 'bill_insight',
      });
      setSavedMsgIds((prev) => ({ ...prev, [msg.id]: true }));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Unable to save note to cloud.', 'नोट क्लाउड में सहेजा नहीं जा सका।'));
    }
  };

  const handleSelectConversation = async (id: string) => {
    setError(null);
    setLoadingConv(true);
    setActiveConvId(id);
    try {
      const res = await aiApi.getConversation(id);
      setMessages(res.messages);
      setLanguage(res.conversation.language);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Unable to load conversation.', 'बातचीत लोड नहीं हो सकी।'));
    } finally {
      setLoadingConv(false);
    }
  };

  const handleNewChat = () => {
    setActiveConvId(undefined);
    setMessages([]);
    setError(null);
  };

  const handleDeleteConversation = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await aiApi.deleteConversation(id);
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (activeConvId === id) {
        setActiveConvId(undefined);
        setMessages([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Failed to delete conversation.', 'बातचीत हटाई नहीं जा सकी।'));
    }
  };

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    setError(null);
    setInput('');
    const optimisticUser: ChatMessage = {
      id: `temp-${Date.now()}`,
      role: 'user',
      content: trimmed,
      language,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUser]);
    setSending(true);

    try {
      const res = await aiApi.chat({
        conversationId: activeConvId,
        message: trimmed,
        language,
        modelTier,
        enableSearch,
        enableMaps,
        location: enableMaps ? userCoords : null,
      });

      setActiveConvId(res.conversationId);
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== optimisticUser.id),
        res.userMessage,
        res.assistantMessage,
      ]);
      const convList = await aiApi.conversations();
      setConversations(convList.conversations);
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== optimisticUser.id));
      setInput(trimmed);
      setError(err instanceof Error ? err.message : t('AI assistant request failed.', 'एआई सहायक अनुरोध विफल रहा।'));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 lg:h-[calc(100dvh-8.5rem)] lg:min-h-[560px]">
      {/* Mobile Quick Bar for History & Live Voice */}
      <div className="lg:hidden flex items-center justify-between gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5">
        <button
          type="button"
          onClick={() => setMobileHistoryOpen((v) => !v)}
          className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 min-h-[36px]"
        >
          <MessageSquarePlus className="h-4 w-4 text-teal-600 dark:text-teal-400" />
          <span>
            {mobileHistoryOpen
              ? t('Hide History & Voice', 'इतिहास व वॉइस छिपाएं')
              : t(`History (${conversations.length}) & Live Voice`, `इतिहास (${conversations.length}) व लाइव वॉइस`)}
          </span>
        </button>
        <button
          type="button"
          onClick={() => {
            if (liveStatus === 'live' || liveStatus === 'connecting') {
              stopLiveSession();
            } else {
              startLiveSession();
            }
          }}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white min-h-[36px] ${
            liveStatus === 'live' || liveStatus === 'connecting'
              ? 'bg-red-600 hover:bg-red-500'
              : 'bg-teal-700 hover:bg-teal-600'
          }`}
        >
          {liveStatus === 'live' || liveStatus === 'connecting' ? (
            <>
              <PhoneOff className="h-3.5 w-3.5" />
              <span>{t('End Call', 'कॉल बंद')}</span>
            </>
          ) : (
            <>
              <PhoneCall className="h-3.5 w-3.5" />
              <span>{t('Voice Call', 'वॉइस कॉल')}</span>
            </>
          )}
        </button>
      </div>

      {/* History Sidebar */}
      <div
        className={`${
          mobileHistoryOpen ? 'flex' : 'hidden'
        } lg:flex lg:col-span-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex-col justify-between overflow-hidden max-h-[380px] lg:max-h-none`}
      >
        <div className="space-y-3 overflow-hidden flex flex-col h-full">
          <button
            type="button"
            onClick={() => {
              handleNewChat();
              setMobileHistoryOpen(false);
            }}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-semibold text-white bg-[#0B1F3A] dark:bg-teal-600 hover:bg-[#14325B] dark:hover:bg-teal-500 rounded-lg transition-colors shrink-0"
          >
            <MessageSquarePlus className="h-4 w-4" />
            <span>{t('New Conversation', 'नई बातचीत')}</span>
          </button>

          {/* Live Voice Launch Card */}
          <div className="rounded-xl border border-teal-200 dark:border-teal-800/80 bg-teal-50/70 dark:bg-teal-950/40 p-3 space-y-2 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-teal-900 dark:text-teal-200 flex items-center gap-1.5">
                <PhoneCall className="h-3.5 w-3.5" />
                {t('Gemini Live Voice', 'लाइव वॉइस कॉल')}
              </span>
              <select
                aria-label="Live voice persona"
                value={liveVoice}
                onChange={(e) => setLiveVoice(e.target.value as (typeof LIVE_VOICES)[number])}
                disabled={liveStatus === 'live' || liveStatus === 'connecting'}
                className="text-[11px] rounded border border-teal-300 dark:border-teal-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 px-1.5 py-0.5"
              >
                {LIVE_VOICES.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <p className="text-[11px] text-teal-800/80 dark:text-teal-300/80 leading-snug">
              {t(
                'Real-time two-way spoken conversation with Gemini 3.8 Live.',
                'एआई के साथ रीयल-टाइम दो-तरफ़ा मौखिक बातचीत।'
              )}
            </p>
            {liveStatus === 'live' || liveStatus === 'connecting' ? (
              <button
                type="button"
                onClick={stopLiveSession}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold bg-red-600 hover:bg-red-500 text-white transition-colors"
              >
                <PhoneOff className="h-3.5 w-3.5" />
                <span>{t('End Live Voice', 'लाइव कॉल बंद करें')}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={startLiveSession}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold bg-teal-700 hover:bg-teal-600 text-white transition-colors"
              >
                <PhoneCall className="h-3.5 w-3.5" />
                <span>{t('Start Voice Call', 'वॉइस कॉल शुरू करें')}</span>
              </button>
            )}
          </div>

          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 pt-1">
            {t('Saved Conversations', 'सेव की गई बातचीत')}
          </p>

          <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
            {conversations.length === 0 ? (
              <p className="text-xs text-slate-400 dark:text-slate-500 py-4 text-center">
                {t('No conversations yet. Ask a question to begin.', 'अभी कोई बातचीत नहीं है। शुरू करने के लिए सवाल पूछें।')}
              </p>
            ) : (
              conversations.map((conv) => (
                <div
                  key={conv.id}
                  onClick={() => handleSelectConversation(conv.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') handleSelectConversation(conv.id);
                  }}
                  className={`group flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs cursor-pointer transition-colors ${
                    activeConvId === conv.id
                      ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-900 dark:text-teal-200 font-medium border border-teal-200 dark:border-teal-800'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border border-transparent'
                  }`}
                >
                  <span className="truncate">{conv.title}</span>
                  <button
                    type="button"
                    onClick={(e) => handleDeleteConversation(conv.id, e)}
                    aria-label="Delete conversation"
                    className="opacity-60 group-hover:opacity-100 text-slate-400 hover:text-red-600 dark:hover:text-red-400 shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Chat Viewport */}
      <div className="lg:col-span-9 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col overflow-hidden h-[calc(100dvh-13rem)] min-h-[460px] lg:h-full">
        {/* Chat Header */}
        <div className="px-3.5 sm:px-5 py-3 border-b border-slate-200 dark:border-slate-800 space-y-2.5 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white truncate">
                {t('BijliSense Gemini AI Consultant', 'बिजलीसेंस एआई सलाहकार')}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t(
                  `Personalized to ${user?.profile?.city || 'your household'}’s bills, appliances & live web/map data`,
                  `${user?.profile?.city ? translateCity(user.profile.city, 'hi') : 'आपके घर'} के बिल, उपकरण व लाइव वेब/मैप डेटा के अनुसार`
                )}
              </p>
            </div>

            <div className="flex items-center gap-2 max-w-full overflow-x-auto sidebar-scroll">
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg shrink-0" role="group" aria-label="Language selector">
                {LANGUAGE_OPTIONS.map((opt) => (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => setLanguage(opt.code)}
                    className={`px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      language === opt.code
                        ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Model Tier + Grounding Controls Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800/80">
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                <Sparkles className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                <span className="font-medium">{t('Model:', 'मॉडल:')}</span>
                <select
                  value={modelTier}
                  onChange={(e) => setModelTier(e.target.value as AssistantModelTier)}
                  className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100 px-2 py-1 text-xs font-medium"
                >
                  {MODEL_OPTIONS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {appLanguage === 'hi' ? m.hi : `${m.en} (${m.hint})`}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                onClick={() => setEnableSearch((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                  enableSearch
                    ? 'bg-teal-50 dark:bg-teal-950/60 border-teal-500 text-teal-800 dark:text-teal-300'
                    : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                }`}
              >
                <Globe className="h-3.5 w-3.5" />
                <span>{t('Google Search', 'गूगल खोज')}</span>
              </button>

              <button
                type="button"
                onClick={handleToggleMapsGrounding}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                  enableMaps
                    ? 'bg-sky-50 dark:bg-sky-950/60 border-sky-500 text-sky-800 dark:text-sky-300'
                    : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                }`}
              >
                <MapPin className="h-3.5 w-3.5" />
                <span>{t('Google Maps', 'गूगल मैप्स')}</span>
              </button>
            </div>

            {messages.length > 0 && (
              <button
                type="button"
                onClick={handleNewChat}
                className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white px-2.5 py-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {t('Clear Chat', 'चैट साफ़ करें')}
              </button>
            )}
          </div>
        </div>

        {/* Live Voice Panel (Collapsible) */}
        {liveModeOpen && (
          <div className="px-5 py-3.5 bg-[#0B1F3A] text-white border-b border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-teal-600/20 border border-teal-400/40 flex items-center justify-center">
                  <PhoneCall className="h-4 w-4 text-teal-300" />
                </div>
                <div>
                  <p className="text-xs font-semibold">
                    {liveStatus === 'connecting'
                      ? t('Connecting to Gemini 3.8 Live...', 'लाइव वॉइस से जुड़ रहा है...')
                      : liveStatus === 'live'
                        ? t(`Live Voice Active (${liveVoice}) — Speak naturally`, `लाइव वॉइस सक्रिय (${liveVoice}) — स्वाभाविक रूप से बोलें`)
                        : t('Live Voice Session Ended', 'लाइव वॉइस सत्र समाप्त')}
                  </p>
                  <p className="text-[11px] text-slate-300">
                    {t('You can interrupt at any time just by speaking.', 'आप कभी भी बोलकर बीच में बात काट सकते हैं।')}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {liveStatus === 'live' || liveStatus === 'connecting' ? (
                  <button
                    type="button"
                    onClick={stopLiveSession}
                    className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-xs font-semibold text-white"
                  >
                    {t('Disconnect', 'कॉल काटें')}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setLiveModeOpen(false)}
                    className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium"
                  >
                    {t('Close', 'बंद करें')}
                  </button>
                )}
              </div>
            </div>

            {liveError && (
              <div className="rounded-lg bg-red-950/80 border border-red-700 px-3 py-2 text-xs text-red-200">
                {liveError}
              </div>
            )}

            {liveTranscripts.length > 0 && (
              <div className="max-h-32 overflow-y-auto rounded-lg bg-slate-950/60 border border-white/10 p-2.5 space-y-1.5 text-xs">
                {liveTranscripts.slice(-6).map((item, idx) => (
                  <div key={idx} className={item.role === 'user' ? 'text-teal-300' : 'text-slate-100'}>
                    <strong className="mr-1.5">{item.role === 'user' ? t('You:', 'आप:') : t('AI:', 'एआई:')}</strong>
                    <span>{item.text}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="flex items-start gap-2.5 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 p-3 text-sm text-red-800 dark:text-red-300">
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {loadingConv ? (
            <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              {t('Loading conversation...', 'बातचीत लोड हो रही है...')}
            </div>
          ) : messages.length === 0 ? (
            <div className="max-w-2xl mx-auto py-8 space-y-6">
              <div className="text-center space-y-2">
                <div className="mx-auto w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center">
                  <Languages className="h-5 w-5" />
                </div>
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  {t(
                    'Ask anything about your electricity bill, tariffs, solar, or nearby installers.',
                    'नमस्ते! बिजली, सोलर या नज़दीकी बिजली विभाग के बारे में कुछ भी पूछें।'
                  )}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t(
                    'Switch Gemini models, toggle Search & Maps Grounding, dictate via Gemini 3.5 Transcribe, or start Live Voice.',
                    'मॉडल चुनें, वेब खोज व मैप्स चालू करें, माइक से बोलें या लाइव वॉइस कॉल शुरू करें।'
                  )}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {SUGGESTED_QUESTIONS[language].map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => sendMessage(q)}
                    className="text-left p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-teal-500 hover:bg-teal-50/40 dark:hover:bg-teal-950/40 text-xs sm:text-sm text-slate-700 dark:text-slate-200 transition-colors"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] sm:max-w-[78%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    msg.role === 'user'
                      ? 'bg-[#0B1F3A] dark:bg-teal-700 text-white rounded-br-sm'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-bl-sm'
                  }`}
                >
                  <div>{msg.content}</div>
                  {msg.role === 'assistant' && msg.citations && msg.citations.length > 0 && (
                    <div className="mt-2.5 pt-2 border-t border-slate-200/70 dark:border-slate-700/70 space-y-1.5">
                      <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        {t('Verified Grounding Sources:', 'सत्यापित स्रोत:')}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {msg.citations.map((cit) => (
                          <a
                            key={cit.uri}
                            href={cit.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`inline-flex items-center gap-1 text-[11px] underline ${
                              cit.source === 'maps'
                                ? 'text-sky-700 dark:text-sky-300 hover:text-sky-500'
                                : 'text-teal-800 dark:text-teal-300 hover:text-teal-600'
                            }`}
                          >
                            {cit.source === 'maps' ? (
                              <MapPin className="h-3 w-3 shrink-0" />
                            ) : (
                              <Globe className="h-3 w-3 shrink-0" />
                            )}
                            <span>{cit.title}</span>
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                  {msg.role === 'assistant' && (
                    <div className="mt-2 pt-2 border-t border-slate-200/70 dark:border-slate-700/70 flex items-center justify-between gap-3">
                      <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500">
                        {msg.modelUsed || modelTier}
                      </span>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => handleSaveCloudNote(msg)}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-teal-700 dark:hover:text-teal-300"
                        >
                          {savedMsgIds[msg.id] ? (
                            <>
                              <BookmarkCheck className="h-3.5 w-3.5 text-emerald-600" />
                              <span>{t('Saved', 'सेव हुआ')}</span>
                            </>
                          ) : (
                            <>
                              <BookmarkPlus className="h-3.5 w-3.5" />
                              <span>{t('Save Note', 'नोट सेव करें')}</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleSpeakMessage(msg)}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-800 dark:text-teal-300 hover:text-teal-600 dark:hover:text-teal-200"
                        >
                          {speakingId === msg.id ? (
                            <>
                              <VolumeX className="h-3.5 w-3.5" />
                              <span>{t('Stop', 'रोकें')}</span>
                            </>
                          ) : (
                            <>
                              <Volume2 className="h-3.5 w-3.5" />
                              <span>{t('Listen', 'सुनें')}</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}

          {sending && (
            <div className="flex justify-start">
              <div className="bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl rounded-bl-sm px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                {t(`Generating answer with ${modelTier}...`, 'जवाब तैयार हो रहा है...')}
              </div>
            </div>
          )}

          <div ref={endRef} />
        </div>

        {/* Input Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(input);
          }}
          className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center gap-2.5"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              recordingAudio
                ? t('Recording audio... tap Stop to transcribe with Gemini 3.5', 'रिकॉर्डिंग जारी है... लिखवाने के लिए रोकें दबाएं')
                : transcribing
                  ? t('Transcribing speech with Gemini 3.5...', 'आवाज़ को टेक्स्ट में बदला जा रहा है...')
                  : t(
                      'Ask about AC usage, tariffs, nearby solar offices, or dictate via mic...',
                      'यहाँ अपना प्रश्न लिखें या माइक से बोलकर पूछें...'
                    )
            }
            disabled={sending || transcribing}
            className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
          <button
            type="button"
            onClick={toggleTranscribeRecording}
            disabled={sending || transcribing}
            aria-label={recordingAudio ? 'Stop recording and transcribe' : 'Record audio to transcribe'}
            title={t('Record & Transcribe (Gemini 3.5)', 'माइक से रिकॉर्ड व ट्रांसक्राइब करें')}
            className={`inline-flex items-center gap-1.5 px-3 py-2.5 text-xs sm:text-sm font-medium rounded-lg border transition-colors shrink-0 ${
              recordingAudio
                ? 'bg-red-600 text-white border-red-600 hover:bg-red-500'
                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {transcribing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : recordingAudio ? (
              <MicOff className="h-4 w-4" />
            ) : (
              <Mic className="h-4 w-4" />
            )}
            <span className="hidden md:inline">
              {transcribing
                ? t('Transcribing', 'लिख रहा है')
                : recordingAudio
                  ? t('Stop', 'रोकें')
                  : t('Transcribe', 'बोलें')}
            </span>
          </button>
          <button
            type="submit"
            disabled={sending || transcribing || !input.trim()}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-600 rounded-lg transition-colors disabled:opacity-50 shrink-0"
          >
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">{t('Send', 'भेजें')}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
