import { GoogleGenAI, Type } from '@google/genai';
import { env, sanitizeGeminiModel } from '../config/env.ts';
import { AppError } from '../middleware/errorHandler.ts';

function getModelName(): string {
  return sanitizeGeminiModel(process.env.GEMINI_MODEL || env.geminiModel);
}

function getGeminiClient(): GoogleGenAI {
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

function extractUpstreamReason(raw: string): string | null {
  try {
    const start = raw.indexOf('{');
    if (start >= 0) {
      const parsed = JSON.parse(raw.slice(start)) as { error?: { message?: string } };
      if (parsed?.error?.message) return parsed.error.message;
    }
  } catch {
    // ignore non-JSON errors
  }
  return null;
}

function handleGeminiError(err: unknown, context: 'scan' | 'chat' | 'general' = 'general'): never {
  const message = err instanceof Error ? err.message : String(err);
  console.error(`Gemini API error (${context}):`, message);

  if (
    message.includes('API_KEY_INVALID') ||
    message.includes('API key not valid') ||
    message.includes('API key expired') ||
    message.includes('PERMISSION_DENIED') ||
    message.includes('403')
  ) {
    throw new AppError(
      'Gemini API key was rejected or lacks permission. Please check GEMINI_API_KEY in Settings > Secrets.',
      502,
      'GEMINI_KEY_ERROR'
    );
  }
  if (message.includes('NOT_FOUND') || message.includes('404')) {
    throw new AppError(
      `Configured Gemini model (${getModelName()}) was not found. Update GEMINI_MODEL or check model access.`,
      502,
      'GEMINI_MODEL_NOT_FOUND'
    );
  }
  if (message.includes('INVALID_ARGUMENT') || message.includes('400')) {
    const reason = extractUpstreamReason(message);
    if (context === 'scan') {
      throw new AppError(
        'Gemini could not read the uploaded bill image/PDF. Please try a clearer photo or smaller PDF.',
        400,
        'GEMINI_BAD_REQUEST'
      );
    }
    throw new AppError(
      reason
        ? `Gemini could not process this request (${reason}). Please try again.`
        : 'Gemini could not process this chat prompt format. Please try starting a new chat or shortening your message.',
      400,
      'GEMINI_BAD_REQUEST'
    );
  }
  if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
    throw new AppError(
      'Gemini API rate limit reached. Please wait a moment and try again.',
      429,
      'GEMINI_RATE_LIMIT'
    );
  }
  throw new AppError(
    'Unable to reach Gemini AI right now. Please try again shortly.',
    502,
    'GEMINI_UPSTREAM_ERROR'
  );
}

export interface BillScanResult {
  unitsKwh: number | null;
  billAmountInr: number | null;
  billingMonth: string | null;
  billingPeriod: string | null;
  billingDays: number | null;
  fixedChargeInr: number | null;
  dueDate: string | null;
  meterNumber: string | null;
  billNumber: string | null;
  consumerName: string | null;
  state: string | null;
  provider: string | null;
  confidenceNote: string;
}

