import { getApp } from '../../../server/runtime.ts';

export const runtime = 'nodejs';

const handler = async (request: Request) => {
  try {
    return (await getApp()).api.fetch(request);
  } catch (error) {
    console.error('The app could not start:', error);
    return Response.json({ error: 'The app is not ready yet. Please try again in a moment.' }, { status: 503 });
  }
};

export { handler as DELETE, handler as GET, handler as POST, handler as PUT };
