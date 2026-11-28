import { resolveOfficialBiller } from './billerDirectory.ts';
import { calculatePmSuryaGharSubsidyInr, calculateSlabBreakdown } from './tariffSlabs.ts';

export type ConsumerCategory = 'domestic' | 'agricultural' | 'commercial' | 'rural_bpl';
export type ConnectionType = 'residential' | 'commercial' | 'agricultural' | 'rwa_group_housing';
export type EligibilityStatus = 'confirmed' | 'potential' | 'ineligible';

export interface GovSchemeDefinition {
  id: string;
  name: string;
  nameHi: string;
  level: 'central' | 'state';
  states: string[]; // ['ALL'] or exact state names from INDIAN_STATES
  applicableCategories: ConsumerCategory[];
  applicableConnections: ConnectionType[];
  summary: string;
  summaryHi: string;
  benefits: string[];
  benefitsHi: string[];
  eligibilityCriteria: string[];
  requiredDocuments: string[];
  requiredDocumentsHi: string[];
  applicationSteps: string[];
  applicationStepsHi: string[];
  officialPortalUrl: string;
  officialSourceName: string;
  officialSourceNameHi: string;
  lastVerifiedDate: string;
  maxFreeUnitsMonthly?: number | null;
  tags: string[];
}

export interface EvaluatedGovScheme extends GovSchemeDefinition {
  eligibilityStatus: EligibilityStatus;
  eligibilityReason: string;
  eligibilityReasonHi: string;
  estimatedBenefitText: string | null;
  estimatedBenefitTextHi: string | null;
  estimatedAnnualBenefitInr: number | null;
}

export interface OfficialGrievanceChannel {
  discomName: string;
  state: string;
  nationalHelpline: string;
  discomHelpline?: string | null;
  consumerHelpline?: string;
  nationalHelplineNote: string;
  nationalHelplineNoteHi: string;
  officialPortalUrl: string;
  nationalGrievancePortalUrl: string;
  cgrfNote: string;
  cgrfNoteHi: string;
  ombudsmanNote: string;
  ombudsmanNoteHi: string;
  isLiveApiIntegrated: false;
  lastVerifiedDate: string;
}

const LAST_VERIFIED = '2026-03-01';

