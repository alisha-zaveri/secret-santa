import { getApp } from '../../../server/runtime.ts';

export const runtime = 'nodejs';
// Hands the API the real request. Otherwise Next.js wraps it in a Proxy, which can't be copied on Node 24. Requests that
// arrive on Vercel without a content-length, such as claiming or removing a gift, would then fail with a 500.
export const dynamic = 'force-dynamic';

const handler = async (request: Request) => {
  try {
    return (await getApp()).api.fetch(request);
  } catch (error) {
    console.error('The app could not start:', error);
    return Response.json({ error: 'The app is not ready yet. Please try again in a moment.' }, { status: 503 });
  }
};

export { handler as DELETE, handler as GET, handler as POST, handler as PUT };
