'use client';

import { useMutation } from '@tanstack/react-query';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import type { Me, SignInStep } from '../shared/types.ts';
import { Field, FormError } from '../components/ui.tsx';
import { Santa, Snow } from '../components/Santa.tsx';
import { Presents } from '../components/Wrapping.tsx';
import { api } from '../lib/api.ts';

function Welcome({ children }: { children: ReactNode }) {
  return (
    <div className="welcome">
      <div className="welcome-art">
        <Snow />
        <p className="welcome-name">Secret Santa</p>
        <div className="welcome-scene">
          <Santa mood="shh" />
          <Presents />
        </div>
      </div>
      <main className="welcome-form"><div>{children}</div></main>
    </div>
  );
}

const fieldValue = (form: HTMLFormElement, name: string) => String(new FormData(form).get(name) ?? '');

const post = <T,>(path: string) => (body: object) => api<T>(`/auth/${path}`, { method: 'POST', body });

export function Login({ domains }: { domains: string[] }) {
  const [email, setEmail] = useState('');
  const start = useMutation({ mutationFn: post<SignInStep>('start') });
  if (start.data) return <EnterPassword email={email} first={start.data} onBack={() => start.reset()} />;
  return (
    <Welcome>
      <h1>Someone's present starts with you</h1>
      <p>Add two wishes, pick a gift for a colleague, and don't tell a soul. Santa's watching.</p>
      <form onSubmit={(event) => { event.preventDefault(); start.mutate({ email }); }}>
        <Field label="Company email" hint={`Ends with ${domains.map((domain) => `@${domain}`).join(' or ')}. New here? We'll email you a password.`}>
          <input name="email" type="email" required autoComplete="username" autoFocus placeholder={`you@${domains[0]}`} value={email} onChange={(event) => setEmail(event.target.value)} />
        </Field>
        <FormError error={start.error} />
        <button className="button button-wide" disabled={start.isPending}>{start.isPending ? 'Checking the list…' : 'Continue'}</button>
      </form>
      <Link className="admin-link" href="/login/admin">Admin sign in</Link>
    </Welcome>
  );
}

function EnterPassword({ email, first, onBack }: { email: string; first: SignInStep; onBack: () => void }) {
  const signIn = useMutation({
    mutationFn: post<Me>('login'),
    // Without a name yet, the sign-in page asks for it next.
    onSuccess: (me) => window.location.assign(me.name ? '/' : '/login'),
  });
  const forgot = useMutation({ mutationFn: post<SignInStep>('forgot'), onSuccess: () => signIn.reset() });
  const latest = forgot.data ?? first;
  const busy = signIn.isPending || signIn.isSuccess;
  return (
    <Welcome>
      <h1>{latest.step === 'password' ? 'Welcome back' : latest.byEmail ? 'Check your email' : 'Check the terminal'}</h1>
      <p role="status">
        {latest.step === 'password'
          ? 'Enter the password we emailed you.'
          : latest.byEmail
            ? `Santa sent ${forgot.data ? 'a new' : 'your'} password to ${email}. If it isn't there in a minute, look in your spam folder.`
            : "Email isn't set up yet, so the password is printed in the terminal where the app is running."}
      </p>
      <form onSubmit={(event) => { event.preventDefault(); signIn.mutate({ email, password: fieldValue(event.currentTarget, 'password') }); }}>
        <Field label="Company email"><input name="email" type="email" readOnly autoComplete="username" value={email} /></Field>
        <Field label="Password"><input name="password" type="password" required maxLength={200} autoComplete="current-password" autoFocus /></Field>
        <FormError error={signIn.error ?? forgot.error} />
        <button className="button button-wide" disabled={busy}>{busy ? 'Checking…' : 'Sign in'}</button>
      </form>
      <div className="welcome-more">
        <button className="button button-text" disabled={forgot.isPending} onClick={() => forgot.mutate({ email })}>
          {forgot.isPending ? 'Sending…' : latest.step === 'password' ? 'Forgot password? Get a new one' : 'Send another password'}
        </button>
        <button className="button button-text" onClick={onBack}>Use a different email</button>
      </div>
    </Welcome>
  );
}

export function AdminLogin() {
  const signIn = useMutation({
    mutationFn: (body: { id: string; password: string }) => api<Me>('/auth/admin', { method: 'POST', body }),
    onSuccess: () => window.location.assign('/admin'),
  });
  const busy = signIn.isPending || signIn.isSuccess;
  return (
    <Welcome>
      <h1>Admin sign in</h1>
      <p>For the person running the exchange. To take part yourself, join with your company email.</p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          signIn.mutate({ id: fieldValue(event.currentTarget, 'id'), password: fieldValue(event.currentTarget, 'password') });
        }}
      >
        <Field label="Admin ID"><input name="id" required autoComplete="username" autoCapitalize="none" autoFocus /></Field>
        <Field label="Password"><input name="password" type="password" required autoComplete="current-password" /></Field>
        <FormError error={signIn.error} />
        <button className="button button-wide" disabled={busy}>{busy ? 'Checking…' : 'Sign in'}</button>
      </form>
      <Link className="admin-link" href="/login">Join with your company email instead</Link>
    </Welcome>
  );
}

export function AddName({ me }: { me: Me }) {
  const save = useMutation({
    mutationFn: (name: string) => api('/auth/me', { method: 'PUT', body: { name } }),
    onSuccess: () => window.location.assign('/'),
  });
  return (
    <Welcome>
      <h1>What's your name?</h1>
      <p>Only the organiser will see it. Other participants never see who wished for or bought a gift.</p>
      <form onSubmit={(event) => { event.preventDefault(); save.mutate(fieldValue(event.currentTarget, 'name')); }}>
        <Field label="Full name" hint={`Signing up as ${me.email}`}>
          <input name="name" required minLength={2} maxLength={80} autoComplete="name" autoFocus />
        </Field>
        <FormError error={save.error} />
        <button className="button button-wide" disabled={save.isPending || save.isSuccess}>Join the exchange</button>
      </form>
    </Welcome>
  );
}

const SETUP_STEPS: Record<string, string> = {
  DATABASE_URL: 'Open the Storage tab, create a Neon Postgres database and connect it to this project. The setting is added for you.',
  ADMIN_PASSWORD: 'Open Settings, then Environment Variables, and add an admin password of at least 8 characters.',
  EMAIL_USER: 'Add the Outlook or Gmail address that sends people their passwords.',
  EMAIL_PASSWORD: 'Add the password for that mailbox. Gmail needs an app password.',
};

export function SetupNeeded({ missing }: { missing: string[] }) {
  return (
    <Welcome>
      <h1>Almost ready</h1>
      <p>Finish these steps in your Vercel project, then redeploy.</p>
      <ul className="missing">
        {missing.map((name) => <li key={name}><code>{name}</code><span>{SETUP_STEPS[name]}</span></li>)}
      </ul>
    </Welcome>
  );
}
