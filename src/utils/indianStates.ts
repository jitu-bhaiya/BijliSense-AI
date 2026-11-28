export const INDIAN_STATES = [
  'Andhra Pradesh',
  'Assam',
  'Bihar',
  'Chandigarh',
  'Chhattisgarh',
  'Delhi',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jammu & Kashmir',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Tamil Nadu',
  'Telangana',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
] as const;

export const COMMON_PROVIDERS_BY_STATE: Record<string, string[]> = {
  'Andhra Pradesh': ['APSPDCL', 'APEPDCL', 'APCPDCL'],
  Assam: ['APDCL'],
  Bihar: ['NBPDCL', 'SBPDCL'],
  Chandigarh: ['Electricity Department Chandigarh'],
  Chhattisgarh: ['CSPDCL'],
  Delhi: ['BSES Rajdhani', 'BSES Yamuna', 'Tata Power-DDL', 'NDMC'],
  Goa: ['Goa Electricity Department (GED)'],
  Gujarat: ['DGVCL', 'MGVCL', 'PGVCL', 'UGVCL', 'Torrent Power'],
  Haryana: ['DHBVN', 'UHBVN'],
  'Himachal Pradesh': ['HPSEBL'],
  'Jammu & Kashmir': ['JPDCL', 'KPDCL'],
  Jharkhand: ['JBVNL', 'JUSCO (Tata Steel UISL)'],
  Karnataka: ['BESCOM', 'MESCOM', 'HESCOM', 'GESCOM', 'CESC Mysuru'],
  Kerala: ['KSEB'],
  'Madhya Pradesh': ['MPMKVVCL', 'MPPKVVCL', 'MPPoKVVCL'],
  Maharashtra: ['MSEDCL (Mahavitaran)', 'Tata Power', 'Adani Electricity Mumbai', 'BEST'],
  Odisha: ['TPCODL', 'TPNODL', 'TPSODL', 'TPWODL'],
  Punjab: ['PSPCL'],
  Rajasthan: ['JVVNL', 'AVVNL', 'JDVVNL'],
  'Tamil Nadu': ['TANGEDCO (TNEB)'],
  Telangana: ['TGSPDCL', 'TGNPDCL'],
  'Uttar Pradesh': ['UPPCL', 'PVVNL', 'DVVNL', 'MVVNL', 'NPCL', 'KESCO'],
  Uttarakhand: ['UPCL'],
  'West Bengal': ['WBSEDCL', 'CESC Kolkata'],
};

export const APPLIANCE_PRESETS = [
  { name: '1.5 Ton Split AC', quantity: 1, dailyHours: 6, wattage: 1500, starRating: 3 },
  { name: 'Double-Door Refrigerator', quantity: 1, dailyHours: 24, wattage: 160, starRating: 3 },
  { name: '25L Storage Geyser', quantity: 1, dailyHours: 1.5, wattage: 2000, starRating: 4 },
  { name: 'Ceiling Fan', quantity: 3, dailyHours: 10, wattage: 70, starRating: 3 },
  { name: 'BLDC Ceiling Fan', quantity: 3, dailyHours: 10, wattage: 30, starRating: 5 },
  { name: 'Washing Machine', quantity: 1, dailyHours: 1, wattage: 500, starRating: 4 },
  { name: 'LED Lights & Wi-Fi/TV', quantity: 6, dailyHours: 6, wattage: 20, starRating: 5 },
  { name: 'Submersible Water Pump', quantity: 1, dailyHours: 0.75, wattage: 750, starRating: 4 },
];

export const ROOF_TYPES = [
  'Flat RCC Concrete',
  'Sloped Metal / Tile Roof',
  'Terrace with Partial Shade',
] as const;

export function formatInr(value: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(value);
}
