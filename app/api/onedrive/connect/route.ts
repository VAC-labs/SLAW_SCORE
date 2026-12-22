import { randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { authorizeUrl } from '../../../../lib/onedrive.ts';

export const dynamic = 'force-dynamic';
export async function GET(req: Request) {
  const state = randomBytes(24).toString('base64url');
  (await cookies()).set('od_state', state, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/api/onedrive', maxAge: 600 });
  redirect(authorizeUrl(`${new URL(req.url).origin}/api/onedrive/callback`, state));
}