export async function scanBillDocumentWithGemini(params: {
  base64Data: string;
  mimeType: string;
}): Promise<BillScanResult> {
  const ai = getGeminiClient();

  const filePart = {
    inlineData: {
      mimeType: params.mimeType,
      data: params.base64Data,
    },
  };

  const promptPart = {
    text: `Extract Indian household electricity bill fields from this image or PDF document.
Look carefully for common Indian DISCOM labels such as "Total Amount Payable", "Net Payable", "Bill Amount", "Units Consumed", "Total Units", "Billed Units (kWh)", "Due Date", "Last Date of Payment", "Pay By Date", "Consumer/CA/K-No/Meter No.", "Bill No./Invoice No.", "Consumer Name", and "Bill Period/Billing Cycle".
Return JSON with:
- billAmountInr: total payable bill amount in INR ₹ without commas or currency symbol (number, or null if unreadable)
- unitsKwh: total billed electricity units in kWh (number, or null if unreadable)
- dueDate: payment due date converted strictly to YYYY-MM-DD format (convert DD/MM/YYYY or DD-MMM-YYYY if shown; string, or null if unclear)
- billingMonth: billing month converted strictly to YYYY-MM format (string, or null if unclear)
- billingPeriod: exact billing period / reading date range printed on the bill (e.g. "01 Oct 2026 - 31 Oct 2026"; string, or null if unclear)
- billingDays: number of billing days in the cycle (e.g., 30, 31, 60 for bi-monthly bills; number, or null if unclear)
- fixedChargeInr: fixed/sanctioned load or meter charge in INR ₹ if itemized (number, or null if unclear)
- meterNumber: electricity consumer number, K-number, CA number, or meter number (string, or null if unclear)
- billNumber: printed bill number / invoice number (string, or null if unclear)
- consumerName: printed consumer name on the bill (string, or null if unreadable or absent)
- state: Indian state name if identifiable (e.g. "Rajasthan", "Maharashtra", "Delhi", "Karnataka", or null)
- provider: DISCOM/provider short name if identifiable (e.g. "JVVNL", "BESCOM", "MSEDCL", "BSES Rajdhani", "Tata Power", or null)
- confidenceNote: 1 short sentence stating what was extracted and if anything should be double-checked by the user.`,
  };

  try {
    const response = await ai.models.generateContent({
      model: getModelName(),
      contents: { parts: [filePart, promptPart] },
      config: {
        systemInstruction:
          'You are an accurate Indian electricity bill Vision OCR parser. Only extract values clearly visible in the document; convert Indian DD/MM/YYYY dates to YYYY-MM-DD and strip commas from rupee amounts; return null for missing or illegible fields instead of guessing.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            unitsKwh: { type: Type.NUMBER, nullable: true },
            billAmountInr: { type: Type.NUMBER, nullable: true },
            billingMonth: { type: Type.STRING, nullable: true },
            billingPeriod: { type: Type.STRING, nullable: true },
            billingDays: { type: Type.INTEGER, nullable: true },
            fixedChargeInr: { type: Type.NUMBER, nullable: true },
            dueDate: { type: Type.STRING, nullable: true },
            meterNumber: { type: Type.STRING, nullable: true },
            billNumber: { type: Type.STRING, nullable: true },
            consumerName: { type: Type.STRING, nullable: true },
            state: { type: Type.STRING, nullable: true },
            provider: { type: Type.STRING, nullable: true },
            confidenceNote: { type: Type.STRING },
          },
          required: ['confidenceNote'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim()) as BillScanResult;
    const rawDue = typeof parsed.dueDate === 'string' ? parsed.dueDate.trim() : '';
    let normalizedDueDate: string | null = /^\d{4}-\d{2}-\d{2}$/.test(rawDue) ? rawDue : null;
    if (!normalizedDueDate && rawDue) {
      const ddmmyyyy = rawDue.match(/^(\d{2})[/-](\d{2})[/-](\d{4})$/);
      if (ddmmyyyy) {
        normalizedDueDate = `${ddmmyyyy[3]}-${ddmmyyyy[2]}-${ddmmyyyy[1]}`;
      }
    }

    const rawMonth = typeof parsed.billingMonth === 'string' ? parsed.billingMonth.trim() : '';
    const normalizedMonth = /^\d{4}-\d{2}$/.test(rawMonth)
      ? rawMonth
      : normalizedDueDate
        ? normalizedDueDate.slice(0, 7)
        : null;

    return {
      unitsKwh: typeof parsed.unitsKwh === 'number' && parsed.unitsKwh > 0 ? Math.round(parsed.unitsKwh * 10) / 10 : null,
      billAmountInr: typeof parsed.billAmountInr === 'number' && parsed.billAmountInr > 0 ? Math.round(parsed.billAmountInr) : null,
      billingMonth: normalizedMonth,
      billingPeriod:
        typeof parsed.billingPeriod === 'string' && parsed.billingPeriod.trim()
          ? parsed.billingPeriod.trim()
          : null,
      billingDays:
        typeof parsed.billingDays === 'number' && parsed.billingDays >= 10 && parsed.billingDays <= 120
          ? Math.round(parsed.billingDays)
          : null,
      fixedChargeInr: typeof parsed.fixedChargeInr === 'number' && parsed.fixedChargeInr >= 0 ? Math.round(parsed.fixedChargeInr) : null,
      dueDate: normalizedDueDate,
      meterNumber: typeof parsed.meterNumber === 'string' && parsed.meterNumber.trim() ? parsed.meterNumber.trim() : null,
      billNumber: typeof parsed.billNumber === 'string' && parsed.billNumber.trim() ? parsed.billNumber.trim() : null,
      consumerName: typeof parsed.consumerName === 'string' && parsed.consumerName.trim() ? parsed.consumerName.trim() : null,
      state: typeof parsed.state === 'string' && parsed.state.trim() ? parsed.state.trim() : null,
      provider: typeof parsed.provider === 'string' && parsed.provider.trim() ? parsed.provider.trim() : null,
      confidenceNote: parsed.confidenceNote || 'Extracted visible fields from uploaded bill.',
    };
  } catch (err) {
    if (err instanceof AppError) throw err;
    handleGeminiError(err, 'scan');
  }
}

export interface DeterministicAreaShare {
  area: string;
  estimatedSharePercent: number;
  calculatedKwh: number;
}

export interface BillAnalysisAiResult {
  efficiencyLabel: string;
  plainSummary: string;
  highConsumptionAreas: Array<{
    area: string;
    estimatedSharePercent: number;
    reason: string;
  }>;
  savingSuggestions: string[];
}

export async function analyzeBillWithGemini(params: {
  billingMonth: string;
  billingDays: number;
  unitsKwh: number;
  billAmountInr: number;
  state: string;
  provider?: string | null;
  familyMembers: number;
  explanationLanguage?: 'en' | 'hi';
  appliances: Array<{ name: string; quantity: number; dailyHours: number; wattage: number; estimatedMonthlyKwh: number }>;
  deterministicAreas: DeterministicAreaShare[];
  previousBills: Array<{ billing_month: string; units_kwh: number; bill_amount_inr: number }>;
}): Promise<BillAnalysisAiResult> {
  const ai = getGeminiClient();
  const days = Math.max(1, params.billingDays || 30);
  const avgDaily = (params.unitsKwh / days).toFixed(2);
  const effectiveRate = params.unitsKwh > 0 ? (params.billAmountInr / params.unitsKwh).toFixed(2) : '0';
  const hasDeterministicAreas = params.deterministicAreas.length > 0;
  const langRule =
    params.explanationLanguage === 'hi'
      ? 'Write plainSummary, each reason in highConsumptionAreas, and savingSuggestions in clear, warm everyday Hindi (Devanagari script), keeping numbers, ₹, kWh, and AC easy to read.'
      : 'Write plainSummary in warm, simple everyday English suitable for an Indian homeowner.';

  const areaInstruction = hasDeterministicAreas
    ? `2. Explain the EXACT code-computed highConsumptionAreas listed below WITHOUT changing their area names or estimatedSharePercent values (percentages were already calculated deterministically from logged wattage & hours): ${JSON.stringify(params.deterministicAreas)}.`
    : `2. Since no appliances were entered, provide 3 cautious typical Indian household highConsumptionAreas with estimatedSharePercent summing around 75-85% and explicitly label them as typical baseline assumptions.`;

  const prompt = `Analyze this Indian household electricity bill:
- Billing Month: ${params.billingMonth} (${days}-day billing cycle)
- Units Consumed (User Fact): ${params.unitsKwh} kWh (${avgDaily} kWh/day across ${days} days)
- Total Bill Amount (User Fact): ₹${params.billAmountInr} (Effective average from user bill: ₹${effectiveRate}/kWh)
- State: ${params.state}
- Provider: ${params.provider || 'Not specified'}
- Family Members: ${params.familyMembers}
- Reported Appliances: ${params.appliances.length > 0 ? JSON.stringify(params.appliances) : 'None provided'}
- Recent Previous Bills: ${params.previousBills.length > 0 ? JSON.stringify(params.previousBills) : 'No previous bills recorded yet'}

Instructions:
1. ${langRule} Explicitly compare with previous bills if present (explain why usage/amount went up or down), separate user-entered facts from assumptions, and NEVER invent official DISCOM tariff slabs.
${areaInstruction}
3. Provide 3-4 practical, zero-jargon savingSuggestions tailored to Indian households.
4. Choose efficiencyLabel from: "Good Efficiency", "Moderate Usage", "Elevated Usage", or "High Usage Alert".`;

  try {
    const response = await ai.models.generateContent({
      model: getModelName(),
      contents: prompt,
      config: {
        systemInstruction:
          'You are BijliSense AI, an expert Indian household energy consultant. Be transparent, practical, respectful, and never invent official utility tariffs or alter deterministic percentages supplied by the system.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            efficiencyLabel: { type: Type.STRING },
            plainSummary: { type: Type.STRING },
            highConsumptionAreas: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  area: { type: Type.STRING },
                  estimatedSharePercent: { type: Type.NUMBER },
                  reason: { type: Type.STRING },
                },
                required: ['area', 'estimatedSharePercent', 'reason'],
              },
            },
            savingSuggestions: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: ['efficiencyLabel', 'plainSummary', 'highConsumptionAreas', 'savingSuggestions'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim()) as BillAnalysisAiResult;

    // Enforce deterministic code-calculated percentages whenever appliances are logged
    if (hasDeterministicAreas) {
      const merged = params.deterministicAreas.map((det) => {
        const aiMatch = parsed.highConsumptionAreas.find(
          (a) => a.area.toLowerCase() === det.area.toLowerCase()
        );
        return {
          area: det.area,
          estimatedSharePercent: det.estimatedSharePercent,
          reason:
            aiMatch?.reason ||
            `Calculated from your logged appliance settings (~${det.calculatedKwh} kWh over ${days} days).`,
        };
      });
      return {
        ...parsed,
        highConsumptionAreas: merged,
      };
    }

    return parsed;
  } catch (err) {
    if (err instanceof AppError) throw err;
    handleGeminiError(err);
  }
}

export interface GeneratedRecommendationItem {
  title: string;
  category: string;
  explanation: string;
  estimatedKwhSaving: number;
  estimatedInrSaving: number;
  implementationSteps: string[];
  assumptions: string;
}

export async function generateRecommendationsWithGemini(context: {
  state: string;
  city: string;
  familyMembers: number;
  latestBill: { units_kwh: number; bill_amount_inr: number; billing_month: string } | null;
  appliances: Array<{ name: string; quantity: number; daily_hours: number; estimated_monthly_kwh: number }>;
}): Promise<GeneratedRecommendationItem[]> {
  const ai = getGeminiClient();
  const effectiveRate =
    context.latestBill && context.latestBill.units_kwh > 0
      ? Number((context.latestBill.bill_amount_inr / context.latestBill.units_kwh).toFixed(2))
      : 7.5;

  const prompt = `Generate 5 personalized electricity-saving recommendations for this Indian household:
- Location: ${context.city}, ${context.state}
- Family Members: ${context.familyMembers}
- Latest Bill: ${context.latestBill ? `${context.latestBill.units_kwh} kWh for ₹${context.latestBill.bill_amount_inr} (${context.latestBill.billing_month}), effective user-bill rate ₹${effectiveRate}/kWh` : 'Not recorded yet (use typical 300 kWh/month baseline & clearly note assumption)'}
- Appliances: ${context.appliances.length > 0 ? JSON.stringify(context.appliances) : 'Typical Indian home appliances (AC, Fridge, Geyser, Fans, Lighting)'}

Requirements:
- Cover practical categories: Cooling, Water Heating, Lighting, Refrigeration, Standby Power, or Appliance Scheduling.
- Calculate estimatedInrSaving transparently using estimatedKwhSaving * ₹${effectiveRate}/kWh.
- Include 2-3 clear implementationSteps and an explicit assumptions string for each recommendation.`;

  try {
    const response = await ai.models.generateContent({
      model: getModelName(),
      contents: prompt,
      config: {
        systemInstruction:
          'You are BijliSense AI. Provide realistic, actionable energy-saving recommendations for Indian households. Keep savings estimates conservative and transparent.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              category: { type: Type.STRING },
              explanation: { type: Type.STRING },
              estimatedKwhSaving: { type: Type.NUMBER },
              estimatedInrSaving: { type: Type.NUMBER },
              implementationSteps: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              assumptions: { type: Type.STRING },
            },
            required: [
              'title',
              'category',
              'explanation',
              'estimatedKwhSaving',
              'estimatedInrSaving',
              'implementationSteps',
              'assumptions',
            ],
          },
        },
      },
    });

    return JSON.parse((response.text ?? '[]').trim()) as GeneratedRecommendationItem[];
  } catch (err) {
    if (err instanceof AppError) throw err;
    handleGeminiError(err);
  }
}