export const VERIFIED_GOV_SCHEMES: GovSchemeDefinition[] = [
  {
    id: 'pm-surya-ghar',
    name: 'PM Surya Ghar: Muft Bijli Yojana',
    nameHi: 'पीएम सूर्य घर: मुफ्त बिजली योजना',
    level: 'central',
    states: ['ALL'],
    applicableCategories: ['domestic', 'rural_bpl'],
    applicableConnections: ['residential', 'rwa_group_housing'],
    summary:
      'Central Government rooftop solar scheme providing direct bank transfer (DBT) subsidy for residential households and Group Housing Societies (RWAs) to install grid-connected rooftop solar plants.',
    summaryHi:
      'केंद्र सरकार की रूफटॉप सोलर योजना, जो आवासीय घरों और आरडब्ल्यूए (RWA) को ग्रिड-कनेक्टेड सोलर प्लांट लगाने पर सीधे बैंक खाते (DBT) में सब्सिडी देती है।',
    benefits: [
      '₹30,000 subsidy for 1 kW, ₹60,000 for 2 kW, and ₹78,000 maximum subsidy for 3 kW or larger residential rooftop solar systems.',
      '₹18,000 per kW subsidy for Resident Welfare Associations (RWAs) / Group Housing Societies for common facilities (subject to portal caps).',
      'Access to collateral-free low-interest loans via participating banks through the JanSamarth / National Portal.',
      'Up to 300 units/month indicative solar generation potential for a typical 3 kW household plant.',
    ],
    benefitsHi: [
      '1 kW पर ₹30,000, 2 kW पर ₹60,000 और 3 kW या उससे अधिक पर अधिकतम ₹78,000 की केंद्रीय सब्सिडी।',
      'आरडब्ल्यूए / ग्रुप हाउसिंग सोसाइटी के कॉमन एरिया के लिए ₹18,000 प्रति kW तक सब्सिडी।',
      'राष्ट्रीय पोर्टल के माध्यम से बैंकों से कम ब्याज पर कोलेटरल-फ्री लोन की सुविधा।',
      'सामान्य 3 kW सिस्टम से लगभग 300 यूनिट प्रति माह तक बिजली उत्पादन की संभावना।',
    ],
    eligibilityCriteria: [
      'Applicant must be an Indian citizen owning a house with a suitable roof for solar panels.',
      'Household must have a valid residential electricity connection from a local DISCOM.',
      'Household must not have previously availed any central subsidy for rooftop solar installation.',
      'Commercial and industrial electricity connections are NOT eligible for residential PM Surya Ghar subsidy.',
    ],
    requiredDocuments: [
      'Latest Electricity Bill (with Consumer / CA / K-Number)',
      'Proof of Identity (Aadhaar Card)',
      'Proof of Residence / Roof Ownership',
      'Bank Account Details (Cancelled Cheque / Passbook for DBT subsidy)',
    ],
    requiredDocumentsHi: [
      'नवीनतम बिजली बिल (उपभोक्ता / खाता संख्या सहित)',
      'पहचान पत्र (आधार कार्ड)',
      'निवास व छत के स्वामित्व का प्रमाणपत्र',
      'बैंक खाता विवरण (सीधी सब्सिडी के लिए कैंसिल चेक / पासबुक)',
    ],
    applicationSteps: [
      'Register on the official National Portal (pmsuryaghar.gov.in) using your State, DISCOM, Consumer Number, and mobile number.',
      'Submit the Rooftop Solar application and wait for Technical Feasibility Approval from your local DISCOM.',
      'Choose an empanelled vendor listed on the portal and complete installation using DCR (Domestic Content Requirement) compliant panels.',
      'Submit plant details and apply for net-metering on the portal; DISCOM installs the net meter and issues a commissioning certificate.',
      'Upload bank details / cancelled cheque on the portal to receive the DBT subsidy directly in your bank account.',
    ],
    applicationStepsHi: [
      'आधिकारिक राष्ट्रीय पोर्टल (pmsuryaghar.gov.in) पर अपना राज्य, बिजली कंपनी, उपभोक्ता संख्या और मोबाइल नंबर दर्ज कर पंजीकरण करें।',
      'रूफटॉप सोलर आवेदन जमा करें और स्थानीय बिजली विभाग से तकनीकी स्वीकृति की प्रतीक्षा करें।',
      'पोर्टल पर सूचीबद्ध अधिकृत वेंडर चुनें और स्वदेशी मानक पैनलों से सोलर प्लांट लगवाएं।',
      'प्लांट विवरण जमा कर नेट-मीटर के लिए आवेदन करें; बिजली विभाग नेट-मीटर लगाकर कमीशनिंग प्रमाणपत्र जारी करेगा।',
      'सीधे बैंक खाते में सब्सिडी पाने के लिए पोर्टल पर बैंक विवरण व कैंसिल चेक अपलोड करें।',
    ],
    officialPortalUrl: 'https://pmsuryaghar.gov.in/',
    officialSourceName: 'Ministry of New and Renewable Energy (MNRE) — National Portal',
    officialSourceNameHi: 'नवीन और नवीकरणीय ऊर्जा मंत्रालय — राष्ट्रीय पोर्टल',
    lastVerifiedDate: LAST_VERIFIED,
    tags: ['solar', 'rooftop', 'subsidy', 'central', 'dbt', 'net-metering'],
  },
  {
    id: 'pm-kusum',
    name: 'PM-KUSUM (Pradhan Mantri Kisan Urja Suraksha evam Utthaan Mahabhiyan)',
    nameHi: 'पीएम-कुसुम (प्रधानमंत्री किसान ऊर्जा सुरक्षा एवं उत्थान महाभियान)',
    level: 'central',
    states: ['ALL'],
    applicableCategories: ['agricultural'],
    applicableConnections: ['agricultural'],
    summary:
      'Central Government scheme by MNRE supporting farmers with standalone solar agriculture pumps (Component B), solarization of existing grid-connected pumps (Component C), and small decentralized solar plants (Component A).',
    summaryHi:
      'नवीन और नवीकरणीय ऊर्जा मंत्रालय (MNRE) की योजना, जो किसानों को सोलर कृषि पंप (घटक B), मौजूदा ग्रिड पंपों के सोलराइजेशन (घटक C) और छोटे सोलर प्लांट (घटक A) के लिए अनुदान देती है।',
    benefits: [
      'Central Financial Assistance (CFA) of 30% (and up to 50% in North-Eastern states, hilly states, and UTs) of benchmark cost for standalone solar pumps and pump solarization.',
      'Additional state government subsidy typically complements the central share, reducing upfront farmer contribution (varies by state tender).',
      'Farmers can sell surplus solar power back to the local DISCOM under feeder-level / individual pump solarization (Component C).',
    ],
    benefitsHi: [
      'सोलर पंप और ग्रिड पंप सोलराइजेशन पर केंद्र सरकार की ओर से 30% (पहाड़ी व पूर्वोत्तर राज्यों में 50% तक) वित्तीय सहायता।',
      'संबंधित राज्य सरकार की अतिरिक्त सब्सिडी के साथ किसान की शुरुआती लागत काफी कम हो जाती है।',
      'अतिरिक्त सौर ऊर्जा को स्थानीय DISCOM को बेचकर आय अर्जित करने का विकल्प (घटक C)।',
    ],
    eligibilityCriteria: [
      'Applicant must be an individual farmer, group of farmers, FPO, cooperative, or panchayat with agricultural land.',
      'Applicable to agricultural connections or off-grid agricultural irrigation needs (not domestic residential flats).',
      'Implementation and application windows are managed through respective State Nodal Agencies (SNAs) / DISCOMs.',
    ],
    requiredDocuments: [
      'Aadhaar Card & Passport-size Photograph',
      'Land Ownership Records (Khasra / Khatauni / Jamabandi)',
      'Agricultural Electricity Connection Bill (for Component C)',
      'Bank Account Passbook linked with Aadhaar',
    ],
    requiredDocumentsHi: [
      'आधार कार्ड और पासपोर्ट आकार का फोटो',
      'कृषि भूमि के स्वामित्व का रिकॉर्ड (खसरा / खतौनी / जमाबंदी)',
      'कृषि बिजली कनेक्शन का बिल (घटक सी के लिए)',
      'आधार से लिंक बैंक खाते की पासबुक',
    ],
    applicationSteps: [
      'Verify your state implementing agency (State Nodal Agency / Agriculture Dept / DISCOM) listed on pmkusum.mnre.gov.in.',
      'Apply ONLY through the official state portal listed on the MNRE website (avoid fake websites or agents).',
      'Submit land documents, pump capacity preference (HP), and farmer beneficiary share as per state guidelines.',
      'Complete site verification and installation through state-empanelled solar pump vendors.',
    ],
    applicationStepsHi: [
      'pmkusum.mnre.gov.in पर अपने राज्य की अधिकृत नोडल एजेंसी / कृषि विभाग की जांच करें।',
      'केवल मंत्रालय की वेबसाइट पर सूचीबद्ध आधिकारिक राज्य पोर्टल से ही आवेदन करें (नकली वेबसाइट या दलालों से बचें)।',
      'राज्य दिशानिर्देशों के अनुसार भूमि दस्तावेज़, पंप क्षमता और लाभार्थी अंश जमा करें।',
      'स्थल सत्यापन के बाद राज्य-अधिकृत वेंडर से सोलर पंप लगवाएं।',
    ],
    officialPortalUrl: 'https://pmkusum.mnre.gov.in/',
    officialSourceName: 'Ministry of New and Renewable Energy (MNRE)',
    officialSourceNameHi: 'नवीन और नवीकरणीय ऊर्जा मंत्रालय',
    lastVerifiedDate: LAST_VERIFIED,
    tags: ['solar', 'agriculture', 'farmer', 'pump', 'central'],
  },
  {
    id: 'up-state-solar-subsidy',
    name: 'Uttar Pradesh State Rooftop Solar Subsidy (UPNEDA)',
    nameHi: 'उत्तर प्रदेश राज्य रूफटॉप सोलर सब्सिडी (UPNEDA)',
    level: 'state',
    states: ['Uttar Pradesh'],
    applicableCategories: ['domestic', 'rural_bpl'],
    applicableConnections: ['residential'],
    summary:
      'State-level top-up subsidy by the Government of Uttar Pradesh (UPNEDA) over and above PM Surya Ghar central subsidy for eligible domestic grid-connected rooftop solar consumers.',
    summaryHi:
      'उत्तर प्रदेश सरकार (UPNEDA) द्वारा पीएम सूर्य घर केंद्रीय सब्सिडी के अतिरिक्त पात्र घरेलू रूफटॉप सोलर उपभोक्ताओं को दी जाने वाली राज्य सब्सिडी।',
    benefits: [
      'Indicative state top-up subsidy of ₹15,000 per kW capped at ₹30,000 for eligible domestic installations (e.g., 2 kW+ can receive ₹30,000 state top-up in addition to central subsidy, subject to UPNEDA budget & portal approval).',
      'Combined central + state indicative support can reach up to ₹1,08,000 for 3 kW+ eligible residential systems.',
    ],
    benefitsHi: [
      'पात्र घरेलू सोलर प्लांट पर ₹15,000 प्रति kW (अधिकतम ₹30,000) तक की अतिरिक्त राज्य सब्सिडी।',
      'केंद्रीय और राज्य सब्सिडी मिलाकर 3 kW+ आवासीय सिस्टम पर ₹1,08,000 तक की संभावित सहायता (UPNEDA पोर्टल स्वीकृति के अधीन)।',
    ],
    eligibilityCriteria: [
      'Domestic electricity consumer residing in Uttar Pradesh (UPPCL / PVVNL / DVVNL / MVVNL / PUVVNL / KESCO / NPCL).',
      'Installation must be completed and commissioned through the PM Surya Ghar National Portal with an empanelled vendor.',
      'Final disbursement is subject to UPNEDA verification and state scheme guidelines.',
    ],
    requiredDocuments: [
      'UPPCL / Local DISCOM Domestic Electricity Bill',
      'PM Surya Ghar Portal Commissioning Certificate',
      'Aadhaar Card & Bank Account Details for DBT',
    ],
    requiredDocumentsHi: [
      'उत्तर प्रदेश बिजली विभाग का घरेलू बिजली बिल',
      'पीएम सूर्य घर पोर्टल कमीशनिंग प्रमाणपत्र',
      'आधार कार्ड और बैंक खाता विवरण',
    ],
    applicationSteps: [
      'Apply first on the PM Surya Ghar National Portal (pmsuryaghar.gov.in) selecting Uttar Pradesh and your DISCOM.',
      'Complete installation via an empanelled vendor and obtain net-meter commissioning approval.',
      'Track state subsidy disbursal status through the official UPNEDA Solar / National Portal linkage.',
    ],
    applicationStepsHi: [
      'सबसे पहले पीएम सूर्य घर राष्ट्रीय पोर्टल (pmsuryaghar.gov.in) पर उत्तर प्रदेश और अपनी बिजली कंपनी चुनकर आवेदन करें।',
      'अधिकृत वेंडर से सोलर प्लांट लगवाएं और नेट-मीटर कमीशनिंग स्वीकृति प्राप्त करें।',
      'आधिकारिक यूपीनेडा सोलर पोर्टल या राष्ट्रीय पोर्टल से राज्य सब्सिडी की स्थिति ट्रैक करें।',
    ],
    officialPortalUrl: 'https://upnedasolar.in/',
    officialSourceName: 'Uttar Pradesh New & Renewable Energy Development Agency (UPNEDA)',
    officialSourceNameHi: 'उत्तर प्रदेश नवीन एवं नवीकरणीय ऊर्जा विकास अभिकरण (यूपीनेडा)',
    lastVerifiedDate: LAST_VERIFIED,
    tags: ['solar', 'state-subsidy', 'uttar-pradesh', 'upneda'],
  },
  {
    id: 'delhi-electricity-subsidy',
    name: 'Delhi Domestic Electricity Subsidy Scheme',
    nameHi: 'दिल्ली घरेलू बिजली सब्सिडी योजना',
    level: 'state',
    states: ['Delhi'],
    applicableCategories: ['domestic', 'rural_bpl'],
    applicableConnections: ['residential'],
    summary:
      'Government of NCT of Delhi electricity bill subsidy for opt-in domestic consumers served by BSES Rajdhani, BSES Yamuna, Tata Power-DDL, and NDMC.',
    summaryHi:
      'दिल्ली सरकार द्वारा BSES राजधानी, BSES यमुना, टाटा पावर-DDL और NDMC के ऑप्ट-इन घरेलू उपभोक्ताओं के लिए बिजली बिल सब्सिडी योजना।',
    benefits: [
      '100% subsidy (₹0 energy bill) for monthly domestic consumption up to 200 units (for enrolled opt-in consumers).',
      '50% subsidy (capped at ₹800/month) for monthly consumption between 201 and 400 units.',
    ],
    benefitsHi: [
      'पंजीकृत (ऑप्ट-इन) घरेलू उपभोक्ताओं के लिए प्रति माह 200 यूनिट तक 100% सब्सिडी।',
      '201 से 400 यूनिट के बीच मासिक खपत पर 50% सब्सिडी (अधिकतम ₹800 प्रति माह)।',
    ],
    eligibilityCriteria: [
      'Active domestic electricity connection in NCT of Delhi (BRPL, BYPL, TPDDL, or NDMC).',
      'Consumer must have opted in for the subsidy via the official DISCOM / Delhi Government opt-in process.',
      'Monthly billed consumption must stay within 0–200 units (full subsidy) or 201–400 units (partial subsidy).',
    ],
    requiredDocuments: [
      'Active Delhi Domestic CA Number',
      'Registered Mobile Number linked with the DISCOM account',
    ],
    requiredDocumentsHi: [
      'दिल्ली का सक्रिय घरेलू उपभोक्ता खाता संख्या',
      'बिजली खाते से जुड़ा पंजीकृत मोबाइल नंबर',
    ],
    applicationSteps: [
      'Visit your Delhi DISCOM portal (BSES / Tata Power-DDL / NDMC) or the Delhi Power Department website.',
      'Verify your subsidy opt-in status using your CA Number.',
      'If not opted in, submit the official opt-in request on your DISCOM portal and check your next monthly bill.',
    ],
    applicationStepsHi: [
      'अपनी दिल्ली बिजली कंपनी के पोर्टल या दिल्ली ऊर्जा विभाग की वेबसाइट पर जाएं।',
      'अपनी उपभोक्ता खाता संख्या से सब्सिडी पंजीकरण स्थिति की जांच करें।',
      'यदि पंजीकृत नहीं है तो पोर्टल पर आधिकारिक सब्सिडी अनुरोध जमा करें और अगले बिल में छूट देखें।',
    ],
    officialPortalUrl: 'https://power.delhi.gov.in/',
    officialSourceName: 'Department of Power, Government of NCT of Delhi',
    officialSourceNameHi: 'ऊर्जा विभाग, दिल्ली सरकार',
    lastVerifiedDate: LAST_VERIFIED,
    maxFreeUnitsMonthly: 200,
    tags: ['bill-subsidy', 'free-units', 'delhi', 'domestic'],
  },
  {
    id: 'karnataka-gruha-jyothi',
    name: 'Karnataka Gruha Jyothi Scheme',
    nameHi: 'कर्नाटक गृह ज्योति योजना',
    level: 'state',
    states: ['Karnataka'],
    applicableCategories: ['domestic', 'rural_bpl'],
    applicableConnections: ['residential'],
    summary:
      'Government of Karnataka domestic electricity benefit providing up to 200 units of free electricity per month based on the household’s historical average entitlement (+10% buffer) across BESCOM, MESCOM, HESCOM, GESCOM, and CESC.',
    summaryHi:
      'कर्नाटक सरकार की घरेलू बिजली योजना, जो पात्र परिवारों को उनकी औसत खपत (+10% बफर) के आधार पर प्रति माह 200 यूनिट तक मुफ्त बिजली प्रदान करती है।',
    benefits: [
      'Free electricity up to the consumer’s monthly entitlement (FY 2022–23 average consumption + 10%, capped at 200 units/month).',
      'Consumers using slightly above their entitlement pay only for the differential units above the entitled limit (if total usage stays ≤200 units); usage above 200 units is billed in full.',
    ],
    benefitsHi: [
      'घरेलू उपभोक्ता के निर्धारित औसत (+10% बफर, अधिकतम 200 यूनिट/माह) तक शून्य बिजली बिल।',
      '200 यूनिट सीमा के भीतर अतिरिक्त यूनिट होने पर केवल अंतर का भुगतान; 200 यूनिट से अधिक पर सामान्य बिल।',
    ],
    eligibilityCriteria: [
      'Domestic residential electricity connection in Karnataka (BESCOM, MESCOM, HESCOM, GESCOM, or CESC).',
      'One meter per household Aadhaar linkage; commercial connections are excluded.',
      'Must register on the official Seva Sindhu Gruha Jyothi portal.',
    ],
    requiredDocuments: [
      'Aadhaar Card',
      'Electricity Account ID / Connection Number (from ESCOM bill)',
      'Tenancy / Rental Agreement (if tenant)',
    ],
    requiredDocumentsHi: [
      'आधार कार्ड',
      'बिजली बिल पर अंकित खाता संख्या / कनेक्शन नंबर',
      'किरायानामा (यदि किरायेदार हैं)',
    ],
    applicationSteps: [
      'Open the official Seva Sindhu Gruha Jyothi portal (sevasindhugs.karnataka.gov.in).',
      'Select your ESCOM (BESCOM/MESCOM/HESCOM/GESCOM/CESC) and enter your Account ID.',
      'Verify identity via Aadhaar OTP and submit the application to receive an acknowledgement.',
    ],
    applicationStepsHi: [
      'आधिकारिक सेवा सिंधु गृह ज्योति पोर्टल (sevasindhugs.karnataka.gov.in) खोलें।',
      'अपनी बिजली कंपनी चुनें और बिजली खाता संख्या दर्ज करें।',
      'आधार ओटीपी से सत्यापन पूरा कर आवेदन जमा करें और रसीद सहेज लें।',
    ],
    officialPortalUrl: 'https://sevasindhugs.karnataka.gov.in/',
    officialSourceName: 'Government of Karnataka — Seva Sindhu Portal',
    officialSourceNameHi: 'कर्नाटक सरकार — सेवा सिंधु पोर्टल',
    lastVerifiedDate: LAST_VERIFIED,
    maxFreeUnitsMonthly: 200,
    tags: ['bill-subsidy', 'free-units', 'karnataka', 'gruha-jyothi'],
  },
  {
    id: 'punjab-300-units-subsidy',
    name: 'Punjab 300 Units Free Domestic Power Subsidy (PSPCL)',
    nameHi: 'पंजाब 300 यूनिट मुफ्त घरेलू बिजली सब्सिडी (PSPCL)',
    level: 'state',
    states: ['Punjab'],
    applicableCategories: ['domestic', 'rural_bpl'],
    applicableConnections: ['residential'],
    summary:
      'Government of Punjab domestic subsidy providing up to 300 units per month (600 units per bi-monthly billing cycle) of free electricity to domestic PSPCL consumers.',
    summaryHi:
      'पंजाब सरकार की योजना, जिसके तहत PSPCL के घरेलू उपभोक्ताओं को प्रति माह 300 यूनिट (दो माह के बिल चक्र में 600 यूनिट) तक मुफ्त बिजली मिलती है।',
    benefits: [
      'Zero electricity bill for domestic consumers staying within 300 units/month (600 units per bi-monthly bill).',
      'Automatically reflected on eligible PSPCL domestic bills according to state category guidelines.',
    ],
    benefitsHi: [
      'प्रति माह 300 यूनिट (द्विमासिक 600 यूनिट) के भीतर खपत होने पर शून्य बिजली बिल।',
      'पात्र PSPCL घरेलू बिलों पर राज्य दिशानिर्देशों के अनुसार स्वतः लागू।',
    ],
    eligibilityCriteria: [
      'Active domestic supply (DS) electricity connection under PSPCL in Punjab.',
      'General category domestic consumers crossing 600 units in a bi-monthly cycle are billed for the entire consumption per state rules (specific SC/BC/BPL exemptions follow PSPCL orders).',
    ],
    requiredDocuments: [
      'Active PSPCL Domestic Account Number',
      'Category Certificate (only if claiming specific SC/BC/BPL slab relaxation under PSPCL rules)',
    ],
    requiredDocumentsHi: [
      'पंजाब बिजली विभाग का सक्रिय घरेलू खाता नंबर',
      'श्रेणी प्रमाणपत्र (यदि विशेष श्रेणी छूट के लिए लागू हो)',
    ],
    applicationSteps: [
      'Check your latest PSPCL bill or log in to pspcl.in to confirm your tariff category is Domestic Supply (DS).',
      'Monitor bi-monthly meter readings to stay within the 600-unit (300 units/month) threshold.',
      'For category updates or billing discrepancies, submit a request via the PSPCL Consumer Portal or 1912.',
    ],
    applicationStepsHi: [
      'अपना नवीनतम बिजली बिल जांचें या pspcl.in पर लॉगिन कर पुष्टि करें कि आपकी श्रेणी घरेलू आपूर्ति है।',
      'द्विमासिक मीटर रीडिंग पर नज़र रखें ताकि खपत 600 यूनिट (300 यूनिट/माह) की सीमा में रहे।',
      'श्रेणी सुधार या बिल त्रुटि के लिए उपभोक्ता पोर्टल या 1912 पर अनुरोध दर्ज करें।',
    ],
    officialPortalUrl: 'https://www.pspcl.in/',
    officialSourceName: 'Punjab State Power Corporation Limited (PSPCL)',
    officialSourceNameHi: 'पंजाब स्टेट पावर कॉर्पोरेशन लिमिटेड',
    lastVerifiedDate: LAST_VERIFIED,
    maxFreeUnitsMonthly: 300,
    tags: ['bill-subsidy', 'free-units', 'punjab', 'pspcl'],
  },
  {
    id: 'rajasthan-nishulk-bijli',
    name: 'Rajasthan Mukhyamantri Nishulk Bijli Yojana',
    nameHi: 'राजस्थान मुख्यमंत्री निशुल्क बिजली योजना',
    level: 'state',
    states: ['Rajasthan'],
    applicableCategories: ['domestic', 'rural_bpl'],
    applicableConnections: ['residential'],
    summary:
      'State domestic electricity subsidy in Rajasthan providing relief on the first 100 units/month for eligible registered domestic consumers under JVVNL, AVVNL, and JDVVNL.',
    summaryHi:
      'राजस्थान में JVVNL, AVVNL और JDVVNL के पंजीकृत घरेलू उपभोक्ताओं को प्रति माह पहले 100 यूनिट पर राहत देने वाली राज्य बिजली सब्सिडी योजना।',
    benefits: [
      'Subsidy relief on the first 100 units/month for registered domestic consumers (subject to active state enrolment & DISCOM guidelines).',
      'Additional slab relief may apply as notified by the Rajasthan Energy Department from time to time.',
    ],
    benefitsHi: [
      'पंजीकृत घरेलू उपभोक्ताओं को प्रति माह पहले 100 यूनिट पर सब्सिडी राहत (राज्य पंजीकरण व DISCOM नियमों के अधीन)।',
      'राजस्थान ऊर्जा विभाग के नवीनतम आदेशों के अनुसार अतिरिक्त स्लैब राहत की जांच की जा सकती है।',
    ],
    eligibilityCriteria: [
      'Domestic electricity consumer under JVVNL (Jaipur), AVVNL (Ajmer), or JDVVNL (Jodhpur) in Rajasthan.',
      'Registration/verification through Rajasthan Jan Aadhaar / state enrolment portal as required by the state.',
    ],
    requiredDocuments: [
      'Electricity Bill with K-Number (JVVNL / AVVNL / JDVVNL)',
      'Jan Aadhaar Card / Aadhaar Card',
    ],
    requiredDocumentsHi: [
      'के-नंबर सहित बिजली बिल (जयपुर / अजमेर / जोधपुर डिस्कॉम)',
      'जन आधार कार्ड / आधार कार्ड',
    ],
    applicationSteps: [
      'Check your K-Number subsidy status on energy.rajasthan.gov.in or your DISCOM portal (Bijli Mitra).',
      'Ensure your Jan Aadhaar / KYC details are linked with your electricity K-Number at e-Mitra or your DISCOM subdivision.',
    ],
    applicationStepsHi: [
      'energy.rajasthan.gov.in या बिजली मित्र पोर्टल पर अपने के-नंबर की सब्सिडी स्थिति जांचें।',
      'सुनिश्चित करें कि आपका जन आधार व केवाईसी विवरण ई-मित्र या बिजली कार्यालय में के-नंबर से जुड़ा हो।',
    ],
    officialPortalUrl: 'https://energy.rajasthan.gov.in/',
    officialSourceName: 'Energy Department, Government of Rajasthan',
    officialSourceNameHi: 'ऊर्जा विभाग, राजस्थान सरकार',
    lastVerifiedDate: LAST_VERIFIED,
    maxFreeUnitsMonthly: 100,
    tags: ['bill-subsidy', 'free-units', 'rajasthan', 'jvvnl'],
  },
  {
    id: 'tamil-nadu-100-units',
    name: 'Tamil Nadu 100 Units Bi-Monthly Free Domestic Electricity (TANGEDCO)',
    nameHi: 'तमिलनाडु 100 यूनिट द्विमासिक मुफ्त घरेलू बिजली (TANGEDCO)',
    level: 'state',
    states: ['Tamil Nadu'],
    applicableCategories: ['domestic', 'rural_bpl'],
    applicableConnections: ['residential'],
    summary:
      'Government of Tamil Nadu domestic tariff subsidy granting the first 100 units in every bi-monthly billing cycle (equivalent to 50 units/month) free of charge for domestic consumers under TANGEDCO.',
    summaryHi:
      'तमिलनाडु सरकार द्वारा TANGEDCO के घरेलू उपभोक्ताओं को प्रत्येक द्विमासिक बिल चक्र में पहले 100 यूनिट (लगभग 50 यूनिट/माह) निशुल्क प्रदान करने की योजना।',
    benefits: [
      'First 100 units per bi-monthly billing cycle (50 units/month equivalent) billed at ₹0 for eligible domestic service connections.',
      'Automatic slab benefit applied directly on TANGEDCO domestic bills once Aadhaar is linked.',
    ],
    benefitsHi: [
      'पात्र घरेलू कनेक्शनों पर प्रत्येक द्विमासिक बिल में पहले 100 यूनिट पर शून्य शुल्क।',
      'आधार लिंक होने पर TANGEDCO बिल में स्वतः छूट।',
    ],
    eligibilityCriteria: [
      'Active domestic (Tariff IA) electricity service connection in Tamil Nadu under TANGEDCO.',
      'Service connection linked with Aadhaar as mandated by TANGEDCO.',
    ],
    requiredDocuments: [
      'TANGEDCO Service Connection Number',
      'Aadhaar Card (linked to service connection)',
    ],
    requiredDocumentsHi: [
      'तमिलनाडु बिजली सेवा कनेक्शन संख्या',
      'सेवा कनेक्शन से जुड़ा आधार कार्ड',
    ],
    applicationSteps: [
      'Verify Aadhaar linkage for your domestic service number on the official TANGEDCO website (tangedco.org).',
      'Review your bi-monthly TANGEDCO bill to confirm the 0–100 unit subsidized slab is reflected.',
    ],
    applicationStepsHi: [
      'आधिकारिक वेबसाइट (tangedco.org) पर अपने घरेलू सेवा नंबर के साथ आधार लिंकिंग की पुष्टि करें।',
      'अपने द्विमासिक बिजली बिल में 0–100 यूनिट निशुल्क स्लैब छूट की जांच करें।',
    ],
    officialPortalUrl: 'https://www.tangedco.org/en/tangedco/',
    officialSourceName: 'TANGEDCO — Government of Tamil Nadu',
    officialSourceNameHi: 'तमिलनाडु बिजली बोर्ड — तमिलनाडु सरकार',
    lastVerifiedDate: LAST_VERIFIED,
    maxFreeUnitsMonthly: 50,
    tags: ['bill-subsidy', 'free-units', 'tamil-nadu', 'tangedco'],
  },
  {
    id: 'telangana-gruha-jyothi',
    name: 'Telangana Gruha Jyothi Scheme (200 Units Free)',
    nameHi: 'तेलंगाना गृह ज्योति योजना (200 यूनिट मुफ्त)',
    level: 'state',
    states: ['Telangana'],
    applicableCategories: ['domestic', 'rural_bpl'],
    applicableConnections: ['residential'],
    summary:
      'Government of Telangana scheme providing up to 200 units per month of free domestic electricity for eligible white ration card / Praja Palana registered households under TGSPDCL and TGNPDCL.',
    summaryHi:
      'तेलंगाना सरकार की योजना, जिसके तहत TGSPDCL और TGNPDCL के पात्र पंजीकृत घरेलू परिवारों को प्रति माह 200 यूनिट तक मुफ्त बिजली दी जाती है।',
    benefits: [
      'Zero electricity bill for eligible registered households whose monthly domestic usage does not exceed 200 units.',
    ],
    benefitsHi: [
      'प्रति माह 200 यूनिट तक खपत वाले पात्र पंजीकृत परिवारों को शून्य बिजली बिल।',
    ],
    eligibilityCriteria: [
      'Domestic electricity consumer in Telangana (TGSPDCL / TGNPDCL).',
      'Valid Food Security (White Ration) Card and Praja Palana enrolment linked with unique service number.',
      'Monthly consumption must remain within 200 units.',
    ],
    requiredDocuments: [
      'White Ration Card / Food Security Card',
      'Aadhaar Card',
      'TGSPDCL / TGNPDCL Unique Service Number (USC)',
    ],
    requiredDocumentsHi: [
      'सफेद राशन कार्ड / खाद्य सुरक्षा कार्ड',
      'आधार कार्ड',
      'तेलंगाना बिजली यूनिक सेवा संख्या',
    ],
    applicationSteps: [
      'Verify Praja Palana / Gruha Jyothi enrolment status at your local Municipal/Mandal Praja Palana Seva Kendra or DISCOM office.',
      'Ensure your Unique Service Number (USC) and Aadhaar are accurately mapped to receive zero-bill generation when usage ≤200 units.',
    ],
    applicationStepsHi: [
      'अपने स्थानीय प्रजा पालन सेवा केंद्र या बिजली कार्यालय में गृह ज्योति पंजीकरण की स्थिति जांचें।',
      '200 यूनिट तक शून्य बिल पाने के लिए सुनिश्चित करें कि आपकी सेवा संख्या और आधार सही रूप से जुड़े हों।',
    ],
    officialPortalUrl: 'https://tgsouthernpower.org/',
    officialSourceName: 'TGSPDCL / Government of Telangana',
    officialSourceNameHi: 'तेलंगाना बिजली विभाग / तेलंगाना सरकार',
    lastVerifiedDate: LAST_VERIFIED,
    maxFreeUnitsMonthly: 200,
    tags: ['bill-subsidy', 'free-units', 'telangana', 'gruha-jyothi'],
  },
  {
    id: 'gujarat-surya-gujarat',
    name: 'Gujarat Residential Rooftop Solar Facilitation (GUVNL / Surya Gujarat Portal)',
    nameHi: 'गुजरात आवासीय रूफटॉप सोलर पोर्टल (GUVNL)',
    level: 'state',
    states: ['Gujarat'],
    applicableCategories: ['domestic'],
    applicableConnections: ['residential'],
    summary:
      'Gujarat Urja Vikas Nigam Limited (GUVNL) state facilitation portal integrating DGVCL, MGVCL, PGVCL, UGVCL, and Torrent Power residential consumers with PM Surya Ghar net-metering and vendor empanelment.',
    summaryHi:
      'गुजरात ऊर्जा विकास निगम लिमिटेड (GUVNL) का राज्य पोर्टल, जो DGVCL, MGVCL, PGVCL, UGVCL और टॉरेंट पावर उपभोक्ताओं को नेट-मीटरिंग और पीएम सूर्य घर प्रक्रिया में सहायता करता है।',
    benefits: [
      'Streamlined net-metering approval and empanelled vendor workflow across Gujarat DISCOMs.',
      'Central PM Surya Ghar DBT subsidy (₹30,000–₹78,000) applies for eligible residential installations.',
    ],
    benefitsHi: [
      'गुजरात के सभी DISCOM में सरल नेट-मीटरिंग और अधिकृत वेंडर चयन प्रक्रिया।',
      'पात्र आवासीय सोलर प्लांट पर पीएम सूर्य घर की ₹30,000–₹78,000 केंद्रीय सब्सिडी।',
    ],
    eligibilityCriteria: [
      'Domestic electricity consumer under DGVCL, MGVCL, PGVCL, UGVCL, or Torrent Power in Gujarat.',
      'Application aligned with PM Surya Ghar National Portal guidelines.',
    ],
    requiredDocuments: [
      'Gujarat DISCOM Electricity Bill',
      'Aadhaar Card & Property Ownership Proof',
      'Bank Account Details',
    ],
    requiredDocumentsHi: [
      'गुजरात बिजली कंपनी का बिल',
      'आधार कार्ड और संपत्ति स्वामित्व प्रमाणपत्र',
      'बैंक खाता विवरण',
    ],
    applicationSteps: [
      'Register on pmsuryaghar.gov.in and check DISCOM-specific net-metering guidelines on suryagujarat.guvnl.com.',
      'Select an empanelled installer, complete installation, and receive DISCOM bi-directional meter commissioning.',
    ],
    applicationStepsHi: [
      'pmsuryaghar.gov.in पर पंजीकरण करें और suryagujarat.guvnl.com पर अपनी बिजली कंपनी के नेट-मीटरिंग नियम देखें।',
      'अधिकृत इंस्टॉलर चुनें, सोलर प्लांट लगवाएं और बिजली विभाग से नेट-मीटर कमीशनिंग करवाएं।',
    ],
    officialPortalUrl: 'https://suryagujarat.guvnl.com/',
    officialSourceName: 'Gujarat Urja Vikas Nigam Limited (GUVNL)',
    officialSourceNameHi: 'गुजरात ऊर्जा विकास निगम लिमिटेड',
    lastVerifiedDate: LAST_VERIFIED,
    tags: ['solar', 'net-metering', 'gujarat', 'guvnl'],
  },
  {
    id: 'maharashtra-mahadiscom-solar',
    name: 'Maharashtra Rooftop Solar Net-Metering & PM Surya Ghar Facilitation (MSEDCL)',
    nameHi: 'महाराष्ट्र रूफटॉप सोलर नेट-मीटरिंग सुविधा (महावितरण)',
    level: 'state',
    states: ['Maharashtra'],
    applicableCategories: ['domestic', 'commercial'],
    applicableConnections: ['residential', 'commercial', 'rwa_group_housing'],
    summary:
      'MSEDCL (Mahavitaran) online net-metering facilitation for Maharashtra consumers seeking grid-connected rooftop solar; residential consumers qualify for Central PM Surya Ghar subsidy while commercial users can apply for net-metering without residential subsidy.',
    summaryHi:
      'महाराष्ट्र में महावितरण के उपभोक्ताओं के लिए ऑनलाइन नेट-मीटरिंग सुविधा; घरेलू उपभोक्ता पीएम सूर्य घर सब्सिडी के पात्र हैं जबकि व्यावसायिक उपभोक्ता नेट-मीटरिंग का लाभ ले सकते हैं।',
    benefits: [
      'Online technical feasibility & net-metering approval via Mahavitaran portal.',
      'Residential consumers can combine net-metering with up to ₹78,000 central subsidy under PM Surya Ghar.',
      'Commercial consumers benefit from daytime solar bill offset via net-metering (no residential subsidy).',
    ],
    benefitsHi: [
      'महावितरण पोर्टल पर ऑनलाइन तकनीकी स्वीकृति और नेट-मीटरिंग प्रक्रिया।',
      'घरेलू उपभोक्ता पीएम सूर्य घर की ₹78,000 तक केंद्रीय सब्सिडी के साथ नेट-मीटरिंग ले सकते हैं।',
      'व्यावसायिक उपभोक्ता बिना आवासीय सब्सिडी के नेट-मीटरिंग से बिजली बिल कम कर सकते हैं।',
    ],
    eligibilityCriteria: [
      'Active electricity connection in Maharashtra under MSEDCL (or respective Mumbai utility net-metering portals for Tata Power / Adani / BEST).',
      'Central PM Surya Ghar subsidy applies strictly to residential/RWA connections, not commercial connections.',
    ],
    requiredDocuments: [
      'Latest MSEDCL Electricity Bill (Consumer Number & BU Code)',
      'Identity Proof & Ownership Document',
    ],
    requiredDocumentsHi: [
      'नवीनतम महावितरण बिजली बिल (उपभोक्ता संख्या व बिलिंग यूनिट कोड सहित)',
      'पहचान पत्र और संपत्ति स्वामित्व दस्तावेज़',
    ],
    applicationSteps: [
      'For residential subsidy, apply via pmsuryaghar.gov.in selecting Maharashtra and MSEDCL.',
      'Track net-metering and technical feasibility status via the official MSEDCL Rooftop Solar portal.',
    ],
    applicationStepsHi: [
      'घरेलू सब्सिडी के लिए pmsuryaghar.gov.in पर महाराष्ट्र और महावितरण चुनकर आवेदन करें।',
      'आधिकारिक महावितरण रूफटॉप सोलर पोर्टल पर नेट-मीटरिंग और तकनीकी स्वीकृति की स्थिति ट्रैक करें।',
    ],
    officialPortalUrl: 'https://www.mahadiscom.in/ismart/',
    officialSourceName: 'MSEDCL (Mahavitaran) — Government of Maharashtra',
    officialSourceNameHi: 'महावितरण — महाराष्ट्र सरकार',
    lastVerifiedDate: LAST_VERIFIED,
    tags: ['solar', 'net-metering', 'maharashtra', 'msedcl'],
  },
];

