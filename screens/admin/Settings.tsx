'use client';

import { useRouter } from 'next/navigation';
import type { Settings as SettingsData } from '../../shared/types.ts';
import { Field, FormError, Load, PageHead } from '../../components/ui.tsx';
import { api } from '../../lib/api.ts';
import { useAction, useAdmin } from '../../lib/hooks.ts';

export function Settings() {
  const settings = useAdmin<SettingsData>('settings');
  const router = useRouter();
  const save = useAction((body: SettingsData) => api('/admin/settings', { method: 'PUT', body }), { success: 'Settings saved.', quiet: true });
  return (
    <>
      <PageHead title="Settings">Who can join the exchange.</PageHead>
      <Load query={settings}>
        {(current) => (
          <form
            className="panel settings"
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              const allowedDomains = String(form.get('domains')).split(/[\s,]+/).filter(Boolean);
              save.mutate({ allowedDomains }, { onSuccess: () => router.refresh() });
            }}
          >
            <Field label="Allowed email domain" hint="Separate several with commas. People on a domain you take off the list lose access straight away.">
              <input name="domains" required defaultValue={current.allowedDomains.join(', ')} />
            </Field>
            <FormError error={save.error} />
            <button className="button" disabled={save.isPending}>Save settings</button>
          </form>
        )}
      </Load>
    </>
  );
}