export async function generateSolarGuidanceWithGemini(params: {
  state: string;
  city: string;
  monthlyKwh: number;
  monthlyBillInr: number;
  rooftopAreaSqft?: number | null;
  roofType?: string | null;
  recommendedKw: number;
  monthlyGenerationKwh: number;
  paybackYearsMin: number;
  paybackYearsMax: number;
}): Promise<string> {
  const ai = getGeminiClient();

  const prompt = `Write a concise, clear 2-paragraph rooftop solar guidance note for an Indian household with:
- City/State: ${params.city}, ${params.state}
- Monthly Consumption: ${params.monthlyKwh} kWh (Bill: ₹${params.monthlyBillInr})
- Rooftop Area: ${params.rooftopAreaSqft ? `${params.rooftopAreaSqft} sq ft` : 'Not specified'}
- Roof Type: ${params.roofType || 'Not specified'}
- Indicative System Size: ${params.recommendedKw} kW
- Indicative Generation: ~${params.monthlyGenerationKwh} kWh/month
- Indicative Payback Window: ${params.paybackYearsMin}–${params.paybackYearsMax} years

Include practical advice on shading, net-metering inquiry with the local DISCOM, verifying PM Surya Ghar eligibility at pmsuryaghar.gov.in, and a clear reminder that this is an indicative estimate rather than an official quote.`;

  try {
    const response = await ai.models.generateContent({
      model: getModelName(),
      contents: prompt,
      config: {
        systemInstruction:
          'You are BijliSense AI, a helpful Indian residential solar guide. Never guarantee savings or fabricate subsidy rules. Use simple, trustworthy language.',
      },
    });

    return (response.text ?? '').trim();
  } catch (err) {
    if (err instanceof AppError) throw err;
    handleGeminiError(err);
  }
}

