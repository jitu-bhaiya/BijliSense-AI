import type { AppLanguage } from '../contexts/LanguageContext.tsx';
import type { ComplaintStatus } from '../types/index.ts';

export const INDIAN_STATES_HI: Record<string, string> = {
  'Andhra Pradesh': 'आंध्र प्रदेश',
  Assam: 'असम',
  Bihar: 'बिहार',
  Chandigarh: 'चंडीगढ़',
  Chhattisgarh: 'छत्तीसगढ़',
  Delhi: 'दिल्ली',
  Goa: 'गोवा',
  Gujarat: 'गुजरात',
  Haryana: 'हरियाणा',
  'Himachal Pradesh': 'हिमाचल प्रदेश',
  'Jammu & Kashmir': 'जम्मू और कश्मीर',
  Jharkhand: 'झारखंड',
  Karnataka: 'कर्नाटक',
  Kerala: 'केरल',
  'Madhya Pradesh': 'मध्य प्रदेश',
  Maharashtra: 'महाराष्ट्र',
  Odisha: 'ओडिशा',
  Punjab: 'पंजाब',
  Rajasthan: 'राजस्थान',
  'Tamil Nadu': 'तमिलनाडु',
  Telangana: 'तेलंगाना',
  'Uttar Pradesh': 'उत्तर प्रदेश',
  Uttarakhand: 'उत्तराखंड',
  'West Bengal': 'पश्चिम बंगाल',
  ALL: 'सभी भारतीय राज्य',
  India: 'भारत',
};

export const INDIAN_CITIES_HI: Record<string, string> = {
  Bengaluru: 'बेंगलुरु',
  Bangalore: 'बेंगलुरु',
  Mumbai: 'मुंबई',
  Delhi: 'दिल्ली',
  'New Delhi': 'नई दिल्ली',
  Pune: 'पुणे',
  Jaipur: 'जयपुर',
  Kota: 'कोटा',
  Hyderabad: 'हैदराबाद',
  Chennai: 'चेन्नई',
  Ahmedabad: 'अहमदाबाद',
  Kolkata: 'कोलकाता',
  Lucknow: 'लखनऊ',
  Indore: 'इंदौर',
  Surat: 'सूरत',
  Nagpur: 'नागपुर',
  Patna: 'पटना',
  Bhopal: 'भोपाल',
  Chandigarh: 'चंडीगढ़',
  Kochi: 'कोच्चि',
  Noida: 'नोएडा',
  Gurugram: 'गुरुग्राम',
  Gurgaon: 'गुरुग्राम',
  Ghaziabad: 'गाज़ियाबाद',
  Kanpur: 'कानपुर',
  Varanasi: 'वाराणसी',
  Agra: 'आगरा',
  Jodhpur: 'जोधपुर',
  Udaipur: 'उदयपुर',
  Ajmer: 'अजमेर',
  Vadodara: 'वडोदरा',
  Rajkot: 'राजकोट',
  Nashik: 'नासिक',
  Thane: 'ठाणे',
  Mysuru: 'मैसूरु',
  Coimbatore: 'कोयंबटूर',
  Madurai: 'मदुरै',
  Visakhapatnam: 'विशाखापत्तनम',
  Vijayawada: 'विजयवाड़ा',
  Bhubaneswar: 'भुवनेश्वर',
  Ranchi: 'रांची',
  Raipur: 'रायपुर',
  Guwahati: 'गुवाहाटी',
  Dehradun: 'देहरादून',
  Amritsar: 'अमृतसर',
  Ludhiana: 'लुधियाना',
  Faridabad: 'फरीदाबाद',
  Thiruvananthapuram: 'तिरुवनंतपुरम',
};

export const CONNECTION_TYPES_HI: Record<string, string> = {
  all: 'सभी कनेक्शन',
  residential: 'घरेलू (आवासीय)',
  commercial: 'व्यावसायिक (कमर्शियल)',
  agricultural: 'कृषि / किसान',
  rwa_group_housing: 'आरडब्ल्यूए / ग्रुप हाउसिंग',
  'rwa group housing': 'आरडब्ल्यूए / ग्रुप हाउसिंग',
};

export const COMPLAINT_STATUS_HI: Record<ComplaintStatus, string> = {
  Draft: 'ड्राफ्ट',
  'Submitted by User': 'यूज़र द्वारा दर्ज',
  'In Progress': 'प्रक्रिया में',
  'Escalated to CGRF': 'सीजीआरएफ को भेजा गया',
  Resolved: 'समाधान हो गया',
};

export const ROOF_TYPES_HI: Record<string, string> = {
  'Flat RCC Concrete': 'सपाट आरसीसी कंक्रीट छत',
  'Sloped Metal / Tile Roof': 'ढलान वाली धातु / टाइल छत',
  'Terrace with Partial Shade': 'आंशिक छाया वाली छत',
};

export const APPLIANCE_NAMES_HI: Record<string, string> = {
  '1.5 Ton Split AC': '1.5 टन स्प्लिट एसी',
  'Double-Door Refrigerator': 'डबल-डोर फ्रिज',
  '25L Storage Geyser': '25 लीटर स्टोरेज गीज़र',
  'Ceiling Fan': 'छत का पंखा',
  'BLDC Ceiling Fan': 'बीएलडीसी छत का पंखा',
  'Washing Machine': 'वॉशिंग मशीन',
  'LED Lights & Wi-Fi/TV': 'एलईडी लाइट और वाई-फाई/टीवी',
  'Submersible Water Pump': 'सबमर्सिबल पानी पंप',
};

export const PAYMENT_STATUS_HI: Record<string, string> = {
  Pending: 'लंबित',
  Processing: 'प्रक्रिया में',
  Paid: 'भुगतान पूर्ण',
  Failed: 'विफल',
  Expired: 'अवधि समाप्त',
};

export function translateState(state: string | null | undefined, language: AppLanguage): string {
  if (!state) return '';
  if (language !== 'hi') return state;
  return INDIAN_STATES_HI[state.trim()] || state;
}

export function translateCity(city: string | null | undefined, language: AppLanguage): string {
  if (!city) return '';
  if (language !== 'hi') return city;
  const trimmed = city.trim();
  if (INDIAN_CITIES_HI[trimmed]) return INDIAN_CITIES_HI[trimmed];
  const lower = trimmed.toLowerCase();
  const matched = Object.keys(INDIAN_CITIES_HI).find((k) => k.toLowerCase() === lower);
  return matched ? INDIAN_CITIES_HI[matched] : trimmed;
}

export function translateConnectionType(conn: string, language: AppLanguage): string {
  if (language !== 'hi') {
    if (conn === 'rwa_group_housing') return 'RWA / Group Housing';
    return conn.replace(/_/g, ' ');
  }
  return CONNECTION_TYPES_HI[conn.toLowerCase()] || conn.replace(/_/g, ' ');
}

export function translateComplaintStatus(status: ComplaintStatus, language: AppLanguage): string {
  if (language !== 'hi') return status;
  return COMPLAINT_STATUS_HI[status] || status;
}

export function translateRoofType(roof: string, language: AppLanguage): string {
  if (language !== 'hi') return roof;
  return ROOF_TYPES_HI[roof] || roof;
}

export function translateApplianceName(name: string, language: AppLanguage): string {
  if (language !== 'hi') return name;
  return APPLIANCE_NAMES_HI[name] || name;
}

export function translatePaymentStatus(status: string, language: AppLanguage): string {
  if (language !== 'hi') return status;
  return PAYMENT_STATUS_HI[status] || status;
}
