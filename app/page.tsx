import Link from 'next/link';
import { getEnvStatus } from '@/lib/env';

export default function HomePage() {
  const env = getEnvStatus();

  return (
    <section>
      <h1>JejakLahan</h1>
      <p>
        Plot-level EUDR screening and export lot evidence trail for smallholder coffee
        (demo data, mode: {env.mode}).
      </p>
      <p>
        Start with the <Link href="/passport/LOT-DEMO-A">LOT-DEMO-A passport</Link> or
        open the <Link href="/map">plot map</Link>.
      </p>
    </section>
  );
}
