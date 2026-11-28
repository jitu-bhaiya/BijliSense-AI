import net from 'node:net';
import { env } from '../config/env.ts';

export interface OfficialBillerInfo {
  code: string;
  name: string;
  state: string;
  bbpsBillerId: string;
  officialPortalUrl: string;
}

const OFFICIAL_BILLERS: OfficialBillerInfo[] = [
  {
    code: 'BESCOM',
    name: 'Bangalore Electricity Supply Co. (BESCOM)',
    state: 'Karnataka',
    bbpsBillerId: 'BESCOM000KAR01',
    officialPortalUrl: 'https://bescom.karnataka.gov.in/english',
  },
  {
    code: 'MSEDCL',
    name: 'Maharashtra State Electricity Distribution (MSEDCL / Mahavitaran)',
    state: 'Maharashtra',
    bbpsBillerId: 'MSEDCL000MAH01',
    officialPortalUrl: 'https://wss.mahadiscom.in/wss/wss?uiActionName=getViewPayBill',
  },
  {
    code: 'TATA_POWER_MUM',
    name: 'Tata Power (Mumbai)',
    state: 'Maharashtra',
    bbpsBillerId: 'TATAPOWER00MUM',
    officialPortalUrl: 'https://cp.tatapower.com/',
  },
  {
    code: 'ADANI_MUM',
    name: 'Adani Electricity Mumbai',
    state: 'Maharashtra',
    bbpsBillerId: 'ADANIELEC00MUM',
    officialPortalUrl: 'https://www.adanielectricity.com/payment',
  },
  {
    code: 'BSES_RAJDHANI',
    name: 'BSES Rajdhani Power Ltd',
    state: 'Delhi',
    bbpsBillerId: 'BSESRAJ00DEL01',
    officialPortalUrl: 'https://www.bsesdelhi.com/web/brpl/quick-pay',
  },
  {
    code: 'BSES_YAMUNA',
    name: 'BSES Yamuna Power Ltd',
    state: 'Delhi',
    bbpsBillerId: 'BSESYAM00DEL01',
    officialPortalUrl: 'https://www.bsesdelhi.com/web/bypl/quick-pay',
  },
  {
    code: 'TPDDL',
    name: 'Tata Power Delhi Distribution (TPDDL)',
    state: 'Delhi',
    bbpsBillerId: 'TPDDL000DEL01',
    officialPortalUrl: 'https://www.tatapower-ddl.com/',
  },
  {
    code: 'UPPCL',
    name: 'Uttar Pradesh Power Corporation (UPPCL)',
    state: 'Uttar Pradesh',
    bbpsBillerId: 'UPPCL000UPP01',
    officialPortalUrl: 'https://uppcl.org/',
  },
  {
    code: 'PSPCL',
    name: 'Punjab State Power Corporation (PSPCL)',
    state: 'Punjab',
    bbpsBillerId: 'PSPCL000PUN01',
    officialPortalUrl: 'https://billpayment.pspcl.in/',
  },
  {
    code: 'TANGEDCO',
    name: 'Tamil Nadu Generation and Distribution (TANGEDCO)',
    state: 'Tamil Nadu',
    bbpsBillerId: 'TANGEDCO00TN01',
    officialPortalUrl: 'https://www.tangedco.org/en/tangedco/',
  },
  {
    code: 'KSEB',
    name: 'Kerala State Electricity Board (KSEB)',
    state: 'Kerala',
    bbpsBillerId: 'KSEB00000KER01',
    officialPortalUrl: 'https://wss.kseb.in/selfservices/quickpay',
  },
  {
    code: 'WBSEDCL',
    name: 'West Bengal State Electricity Distribution (WBSEDCL)',
    state: 'West Bengal',
    bbpsBillerId: 'WBSEDCL00WB01',
    officialPortalUrl: 'https://www.wbsedcl.in/irj/go/km/docs/internet/new_website/Home.html',
  },
];

