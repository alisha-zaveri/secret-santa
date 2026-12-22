'use client';

import { useEffect, useRef, useState } from 'react';
import type { MyItem } from '../shared/types.ts';
import { api } from '../lib/api.ts';
import { useAction, useMe } from '../lib/hooks.ts';
import { shrinkPhoto } from '../lib/photo.ts';
import { Icon } from './Icon.tsx';
import { Dialog, Field, FormError } from './ui.tsx';

export function ItemForm({ item, onClose }: { item?: MyItem; onClose: () => void }) {
  const { budget } = useMe();
  const fileInput = useRef<HTMLInputElement>(null);
  const photoButton = useRef<HTMLButtonElement>(null);
  const [photoMissing, setPhotoMissing] = useState(false);
  const [preview, setPreview] = useState(item?.imageUrl ?? null);
  const save = useAction(
    async (form: FormData) => {
      const photo = form.get('image');
      if (photo instanceof File && photo.size) form.set('image', await shrinkPhoto(photo));
      return api(item ? `/wishlist/${item.id}` : '/wishlist', { method: item ? 'PUT' : 'POST', body: form });
    },
    { success: item ? 'Your changes are saved.' : 'Added to your wishlist.', quiet: true },
  );

  useEffect(() => () => void (preview?.startsWith('blob:') && URL.revokeObjectURL(preview)), [preview]);

  return (
    <Dialog title={item ? 'Edit gift' : 'Add a gift'} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (save.isPending) return;
          if (!preview) {
            setPhotoMissing(true);
            photoButton.current!.focus();
            return;
          }
          save.mutate(new FormData(event.currentTarget), { onSuccess: onClose });
        }}
      >
        <Field label="Gift name" hint={`Santa's budget is ${budget}, so wish for something in that range.`}>
          <input name="name" required maxLength={80} defaultValue={item?.name} placeholder="Ceramic pour-over coffee set" autoFocus />
        </Field>
        <Field label="Description" optional hint="Size, colour, anything that helps. Leave out details that give you away.">
          <textarea name="description" rows={3} maxLength={500} defaultValue={item?.description} />
        </Field>
        <Field label="Product link" optional>
          <input name="url" inputMode="url" maxLength={2000} defaultValue={item?.url ?? ''} placeholder="https://" />
        </Field>
        <div className="field">
          <span className="field-label">Photo</span>
          <div className="photo-picker">
            {preview ? <img src={preview} alt="Selected photo" /> : <span className="photo-blank"><Icon name="photo" /></span>}
            <div>
              <button ref={photoButton} type="button" className="button button-quiet" aria-describedby={photoMissing ? 'photo-error' : undefined} onClick={() => fileInput.current!.click()}>
                {preview ? 'Change photo' : 'Choose photo'}
              </button>
              {photoMissing ? <span className="form-error" id="photo-error" role="alert">Add a photo so Santa knows what to look for.</span> : <span className="field-hint">JPG, PNG or WebP.</span>}
            </div>
            <input
              ref={fileInput}
              name="image"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              hidden
              aria-label="Photo"
              onChange={(event) => {
                const file = event.target.files?.[0];
                setPreview(file ? URL.createObjectURL(file) : (item?.imageUrl ?? null));
                if (file) setPhotoMissing(false);
              }}
            />
          </div>
        </div>
        <FormError error={save.error} />
        <div className="dialog-actions">
          <button type="button" className="button button-quiet" onClick={onClose}>Cancel</button>
          <button className="button" disabled={save.isPending}>{save.isPending ? 'Saving…' : item ? 'Save changes' : 'Add to wishlist'}</button>
        </div>
      </form>
    </Dialog>
  );
}