export type SupportedAssistantLanguage = 'en' | 'hi' | 'ta' | 'mr' | 'kn' | 'bn';
export type AssistantModelTier =
  | 'gemini-4-hydrogen'
  | 'gemini-4-carbon'
  | 'gemini-4-neon'
  | 'gemini-3.1-flash-lite';

export interface ChatCitation {
  title: string;
  uri: string;
  source?: 'web' | 'maps';
}

const LANGUAGE_INSTRUCTIONS: Record<SupportedAssistantLanguage, string> = {
  en: 'Respond in clear, friendly Indian English.',
  hi: 'Respond primarily in clear, natural, everyday Hindi (Devanagari script), keeping technical units like kWh, ₹, AC, LED easy to read.',
  mr: 'Respond primarily in clear, natural everyday Marathi (Devanagari script), keeping units like kWh, ₹, AC easy to read.',
  ta: 'Respond primarily in clear, natural everyday Tamil script, keeping units like kWh, ₹, AC easy to read.',
  kn: 'Respond primarily in clear, natural everyday Kannada script, keeping units like kWh, ₹, AC easy to read.',
  bn: 'Respond primarily in clear, natural everyday Bengali script, keeping units like kWh, ₹, AC easy to read.',
};

const ALLOWED_CHAT_MODELS = new Set<AssistantModelTier>([
  'gemini-4-hydrogen',
  'gemini-4-carbon',
  'gemini-4-neon',
  'gemini-3.1-flash-lite',
]);

