export const DISPATCH_CUTOFF_HOUR_IST = 14; // 2:00 PM IST

export const STORE_ORIGIN = {
  city: 'Mumbai',
  state: 'Maharashtra',
  lat: 19.076,
  lng: 72.8777,
};

const METRO_PREFIXES = {
  '110': { city: 'New Delhi', state: 'Delhi' },
  '122': { city: 'Gurugram', state: 'Haryana' },
  '160': { city: 'Chandigarh', state: 'Chandigarh' },
  '201': { city: 'Noida / Ghaziabad', state: 'Uttar Pradesh' },
  '226': { city: 'Lucknow', state: 'Uttar Pradesh' },
  '302': { city: 'Jaipur', state: 'Rajasthan' },
  '380': { city: 'Ahmedabad', state: 'Gujarat' },
  '395': { city: 'Surat', state: 'Gujarat' },
  '452': { city: 'Indore', state: 'Madhya Pradesh' },
  '462': { city: 'Bhopal', state: 'Madhya Pradesh' },
  '500': { city: 'Hyderabad', state: 'Telangana' },
  '560': { city: 'Bengaluru', state: 'Karnataka' },
  '600': { city: 'Chennai', state: 'Tamil Nadu' },
  '682': { city: 'Kochi', state: 'Kerala' },
  '700': { city: 'Kolkata', state: 'West Bengal' },
};

const METRO_DISTRICT_KEYS = new Set([
  'NEW DELHI',
  'DELHI',
  'CENTRAL DELHI',
  'EAST DELHI',
  'NORTH DELHI',
  'SOUTH DELHI',
  'WEST DELHI',
  'GURUGRAM',
  'GAUTAM BUDDHA NAGAR',
  'GHAZIABAD',
  'FARIDABAD',
  'BENGALURU URBAN',
  'BENGALURU RURAL',
  'BANGALORE',
  'HYDERABAD',
  'RANGA REDDY',
  'MEDCHAL MALKAJGIRI',
  'CHENNAI',
  'KOLKATA',
  'AHMADABAD',
  'AHMEDABAD',
  'SURAT',
  'JAIPUR',
  'CHANDIGARH',
  'INDORE',
  'BHOPAL',
  'ERNAKULAM',
  'LUCKNOW',
]);

const REMOTE_PREFIX_SET = new Set(['194', '744', '790', '791', '792', '793', '794', '795', '796', '797', '798', '799']);

const MMR_PREFIXES = new Set(['400', '401', '421']);

function isMaharashtraPrefix(prefixNum) {
  return (
    prefixNum === 400 ||
    prefixNum === 401 ||
    prefixNum === 402 ||
    (prefixNum >= 410 && prefixNum <= 445)
  );
}

/**
 * Classifies any 6-digit Indian pincode into a shipping zone, state hint,
 * default delivery ETA range, and COD eligibility using India Post prefix rules.
 */
