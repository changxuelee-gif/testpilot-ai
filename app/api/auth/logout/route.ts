import { ok } from '@/lib/api/http';
import { clearSessionCookie } from '@/lib/auth/session';
import { assertSameOrigin } from '@/lib/auth/context';
import { handle } from '@/lib/api/http';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  return handle(async () => {
    assertSameOrigin(request);
    const response = ok({ loggedOut: true });
    return clearSessionCookie(response);
  });
}