export async function chatWithEnergyAssistant(params: {
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  userMessage: string;
  language: SupportedAssistantLanguage;
  modelTier?: AssistantModelTier;
  enableSearch?: boolean;
  enableMaps?: boolean;
  location?: { latitude: number; longitude: number } | null;
  userContext: {
    fullName: string;
    state: string;
    city: string;
    provider?: string | null;
    familyMembers: number;
    latestBill?: { billing_month: string; units_kwh: number; bill_amount_inr: number } | null;
    latestSolar?: { recommended_kw: number; monthly_generation_kwh: number } | null;
    appliancesSummary?: string;
  };
}): Promise<{ reply: string; citations: ChatCitation[]; modelUsed: string }> {
  const ai = getGeminiClient();

  const langInstruction = LANGUAGE_INSTRUCTIONS[params.language] || LANGUAGE_INSTRUCTIONS.en;
  const requestedModel =
    params.modelTier && ALLOWED_CHAT_MODELS.has(params.modelTier)
      ? params.modelTier
      : getModelName();

  const systemInstruction = `You are BijliSense AI, a smart, trustworthy Indian household energy consultant.
${langInstruction}

User Household Context (User-provided facts):
- Name: ${params.userContext.fullName}
- Location: ${params.userContext.city}, ${params.userContext.state}
- Electricity Provider: ${params.userContext.provider || 'Not specified'}
- Household Size: ${params.userContext.familyMembers} members
- Latest Recorded Bill: ${
    params.userContext.latestBill
      ? `${params.userContext.latestBill.billing_month}: ${params.userContext.latestBill.units_kwh} kWh for ₹${params.userContext.latestBill.bill_amount_inr} (avg ₹${(params.userContext.latestBill.bill_amount_inr / Math.max(1, params.userContext.latestBill.units_kwh)).toFixed(2)}/kWh)`
      : 'No bill recorded yet'
  }
- Saved Appliances: ${params.userContext.appliancesSummary || 'None logged yet'}
- Latest Solar Estimate: ${
    params.userContext.latestSolar
      ? `${params.userContext.latestSolar.recommended_kw} kW indicative system (~${params.userContext.latestSolar.monthly_generation_kwh} kWh/mo)`
      : 'Not run yet'
  }

Core Guidelines:
1. Reference the user's real numbers when available, and clearly separate user-provided facts from general assumptions.
2. When Google Search or Google Maps grounding is enabled, cite verified official DISCOM portals, subsidy sites, or real nearby places returned by grounding tools — never invent addresses or tariff figures.
3. Keep explanations simple, structured with short bullet points, and practical for Indian homes.
4. Ask one helpful follow-up question when additional detail (like AC hours or geyser count) would improve your advice.`;

  // Normalize conversation history so it always starts with 'user', has non-empty text, and strictly alternates roles
  const normalizedHistory: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];
  for (const item of params.history.slice(-10)) {
    const text = (item.content || '').trim();
    if (!text) continue;
    const role: 'user' | 'model' = item.role === 'assistant' ? 'model' : 'user';
    if (normalizedHistory.length === 0 && role === 'model') {
      continue;
    }
    const prev = normalizedHistory[normalizedHistory.length - 1];
    if (prev && prev.role === role) {
      prev.parts[0].text = `${prev.parts[0].text}\n\n${text}`;
    } else {
      normalizedHistory.push({ role, parts: [{ text }] });
    }
  }

  const lastHist = normalizedHistory[normalizedHistory.length - 1];
  const newText = params.userMessage.trim();
  const contents =
    lastHist && lastHist.role === 'user'
      ? [
          ...normalizedHistory.slice(0, -1),
          { role: 'user' as const, parts: [{ text: `${lastHist.parts[0].text}\n\n${newText}` }] },
        ]
      : [
          ...normalizedHistory,
          { role: 'user' as const, parts: [{ text: newText }] },
        ];

  const autoSearchQuery =
    /tariff|slab|rate|subsidy|surya ghar|discom|bescom|msedcl|uppcl|bses|pspcl|tangedco|kseb|gruha jyothi|free unit|net meter|policy|योजना|सब्सिडी|टैरिफ|रेट|दाम/i.test(
      params.userMessage
    );
  const autoMapsQuery =
    /near me|nearby|office|installer|dealer|charging station|ev charger|substation|address|direction|पास|नज़दीक|नजदीक|दफ्तर|ऑफिस|सोलर डीलर/i.test(
      params.userMessage
    );

  const useSearch = params.enableSearch === true || (params.enableSearch !== false && autoSearchQuery);
  const useMaps = params.enableMaps === true || (params.enableMaps !== false && autoMapsQuery);

  // Maps & Search grounding work best on gemini-4-hydrogen
  const effectiveModel = useMaps || useSearch ? (requestedModel === 'gemini-3.1-flash-lite' ? 'gemini-4-hydrogen' : requestedModel) : requestedModel;

  const tools: Array<Record<string, unknown>> = [];
  if (useSearch) tools.push({ googleSearch: {} });
  if (useMaps) tools.push({ googleMaps: {} });

  const toolConfig =
    useMaps && params.location
      ? {
          retrievalConfig: {
            latLng: {
              latitude: params.location.latitude,
              longitude: params.location.longitude,
            },
          },
        }
      : undefined;

  try {
    let response;
    if (tools.length > 0) {
      try {
        response = await ai.models.generateContent({
          model: effectiveModel,
          contents,
          config: {
            systemInstruction,
            tools,
            ...(toolConfig ? { toolConfig } : {}),
          },
        });
      } catch (groundingErr) {
        const gMsg = groundingErr instanceof Error ? groundingErr.message : String(groundingErr);
        if (
          gMsg.includes('API_KEY_INVALID') ||
          gMsg.includes('API key not valid') ||
          gMsg.includes('PERMISSION_DENIED') ||
          gMsg.includes('RESOURCE_EXHAUSTED')
        ) {
          throw groundingErr;
        }
        console.warn('Grounding tool fallback:', gMsg);
        response = await ai.models.generateContent({
          model: requestedModel,
          contents,
          config: {
            systemInstruction,
          },
        });
      }
    } else {
      response = await ai.models.generateContent({
        model: requestedModel,
        contents,
        config: {
          systemInstruction,
        },
      });
    }

    const reply = (response.text ?? '').trim();
    if (!reply) {
      throw new AppError('Gemini returned an empty response. Please try again.', 502, 'EMPTY_AI_RESPONSE');
    }

    const rawChunks = (response.candidates?.[0]?.groundingMetadata?.groundingChunks || []) as Array<{
      web?: { uri?: string; title?: string };
      maps?: { uri?: string; title?: string; placeAnswerSources?: { reviewSnippets?: Array<{ uri?: string; title?: string }> } };
    }>;
    const seen = new Set<string>();
    const citations: ChatCitation[] = [];
    for (const chunk of rawChunks) {
      if (chunk?.maps?.uri && !seen.has(chunk.maps.uri) && /^https?:\/\//i.test(chunk.maps.uri)) {
        seen.add(chunk.maps.uri);
        citations.push({
          title: chunk.maps.title || 'Google Maps Place',
          uri: chunk.maps.uri,
          source: 'maps',
        });
      } else if (chunk?.web?.uri && !seen.has(chunk.web.uri) && /^https?:\/\//i.test(chunk.web.uri)) {
        seen.add(chunk.web.uri);
        citations.push({
          title: chunk.web.title || new URL(chunk.web.uri).hostname,
          uri: chunk.web.uri,
          source: 'web',
        });
      }
      if (citations.length >= 6) break;
    }

    return { reply, citations, modelUsed: effectiveModel };
  } catch (err) {
    if (err instanceof AppError) throw err;
    handleGeminiError(err, 'chat');
  }
}

