import { describe, expect, it } from 'vitest';
import { nextDepartures, nextOpening, searchStations, stationBn, STATIONS, stopsBetween, trainsBetween } from '@/lib/railway';
import { addDays, clock, splitDuration, travelMinutes } from '@/lib/time';
import { saleState, tripProblems, withNames } from '@/lib/trip';
import { changeTrip, EMPTY_TRIP, useApp, type AttemptRecord } from '@/store/app';
import { checkPassenger, cleanPhone, type Passenger } from '@/store/passengers';

const NOW = Date.parse('2026-12-29T01:00:00Z'); // 7:00 in Dhaka.
const trip = { ...EMPTY_TRIP, from: 'Dhaka', to: 'Chattogram', date: '2027-01-08', classes: ['SNIGDHA'], trains: ['742'], wanted: ['KA-1'], seats: 3 };

describe('trip rules', () => {
  it('accepts a good trip and names what is wrong with a bad one', () => {
    expect(tripProblems(trip, NOW)).toEqual([]);
    expect(tripProblems(EMPTY_TRIP, NOW)).toEqual(['from', 'to', 'date', 'classes']);
    expect(tripProblems({ ...trip, to: 'Dhaka', date: '2026-12-28', openTime: '' }, NOW)).toEqual(['same', 'past', 'time']);
  });
  it('says when a date goes on sale', () => {
    expect(saleState('2026-12-28', '08:00', NOW)).toBe('past');
    expect(saleState('2027-01-07', '08:00', NOW)).toBe('open');
    expect(saleState('2027-01-08', '08:00', NOW)).toBe('next');
    expect(saleState('2027-01-20', '08:00', NOW)).toBe('later');
    expect(nextOpening(NOW)).toEqual({ date: '2027-01-08', at: Date.parse('2026-12-29T02:00:00Z') });
  });
  it('forgets seats and trains that no longer fit', () => {
    expect(changeTrip(trip, { to: 'Sylhet' })).toMatchObject({ trains: [], wanted: [] });
    expect(changeTrip(trip, { classes: ['S_CHAIR'] }).wanted).toEqual([]);
    expect(changeTrip(trip, { date: '2027-01-09' }).wanted).toEqual(['KA-1']);
    expect(changeTrip({ ...trip, passengers: ['A', 'B'] }, { seats: 2 }).passengers).toEqual(['A']);
  });
  it('sends only names, and only for the seats asked for', () => {
    const saved = ['a', 'b', 'c'].map((id) => ({ id, name: id.toUpperCase(), kind: 'adult', gender: '', phone: '01712345678', nid: '1' }) as Passenger);
    const sent = withNames(trip, ['a', 'gone', 'b', 'c'], saved);
    expect(sent.passengers).toEqual(['A', 'B']);
    expect(JSON.stringify(sent)).not.toContain('01712345678');
  });
});

describe('history', () => {
  const record = (extra: Partial<AttemptRecord>): AttemptRecord => ({
    id: '1', at: 1, engine: 'extension', source: 'live', from: 'Dhaka', to: 'Sylhet', date: '2027-01-08', status: 'held', message: '', held: ['KA-1'], log: [], outcome: 'unknown', reference: '', ...extra,
  });
  it('only the person can mark a live booking as paid, and never a practice one', () => {
    const { saveRecord, markOutcome } = useApp.getState();
    saveRecord(record({}));
    saveRecord(record({ id: '2', source: 'simulated' }));
    markOutcome('1', 'paid', 'PNR');
    markOutcome('2', 'paid');
    saveRecord(record({ status: 'stopped' })); // A late update from the tool.
    const find = (id: string) => useApp.getState().records.find((r) => r.id === id);
    expect(find('1')).toMatchObject({ outcome: 'paid', reference: 'PNR', status: 'stopped' });
    expect(find('2')).toMatchObject({ outcome: 'unknown' });
  });
});

describe('stations and trains', () => {
  it('finds stations typed in either language', () => {
    expect(searchStations('dhak')[0]).toBe('Dhaka');
    expect(searchStations('ঢাকা')).toContain('Dhaka');
    expect(searchStations('zzzz')).toEqual([]);
  });
  it('has a Bangla name for every station', () => {
    expect(STATIONS.filter((s) => !/[\u0980-\u09ff]/.test(stationBn(s)))).toEqual([]);
  });
  it('reads the timetable', () => {
    expect(trainsBetween('Dhaka', 'Chattogram', '2027-01-08').some((t) => t.number === '742')).toBe(true);
    const stops = stopsBetween('742', 'Dhaka', 'Chattogram');
    expect([stops[0][0], stops.at(-1)![0]]).toEqual(['Dhaka', 'Chattogram']);
    expect(stopsBetween('742', 'Chattogram', 'Dhaka')).toEqual([]);
    const next = nextDepartures('Dhaka', NOW, 5);
    expect(next).toHaveLength(5);
    expect(next.filter((d) => d.today).every((d) => d.departs > '07:00')).toBe(true);
  });
});

describe('times', () => {
  it('writes clock times for each language', () => {
    expect(clock('en', '14:05').toLowerCase().replace(/\s/g, ' ')).toBe('2:05 pm');
    expect(clock('bn', '14:05')).toBe('দুপুর ২:০৫');
    expect(clock('bn', '00:10')).toBe('রাত ১২:১০');
  });
  it('counts', () => {
    expect(splitDuration(90_061_000)).toEqual({ days: 1, hours: 1, minutes: 1, seconds: 1 });
    expect(splitDuration(-5)).toEqual({ days: 0, hours: 0, minutes: 0, seconds: 0 });
    expect(travelMinutes('23:30', '05:10')).toBe(340);
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
});

describe('passengers', () => {
  it('checks phones and ID numbers in both digits', () => {
    expect(cleanPhone('+৮৮০ ১৭১২-৩৪৫৬৭৮')).toBe('01712345678');
    expect(checkPassenger({ name: 'Rahim', phone: '+8801712345678', nid: '১২৩৪৫৬৭৮৯০' })).toEqual({});
    expect(checkPassenger({ name: 'R', phone: '0121', nid: '123' })).toEqual({ name: 'errName', phone: 'errPhone', nid: 'errNid' });
    expect(checkPassenger({ name: 'R'.repeat(61), phone: '', nid: '' })).toEqual({ name: 'errNameLong' });
  });
});
