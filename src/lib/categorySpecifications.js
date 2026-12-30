const SUBCATEGORY_KEYWORD_TEMPLATES = [
  {
    keywords: ['mouse', 'mice'],
    specs: [
      { key: 'Sensor Type', placeholder: 'e.g. Optical / Laser' },
      { key: 'Max DPI', placeholder: 'e.g. 26,000 DPI' },
      { key: 'Connectivity', placeholder: 'e.g. Tri-Mode (2.4GHz / Bluetooth / USB-C)' },
      { key: 'Polling Rate', placeholder: 'e.g. 1000 Hz' },
      { key: 'Programmable Buttons', placeholder: 'e.g. 6 Buttons' },
      { key: 'Battery Life', placeholder: 'e.g. Up to 70 Hours' },
      { key: 'Warranty', placeholder: 'e.g. 2 Years Brand Warranty' },
    ],
  },
  {
    keywords: ['keyboard'],
    specs: [
      { key: 'Switch Type', placeholder: 'e.g. Mechanical Red / Tactile' },
      { key: 'Layout', placeholder: 'e.g. Tenkeyless (87 Keys)' },
      { key: 'Connectivity', placeholder: 'e.g. Wired USB-C / Wireless' },
      { key: 'Backlighting', placeholder: 'e.g. Per-Key RGB' },
      { key: 'Keycap Material', placeholder: 'e.g. Double-Shot PBT' },
      { key: 'Warranty', placeholder: 'e.g. 1 Year' },
    ],
  },
  {
    keywords: ['laptop', 'notebook pc', 'desktop'],
    specs: [
      { key: 'Processor', placeholder: 'e.g. Intel Core Ultra 7 / Ryzen 7' },
      { key: 'RAM', placeholder: 'e.g. 16 GB LPDDR5x' },
      { key: 'Storage', placeholder: 'e.g. 512 GB NVMe SSD' },
      { key: 'Display', placeholder: 'e.g. 14-inch 2.8K OLED 120Hz' },
      { key: 'Graphics', placeholder: 'e.g. Integrated / RTX 4060 8GB' },
      { key: 'Operating System', placeholder: 'e.g. Windows 11 Home' },
      { key: 'Battery Life', placeholder: 'e.g. Up to 12 Hours' },
      { key: 'Warranty', placeholder: 'e.g. 1 Year Onsite Warranty' },
    ],
  },
  {
    keywords: ['phone', 'smartphone', 'mobile'],
    specs: [
      { key: 'Display', placeholder: 'e.g. 6.7-inch AMOLED 120Hz' },
      { key: 'Processor', placeholder: 'e.g. Snapdragon 8 Gen 3' },
      { key: 'Rear Camera', placeholder: 'e.g. 50MP + 12MP Dual OIS' },
      { key: 'Front Camera', placeholder: 'e.g. 32MP' },
      { key: 'Battery & Charging', placeholder: 'e.g. 5000 mAh · 65W Fast Charge' },
      { key: 'Connectivity', placeholder: 'e.g. 5G, Wi-Fi 6E, Bluetooth 5.3' },
      { key: 'Warranty', placeholder: 'e.g. 1 Year Manufacturer Warranty' },
    ],
  },
  {
    keywords: ['headphone', 'earbud', 'audio', 'speaker', 'tws', 'headset'],
    specs: [
      { key: 'Driver Size', placeholder: 'e.g. 40mm Dynamic / 11mm' },
      { key: 'Connectivity', placeholder: 'e.g. Bluetooth 5.3 / 3.5mm Aux' },
      { key: 'Noise Cancellation', placeholder: 'e.g. Active Noise Cancellation (ANC)' },
      { key: 'Battery / Playtime', placeholder: 'e.g. Up to 30 Hours' },
      { key: 'Water Resistance', placeholder: 'e.g. IPX4 Splash Resistant' },
      { key: 'In the Box', placeholder: 'e.g. Headphones, USB-C Cable, Pouch' },
      { key: 'Warranty', placeholder: 'e.g. 1 Year' },
    ],
  },
  {
    keywords: ['monitor', 'television', 'tv', 'display'],
    specs: [
      { key: 'Screen Size', placeholder: 'e.g. 27 inch' },
      { key: 'Resolution', placeholder: 'e.g. QHD (2560 x 1440)' },
      { key: 'Panel Type', placeholder: 'e.g. IPS / VA / OLED' },
      { key: 'Refresh Rate', placeholder: 'e.g. 165 Hz' },
      { key: 'Ports', placeholder: 'e.g. 2x HDMI 2.1, 1x DisplayPort, USB-C' },
      { key: 'Warranty', placeholder: 'e.g. 3 Years' },
    ],
  },
  {
    keywords: ['shoe', 'footwear', 'sneaker', 'sandal', 'boot'],
    specs: [
      { key: 'Upper Material', placeholder: 'e.g. Breathable Mesh / Genuine Leather' },
      { key: 'Sole Material', placeholder: 'e.g. EVA Foam & Rubber' },
      { key: 'Closure Type', placeholder: 'e.g. Lace-Up / Slip-On' },
      { key: 'Occasion', placeholder: 'e.g. Running / Casual / Formal' },
      { key: 'Care Instructions', placeholder: 'e.g. Wipe with clean dry cloth' },
    ],
  },
  {
    keywords: ['notebook', 'diary', 'journal', 'register', 'sketchbook', 'notepad'],
    specs: [
      { key: 'Size / Format', placeholder: 'e.g. A4 (29.7 x 21 cm) / A5' },
      { key: 'Pages / Sheets', placeholder: 'e.g. 180 Pages' },
      { key: 'Ruling Type', placeholder: 'e.g. Single Line / Unruled / Ruled' },
      { key: 'Binding Type', placeholder: 'e.g. Spiral Bound / Hardcover / Softbound' },
      { key: 'Paper GSM', placeholder: 'e.g. 70 GSM Smooth Maplitho' },
      { key: 'Cover Material', placeholder: 'e.g. Polypropylene / Laminated Board' },
      { key: 'Country of Origin', placeholder: 'e.g. India' },
    ],
  },
  {
    keywords: ['calculator', 'scientific calculator', 'desk calculator'],
    specs: [
      { key: 'Calculator Type', placeholder: 'e.g. Non-Programmable Scientific' },
      { key: 'Display', placeholder: 'e.g. High-Resolution Natural Textbook LCD' },
      { key: 'Functions', placeholder: 'e.g. 540+ Mathematical Functions' },
      { key: 'Power Source', placeholder: 'e.g. Solar + LR44 Battery (Two-Way Power)' },
      { key: 'Protective Case', placeholder: 'e.g. Slide-On Hard Case Included' },
      { key: 'Warranty', placeholder: 'e.g. 3 Years Manufacturer Warranty' },
      { key: 'Country of Origin', placeholder: 'e.g. Thailand / Philippines / India' },
    ],
  },
  {
    keywords: ['geometry', 'compass box', 'math instrument', 'drafting'],
    specs: [
      { key: 'Set Contents', placeholder: 'e.g. Compass, Divider, Scale, Set Squares, Protractor' },
      { key: 'Box Material', placeholder: 'e.g. Powder-Coated Metal Tin / Hard Plastic' },
      { key: 'Scale Length', placeholder: 'e.g. 15 cm Transparent Scale' },
      { key: 'Locking Mechanism', placeholder: 'e.g. Die-Cast Self-Centering Compass' },
      { key: 'Ideal For', placeholder: 'e.g. School Students & Technical Drawing' },
      { key: 'Country of Origin', placeholder: 'e.g. India' },
    ],
  },
  {
    keywords: ['sketch pen', 'connector pen', 'art & craft', 'crayon', 'pastel', 'color pen'],
    specs: [
      { key: 'Pack Count', placeholder: 'e.g. Pack of 25 Shades' },
      { key: 'Ink Type', placeholder: 'e.g. Water-Based Washable Non-Toxic Ink' },
      { key: 'Tip Type', placeholder: 'e.g. Medium Bullet Felt Tip' },
      { key: 'Special Feature', placeholder: 'e.g. Interlocking Clip Caps / Ventilated Safety Cap' },
      { key: 'Child Safe', placeholder: 'e.g. Yes (EN-71 Compliant)' },
      { key: 'Country of Origin', placeholder: 'e.g. India' },
    ],
  },
  {
    keywords: ['pen', 'ballpoint', 'gel pen', 'rollerball', 'fountain pen', 'writing', 'marker'],
    specs: [
      { key: 'Ink Color', placeholder: 'e.g. Blue / Black / Red' },
      { key: 'Tip Size', placeholder: 'e.g. 0.7 mm Fine Tip' },
      { key: 'Pen Type', placeholder: 'e.g. Click / Retractable Ball Pen' },
      { key: 'Body Material', placeholder: 'e.g. Matte Polymer / Stainless Steel Clip' },
      { key: 'Refillable', placeholder: 'e.g. Yes (Standard Ballpoint Refill)' },
      { key: 'Pack Size', placeholder: 'e.g. Single / Pack of 10' },
      { key: 'Country of Origin', placeholder: 'e.g. India' },
    ],
  },
];

