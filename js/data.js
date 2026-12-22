// Reference data. Prices are MXN per kWh BEFORE IVA, tier sizes are kWh per MONTH.
// Source: CFE, "Consulta tu tarifa" (app.cfe.mx), read on 2026-12-21.
// Winter tiers and DAC are December 2026; summer tiers are August 2026.

export const RATES_LABEL = 'CFE 2026';
export const IVA = 0.16;
export const MIN_KWH = 25; // monthly minimum CFE bills

const winter = (mid) => [[75, 1.148], [mid, 1.393], [Infinity, 4.08]];

/** dacLimit: average kWh/month above which CFE moves the home to DAC. */
export const TARIFFS = {
  '1': { dacLimit: 250, winter: winter(65), summer: winter(65) },
  '1A': { dacLimit: 300, winter: winter(75), summer: [[100, 1.013], [50, 1.175], [Infinity, 4.028]] },
  '1B': { dacLimit: 400, winter: winter(100), summer: [[125, 1.013], [100, 1.175], [Infinity, 4.028]] },
  '1C': { dacLimit: 850, winter: winter(100), summer: [[150, 1.013], [150, 1.175], [150, 1.51], [Infinity, 4.028]] },
  '1D': { dacLimit: 1000, winter: winter(125), summer: [[175, 1.013], [225, 1.175], [200, 1.51], [Infinity, 4.028]] },
  '1E': { dacLimit: 2000, winter: winter(125), summer: [[300, 0.848], [450, 1.048], [150, 1.36], [Infinity, 4.028]] },
  '1F': { dacLimit: 2500, winter: winter(125), summer: [[300, 0.848], [900, 1.048], [1300, 2.55], [Infinity, 4.028]] },
};

export const DAC_FIXED = 148.43; // MXN per month
export const DAC_ENERGY = {
  central: 6.837,
  noroeste: 6.405,
  norte: 6.24,
  sur: 6.341,
  bc: (6.648 + 5.71) / 2, // seasonal; averaged over the year
};

// yield: kWh per kWp per year. PVGIS 5.3 (ERA5, 20° tilt, facing south, 14% losses)
// reduced a further 8% for dust, heat and imperfect orientation.
const y = (pvgis) => Math.round(pvgis * 0.92);
export const CITIES = {
  cdmx: { name: 'Ciudad de México', tariff: '1', region: 'central', yield: y(1717) },
  gdl: { name: 'Guadalajara', tariff: '1', region: 'sur', yield: y(1733) },
  mty: { name: 'Monterrey', tariff: '1C', region: 'norte', yield: y(1634) },
  qro: { name: 'Querétaro', tariff: '1', region: 'sur', yield: y(1776) },
  leon: { name: 'León', tariff: '1', region: 'sur', yield: y(1816) },
  mid: { name: 'Mérida', tariff: '1C', region: 'sur', yield: y(1514) },
  hmo: { name: 'Hermosillo', tariff: '1F', region: 'noroeste', yield: y(1790) },
  tij: { name: 'Tijuana', tariff: '1', region: 'bc', yield: y(1795) },
};

// Preset colours only: every one keeps white text above 4.5:1.
export const COLORS = {
  agave: '#0B6B4F',
  azul: '#1F4E9E',
  rosa: '#B0175A',
  barro: '#A3431C',
  noche: '#2B3A4A',
};

export const BILL = { min: 500, max: 30000, step: 100, hardMin: 100, hardMax: 100000 };

export const DEFAULT_COMPANY = {
  name: 'Sol de Casa',
  color: 'agave',
  whatsapp: '',
  pricePerWatt: 22, // MXN per watt before IVA, placeholder
  panelW: 550,
  inflation: 4, // yearly % increase in CFE prices
};

export const DEFAULT_QUOTE = {
  customer: 'Familia Hernández',
  city: 'cdmx',
  tariff: 'auto', // 'auto' | 'DAC' | key of TARIFFS
  bill: 9000, // MXN per two months, IVA included
  goal: 'full', // 'full' | 'dac'
  panels: null, // null = suggested
};
