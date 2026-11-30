import { NextResponse } from 'next/server';
import { demoModeEnabled } from '../../../../lib/demo-state';

const COOKIE_NAME = 'graceflow_demo_session';
const COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: 'strict' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/api/demo',
  maxAge: 60 * 60 * 12,
};

function isDemoEnabled() {
  return demoModeEnabled && process.env.NODE_ENV !== 'production';
}

function demoSession() {
  return {
    accessToken: 'local-demo-session',
    expiresIn: COOKIE_OPTIONS.maxAge,
    user: { id: 'demo-admin', email: 'demo@graceflow.local', role: 'administrator', name: 'Lydia A.', mustChangePassword: false },
  };
}

export async function GET(request: Request) {
  if (!isDemoEnabled()) return NextResponse.json({ message: 'Not found' }, { status: 404 });
  if (!request.headers.get('cookie')?.includes(`${COOKIE_NAME}=active`)) {
    return NextResponse.json({ message: 'Not signed in' }, { status: 401 });
  }
  return NextResponse.json(demoSession());
}

export async function POST() {
  if (!isDemoEnabled()) return NextResponse.json({ message: 'Not found' }, { status: 404 });
  const response = NextResponse.json(demoSession());
  response.cookies.set(COOKIE_NAME, 'active', COOKIE_OPTIONS);
  return response;
}

export async function DELETE() {
  if (!isDemoEnabled()) return NextResponse.json({ message: 'Not found' }, { status: 404 });
  const response = NextResponse.json({ success: true });
  response.cookies.set(COOKIE_NAME, '', { ...COOKIE_OPTIONS, maxAge: 0 });
  return response;
}