const ROOT_CATEGORY_TEMPLATES = {
  electronics: [
    { key: 'Model Name / Number', placeholder: 'e.g. WH-1000XM5' },
    { key: 'Connectivity', placeholder: 'e.g. Wireless / Bluetooth / USB-C' },
    { key: 'Power / Battery', placeholder: 'e.g. Rechargeable · 30 Hours' },
    { key: 'Compatibility', placeholder: 'e.g. Windows, macOS, Android, iOS' },
    { key: 'In the Box', placeholder: 'e.g. Main Unit, Cable, User Manual' },
    { key: 'Warranty', placeholder: 'e.g. 1 Year Manufacturer Warranty' },
  ],
  wearables: [
    { key: 'Display Size & Type', placeholder: 'e.g. 1.43-inch AMOLED Always-On' },
    { key: 'Water Resistance', placeholder: 'e.g. 5 ATM / IP68' },
    { key: 'Battery Life', placeholder: 'e.g. Up to 10 Days' },
    { key: 'Health Sensors', placeholder: 'e.g. Heart Rate, SpO2, Sleep Tracking' },
    { key: 'Strap Material', placeholder: 'e.g. Fluoroelastomer / Silicone' },
    { key: 'Compatible OS', placeholder: 'e.g. Android & iOS' },
    { key: 'Warranty', placeholder: 'e.g. 1 Year Brand Warranty' },
  ],
  'clothing and fashion': [
    { key: 'Fabric / Material', placeholder: 'e.g. 100% Combed Cotton' },
    { key: 'Fit Type', placeholder: 'e.g. Regular Fit / Oversized' },
    { key: 'Pattern', placeholder: 'e.g. Solid / Striped / Graphic' },
    { key: 'Sleeve / Closure', placeholder: 'e.g. Half Sleeve / Zip Closure' },
    { key: 'Occasion', placeholder: 'e.g. Casual / Formal / Ethnic' },
    { key: 'Wash Care', placeholder: 'e.g. Machine Wash Cold' },
    { key: 'Country of Origin', placeholder: 'e.g. India' },
  ],
  'home appliances': [
    { key: 'Capacity', placeholder: 'e.g. 7 kg / 1.5 Litres' },
    { key: 'Power Consumption', placeholder: 'e.g. 750 W · 230V AC' },
    { key: 'Energy Rating', placeholder: 'e.g. 5 Star BEE Rated' },
    { key: 'Body Material', placeholder: 'e.g. Stainless Steel / ABS' },
    { key: 'Dimensions', placeholder: 'e.g. 42 x 35 x 55 cm' },
    { key: 'In the Box', placeholder: 'e.g. Appliance, Warranty Card, Manual' },
    { key: 'Warranty', placeholder: 'e.g. 2 Years Comprehensive Warranty' },
  ],
  'sports and fitness': [
    { key: 'Material', placeholder: 'e.g. Cast Iron / NBR Foam / Polyester' },
    { key: 'Suitable For', placeholder: 'e.g. Home Gym / Outdoor / Beginners' },
    { key: 'Weight / Capacity', placeholder: 'e.g. 10 kg / Max Load 150 kg' },
    { key: 'Dimensions', placeholder: 'e.g. 183 x 61 x 0.6 cm' },
    { key: 'Care Instructions', placeholder: 'e.g. Wipe clean with damp cloth' },
    { key: 'Warranty', placeholder: 'e.g. 6 Months' },
  ],
  gaming: [
    { key: 'Platform Compatibility', placeholder: 'e.g. PC, PS5, Xbox Series X/S' },
    { key: 'Connectivity', placeholder: 'e.g. Low-Latency 2.4GHz Wireless / USB' },
    { key: 'Performance Rating', placeholder: 'e.g. 1000 Hz Polling / 1ms Response' },
    { key: 'Lighting', placeholder: 'e.g. Customizable RGB' },
    { key: 'In the Box', placeholder: 'e.g. Device, Dongle, Braided Cable' },
    { key: 'Warranty', placeholder: 'e.g. 2 Years Gaming Hardware Warranty' },
  ],
  furniture: [
    { key: 'Primary Material', placeholder: 'e.g. Engineered Wood / Solid Sheesham / Mesh' },
    { key: 'Dimensions (L x W x H)', placeholder: 'e.g. 120 x 60 x 75 cm' },
    { key: 'Load / Seating Capacity', placeholder: 'e.g. 120 kg / 3 Seater' },
    { key: 'Finish / Coating', placeholder: 'e.g. Matte Walnut / Powder-Coated Steel' },
    { key: 'Assembly Required', placeholder: 'e.g. DIY Basic Assembly (Tools Included)' },
    { key: 'Care Instructions', placeholder: 'e.g. Avoid direct moisture & sunlight' },
    { key: 'Warranty', placeholder: 'e.g. 3 Years Structural Warranty' },
  ],
  'stationery & office': [
    { key: 'Product Type', placeholder: 'e.g. Ball Pen / Notebook / Desk Organizer' },
    { key: 'Material', placeholder: 'e.g. ABS Polymer / Paper' },
    { key: 'Ink / Color', placeholder: 'e.g. Blue / Black' },
    { key: 'Pack Size', placeholder: 'e.g. Pack of 10' },
    { key: 'Country of Origin', placeholder: 'e.g. India' },
  ],
};

