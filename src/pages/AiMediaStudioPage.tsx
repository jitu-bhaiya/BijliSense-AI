import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  Film,
  Image as ImageIcon,
  Loader2,
  Mic,
  MicOff,
  Music,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.tsx';
import { useLanguage } from '../contexts/LanguageContext.tsx';
import { creativeApi } from '../services/api.ts';
import {
  listMediaCreationsFromCloud,
  saveMediaCreationToCloud,
  type CloudMediaCreation,
} from '../lib/firebase.ts';

type StudioTab = 'image' | 'video' | 'music' | 'transcribe';

function readFileAsBase64(file: File): Promise<{ base64: string; mimeType: string; previewUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      const comma = dataUrl.indexOf(',');
      if (comma < 0) {
        reject(new Error('Could not read file bytes.'));
        return;
      }
      resolve({
        base64: dataUrl.slice(comma + 1),
        mimeType: file.type || 'application/octet-stream',
        previewUrl: dataUrl,
      });
    };
    reader.onerror = () => reject(new Error('File read error.'));
    reader.readAsDataURL(file);
  });
}

export default function AiMediaStudioPage() {
  const { firebaseUser } = useAuth();
  const { t } = useLanguage();
  const [tab, setTab] = useState<StudioTab>('image');
  const [cloudHistory, setCloudHistory] = useState<CloudMediaCreation[]>([]);
  const [error, setError] = useState<string | null>(null);

  // Image Create / Edit state
  const [imgPrompt, setImgPrompt] = useState(
    'Modern Indian bungalow rooftop in Pune with a sleek 5 kW monocrystalline solar panel array, warm golden hour sunlight, architectural photography'
  );
  const [imgAspect, setImgAspect] = useState<'16:9' | '1:1' | '4:3' | '9:16'>('16:9');
  const [imgRefFile, setImgRefFile] = useState<{ base64: string; mimeType: string; previewUrl: string; name: string } | null>(null);
  const [imgLoading, setImgLoading] = useState(false);
  const [imgResult, setImgResult] = useState<{ dataUrl: string; caption: string; mode: string } | null>(null);

  // Video (Text-to-Video & Animate Image) state
  const [vidPrompt, setVidPrompt] = useState(
    'Smooth aerial drone shot gliding over a sunlit Indian eco-home rooftop with shimmering solar panels as golden morning light sweeps across the terrace'
  );
  const [vidAspect, setVidAspect] = useState<'16:9' | '9:16'>('16:9');
  const [vidRefImage, setVidRefImage] = useState<{ base64: string; mimeType: string; previewUrl: string; name: string } | null>(null);
  const [vidLoading, setVidLoading] = useState(false);
  const [vidResult, setVidResult] = useState<{ dataUrl: string; mode: string; aspectRatio: string } | null>(null);

  // Music (Lyria 3 Clip & Pro) state
  const [musicPrompt, setMusicPrompt] = useState(
    'Uplifting acoustic sitar and warm lo-fi synth groove celebrating clean solar sunshine in India, 100 BPM, crisp modern mix'
  );
  const [musicMode, setMusicMode] = useState<'clip' | 'pro'>('clip');
  const [musicLoading, setMusicLoading] = useState(false);
  const [musicResult, setMusicResult] = useState<{ dataUrl: string; lyrics: string; model: string } | null>(null);

  // Audio Transcribe (Gemini 3.5 Transcribe) state
  const [recording, setRecording] = useState(false);
  const [transcribeLoading, setTranscribeLoading] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [copied, setCopied] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recChunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    if (!firebaseUser) return;
    listMediaCreationsFromCloud()
      .then(setCloudHistory)
      .catch(() => {});
  }, [firebaseUser]);

  const logCloudCreation = async (mediaType: CloudMediaCreation['mediaType'], prompt: string, model: string) => {
    if (!firebaseUser) return;
    try {
      await saveMediaCreationToCloud({ mediaType, prompt, model });
      const latest = await listMediaCreationsFromCloud();
      setCloudHistory(latest);
    } catch {
      // non-blocking cloud log
    }
  };

  const handleGenerateImage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!imgPrompt.trim() || imgLoading) return;
    setError(null);
    setImgLoading(true);
    try {
      const res = await creativeApi.generateOrEditImage({
        prompt: imgPrompt.trim(),
        aspectRatio: imgAspect,
        inputImageBase64: imgRefFile?.base64,
        inputImageMimeType: imgRefFile?.mimeType,
      });
      setImgResult({
        dataUrl: `data:${res.mimeType};base64,${res.imageBase64}`,
        caption: res.caption,
        mode: res.mode,
      });
      await logCloudCreation('image', imgPrompt.trim(), res.model);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Image generation failed.', 'इमेज बनाने में विफल।'));
    } finally {
      setImgLoading(false);
    }
  };

  const handleGenerateVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vidPrompt.trim() || vidLoading) return;
    setError(null);
    setVidLoading(true);
    try {
      const res = await creativeApi.generateVideo({
        prompt: vidPrompt.trim(),
        aspectRatio: vidAspect,
        inputImageBase64: vidRefImage?.base64,
        inputImageMimeType: vidRefImage?.mimeType,
      });
      setVidResult({
        dataUrl: `data:${res.mimeType};base64,${res.videoBase64}`,
        mode: res.mode,
        aspectRatio: res.aspectRatio,
      });
      await logCloudCreation('video', vidPrompt.trim(), res.model);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Video generation failed.', 'वीडियो बनाने में विफल।'));
    } finally {
      setVidLoading(false);
    }
  };

  const handleGenerateMusic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!musicPrompt.trim() || musicLoading) return;
    setError(null);
    setMusicLoading(true);
    try {
      const res = await creativeApi.generateMusic({
        prompt: musicPrompt.trim(),
        mode: musicMode,
      });
      setMusicResult({
        dataUrl: `data:${res.mimeType};base64,${res.audioBase64}`,
        lyrics: res.lyrics,
        model: res.model,
      });
      await logCloudCreation('music', musicPrompt.trim(), res.model);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Music generation failed.', 'संगीत बनाने में विफल।'));
    } finally {
      setMusicLoading(false);
    }
  };

  const toggleMicRecording = async () => {
    setError(null);
    if (recording) {
      recorderRef.current?.stop();
      setRecording(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
      const rec = new MediaRecorder(stream, { mimeType });
      recChunksRef.current = [];

      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) recChunksRef.current.push(ev.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const blob = new Blob(recChunksRef.current, { type: mimeType });
        if (blob.size < 200) return;
        setTranscribeLoading(true);
        try {
          const base64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => {
              const str = typeof reader.result === 'string' ? reader.result : '';
              const idx = str.indexOf(',');
              resolve(idx >= 0 ? str.slice(idx + 1) : str);
            };
            reader.onerror = () => reject(new Error('Failed to encode audio'));
            reader.readAsDataURL(blob);
          });
          const res = await creativeApi.transcribeAudio({ audioBase64: base64, mimeType });
          setTranscript(res.transcript);
          await logCloudCreation('transcript', res.transcript.slice(0, 200), res.model);
        } catch (err) {
          setError(err instanceof Error ? err.message : t('Transcription failed.', 'ट्रांसक्रिप्शन विफल रहा।'));
        } finally {
          setTranscribeLoading(false);
        }
      };

      recorderRef.current = rec;
      rec.start();
      setRecording(true);
    } catch {
      setError(t('Microphone permission denied.', 'माइक्रोफ़ोन अनुमति नहीं मिली।'));
    }
  };

  const handleUploadAudioFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setTranscribeLoading(true);
    try {
      const { base64, mimeType } = await readFileAsBase64(file);
      const res = await creativeApi.transcribeAudio({ audioBase64: base64, mimeType });
      setTranscript(res.transcript);
      await logCloudCreation('transcript', res.transcript.slice(0, 200), res.model);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Audio transcription failed.', 'ऑडियो ट्रांसक्रिप्शन विफल रहा।'));
    } finally {
      setTranscribeLoading(false);
    }
  };

  const tabs: Array<{ id: StudioTab; en: string; hi: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'image', en: 'Create & Edit Images', hi: 'इमेज बनाएं व एडिट करें', icon: ImageIcon },
    { id: 'video', en: 'Text & Photo to Video', hi: 'टेक्स्ट/फ़ोटो से वीडियो', icon: Film },
    { id: 'music', en: 'Lyria Music Studio', hi: 'लिरिया म्यूज़िक स्टूडियो', icon: Music },
    { id: 'transcribe', en: 'Audio Transcriber', hi: 'ऑडियो ट्रांसक्राइबर', icon: Mic },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#0B1F3A] dark:text-white">
            {t('AI Solar & Energy Media Studio', 'एआई सोलर व एनर्जी मीडिया स्टूडियो')}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {t(
              'Visualize rooftop solar designs, animate home photos into video, generate clean-energy soundtracks, and transcribe voice notes.',
              'रूफटॉप सोलर डिज़ाइन बनाएं, घर की फोटो को वीडियो में बदलें, म्यूज़िक तैयार करें और वॉइस नोट्स ट्रांसक्राइब करें।'
            )}
          </p>
        </div>
      </div>

      {/* Mode Tabs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-1.5">
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setError(null);
              }}
              className={`flex items-center justify-center gap-2 rounded-lg py-2.5 px-3 text-xs sm:text-sm font-semibold transition-colors ${
                active
                  ? 'bg-[#0B1F3A] dark:bg-teal-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{t(item.en, item.hi)}</span>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 p-4 text-sm text-red-800 dark:text-red-300">
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Main Studio Panel */}
        <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
          {tab === 'image' && (
            <form onSubmit={handleGenerateImage} className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  {imgRefFile
                    ? t('Edit Uploaded Photo (Nano Banana 2.1)', 'अपलोड की गई फोटो एडिट करें')
                    : t('Generate New Visual (Nano Banana 2.1)', 'नई इमेज जनरेट करें')}
                </h3>
                <select
                  value={imgAspect}
                  onChange={(e) => setImgAspect(e.target.value as '16:9' | '1:1' | '4:3' | '9:16')}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs font-medium"
                >
                  <option value="16:9">{t('16:9 Landscape', '16:9 लैंडस्केप')}</option>
                  <option value="1:1">{t('1:1 Square', '1:1 वर्गाकार')}</option>
                  <option value="4:3">{t('4:3 Standard', '4:3 मानक')}</option>
                  <option value="9:16">{t('9:16 Vertical', '9:16 लंबवत')}</option>
                </select>
              </div>

              <textarea
                rows={3}
                value={imgPrompt}
                onChange={(e) => setImgPrompt(e.target.value)}
                placeholder={t(
                  'Describe a rooftop solar layout, or upload your terrace photo below and describe edits...',
                  'रूफटॉप सोलर दृश्य लिखें, या अपनी छत की फोटो अपलोड करके बदलाव बताएं...'
                )}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
              />

              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                  <Upload className="h-4 w-4 text-teal-600" />
                  <span>
                    {imgRefFile
                      ? `${t('Reference:', 'फोटो:')} ${imgRefFile.name}`
                      : t('Optional: Upload Photo to Edit', 'वैकल्पिक: एडिट करने के लिए फोटो अपलोड करें')}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const res = await readFileAsBase64(f);
                      setImgRefFile({ ...res, name: f.name });
                    }}
                  />
                </label>

                {imgRefFile && (
                  <button
                    type="button"
                    onClick={() => setImgRefFile(null)}
                    className="inline-flex items-center gap-1 text-xs text-red-600 hover:underline"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>{t('Remove photo', 'फोटो हटाएं')}</span>
                  </button>
                )}

                <button
                  type="submit"
                  disabled={imgLoading || !imgPrompt.trim()}
                  className="ml-auto inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold text-white bg-teal-700 hover:bg-teal-600 disabled:opacity-50"
                >
                  {imgLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                  <span>
                    {imgLoading
                      ? t('Rendering Image...', 'इमेज बन रही है...')
                      : imgRefFile
                        ? t('Edit Image', 'इमेज एडिट करें')
                        : t('Generate Image', 'इमेज बनाएं')}
                  </span>
                </button>
              </div>

              {imgRefFile && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 bg-slate-50 dark:bg-slate-950 flex items-center gap-3">
                  <img src={imgRefFile.previewUrl} alt="Reference upload" className="h-16 w-24 object-cover rounded-lg" />
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {t('Image Edit Mode active — your prompt will transform this uploaded photo.', 'इमेज एडिट मोड सक्रिय — आपका प्रॉम्प्ट इस फोटो को संशोधित करेगा।')}
                  </p>
                </div>
              )}

              {imgResult && (
                <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <img
                    src={imgResult.dataUrl}
                    alt="Generated solar visualization"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 object-contain max-h-[460px] bg-slate-950"
                  />
                  {imgResult.caption && (
                    <p className="text-xs text-slate-600 dark:text-slate-400">{imgResult.caption}</p>
                  )}
                  <a
                    href={imgResult.dataUrl}
                    download="bijlisense-visual.png"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#0B1F3A] dark:bg-slate-800 text-white hover:opacity-90"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{t('Download PNG', 'इमेज डाउनलोड करें')}</span>
                  </a>
                </div>
              )}
            </form>
          )}

          {tab === 'video' && (
            <form onSubmit={handleGenerateVideo} className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  {vidRefImage
                    ? t('Animate Image into Video (Omni 1.2 Flash)', 'फोटो को वीडियो में एनिमेट करें')
                    : t('Generate Video from Text (Omni 1.2 Flash)', 'टेक्स्ट से वीडियो बनाएं')}
                </h3>
                <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg">
                  {(['16:9', '9:16'] as const).map((ratio) => (
                    <button
                      key={ratio}
                      type="button"
                      onClick={() => setVidAspect(ratio)}
                      className={`px-2.5 py-1 text-xs font-semibold rounded-md ${
                        vidAspect === ratio
                          ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-500'
                      }`}
                    >
                      {ratio}
                    </button>
                  ))}
                </div>
              </div>

              <textarea
                rows={3}
                value={vidPrompt}
                onChange={(e) => setVidPrompt(e.target.value)}
                placeholder={t(
                  'Describe camera motion and lighting, or upload a photo below to animate it into video...',
                  'वीडियो का दृश्य और कैमरा मोशन लिखें, या फोटो अपलोड करके उसे एनिमेट करें...'
                )}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
              />

              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                  <Upload className="h-4 w-4 text-teal-600" />
                  <span>
                    {vidRefImage
                      ? `${t('Starting Frame:', 'फ़ोटो:')} ${vidRefImage.name}`
                      : t('Optional: Upload Photo to Animate', 'वैकल्पिक: एनिमेट करने के लिए फोटो चुनें')}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const res = await readFileAsBase64(f);
                      setVidRefImage({ ...res, name: f.name });
                    }}
                  />
                </label>

                {vidRefImage && (
                  <button
                    type="button"
                    onClick={() => setVidRefImage(null)}
                    className="inline-flex items-center gap-1 text-xs text-red-600 hover:underline"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>{t('Clear photo', 'फोटो हटाएं')}</span>
                  </button>
                )}

                <button
                  type="submit"
                  disabled={vidLoading || !vidPrompt.trim()}
                  className="ml-auto inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold text-white bg-teal-700 hover:bg-teal-600 disabled:opacity-50"
                >
                  {vidLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Film className="h-4 w-4" />}
                  <span>
                    {vidLoading
                      ? t('Generating Video (30–90s)...', 'वीडियो बन रहा है (30–90 सेकंड)...')
                      : vidRefImage
                        ? t('Animate Photo', 'फोटो एनिमेट करें')
                        : t('Generate Video', 'वीडियो बनाएं')}
                  </span>
                </button>
              </div>

              {vidRefImage && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 bg-slate-50 dark:bg-slate-950 flex items-center gap-3">
                  <img src={vidRefImage.previewUrl} alt="Starting frame" className="h-16 w-24 object-cover rounded-lg" />
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {t('Image-to-Video Animation active — Gemini Omni 1.2 Flash will bring this image to life.', 'इमेज-टू-वीडियो सक्रिय — आपकी फोटो को एनिमेट किया जाएगा।')}
                  </p>
                </div>
              )}

              {vidResult && (
                <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <video
                    src={vidResult.dataUrl}
                    controls
                    autoPlay
                    loop
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 max-h-[460px] bg-black"
                  />
                  <a
                    href={vidResult.dataUrl}
                    download="bijlisense-video.mp4"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#0B1F3A] dark:bg-slate-800 text-white hover:opacity-90"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{t('Download MP4', 'वीडियो डाउनलोड करें')}</span>
                  </a>
                </div>
              )}
            </form>
          )}

          {tab === 'music' && (
            <form onSubmit={handleGenerateMusic} className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  {t('Generate Original Music (Lyria 3)', 'मूल संगीत बनाएं')}
                </h3>
                <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setMusicMode('clip')}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md ${
                      musicMode === 'clip'
                        ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500'
                    }`}
                  >
                    {t('30s Clip', '30 सेकंड क्लिप')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMusicMode('pro')}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md ${
                      musicMode === 'pro'
                        ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500'
                    }`}
                  >
                    {t('Full Pro Track', 'फुल प्रो ट्रैक')}
                  </button>
                </div>
              </div>

              <textarea
                rows={3}
                value={musicPrompt}
                onChange={(e) => setMusicPrompt(e.target.value)}
                placeholder={t(
                  'Describe genre, instruments, mood, tempo, or lyrics theme...',
                  'संगीत की शैली, वाद्ययंत्र, मूड और टेम्पो लिखें...'
                )}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
              />

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={musicLoading || !musicPrompt.trim()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold text-white bg-teal-700 hover:bg-teal-600 disabled:opacity-50"
                >
                  {musicLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Music className="h-4 w-4" />}
                  <span>
                    {musicLoading
                      ? t('Composing Track...', 'संगीत तैयार हो रहा है...')
                      : t('Generate Music', 'म्यूज़िक बनाएं')}
                  </span>
                </button>
              </div>

              {musicResult && (
                <div className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                  <audio src={musicResult.dataUrl} controls className="w-full" />
                  {musicResult.lyrics && (
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 text-xs whitespace-pre-wrap text-slate-700 dark:text-slate-300">
                      {musicResult.lyrics}
                    </div>
                  )}
                  <a
                    href={musicResult.dataUrl}
                    download="bijlisense-track.mp3"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#0B1F3A] dark:bg-slate-800 text-white hover:opacity-90"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{t('Download Audio', 'ऑडियो डाउनलोड करें')}</span>
                  </a>
                </div>
              )}
            </form>
          )}

          {tab === 'transcribe' && (
            <div className="space-y-4">
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                {t('Speech & Audio Transcriber (Gemini 3.5)', 'स्पीच व ऑडियो ट्रांसक्राइबर')}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {t(
                  'Record directly from your microphone or upload an audio clip in Hindi, English, or regional languages.',
                  'सीधे माइक्रोफ़ोन से रिकॉर्ड करें या हिंदी/अंग्रेज़ी ऑडियो फ़ाइल अपलोड करें।'
                )}
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={toggleMicRecording}
                  disabled={transcribeLoading}
                  className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold text-white transition-colors ${
                    recording ? 'bg-red-600 hover:bg-red-500' : 'bg-teal-700 hover:bg-teal-600'
                  }`}
                >
                  {recording ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                  <span>
                    {recording
                      ? t('Stop & Transcribe', 'रोकें और ट्रांसक्राइब करें')
                      : t('Record from Microphone', 'माइक्रोफ़ोन से रिकॉर्ड करें')}
                  </span>
                </button>

                <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                  <Upload className="h-4 w-4 text-teal-600" />
                  <span>{t('Upload Audio File', 'ऑडियो फ़ाइल अपलोड करें')}</span>
                  <input type="file" accept="audio/*" className="hidden" onChange={handleUploadAudioFile} />
                </label>
              </div>

              {transcribeLoading && (
                <div className="flex items-center gap-2 text-sm text-teal-700 dark:text-teal-300 py-3">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>{t('Transcribing audio with Gemini 3.5...', 'ऑडियो को टेक्स्ट में बदला जा रहा है...')}</span>
                </div>
              )}

              {transcript && (
                <div className="space-y-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                      {t('Transcript Output', 'ट्रांसक्रिप्ट')}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(transcript).catch(() => {});
                        setCopied(true);
                        setTimeout(() => setCopied(false), 1800);
                      }}
                      className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 dark:text-teal-300 hover:underline"
                    >
                      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copied ? t('Copied', 'कॉपी हुआ') : t('Copy Text', 'कॉपी करें')}</span>
                    </button>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 text-sm text-slate-800 dark:text-slate-100 whitespace-pre-wrap">
                    {transcript}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Cloud History Sidebar (Firestore) */}
        <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {t('Cloud Studio History', 'क्लाउड स्टूडियो इतिहास')}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {firebaseUser
                ? t('Synced privately to your Firestore account.', 'आपके फ़ायरस्टोर खाते में सुरक्षित सिंक।')
                : t('Sign in with Google to sync creations to Firebase Firestore.', 'फ़ायरबेस में सहेजने के लिए गूगल से साइन इन करें।')}
            </p>
          </div>

          {cloudHistory.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-5 text-center text-xs text-slate-400">
              {t('Generated images, videos, tracks, and transcripts will log here.', 'आपके बनाए गए मीडिया का रिकॉर्ड यहाँ दिखाई देगा।')}
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[480px] overflow-y-auto pr-1">
              {cloudHistory.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1 bg-slate-50/70 dark:bg-slate-950/60"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-teal-700 dark:text-teal-400">
                      {item.mediaType}
                    </span>
                    <span className="text-[10px] font-mono text-slate-400">{item.model}</span>
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-300 line-clamp-2">{item.prompt}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
