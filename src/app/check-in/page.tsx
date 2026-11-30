import { Suspense } from 'react';
import { connection } from 'next/server';
import CheckInClient from './check-in-client';

async function DynamicCheckInPage() {
  await connection();
  return <CheckInClient />;
}

export default function CheckInPage() {
  return <Suspense fallback={<main className="login-page"><p>Loading attendance check-in…</p></main>}><DynamicCheckInPage /></Suspense>;
}
