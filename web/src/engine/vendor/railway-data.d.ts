export interface TimetableTrain { number: string; name: string; off: string[]; stops: [station: string, time: string][] }
export interface Timetable { collected: string; trains: TimetableTrain[] }
export const RAILWAY_DATA: Timetable;