export function classifyIndianPincode(pincode) {
  const clean = String(pincode || '').trim();
  if (!/^[0-9]{6}$/.test(clean)) {
    return {
      valid: false,
      serviceableByDefault: false,
      isMilitaryApo: false,
      zoneName: null,
      regionLabel: 'Invalid pincode',
      city: null,
      state: null,
      defaultDaysMin: null,
      defaultDaysMax: null,
      codByDefault: false,
    };
  }

  if (clean.startsWith('0')) {
    return {
      valid: false,
      serviceableByDefault: false,
      isMilitaryApo: false,
      zoneName: null,
      regionLabel: 'Invalid Indian pincode',
      city: null,
      state: null,
      defaultDaysMin: null,
      defaultDaysMax: null,
      codByDefault: false,
    };
  }

  if (clean.startsWith('9')) {
    return {
      valid: true,
      serviceableByDefault: false,
      isMilitaryApo: true,
      zoneName: null,
      regionLabel: 'APO / FPO Military Postal Service',
      city: null,
      state: null,
      defaultDaysMin: null,
      defaultDaysMax: null,
      codByDefault: false,
    };
  }

  const prefix3 = clean.slice(0, 3);
  const prefixNum = Number(prefix3);

  if (MMR_PREFIXES.has(prefix3)) {
    return {
      valid: true,
      serviceableByDefault: true,
      isMilitaryApo: false,
      zoneName: 'Mumbai & MMR',
      regionLabel: 'Mumbai & MMR',
      city: prefix3 === '400' ? 'Mumbai / Thane' : null,
      state: 'Maharashtra',
      defaultDaysMin: 1,
      defaultDaysMax: 2,
      codByDefault: true,
    };
  }

  if (isMaharashtraPrefix(prefixNum)) {
    return {
      valid: true,
      serviceableByDefault: true,
      isMilitaryApo: false,
      zoneName: 'Maharashtra (Rest of State)',
      regionLabel: 'Maharashtra',
      city: prefix3 === '411' ? 'Pune' : prefix3 === '440' ? 'Nagpur' : prefix3 === '422' ? 'Nashik' : null,
      state: 'Maharashtra',
      defaultDaysMin: 2,
      defaultDaysMax: 4,
      codByDefault: true,
    };
  }

  if (METRO_PREFIXES[prefix3]) {
    const metro = METRO_PREFIXES[prefix3];
    return {
      valid: true,
      serviceableByDefault: true,
      isMilitaryApo: false,
      zoneName: 'Metro Hubs',
      regionLabel: `${metro.city}, ${metro.state}`,
      city: metro.city,
      state: metro.state,
      defaultDaysMin: 3,
      defaultDaysMax: 5,
      codByDefault: true,
    };
  }

  if (REMOTE_PREFIX_SET.has(prefix3)) {
    return {
      valid: true,
      serviceableByDefault: true,
      isMilitaryApo: false,
      zoneName: 'Rest of India',
      regionLabel: 'Remote / North-East / Islands',
      city: null,
      state: null,
      defaultDaysMin: 5,
      defaultDaysMax: 8,
      codByDefault: true,
    };
  }

  return {
    valid: true,
    serviceableByDefault: true,
    isMilitaryApo: false,
    zoneName: 'Rest of India',
    regionLabel: 'Rest of India',
    city: null,
    state: null,
    defaultDaysMin: 4,
    defaultDaysMax: 7,
    codByDefault: true,
  };
}

/**
 * Great-circle Haversine distance in kilometers.
 */
export function calculateHaversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function isValidIndiaCoordinate(lat, lng) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= 5 &&
    lat <= 38 &&
    lng >= 67 &&
    lng <= 98
  );
}

/**
 * Calculates realistic business-day ETA from origin distance + zone classification.
 */
export function estimateDaysFromDistanceAndZone({ distanceKm = null, zoneName = '', pincode = '' }) {
  const prefix3 = String(pincode || '').slice(0, 3);
  if (zoneName === 'Mumbai & MMR') {
    return distanceKm != null && distanceKm <= 30 ? 1 : 2;
  }
  if (zoneName === 'Maharashtra (Rest of State)') {
    if (distanceKm != null) {
      if (distanceKm <= 220) return 2;
      if (distanceKm <= 500) return 3;
    }
    return 4;
  }
  if (REMOTE_PREFIX_SET.has(prefix3)) {
    return 6;
  }
  if (zoneName === 'Metro Hubs') {
    return distanceKm != null && distanceKm <= 900 ? 3 : 4;
  }
  if (distanceKm != null) {
    if (distanceKm <= 400) return 3;
    if (distanceKm <= 950) return 4;
    if (distanceKm <= 1600) return 5;
    return 6;
  }
  return 5;
}

/**
 * Returns IST (UTC+05:30) wall-clock calendar components using UTC math so
 * results do not vary with browser or server timezone settings.
 */
export function getIstDateState(referenceDate = new Date(), cutoffHourIst = DISPATCH_CUTOFF_HOUR_IST) {
  const istMs = referenceDate.getTime() + 330 * 60_000;
  const istClock = new Date(istMs);
  const hourIst = istClock.getUTCHours();
  const weekdayIst = istClock.getUTCDay(); // 0 = Sun ... 6 = Sat

  const dispatchDate = new Date(Date.UTC(istClock.getUTCFullYear(), istClock.getUTCMonth(), istClock.getUTCDate()));
  let dispatchShifted = false;

  if (hourIst >= cutoffHourIst || weekdayIst === 0) {
    dispatchDate.setUTCDate(dispatchDate.getUTCDate() + 1);
    dispatchShifted = true;
    if (dispatchDate.getUTCDay() === 0) {
      dispatchDate.setUTCDate(dispatchDate.getUTCDate() + 1);
    }
  }

  return {
    dispatchDate,
    dispatchShifted,
    hourIst,
    weekdayIst,
  };
}

