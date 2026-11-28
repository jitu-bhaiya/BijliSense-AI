import type { Server as HttpServer } from 'node:http';
import { URL } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, Modality, type LiveServerMessage } from '@google/genai';
import { env } from '../config/env.ts';
import { verifyAuthToken } from '../middleware/auth.ts';
import { db } from '../db/index.ts';

interface ClientWsPayload {
  type: 'audio' | 'text' | 'stop';
  data?: string;
  mimeType?: string;
  text?: string;
}

export function attachLiveVoiceWebSocket(server: HttpServer): void {
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    const reqUrl = new URL(req.url || '/', 'http://localhost');
    if (reqUrl.pathname !== '/ws/live') {
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  });

  wss.on('connection', async (ws, req) => {
    const reqUrl = new URL(req.url || '/ws/live', 'http://localhost');
    const token = reqUrl.searchParams.get('token') || '';
    const lang = reqUrl.searchParams.get('lang') === 'hi' ? 'hi' : 'en';
    const voiceName = reqUrl.searchParams.get('voice') || 'Zephyr';

    const decoded = verifyAuthToken(token);
    if (!decoded) {
      ws.send(JSON.stringify({ type: 'error', message: 'Authentication required for live voice.' }));
      ws.close(4001, 'Unauthorized');
      return;
    }

    const apiKey = (process.env.GEMINI_API_KEY || env.geminiApiKey || '').trim();
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      ws.send(JSON.stringify({ type: 'error', message: 'GEMINI_API_KEY is not configured on the server.' }));
      ws.close(4002, 'Not configured');
      return;
    }

    const userRow = db
      .prepare('SELECT full_name FROM users WHERE id = ?')
      .get(decoded.sub) as { full_name: string } | undefined;

    const profileRow = db
      .prepare('SELECT state, city, electricity_provider, family_members FROM user_profiles WHERE user_id = ?')
      .get(decoded.sub) as
      | { state: string; city: string; electricity_provider: string | null; family_members: number }
      | undefined;

    const latestBill = db
      .prepare(
        'SELECT billing_month, units_kwh, bill_amount_inr FROM electricity_bills WHERE user_id = ? ORDER BY billing_month DESC, created_at DESC LIMIT 1'
      )
      .get(decoded.sub) as { billing_month: string; units_kwh: number; bill_amount_inr: number } | undefined;

    const systemInstruction = `You are BijliSense AI Live Voice Energy Consultant for Indian households.
${lang === 'hi' ? 'Speak in warm, natural conversational Hindi (with common English terms like AC, kWh, Solar).' : 'Speak in clear, warm, concise Indian English.'}
Keep spoken answers crisp (2-4 short sentences) so the conversation feels natural and responsive.
Household context:
- User: ${userRow?.full_name || 'Homeowner'}
- City/State: ${profileRow?.city || ''}, ${profileRow?.state || 'India'}
- Provider: ${profileRow?.electricity_provider || 'Not specified'}
- Family: ${profileRow?.family_members || 4} members
- Latest Bill: ${latestBill ? `${latestBill.units_kwh} kWh for ₹${latestBill.bill_amount_inr} (${latestBill.billing_month})` : 'None recorded yet'}`;

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    let liveSession: Awaited<ReturnType<typeof ai.live.connect>> | null = null;
    let closed = false;

    const safeSend = (payload: Record<string, unknown>) => {
      if (!closed && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(payload));
      }
    };

    try {
      liveSession = await ai.live.connect({
        model: 'gemini-3.8-live',
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          systemInstruction,
        },
        callbacks: {
          onopen: () => {
            safeSend({ type: 'ready', model: 'gemini-3.8-live', voice: voiceName });
          },
          onmessage: (message: LiveServerMessage) => {
            const serverContent = message.serverContent;
            if (!serverContent) return;

            if (serverContent.interrupted) {
              safeSend({ type: 'interrupted' });
            }

            if (serverContent.inputTranscription?.text) {
              safeSend({ type: 'input_transcript', text: serverContent.inputTranscription.text });
            }

            if (serverContent.outputTranscription?.text) {
              safeSend({ type: 'output_transcript', text: serverContent.outputTranscription.text });
            }

            const parts = serverContent.modelTurn?.parts;
            if (Array.isArray(parts)) {
              for (const part of parts) {
                if (part.inlineData?.data) {
                  safeSend({
                    type: 'audio',
                    data: part.inlineData.data,
                    mimeType: part.inlineData.mimeType || 'audio/pcm;rate=24000',
                  });
                }
              }
            }

            if (serverContent.turnComplete) {
              safeSend({ type: 'turn_complete' });
            }
          },
          onerror: (err: unknown) => {
            console.error('Gemini Live error:', err);
            safeSend({
              type: 'error',
              message: err instanceof Error ? err.message : 'Live voice session error.',
            });
          },
          onclose: () => {
            safeSend({ type: 'closed' });
            if (!closed && ws.readyState === WebSocket.OPEN) {
              ws.close();
            }
          },
        },
      });
    } catch (err) {
      console.error('Failed to connect Gemini Live:', err);
      safeSend({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to start Gemini Live voice session.',
      });
      ws.close();
      return;
    }

    ws.on('message', (raw) => {
      if (!liveSession || closed) return;
      try {
        const msg = JSON.parse(raw.toString()) as ClientWsPayload;
        if (msg.type === 'audio' && msg.data) {
          liveSession.sendRealtimeInput({
            audio: {
              data: msg.data,
              mimeType: msg.mimeType || 'audio/pcm;rate=16000',
            },
          });
        } else if (msg.type === 'text' && msg.text) {
          liveSession.sendClientContent({
            turns: [{ role: 'user', parts: [{ text: msg.text }] }],
            turnComplete: true,
          });
        } else if (msg.type === 'stop') {
          liveSession.close();
        }
      } catch (err) {
        console.warn('Live voice client message parse error:', err);
      }
    });

    ws.on('close', () => {
      closed = true;
      try {
        liveSession?.close();
      } catch {
        // ignore
      }
    });
  });
}
