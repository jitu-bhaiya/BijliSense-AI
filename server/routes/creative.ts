import crypto from 'node:crypto';
import { Router } from 'express';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { env } from '../config/env.ts';
import { db } from '../db/index.ts';
import { requireAuth } from '../middleware/auth.ts';
import type { AuthRequest } from '../middleware/auth.ts';
import { AppError } from '../middleware/errorHandler.ts';

const router = Router();
router.use(requireAuth);

function logCreativeActivity(params: {
  userId: string | undefined;
  activityType: 'image' | 'video' | 'music' | 'transcribe';
  model: string;
  mode?: string;
  prompt: string;
  resultSummary?: string;
}): void {
  if (!params.userId) return;
  try {
    db.prepare(`
      INSERT INTO creative_activity_logs (id, user_id, activity_type, model, mode, prompt, result_summary)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      crypto.randomUUID(),
      params.userId,
      params.activityType,
      params.model,
      params.mode || null,
      params.prompt.slice(0, 1000),
      params.resultSummary ? params.resultSummary.slice(0, 500) : null
    );
  } catch (err) {
    console.warn('Could not log creative activity:', err);
  }
}

function getClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || env.geminiApiKey || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new AppError(
      'Gemini AI service is not configured. Please add GEMINI_API_KEY in Settings > Secrets.',
      503,
      'GEMINI_NOT_CONFIGURED'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function handleCreativeError(err: unknown, taskName: string): never {
  const msg = err instanceof Error ? err.message : String(err);
  console.error(`Creative AI error (${taskName}):`, msg);
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
    throw new AppError('Gemini API key lacks permission for this model. Check paid API key settings.', 502, 'GEMINI_KEY_ERROR');
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    throw new AppError('Rate limit reached. Please wait a moment and try again.', 429, 'GEMINI_RATE_LIMIT');
  }
  throw new AppError(`Could not complete ${taskName}: ${msg.slice(0, 220)}`, 502, 'CREATIVE_AI_ERROR');
}

function extractInteractionContents(interaction: unknown): Array<Record<string, unknown>> {
  const obj = interaction as {
    steps?: Array<{ type?: string; content?: Array<Record<string, unknown>> }>;
    outputs?: Array<Record<string, unknown>>;
  };
  const items: Array<Record<string, unknown>> = [];
  if (Array.isArray(obj.steps)) {
    for (const step of obj.steps) {
      if (step?.type === 'model_output' && Array.isArray(step.content)) {
        items.push(...step.content);
      }
    }
  }
  if (items.length === 0 && Array.isArray(obj.outputs)) {
    items.push(...obj.outputs);
  }
  return items;
}

const imageSchema = z.object({
  prompt: z.string().trim().min(3).max(1200),
  inputImageBase64: z.string().optional(),
  inputImageMimeType: z.string().optional(),
  aspectRatio: z.enum(['1:1', '16:9', '9:16', '4:3', '3:4']).optional().default('16:9'),
});

// Generate or Edit Images with gemini-nano-banana-2.1
router.post('/image', async (req, res, next) => {
  try {
    const data = imageSchema.parse(req.body);
    const ai = getClient();

    const parts: Array<{ text: string } | { inlineData: { data: string; mimeType: string } }> = [];
    if (data.inputImageBase64) {
      parts.push({
        inlineData: {
          data: data.inputImageBase64,
          mimeType: data.inputImageMimeType || 'image/png',
        },
      });
    }
    parts.push({ text: data.prompt.trim() });

    const response = await ai.models.generateContent({
      model: 'gemini-nano-banana-2.1',
      contents: { parts },
      config: {
        imageConfig: {
          aspectRatio: data.aspectRatio,
          imageSize: '1K',
        },
      },
    });

    const outParts = response.candidates?.[0]?.content?.parts ?? [];
    let imageBase64 = '';
    let mimeType = 'image/png';
    const captionParts: string[] = [];

    for (const part of outParts) {
      if (part.inlineData?.data && !imageBase64) {
        imageBase64 = part.inlineData.data;
        mimeType = part.inlineData.mimeType || 'image/png';
      } else if (part.text) {
        captionParts.push(part.text.trim());
      }
    }

    if (!imageBase64) {
      throw new AppError('The model did not return an image. Try rephrasing your prompt.', 502, 'NO_IMAGE_OUTPUT');
    }

    const mode = data.inputImageBase64 ? 'edit' : 'generate';
    const caption = captionParts.join('\n').trim();
    logCreativeActivity({
      userId: (req as AuthRequest).userId,
      activityType: 'image',
      model: 'gemini-nano-banana-2.1',
      mode,
      prompt: data.prompt,
      resultSummary: caption || `Aspect ${data.aspectRatio}`,
    });

    res.json({
      model: 'gemini-nano-banana-2.1',
      mode,
      imageBase64,
      mimeType,
      caption,
    });
  } catch (err) {
    if (err instanceof AppError || err instanceof z.ZodError) {
      next(err);
      return;
    }
    try {
      handleCreativeError(err, 'image generation');
    } catch (wrapped) {
      next(wrapped);
    }
  }
});

const videoSchema = z.object({
  prompt: z.string().trim().min(3).max(1200),
  inputImageBase64: z.string().optional(),
  inputImageMimeType: z.string().optional(),
  aspectRatio: z.enum(['16:9', '9:16']).optional().default('16:9'),
});

// Generate Text-to-Video or Animate Image-to-Video with gemini-omni-1.2-flash
router.post('/video', async (req, res, next) => {
  try {
    const data = videoSchema.parse(req.body);
    const ai = getClient();

    const input = data.inputImageBase64
      ? [
          { type: 'text' as const, text: data.prompt },
          {
            type: 'image' as const,
            data: data.inputImageBase64,
            mime_type: data.inputImageMimeType || 'image/png',
          },
        ]
      : data.prompt;

    const interaction = await ai.interactions.create(
      {
        model: 'gemini-omni-1.2-flash',
        input,
        response_format: {
          type: 'video',
          aspect_ratio: data.aspectRatio,
        } as Record<string, unknown>,
      },
      { timeout: 300_000 }
    );

    const contents = extractInteractionContents(interaction);
    const videoContent = contents.find((c) => c.type === 'video');
    if (!videoContent) {
      throw new AppError('No video was returned. Try a shorter, clearer visual prompt.', 502, 'NO_VIDEO_OUTPUT');
    }

    let videoBase64 = typeof videoContent.data === 'string' ? videoContent.data : '';
    const mimeType = (videoContent.mime_type as string) || 'video/mp4';

    if (!videoBase64 && typeof videoContent.uri === 'string') {
      const apiKey = (process.env.GEMINI_API_KEY || env.geminiApiKey || '').trim();
      const videoRes = await fetch(videoContent.uri, {
        headers: { 'x-goog-api-key': apiKey },
      });
      if (!videoRes.ok) {
        throw new AppError('Failed to download generated video bytes.', 502, 'VIDEO_DOWNLOAD_FAILED');
      }
      const arrBuf = await videoRes.arrayBuffer();
      videoBase64 = Buffer.from(arrBuf).toString('base64');
    }

    if (!videoBase64) {
      throw new AppError('Video output was empty.', 502, 'EMPTY_VIDEO_OUTPUT');
    }

    const mode = data.inputImageBase64 ? 'image_to_video' : 'text_to_video';
    logCreativeActivity({
      userId: (req as AuthRequest).userId,
      activityType: 'video',
      model: 'gemini-omni-1.2-flash',
      mode,
      prompt: data.prompt,
      resultSummary: `Video ${data.aspectRatio} (${mimeType})`,
    });

    res.json({
      model: 'gemini-omni-1.2-flash',
      mode,
      aspectRatio: data.aspectRatio,
      videoBase64,
      mimeType,
    });
  } catch (err) {
    if (err instanceof AppError || err instanceof z.ZodError) {
      next(err);
      return;
    }
    try {
      handleCreativeError(err, 'video generation');
    } catch (wrapped) {
      next(wrapped);
    }
  }
});

const musicSchema = z.object({
  prompt: z.string().trim().min(3).max(1200),
  mode: z.enum(['clip', 'pro']).optional().default('clip'),
  inputImageBase64: z.string().optional(),
  inputImageMimeType: z.string().optional(),
});

// Generate Music with lyria-3-clip-preview (30s) or lyria-3-pro-preview (full)
router.post('/music', async (req, res, next) => {
  try {
    const data = musicSchema.parse(req.body);
    const ai = getClient();
    const model = data.mode === 'pro' ? 'lyria-3-pro-preview' : 'lyria-3-clip-preview';

    const contents = data.inputImageBase64
      ? {
          parts: [
            { text: data.prompt },
            {
              inlineData: {
                data: data.inputImageBase64,
                mimeType: data.inputImageMimeType || 'image/jpeg',
              },
            },
          ],
        }
      : data.prompt;

    const stream = await ai.models.generateContentStream({
      model,
      contents,
    });

    const audioChunks: Buffer[] = [];
    let mimeType = 'audio/mpeg';
    let lyrics = '';

    for await (const chunk of stream) {
      const parts = chunk.candidates?.[0]?.content?.parts;
      if (!parts) continue;
      for (const part of parts) {
        if (part.text) {
          lyrics += part.text;
        } else if (part.inlineData?.data) {
          mimeType = part.inlineData.mimeType || mimeType;
          audioChunks.push(Buffer.from(part.inlineData.data, 'base64'));
        }
      }
    }

    if (audioChunks.length === 0) {
      throw new AppError('Lyria did not return audio. Try another musical style prompt.', 502, 'NO_MUSIC_OUTPUT');
    }

    logCreativeActivity({
      userId: (req as AuthRequest).userId,
      activityType: 'music',
      model,
      mode: data.mode,
      prompt: data.prompt,
      resultSummary: lyrics.trim().slice(0, 300) || `Audio (${mimeType})`,
    });

    res.json({
      model,
      mode: data.mode,
      audioBase64: Buffer.concat(audioChunks).toString('base64'),
      mimeType,
      lyrics: lyrics.trim(),
    });
  } catch (err) {
    if (err instanceof AppError || err instanceof z.ZodError) {
      next(err);
      return;
    }
    try {
      handleCreativeError(err, 'music generation');
    } catch (wrapped) {
      next(wrapped);
    }
  }
});

const transcribeSchema = z.object({
  audioBase64: z.string().min(20),
  mimeType: z.string().min(3).max(60).default('audio/webm'),
  languageHint: z.string().max(40).optional(),
});

// Transcribe Audio with gemini-3.5-transcribe
router.post('/transcribe', async (req, res, next) => {
  try {
    const data = transcribeSchema.parse(req.body);
    const ai = getClient();

    const promptText = data.languageHint
      ? `Generate an accurate verbatim transcript of this speech (expected language: ${data.languageHint}). Return only the spoken transcript.`
      : 'Generate an accurate verbatim transcript of this speech in the original spoken language (Hindi, English, or regional Indian language). Return only the transcript.';

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-transcribe',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: data.mimeType.split(';')[0] || 'audio/webm',
              data: data.audioBase64,
            },
          },
          { text: promptText },
        ],
      },
    });

    const transcript = (response.text ?? '').trim();
    if (!transcript) {
      throw new AppError('Could not detect speech in the recording. Please speak closer to the mic.', 400, 'EMPTY_TRANSCRIPT');
    }

    logCreativeActivity({
      userId: (req as AuthRequest).userId,
      activityType: 'transcribe',
      model: 'gemini-3.5-transcribe',
      mode: data.languageHint || 'auto',
      prompt: `Audio transcription (${data.mimeType})`,
      resultSummary: transcript,
    });

    res.json({
      model: 'gemini-3.5-transcribe',
      transcript,
    });
  } catch (err) {
    if (err instanceof AppError || err instanceof z.ZodError) {
      next(err);
      return;
    }
    try {
      handleCreativeError(err, 'audio transcription');
    } catch (wrapped) {
      next(wrapped);
    }
  }
});

export default router;