export interface BenefitFilterParams {
  state: string;
  discom?: string;
  consumerCategory: ConsumerCategory;
  connectionType: 'all' | ConnectionType;
  monthlyKwh?: number;
  monthlyBillInr?: number;
  search?: string;
}

export function evaluateGovernmentSchemes(params: BenefitFilterParams): EvaluatedGovScheme[] {
  const normState = params.state.trim().toLowerCase();
  const isAllStates = normState === 'all';
  const isAllConnections = params.connectionType === 'all';
  const normSearch = (params.search || '').trim().toLowerCase();
  const monthlyKwh = params.monthlyKwh && params.monthlyKwh > 0 ? params.monthlyKwh : null;
  const monthlyBillInr = params.monthlyBillInr && params.monthlyBillInr > 0 ? params.monthlyBillInr : null;

  const matchingLocationSchemes = VERIFIED_GOV_SCHEMES.filter((scheme) => {
    const isStateMatch =
      isAllStates ||
      scheme.states.includes('ALL') ||
      scheme.states.some((s) => s.toLowerCase() === normState);
    if (!isStateMatch) return false;

    if (normSearch) {
      const haystack = [
        scheme.name,
        scheme.nameHi,
        scheme.summary,
        scheme.summaryHi,
        ...scheme.benefits,
        ...scheme.eligibilityCriteria,
        ...scheme.tags,
        ...scheme.states,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(normSearch);
    }
    return true;
  });

  const evaluated: EvaluatedGovScheme[] = matchingLocationSchemes.map((scheme) => {
    const categoryMatches = isAllConnections || scheme.applicableCategories.includes(params.consumerCategory);
    const connectionMatches =
      isAllConnections || scheme.applicableConnections.includes(params.connectionType as ConnectionType);

    let eligibilityStatus: EligibilityStatus = 'potential';
    let eligibilityReason = '';
    let eligibilityReasonHi = '';
    let estimatedBenefitText: string | null = null;
    let estimatedBenefitTextHi: string | null = null;
    let estimatedAnnualBenefitInr: number | null = null;

    if (!categoryMatches || !connectionMatches) {
      eligibilityStatus = 'ineligible';
      if (params.connectionType === 'commercial' || params.consumerCategory === 'commercial') {
        eligibilityReason =
          'Not eligible: This scheme targets residential/agricultural consumers rather than commercial electricity connections.';
        eligibilityReasonHi =
          'पात्र नहीं: यह योजना व्यावसायिक कनेक्शन के बजाय घरेलू या कृषि उपभोक्ताओं के लिए है।';
      } else {
        eligibilityReason = `Not eligible for your selected profile (${params.consumerCategory} / ${params.connectionType}). Required: ${scheme.applicableConnections.join(', ')}.`;
        eligibilityReasonHi = 'आपके चयनित कनेक्शन प्रकार के लिए यह योजना लागू नहीं है। कृपया पात्र कनेक्शन श्रेणी चुनें।';
      }
    } else if (scheme.id === 'pm-surya-ghar') {
      if (params.connectionType === 'rwa_group_housing') {
        eligibilityStatus = 'potential';
        eligibilityReason =
          'Potential eligibility: RWAs / Group Housing Societies qualify for ₹18,000/kW common-facility subsidy subject to society registration and DISCOM technical feasibility.';
        eligibilityReasonHi =
          'संभावित पात्रता: आरडब्ल्यूए और ग्रुप हाउसिंग सोसाइटी ₹18,000 प्रति किलोवाट कॉमन एरिया सब्सिडी के लिए पात्र हो सकती हैं (पोर्टल सत्यापन के अधीन)।';
        estimatedBenefitText = '₹18,000 / kW (common facility cap applies)';
        estimatedBenefitTextHi = '₹18,000 / किलोवाट (सोसाइटी सीमा के अधीन)';
      } else {
        // Residential domestic
        if (monthlyKwh) {
          const estKw = Math.max(1, Math.min(3, Math.ceil((monthlyKwh * 0.9) / 125)));
          const subsidy = calculatePmSuryaGharSubsidyInr(estKw);
          eligibilityStatus = 'confirmed';
          eligibilityReason = `Confirmed primary criteria match: Residential domestic consumer in ${params.state}. Final DBT subsidy (indicative ₹${subsidy.toLocaleString('en-IN')} for ~${estKw} kW) requires roof ownership, no prior central solar subsidy, and DISCOM feasibility approval.`;
          eligibilityReasonHi = `प्राथमिक पात्रता पूर्ण: आवासीय घरेलू उपभोक्ता। लगभग ${estKw} किलोवाट सिस्टम पर संभावित ₹${subsidy.toLocaleString('en-IN')} सब्सिडी छत के स्वामित्व और बिजली विभाग की स्वीकृति के अधीन है।`;
          estimatedBenefitText = `Up to ₹${subsidy.toLocaleString('en-IN')} one-time central subsidy (est. for ${estKw} kW)`;
          estimatedBenefitTextHi = `${estKw} किलोवाट पर अधिकतम ₹${subsidy.toLocaleString('en-IN')} एकमुश्त केंद्रीय सब्सिडी`;
          estimatedAnnualBenefitInr = monthlyBillInr ? Math.round(monthlyBillInr * 12 * 0.75) : null;
        } else {
          eligibilityStatus = 'potential';
          eligibilityReason =
            'Potential eligibility: Matches residential domestic category. Enter your monthly units (kWh) to estimate your recommended kW & subsidy slab (₹30,000–₹78,000); subject to roof suitability and no prior subsidy.';
          eligibilityReasonHi =
            'संभावित पात्रता: घरेलू आवासीय श्रेणी मेल खाती है। सटीक सब्सिडी (₹30,000–₹78,000) देखने के लिए अपनी मासिक यूनिट दर्ज करें।';
          estimatedBenefitText = '₹30,000 (1 kW) to ₹78,000 (3 kW+) central subsidy';
          estimatedBenefitTextHi = '₹30,000 (1 किलोवाट) से ₹78,000 (3 किलोवाट+) केंद्रीय सब्सिडी';
        }
      }
    } else if (scheme.id === 'up-state-solar-subsidy') {
      const estKw = monthlyKwh ? Math.max(1, Math.min(3, Math.ceil((monthlyKwh * 0.9) / 123))) : 2;
      const stateSub = Math.min(30000, estKw * 15000);
      eligibilityStatus = 'potential';
      eligibilityReason =
        'Potential eligibility: Uttar Pradesh domestic consumer matches state residency criteria. State top-up disbursement depends on PM Surya Ghar commissioning & UPNEDA portal approval.';
      eligibilityReasonHi =
        'संभावित पात्रता: उत्तर प्रदेश के घरेलू उपभोक्ता के रूप में पात्रता बनती है; अंतिम स्वीकृति यूपीनेडा पोर्टल व पीएम सूर्य घर कमीशनिंग पर निर्भर है।';
      estimatedBenefitText = `Up to ₹${stateSub.toLocaleString('en-IN')} indicative UP state top-up subsidy`;
      estimatedBenefitTextHi = `उत्तर प्रदेश राज्य की अधिकतम ₹${stateSub.toLocaleString('en-IN')} अतिरिक्त सब्सिडी`;
    } else if (scheme.id === 'pm-kusum') {
      eligibilityStatus = 'potential';
      eligibilityReason =
        'Potential eligibility: Agricultural consumer category matches PM-KUSUM. Final approval depends on state tender window, land records, and State Nodal Agency verification.';
      eligibilityReasonHi =
        'संभावित पात्रता: कृषि श्रेणी पीएम-कुसुम से मेल खाती है। अंतिम स्वीकृति राज्य नोडल एजेंसी व भूमि दस्तावेज़ों पर निर्भर है।';
      estimatedBenefitText = '30%–50% Central Financial Assistance + applicable state share';
      estimatedBenefitTextHi = '30%–50% केंद्रीय वित्तीय सहायता + राज्य अंशदान';
    } else if (scheme.maxFreeUnitsMonthly && scheme.maxFreeUnitsMonthly > 0) {
      if (monthlyKwh !== null) {
        if (monthlyKwh <= scheme.maxFreeUnitsMonthly) {
          const estMonthlyRelief =
            monthlyBillInr !== null
              ? monthlyBillInr
              : calculateSlabBreakdown(params.state, scheme.maxFreeUnitsMonthly).estimatedTotalInr;
          eligibilityStatus = 'confirmed';
          eligibilityReason = `Confirmed threshold match: Your ${monthlyKwh} kWh/month usage is within ${scheme.states[0]}'s ${scheme.maxFreeUnitsMonthly}-unit monthly subsidized limit (subject to required state enrolment/KYC).`;
          eligibilityReasonHi = `सीमा के भीतर पात्र: आपकी ${monthlyKwh} यूनिट/माह खपत राज्य की ${scheme.maxFreeUnitsMonthly} यूनिट सीमा के भीतर है (आवश्यक राज्य पंजीकरण व सत्यापन के अधीन)।`;
          estimatedAnnualBenefitInr = Math.round(estMonthlyRelief * 12);
          estimatedBenefitText = `Up to ~₹${Math.round(estMonthlyRelief).toLocaleString('en-IN')}/month (~₹${estimatedAnnualBenefitInr.toLocaleString('en-IN')}/year indicative bill relief)`;
          estimatedBenefitTextHi = `लगभग ₹${Math.round(estMonthlyRelief).toLocaleString('en-IN')}/माह (₹${estimatedAnnualBenefitInr.toLocaleString('en-IN')}/वर्ष संभावित राहत)`;
        } else if (scheme.id === 'delhi-electricity-subsidy' && monthlyKwh <= 400) {
          eligibilityStatus = 'confirmed';
          eligibilityReason = `Confirmed partial subsidy tier: ${monthlyKwh} kWh/month falls in Delhi's 201–400 unit bracket (50% subsidy up to ₹800/month for opt-in domestic accounts).`;
          eligibilityReasonHi = `आंशिक सब्सिडी पात्रता: ${monthlyKwh} यूनिट/माह दिल्ली के 201–400 यूनिट स्लैब में आता है (अधिकतम ₹800/माह सब्सिडी)।`;
          estimatedAnnualBenefitInr = 800 * 12;
          estimatedBenefitText = 'Up to ₹800/month (₹9,600/year) indicative subsidy';
          estimatedBenefitTextHi = 'अधिकतम ₹800/माह (₹9,600/वर्ष) संभावित सब्सिडी';
        } else if (scheme.id === 'tamil-nadu-100-units') {
          eligibilityStatus = 'confirmed';
          eligibilityReason =
            'Confirmed base slab benefit: First 100 bi-monthly units (50 units/month) remain subsidized at ₹0 for Aadhaar-linked TANGEDCO domestic connections.';
          eligibilityReasonHi =
            'आधार स्लैब लाभ: आधार से जुड़े तमिलनाडु घरेलू कनेक्शन पर पहले 100 द्विमासिक यूनिट निशुल्क रहते हैं।';
          estimatedBenefitText = 'First 100 bi-monthly units (50 units/mo) free of charge';
          estimatedBenefitTextHi = 'पहले 100 द्विमासिक यूनिट (50 यूनिट/माह) निशुल्क';
        } else {
          eligibilityStatus = 'potential';
          eligibilityReason = `Potential eligibility (Usage above limit): Your entered ${monthlyKwh} kWh/month exceeds the ${scheme.maxFreeUnitsMonthly}-unit monthly threshold. Reducing usage below ${scheme.maxFreeUnitsMonthly} kWh/month may restore full scheme eligibility.`;
          eligibilityReasonHi = `संभावित पात्रता (खपत सीमा से अधिक): आपकी ${monthlyKwh} यूनिट/माह खपत ${scheme.maxFreeUnitsMonthly} यूनिट सीमा से अधिक है। खपत कम करने पर पूरा लाभ मिल सकता है।`;
          estimatedBenefitText = `Applies when consumption stays ≤ ${scheme.maxFreeUnitsMonthly} units/month`;
          estimatedBenefitTextHi = `${scheme.maxFreeUnitsMonthly} यूनिट/माह तक खपत होने पर लागू`;
        }
      } else {
        eligibilityStatus = 'potential';
        eligibilityReason = `Potential eligibility: Available for domestic consumers in ${scheme.states[0]} (up to ${scheme.maxFreeUnitsMonthly} units/month). Enter your monthly units to check exact threshold eligibility.`;
        eligibilityReasonHi = `संभावित पात्रता: राज्य के घरेलू उपभोक्ताओं के लिए उपलब्ध (${scheme.maxFreeUnitsMonthly} यूनिट/माह तक)। सटीक जांच के लिए मासिक यूनिट दर्ज करें।`;
        estimatedBenefitText = `Subsidy on up to ${scheme.maxFreeUnitsMonthly} units/month`;
        estimatedBenefitTextHi = `अधिकतम ${scheme.maxFreeUnitsMonthly} यूनिट/माह तक सब्सिडी`;
      }
    } else {
      eligibilityStatus = 'potential';
      eligibilityReason = `Potential eligibility: Matches ${params.state} and ${params.connectionType} profile. Verify final requirements on ${scheme.officialSourceName}.`;
      eligibilityReasonHi = 'संभावित पात्रता: यह योजना आपके राज्य और कनेक्शन प्रकार से मेल खाती है। आधिकारिक पोर्टल पर विवरण सत्यापित करें।';
    }

    return {
      ...scheme,
      eligibilityStatus,
      eligibilityReason,
      eligibilityReasonHi,
      estimatedBenefitText,
      estimatedBenefitTextHi,
      estimatedAnnualBenefitInr,
    };
  });

  // Sort: confirmed first, then potential, then ineligible; state schemes slightly prioritized within same status
  const order: Record<EligibilityStatus, number> = { confirmed: 0, potential: 1, ineligible: 2 };
  return evaluated.sort((a, b) => {
    const diff = order[a.eligibilityStatus] - order[b.eligibilityStatus];
    if (diff !== 0) return diff;
    if (a.level !== b.level) return a.level === 'central' ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}

// Verified official grievance portal URLs by state / DISCOM. Never invent unverified local helplines.
const VERIFIED_STATE_GRIEVANCE_PORTALS: Record<string, { url: string; label: string }> = {
  Delhi: { url: 'https://www.bsesdelhi.com/web/brpl/grievance-redressal', label: 'BSES / Delhi DISCOM Grievance Portal' },
  Karnataka: { url: 'https://bescom.karnataka.gov.in/english', label: 'BESCOM / Karnataka ESCOM Portal' },
  Maharashtra: { url: 'https://www.mahadiscom.in/consumer/en/home/', label: 'MSEDCL (Mahavitaran) Consumer Grievance Portal' },
  'Uttar Pradesh': { url: 'https://uppcl.org/uppcl/en/page/consumer-grievance-redressal', label: 'UPPCL Consumer Grievance Portal' },
  Rajasthan: { url: 'https://energy.rajasthan.gov.in/', label: 'Rajasthan Energy / Bijli Mitra Portal' },
  Punjab: { url: 'https://www.pspcl.in/', label: 'PSPCL Consumer Complaint Portal' },
  'Tamil Nadu': { url: 'https://www.tangedco.org/en/tangedco/', label: 'TANGEDCO Consumer Grievance Portal' },
  Gujarat: { url: 'https://www.guvnl.com/', label: 'GUVNL / Gujarat DISCOM Portal' },
  Telangana: { url: 'https://tgsouthernpower.org/', label: 'TGSPDCL / Telangana Power Portal' },
  Kerala: { url: 'https://kseb.in/', label: 'KSEB Consumer Service Portal' },
  'West Bengal': { url: 'https://www.wbsedcl.in/', label: 'WBSEDCL Consumer Portal' },
  Haryana: { url: 'https://www.dhbvn.org.in/', label: 'DHBVN / UHBVN Haryana Portal' },
};

const VERIFIED_STATE_DISCOM_HELPLINES: Record<string, string> = {
  Maharashtra: '19120 / 1800-233-3435',
  Delhi: '19123 (BRPL) / 19122 (BYPL) / 19124 (TPDDL)',
  'Uttar Pradesh': '1912 / 1800-410-1912',
  Rajasthan: '1912 / 1800-180-6507',
  Punjab: '1912 / 1800-180-1512',
  'Tamil Nadu': '1912 / 94987 94987',
  Gujarat: '19122 (PGVCL) / 19123 (DGVCL)',
  Haryana: '1912 / 1800-180-4334',
  'Madhya Pradesh': '1912 / 1800-233-1912',
  Bihar: '1912 / 1800-202-2813',
  Kerala: '1912 / 0471-2555544',
  'West Bengal': '19121',
  Karnataka: '1912',
  Telangana: '1912',
};

export function getOfficialGrievanceChannel(state: string, discom: string): OfficialGrievanceChannel {
  const biller = resolveOfficialBiller(discom, state);
  const statePortal = VERIFIED_STATE_GRIEVANCE_PORTALS[state];
  const resolvedPortal =
    biller.officialPortalUrl && biller.officialPortalUrl !== 'https://www.bharatbillpay.com/'
      ? biller.officialPortalUrl
      : statePortal?.url || 'https://powermin.gov.in/';

  return {
    discomName: discom.trim() || biller.name || `${state} State DISCOM`,
    state,
    nationalHelpline: '1912',
    discomHelpline: VERIFIED_STATE_DISCOM_HELPLINES[state] || null,
    consumerHelpline: '1915',
    nationalHelplineNote:
      '1912 is the Ministry of Power unified toll-free electricity helpline supported by most Indian state DISCOMs. National Consumer Helpline: 1915. Please also verify any local subdivision number printed on your electricity bill.',
    nationalHelplineNoteHi:
      '1912 भारत सरकार के ऊर्जा मंत्रालय की एकीकृत टोल-फ्री बिजली हेल्पलाइन है जो अधिकांश राज्यों में कार्यरत है। राष्ट्रीय उपभोक्ता हेल्पलाइन: 1915। कृपया अपने बिजली बिल पर छपा स्थानीय सब-डिवीजन नंबर भी जांचें।',
    officialPortalUrl: resolvedPortal,
    nationalGrievancePortalUrl: 'https://pgportal.gov.in/',
    cgrfNote:
      'Under Section 42(5) of the Electricity Act, 2003, if your DISCOM does not resolve your complaint satisfactorily within the standard timeline, you may escalate it in writing to your DISCOM’s Consumer Grievance Redressal Forum (CGRF).',
    cgrfNoteHi:
      'विद्युत अधिनियम, 2003 की धारा 42(5) के अंतर्गत, यदि बिजली विभाग निर्धारित समय-सीमा में आपकी शिकायत का संतोषजनक समाधान नहीं करता है, तो आप लिखित रूप में उपभोक्ता शिकायत निवारण मंच (सीजीआरएफ) में अपील कर सकते हैं।',
    ombudsmanNote:
      'Under Section 42(6) of the Electricity Act, 2003, if you are dissatisfied with the CGRF order (or receive no order within the prescribed period), you may file an appeal before the State Electricity Ombudsman.',
    ombudsmanNoteHi:
      'विद्युत अधिनियम, 2003 की धारा 42(6) के अंतर्गत, यदि आप उपभोक्ता शिकायत निवारण मंच के आदेश से संतुष्ट नहीं हैं, तो आप राज्य विद्युत लोकपाल के समक्ष अपील दायर कर सकते हैं।',
    isLiveApiIntegrated: false,
    lastVerifiedDate: LAST_VERIFIED,
  };
}
