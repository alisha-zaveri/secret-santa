import Link from 'next/link';
import { Empty } from '../components/ui.tsx';

export default function NotFound() {
  return (
    <main className="page">
      <Empty title="Santa took a wrong turn" mood="wave" action={<Link className="button" href="/">Go home</Link>}>
        This page doesn't exist.
      </Empty>
    </main>
  );
}