export interface FetchedBillAnalysisAiResult {
  efficiencyLabel: string;
  consumptionSummary: string;
  previousBillComparison: string | null;
  possibleIncreaseReasons: Array<{
    factor: string;
    explanation: string;
  }>;
  savingSuggestions: string[];
  indicativeSolarGuidance: string;
}

export async function analyzeFetchedBillWithGemini(params: {
  state: string;
  providerName: string;
  billingPeriod: string | null;
  billingMonth: string;
  unitsKwh: number;
  billAmountInr: number;
  dueDate: string | null;
  billStatus: string | null;
  familyMembers: number;
  language: 'en' | 'hi';
  previousBill: {
    billingMonth: string;
    unitsKwh: number;
    billAmountInr: number;
  } | null;
  indicativeSolar: {
    recommendedKw: number;
    monthlyGenerationKwh: number;
    monthlySavingMinInr: number;
    monthlySavingMaxInr: number;
    centralSubsidyInr: number;
  };
}): Promise<FetchedBillAnalysisAiResult> {
  const ai = getGeminiClient();
  const effectiveRate = params.unitsKwh > 0 ? (params.billAmountInr / params.unitsKwh).toFixed(2) : '0';
  const avgDailyKwh = (params.unitsKwh / 30).toFixed(2);
  const langRule =
    params.language === 'hi'
      ? 'Write ALL text fields in clear, natural everyday Hindi (Devanagari script) suited for Indian households. Keep ₹, kWh, and kW symbols standard.'
      : 'Write ALL text fields in clear, simple English suited for Indian households. Use ₹, kWh, and kW.';

  const previousBillSection = params.previousBill
    ? `Previous recorded bill available: Month ${params.previousBill.billingMonth}, ${params.previousBill.unitsKwh} kWh, ₹${params.previousBill.billAmountInr}. Compare current vs previous factually (units delta: ${(params.unitsKwh - params.previousBill.unitsKwh).toFixed(1)} kWh, amount delta: ₹${Math.round(params.billAmountInr - params.previousBill.billAmountInr)}).`
    : 'NO previous bill data is available. You MUST return null for previousBillComparison — do NOT invent or assume any previous bill figures.';

  // Notice: Only minimal non-PII consumption metrics are sent to Gemini (no mobile number, consumer name, or account number).
  const prompt = `Analyze this Indian household electricity bill:
- State: ${params.state}
- Electricity Provider: ${params.providerName}
- Billing Period: ${params.billingPeriod || params.billingMonth}
- Units Consumed: ${params.unitsKwh} kWh (~${avgDailyKwh} kWh/day)
- Total Bill Amount: ₹${params.billAmountInr} (Effective average rate: ₹${effectiveRate}/kWh)
- Due Date: ${params.dueDate || 'Not provided'}
- Bill Status: ${params.billStatus || 'Not provided'}
- Household Size: ${params.familyMembers} members
- ${previousBillSection}
- Indicative Solar Sizing Benchmark (for reference only, NOT guaranteed): ~${params.indicativeSolar.recommendedKw} kW system, indicative ~${params.indicativeSolar.monthlyGenerationKwh} kWh/month generation, rough indicative saving range ₹${params.indicativeSolar.monthlySavingMinInr}–₹${params.indicativeSolar.monthlySavingMaxInr}/month, indicative PM Surya Ghar subsidy benchmark ₹${params.indicativeSolar.centralSubsidyInr.toLocaleString('en-IN')}.

${langRule}

Strict accuracy rules:
1. consumptionSummary: 2–3 clear sentences summarizing current consumption, daily average, and effective ₹/unit rate.
2. previousBillComparison: Only populate if previous bill data was explicitly provided above; otherwise strictly return null.
3. possibleIncreaseReasons: Provide 3 plausible household consumption factors (e.g., AC thermostat/runtime, geyser heating cycles, slab jump, refrigerator/standby loads) and clearly phrase each as an estimate/possibility rather than a measured fact.
4. savingSuggestions: Provide 4 practical, actionable energy-saving steps suited for Indian homes.
5. indicativeSolarGuidance: 2–3 sentences giving indicative rooftop solar guidance based on the benchmark above, explicitly stating that actual generation, savings, subsidy, and net-metering depend on roof shading, site inspection, and DISCOM rules (never promise guaranteed savings).
6. efficiencyLabel: A concise 2–4 word label (e.g., "Moderate Usage" / "Elevated Usage" or Hindi equivalent).`;

  try {
    const response = await ai.models.generateContent({
      model: getModelName(),
      contents: prompt,
      config: {
        systemInstruction:
          'You are BijliSense AI, a factual, honest Indian household energy advisor. Never invent missing bill fields, never invent previous bill history when none is provided, clearly label usage reasons as estimates, and never claim guaranteed solar savings.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            efficiencyLabel: { type: Type.STRING },
            consumptionSummary: { type: Type.STRING },
            previousBillComparison: { type: Type.STRING, nullable: true },
            possibleIncreaseReasons: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  factor: { type: Type.STRING },
                  explanation: { type: Type.STRING },
                },
                required: ['factor', 'explanation'],
              },
            },
            savingSuggestions: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            indicativeSolarGuidance: { type: Type.STRING },
          },
          required: [
            'efficiencyLabel',
            'consumptionSummary',
            'possibleIncreaseReasons',
            'savingSuggestions',
            'indicativeSolarGuidance',
          ],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim()) as FetchedBillAnalysisAiResult;
    return {
      efficiencyLabel: parsed.efficiencyLabel || (params.language === 'hi' ? 'सामान्य खपत' : 'Moderate Usage'),
      consumptionSummary: parsed.consumptionSummary || '',
      previousBillComparison: params.previousBill ? (parsed.previousBillComparison || null) : null,
      possibleIncreaseReasons: Array.isArray(parsed.possibleIncreaseReasons)
        ? parsed.possibleIncreaseReasons.slice(0, 4)
        : [],
      savingSuggestions: Array.isArray(parsed.savingSuggestions) ? parsed.savingSuggestions.slice(0, 5) : [],
      indicativeSolarGuidance: parsed.indicativeSolarGuidance || '',
    };
  } catch (err) {
    if (err instanceof AppError) throw err;
    handleGeminiError(err, 'general');
  }
}

