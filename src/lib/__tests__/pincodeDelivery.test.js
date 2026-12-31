import { describe, expect, it } from 'vitest';
import {
  addBusinessDaysFromIst,
  calculateHaversineKm,
  classifyIndianPincode,
  estimateDaysFromDistanceAndZone,
  parsePincodeCsv,
} from '../pincodeDelivery';

describe('classifyIndianPincode', () => {
  it('routes Mumbai and Maharashtra prefixes to faster zones with COD enabled', () => {
    const mumbai = classifyIndianPincode('400001');
    expect(mumbai.valid).toBe(true);
    expect(mumbai.serviceableByDefault).toBe(true);
    expect(mumbai.zoneName).toBe('Mumbai & MMR');
    expect(mumbai.defaultDaysMin).toBe(1);
    expect(mumbai.defaultDaysMax).toBe(2);
    expect(mumbai.codByDefault).toBe(true);

    const pune = classifyIndianPincode('411001');
    expect(pune.zoneName).toBe('Maharashtra (Rest of State)');
    expect(pune.state).toBe('Maharashtra');
  });

  it('classifies metro hubs, remote prefixes, and invalid/APO codes accurately', () => {
    const blr = classifyIndianPincode('560001');
    expect(blr.zoneName).toBe('Metro Hubs');
    expect(blr.serviceableByDefault).toBe(true);

    const ladakh = classifyIndianPincode('194101');
    expect(ladakh.zoneName).toBe('Rest of India');
    expect(ladakh.defaultDaysMin).toBe(5);
    expect(ladakh.defaultDaysMax).toBe(8);

    expect(classifyIndianPincode('012345').valid).toBe(false);
    expect(classifyIndianPincode('900001').serviceableByDefault).toBe(false);
  });
});

describe('addBusinessDaysFromIst', () => {
  it('skips Sundays and shifts dispatch when ordered at or after 2:00 PM IST', () => {
    // Saturday 2026-12-05 09:00 UTC = Saturday 14:30 IST (after 2 PM cutoff -> dispatch Mon Dec 7)
    // +1 business day = Tue, 8 Dec
    const afterCutoff = new Date('2026-12-05T09:00:00Z');
    const res = addBusinessDaysFromIst(afterCutoff, 1);
    expect(res.dispatchShifted).toBe(true);
    expect(res.formattedDate).toBe('Tue, 8 Dec');

    // Monday 2026-12-07 05:00 UTC = Monday 10:30 IST (before 2 PM cutoff -> same-day dispatch)
    // +1 business day = Tue, 8 Dec
    const beforeCutoff = new Date('2026-12-07T05:00:00Z');
    const resSameDay = addBusinessDaysFromIst(beforeCutoff, 1);
    expect(resSameDay.dispatchShifted).toBe(false);
    expect(resSameDay.formattedDate).toBe('Tue, 8 Dec');
  });
});

describe('parsePincodeCsv', () => {
  it('deduplicates India Post rows, prefers Delivery over Non Delivery, and calculates ETA', () => {
    const csv = [
      'circlename,regionname,divisionname,officename,pincode,officetype,delivery,district,statename,latitude,longitude',
      '"Maharashtra Circle","Mumbai Region","Mumbai","GPO",400001,HO,"Non Delivery",MUMBAI,MAHARASHTRA,18.9361,72.8377',
      '"Maharashtra Circle","Mumbai Region","Mumbai","Fort SO",400001,SO,Delivery,MUMBAI,MAHARASHTRA,18.9361,72.8377',
      '"Gujarat Circle","Ahmedabad","Ahmedabad","Memnagar",380014,SO,"Non Delivery",AHMADABAD,GUJARAT,23.04,72.54',
      '"Karnataka Circle","Bengaluru","Bengaluru","MG Road",560001,HO,Delivery,"BENGALURU URBAN",KARNATAKA,12.9811,77.5953',
    ].join('\n');

    const zones = [
      { id: 'z-mmr', name: 'Mumbai & MMR' },
      { id: 'z-metro', name: 'Metro Hubs' },
    ];

    const parsed = parsePincodeCsv(csv, zones);
    expect(parsed.totalCsvRows).toBe(4);
    expect(parsed.rows).toHaveLength(3);
    expect(parsed.serviceableCount).toBe(2);
    expect(parsed.blockedCount).toBe(1);

    const mumbai = parsed.rows.find((r) => r.pincode === '400001');
    expect(mumbai).toMatchObject({
      city: 'Mumbai',
      state: 'Maharashtra',
      zone_id: 'z-mmr',
      is_serviceable: true,
      is_cod_available: true,
      estimated_days: 1,
    });

    const ahmedabadNonDel = parsed.rows.find((r) => r.pincode === '380014');
    expect(ahmedabadNonDel.is_serviceable).toBe(false);
    expect(ahmedabadNonDel.is_cod_available).toBe(false);

    const dist = calculateHaversineKm(19.076, 72.8777, 12.9811, 77.5953);
    expect(Math.round(dist)).toBeGreaterThan(800);
    expect(estimateDaysFromDistanceAndZone({ distanceKm: dist, zoneName: 'Metro Hubs' })).toBe(3);
  });
});