/**
 * Adds N working days (Mon–Sat, skipping Sundays) from the IST dispatch date.
 */
export function addBusinessDaysFromIst(
  referenceDate = new Date(),
  offsetDays = 0,
  cutoffHourIst = DISPATCH_CUTOFF_HOUR_IST
) {
  const { dispatchDate, dispatchShifted } = getIstDateState(referenceDate, cutoffHourIst);
  const target = new Date(dispatchDate.getTime());
  let remaining = Math.max(0, Math.round(Number(offsetDays) || 0));

  while (remaining > 0) {
    target.setUTCDate(target.getUTCDate() + 1);
    if (target.getUTCDay() !== 0) {
      remaining -= 1;
    }
  }

  const formattedDate = target.toLocaleDateString('en-IN', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });

  return {
    date: target,
    formattedDate,
    dispatchShifted,
  };
}

function toTitleCase(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\b([a-z])/g, (_, ch) => ch.toUpperCase());
}

function splitCsvLine(line) {
  const cells = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

/**
 * Parses either India Post's 11-column pincode directory CSV or a simplified custom
 * pincode CSV, deduplicates post offices per 6-digit pincode, infers zone &
 * Haversine-based delivery days from STORE_ORIGIN, and returns upload-ready rows.
 */
export function parsePincodeCsv(csvText, zones = [], origin = STORE_ORIGIN) {
  const lines = String(csvText || '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((l) => l.trim().length > 0);

  if (lines.length < 2) {
    return { rows: [], totalCsvRows: 0, serviceableCount: 0, blockedCount: 0 };
  }

  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/\s+/g, '_'));
  const idx = {
    pincode: headers.indexOf('pincode'),
    delivery: headers.indexOf('delivery'),
    is_serviceable: headers.indexOf('is_serviceable'),
    is_cod_available: headers.indexOf('is_cod_available'),
    estimated_days: headers.indexOf('estimated_days'),
    district: headers.indexOf('district'),
    city: headers.indexOf('city'),
    statename: headers.indexOf('statename'),
    state: headers.indexOf('state'),
    circlename: headers.indexOf('circlename'),
    latitude: headers.indexOf('latitude'),
    longitude: headers.indexOf('longitude'),
  };

  if (idx.pincode === -1) {
    throw new Error('CSV must include a "pincode" column.');
  }

  const zoneByName = new Map();
  for (const z of zones || []) {
    if (z?.name) zoneByName.set(z.name.toLowerCase(), z);
  }

  const pinMap = new Map();
  let totalCsvRows = 0;

  for (let i = 1; i < lines.length; i += 1) {
    const cols = splitCsvLine(lines[i]);
    totalCsvRows += 1;
    const rawPin = (cols[idx.pincode] || '').trim();
    if (!/^[1-9][0-9]{5}$/.test(rawPin)) continue;

    const rawCity =
      (idx.city !== -1 ? cols[idx.city] : '') ||
      (idx.district !== -1 ? cols[idx.district] : '') ||
      '';
    const rawState =
      (idx.state !== -1 ? cols[idx.state] : '') ||
      (idx.statename !== -1 ? cols[idx.statename] : '') ||
      '';
    const rawCircle = idx.circlename !== -1 ? cols[idx.circlename] || '' : '';

    const cleanCity = rawCity && rawCity.toUpperCase() !== 'NA' ? toTitleCase(rawCity) : '';
    let cleanState = rawState && rawState.toUpperCase() !== 'NA' ? toTitleCase(rawState) : '';
    if (!cleanState && rawCircle && rawCircle.toUpperCase() !== 'NA') {
      cleanState = toTitleCase(rawCircle.replace(/\s*circle\s*$/i, ''));
    }

    let isDelivery = true;
    if (idx.is_serviceable !== -1) {
      const val = String(cols[idx.is_serviceable] || '').trim().toLowerCase();
      isDelivery = ['true', '1', 'yes', 'y', 'serviceable'].includes(val);
    } else if (idx.delivery !== -1) {
      isDelivery = String(cols[idx.delivery] || '').trim().toLowerCase() === 'delivery';
    }

    let explicitCod = null;
    if (idx.is_cod_available !== -1 && cols[idx.is_cod_available] !== '') {
      const val = String(cols[idx.is_cod_available] || '').trim().toLowerCase();
      explicitCod = ['true', '1', 'yes', 'y'].includes(val);
    }

    let explicitDays = null;
    if (idx.estimated_days !== -1 && cols[idx.estimated_days] !== '') {
      const parsedDays = Number(cols[idx.estimated_days]);
      if (Number.isInteger(parsedDays) && parsedDays >= 0) {
        explicitDays = parsedDays;
      }
    }

    const lat = idx.latitude !== -1 ? Number(cols[idx.latitude]) : NaN;
    const lng = idx.longitude !== -1 ? Number(cols[idx.longitude]) : NaN;
    const hasCoord = isValidIndiaCoordinate(lat, lng);

    const existing = pinMap.get(rawPin);
    if (!existing) {
      pinMap.set(rawPin, {
        pincode: rawPin,
        city: cleanCity,
        state: cleanState,
        districtUpper: String(rawCity || '').trim().toUpperCase(),
        is_serviceable: isDelivery,
        explicitCod,
        explicitDays,
        lat: hasCoord ? lat : null,
        lng: hasCoord ? lng : null,
      });
    } else {
      if (isDelivery) existing.is_serviceable = true;
      if (!existing.city && cleanCity) {
        existing.city = cleanCity;
        existing.districtUpper = String(rawCity || '').trim().toUpperCase();
      }
      if (!existing.state && cleanState) existing.state = cleanState;
      if (existing.explicitCod == null && explicitCod != null) existing.explicitCod = explicitCod;
      if (existing.explicitDays == null && explicitDays != null) existing.explicitDays = explicitDays;
      if (existing.lat == null && hasCoord) {
        existing.lat = lat;
        existing.lng = lng;
      }
    }
  }

  const rows = [];
  let serviceableCount = 0;
  let blockedCount = 0;

  for (const item of pinMap.values()) {
    const fallback = classifyIndianPincode(item.pincode);
    let zoneName = fallback.zoneName || 'Rest of India';
    if (MMR_PREFIXES.has(item.pincode.slice(0, 3))) {
      zoneName = 'Mumbai & MMR';
    } else if (item.state.toLowerCase() === 'maharashtra') {
      zoneName = 'Maharashtra (Rest of State)';
    } else if (
      METRO_DISTRICT_KEYS.has(item.districtUpper) ||
      fallback.zoneName === 'Metro Hubs'
    ) {
      zoneName = 'Metro Hubs';
    }

    const matchedZone = zoneByName.get(zoneName.toLowerCase()) || null;
    const distanceKm =
      item.lat != null && item.lng != null
        ? calculateHaversineKm(origin.lat, origin.lng, item.lat, item.lng)
        : null;

    const etaDays =
      item.explicitDays != null
        ? item.explicitDays
        : estimateDaysFromDistanceAndZone({
            distanceKm,
            zoneName,
            pincode: item.pincode,
          });

    const isServiceable = item.is_serviceable && !fallback.isMilitaryApo;
    const isCodAvailable =
      item.explicitCod != null ? isServiceable && item.explicitCod : isServiceable;

    if (isServiceable) serviceableCount += 1;
    else blockedCount += 1;

    rows.push({
      pincode: item.pincode,
      city: item.city || fallback.city || null,
      state: item.state || fallback.state || null,
      zone_id: matchedZone?.id || null,
      is_serviceable: isServiceable,
      is_cod_available: isCodAvailable,
      estimated_days: etaDays,
    });
  }

  return {
    rows,
    totalCsvRows,
    serviceableCount,
    blockedCount,
  };
}