export function resolveOfficialBiller(providerName: string, state?: string): OfficialBillerInfo {
  const normProvider = providerName.trim().toLowerCase();
  const normState = (state || '').trim().toLowerCase();

  const exact = OFFICIAL_BILLERS.find(
    (b) =>
      normProvider &&
      (b.code.toLowerCase() === normProvider ||
        b.name.toLowerCase().includes(normProvider) ||
        normProvider.includes(b.code.toLowerCase().replace(/_/g, ' ')))
  );
  if (exact) return exact;

  const byState = OFFICIAL_BILLERS.find((b) => normState && b.state.toLowerCase() === normState);
  if (byState) return byState;

  return {
    code: providerName.trim() || 'DISCOM',
    name: providerName.trim() || 'State Electricity Board / DISCOM',
    state: state || 'India',
    bbpsBillerId: 'BBPS_ELECTRICITY_UNMAPPED',
    officialPortalUrl: 'https://www.bharatbillpay.com/',
  };
}

function isSafeExternalHttpsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (host === 'localhost' || host.endsWith('.local') || host === '169.254.169.254') {
      return false;
    }
    if (net.isIP(host)) {
      if (
        host.startsWith('10.') ||
        host.startsWith('127.') ||
        host.startsWith('169.254.') ||
        host.startsWith('192.168.') ||
        /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
        host === '::1'
      ) {
        return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}

export interface BillerVerificationOutcome {
  officialVerificationAvailable: boolean;
  verified: boolean;
  verificationSource: 'biller_api' | 'unverified_manual';
  verifiedPayableInr: number | null;
  verifiedDueDate: string | null;
  billerRefId: string | null;
  billerInfo: OfficialBillerInfo;
  message: string;
}

export async function verifyElectricityBillWithBiller(params: {
  providerName: string;
  consumerNumber: string;
  billingMonth: string;
  enteredAmountInr: number;
  state?: string;
}): Promise<BillerVerificationOutcome> {
  const billerInfo = resolveOfficialBiller(params.providerName, params.state);

  const apiUrl = env.bbpsBillerApiUrl;
  const apiKey = env.bbpsBillerApiKey;

  if (!apiUrl || !apiKey || !isSafeExternalHttpsUrl(apiUrl)) {
    return {
      officialVerificationAvailable: false,
      verified: false,
      verificationSource: 'unverified_manual',
      verifiedPayableInr: null,
      verifiedDueDate: null,
      billerRefId: null,
      billerInfo,
      message:
        'Official BBPS/DISCOM bill-fetch integration is not configured on this server. The AI-extracted or manually entered amount has not been independently verified against the utility biller.',
    };
  }

  try {
    const resp = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        billerId: billerInfo.bbpsBillerId,
        providerName: params.providerName,
        consumerNumber: params.consumerNumber,
        billingMonth: params.billingMonth,
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (!resp.ok) {
      return {
        officialVerificationAvailable: true,
        verified: false,
        verificationSource: 'unverified_manual',
        verifiedPayableInr: null,
        verifiedDueDate: null,
        billerRefId: null,
        billerInfo,
        message: `Authorized biller fetch returned HTTP ${resp.status}. Please double-check your consumer number or verify directly on ${billerInfo.name}'s official portal.`,
      };
    }

    const payload = (await resp.json()) as {
      payableAmountInr?: number;
      dueDate?: string;
      billerRefId?: string;
    };

    if (typeof payload.payableAmountInr === 'number' && payload.payableAmountInr > 0) {
      return {
        officialVerificationAvailable: true,
        verified: true,
        verificationSource: 'biller_api',
        verifiedPayableInr: Math.round(payload.payableAmountInr),
        verifiedDueDate: payload.dueDate || null,
        billerRefId: payload.billerRefId || null,
        billerInfo,
        message: `Verified live payable amount ₹${Math.round(payload.payableAmountInr)} from authorized BBPS biller feed.`,
      };
    }

    return {
      officialVerificationAvailable: true,
      verified: false,
      verificationSource: 'unverified_manual',
      verifiedPayableInr: null,
      verifiedDueDate: null,
      billerRefId: null,
      billerInfo,
      message: 'Biller response did not include a payable amount. Please verify directly on your official DISCOM portal.',
    };
  } catch {
    return {
      officialVerificationAvailable: true,
      verified: false,
      verificationSource: 'unverified_manual',
      verifiedPayableInr: null,
      verifiedDueDate: null,
      billerRefId: null,
      billerInfo,
      message: 'Could not reach the authorized BBPS bill-fetch service. You may review your details or pay via the official DISCOM portal.',
    };
  }
}
