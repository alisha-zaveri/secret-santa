'use client';

import { Empty } from '../components/ui.tsx';

export default function ErrorPage() {
  return (
    <main className="page">
      <Empty title="Something went wrong" action={<button className="button" onClick={() => window.location.reload()}>Try again</button>}>
        Reload the page. If it keeps happening, tell the organiser.
      </Empty>
    </main>
  );
}
