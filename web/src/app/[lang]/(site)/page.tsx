import { Departures } from '@/components/landing/board';
import { Hero } from '@/components/landing/hero';
import { Morning } from '@/components/landing/morning';
import { GetIt, Safety } from '@/components/landing/rest';
import { TrySeats } from '@/components/landing/try-seats';

export default function Landing() {
  return <><Hero /><Morning /><TrySeats /><Departures /><Safety /><GetIt /></>;
}
