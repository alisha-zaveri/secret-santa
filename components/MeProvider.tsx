'use client';

import type { ReactNode } from 'react';
import { MeContext } from '../lib/hooks.ts';
import type { Me } from '../shared/types.ts';

export const MeProvider = ({ me, children }: { me: Me; children: ReactNode }) => <MeContext value={me}>{children}</MeContext>;
