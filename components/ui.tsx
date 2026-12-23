'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';
import type { Status } from '../shared/types.ts';
import { Icon } from './Icon.tsx';
import { SantaBadge, type Mood } from './Santa.tsx';

const STATUS = { available: 'Available', claimed: 'Claimed', purchased: 'Purchased' } as const;

export function StatusTag({ status }: { status: Status }) {
  return (
    <span className={`status status-${status}`}>
      {status === 'purchased' ? <Icon name="check" /> : status === 'claimed' ? <Icon name="lock" /> : <i />}
      {STATUS[status]}
    </span>
  );
}

export function PageHead({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <header className="page-head">
      <div>
        <h1>{title}</h1>
        {children && <p>{children}</p>}
      </div>
      {action}
    </header>
  );
}

export function Empty({ title, children, action, mood = 'sleepy' }: { title: string; children?: ReactNode; action?: ReactNode; mood?: Mood }) {
  return (
    <div className="empty">
      <SantaBadge mood={mood} />
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

interface QueryLike<T> {
  data: T | undefined;
  error: Error | null;
  refetch: () => unknown;
}

/** Loading, error and ready states for one query. Data already on screen stays there if a refresh fails. */
export function Load<T>({ query, skeleton, children }: { query: QueryLike<T>; skeleton?: ReactNode; children: (data: T) => ReactNode }) {
  if (query.data !== undefined) return children(query.data);
  if (query.error) {
    return (
      <div className="problem" role="alert">
        <p>{query.error.message}</p>
        <button className="button button-quiet" onClick={() => query.refetch()}>Try again</button>
      </div>
    );
  }
  return <div aria-busy="true" aria-label="Loading">{skeleton ?? <div className="skeleton skeleton-block" />}</div>;
}

export const GridSkeleton = ({ count = 6 }: { count?: number }) => (
  <div className="gift-grid">
    {Array.from({ length: count }, (_, i) => <div key={i} className="skeleton skeleton-card" />)}
  </div>
);

export function Dialog({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className={wide ? 'dialog dialog-wide' : 'dialog'}
      aria-labelledby={titleId}
      onCancel={(event) => {
        // File inputs also fire a bubbling "cancel" event when their picker is dismissed.
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        onClose();
      }}
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div className="dialog-body">
        <div className="dialog-head">
          <h2 id={titleId}>{title}</h2>
          <button className="icon-button" aria-label="Close" onClick={onClose}><Icon name="close" /></button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

interface ConfirmProps {
  title: string;
  children: ReactNode;
  confirm: string;
  cancel?: string;
  danger?: boolean;
  tone?: 'green' | 'yellow';
  busy?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export function Confirm({ title, children, confirm, cancel = 'Cancel', danger, tone, busy, onConfirm, onClose }: ConfirmProps) {
  return (
    <Dialog title={title} onClose={onClose}>
      <div className="confirm-text">{children}</div>
      <div className="dialog-actions">
        <button className="button button-quiet" onClick={onClose}>{cancel}</button>
        <button className={danger ? 'button button-danger' : tone ? `button button-${tone}` : 'button'} disabled={busy} onClick={onConfirm}>{confirm}</button>
      </div>
    </Dialog>
  );
}

export function Field({ label, hint, optional, children }: { label: string; hint?: string; optional?: boolean; children: ReactNode }) {
  return (
    <label className="field">
      <span className="field-label">{label}{optional && <em> (optional)</em>}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

export const FormError = ({ error }: { error: Error | null }) => (error ? <p className="form-error" role="alert">{error.message}</p> : null);