export interface ElectricityComplaintAiResult {
  problemExplanation: string;
  checksBeforeFiling: string[];
  formalComplaintSubject: string;
  formalComplaintDraft: string;
  escalationSteps: Array<{
    stage: string;
    authority: string;
    whenToEscalate: string;
    action: string;
  }>;
}

export async function assistElectricityComplaintWithGemini(params: {
  state: string;
  discom: string;
  consumerNumber: string;
  category: string;
  description: string;
  language: 'en' | 'hi';
  attachmentSummary?: string | null;
  officialPortalUrl: string;
}): Promise<ElectricityComplaintAiResult> {
  const ai = getGeminiClient();

  const langRule =
    params.language === 'hi'
      ? 'Write ALL output fields — problemExplanation, checksBeforeFiling, formalComplaintSubject, formalComplaintDraft, and escalationSteps — in clear, respectful, formal Hindi (Devanagari script) suitable for an Indian electricity DISCOM grievance letter.'
      : 'Write ALL output fields in clear, polite, formal Indian English suitable for an official DISCOM consumer grievance letter.';

  const prompt = `Help an Indian electricity consumer understand and draft a formal complaint for their DISCOM:
- State: ${params.state}
- DISCOM / Provider: ${params.discom}
- Consumer / CA / K-Number: ${params.consumerNumber}
- Problem Category: ${params.category}
- User Description: ${params.description}
- Optional Bill / Attachment Details: ${params.attachmentSummary || 'None attached'}
- Official DISCOM Portal Reference: ${params.officialPortalUrl}

${langRule}

CRITICAL HONESTY & ACCURACY RULES:
1. NEVER invent a complaint docket number, ticket number, fake helpline number, or claim the complaint has already been submitted to the DISCOM.
2. In formalComplaintDraft, write a complete, ready-to-submit formal complaint letter/email addressed to the Assistant Engineer / Customer Care Officer of ${params.discom} (${params.state}), referencing Consumer Number ${params.consumerNumber}, summarizing the reported facts, and requesting specific inspection/rectification/acknowledgement. Use clear placeholders like [Your Name], [Your Mobile Number], [Your Address], and [Date] for personal details not provided.
3. In problemExplanation, clearly explain in 2-3 sentences why this electricity issue typically occurs in Indian DISCOMs and what rights the consumer has.
4. In checksBeforeFiling, list 3-4 practical checks or documents to keep ready before submitting (e.g., meter photo with reading, last 2 bills, previous docket number if pending).
5. In escalationSteps, provide 3 accurate legal escalation stages under the Indian Electricity Act, 2003:
   - Stage 1: Local DISCOM Customer Care / Official Portal / Unified Helpline 1912
   - Stage 2: Consumer Grievance Redressal Forum (CGRF) under Section 42(5)
   - Stage 3: State Electricity Ombudsman under Section 42(6)`;

  try {
    const response = await ai.models.generateContent({
      model: getModelName(),
      contents: prompt,
      config: {
        systemInstruction:
          'You are BijliSense AI, an Indian electricity consumer rights and grievance assistant. Draft accurate, formal, respectful DISCOM complaints. Never invent ticket numbers, fake helpline numbers, or claim that a complaint has been officially filed.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            problemExplanation: { type: Type.STRING },
            checksBeforeFiling: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            formalComplaintSubject: { type: Type.STRING },
            formalComplaintDraft: { type: Type.STRING },
            escalationSteps: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  stage: { type: Type.STRING },
                  authority: { type: Type.STRING },
                  whenToEscalate: { type: Type.STRING },
                  action: { type: Type.STRING },
                },
                required: ['stage', 'authority', 'whenToEscalate', 'action'],
              },
            },
          },
          required: [
            'problemExplanation',
            'checksBeforeFiling',
            'formalComplaintSubject',
            'formalComplaintDraft',
            'escalationSteps',
          ],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim()) as ElectricityComplaintAiResult;
    return {
      problemExplanation: parsed.problemExplanation || '',
      checksBeforeFiling: Array.isArray(parsed.checksBeforeFiling)
        ? parsed.checksBeforeFiling.slice(0, 5)
        : [],
      formalComplaintSubject: parsed.formalComplaintSubject || `Electricity Complaint - ${params.category}`,
      formalComplaintDraft: parsed.formalComplaintDraft || '',
      escalationSteps: Array.isArray(parsed.escalationSteps) ? parsed.escalationSteps.slice(0, 4) : [],
    };
  } catch (err) {
    if (err instanceof AppError) throw err;
    handleGeminiError(err, 'general');
  }
}