/**
 * Returns recommended specification fields for a product based on its subcategory
 * (keyword match) or root category name.
 */
export function getSpecificationTemplateForCategory({
  categoryName = '',
  subcategoryName = '',
  productTitle = '',
}) {
  const subNorm = String(subcategoryName || '').trim().toLowerCase();
  const titleNorm = String(productTitle || '').trim().toLowerCase();
  const catNorm = String(categoryName || '').trim().toLowerCase();

  for (const target of [subNorm, titleNorm]) {
    if (!target) continue;
    for (const rule of SUBCATEGORY_KEYWORD_TEMPLATES) {
      if (rule.keywords.some((kw) => target.includes(kw))) {
        return rule.specs;
      }
    }
  }

  if (catNorm) {
    for (const rule of SUBCATEGORY_KEYWORD_TEMPLATES) {
      if (rule.keywords.some((kw) => catNorm.includes(kw))) {
        return rule.specs;
      }
    }
    if (ROOT_CATEGORY_TEMPLATES[catNorm]) {
      return ROOT_CATEGORY_TEMPLATES[catNorm];
    }
    for (const [rootKey, specs] of Object.entries(ROOT_CATEGORY_TEMPLATES)) {
      if (catNorm.includes(rootKey) || rootKey.includes(catNorm)) {
        return specs;
      }
    }
  }

  return [];
}

/**
 * Preserves any specifications the Admin already filled in (non-empty value),
 * removes stale blank rows from an earlier template, and appends template keys
 * for the newly chosen category without duplicates.
 */
export function applySpecificationTemplate(existingSpecs = [], templateRows = []) {
  const filledExisting = (existingSpecs || []).filter((s) => String(s?.value || '').trim().length > 0);
  const existingKeys = new Set(filledExisting.map((s) => String(s.key || '').trim().toLowerCase()));

  const additions = (templateRows || [])
    .filter((t) => !existingKeys.has(t.key.toLowerCase()))
    .map((t) => ({ key: t.key, value: '' }));

  return [...filledExisting, ...additions];
}
