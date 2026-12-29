import { Hero } from '@/components/landing/hero';
import { Morning, Parts } from '@/components/landing/how';
import { GetIt, Safety } from '@/components/landing/rest';
import { TrySeats } from '@/components/landing/try-seats';

export default function Landing() {
  return <><Hero /><Parts /><Morning /><TrySeats /><Safety /><GetIt /></>;
}
