export type Status = 'available' | 'claimed' | 'purchased';
export type Role = 'admin' | 'employee';

export interface Me {
  email: string;
  name: string | null;
  role: Role;
  /** The suggested price range, in words. */
  budget: string;
}

/** What the sign-in page shows after someone enters their email. */
export type SignInStep = { step: 'password' } | { step: 'sent'; /** False on a computer without a mailbox set up. */ byEmail: boolean };

/** What participants see of other people's gifts. Never add owner, claimant or date fields here. */
export interface Gift {
  id: string;
  name: string;
  description: string;
  url: string | null;
  imageUrl: string | null;
  status: Status;
  claimedByMe: boolean;
  /** Only ever true on gifts the viewer claimed. */
  finalized: boolean;
}

export interface MyItem {
  id: string;
  slot: number;
  name: string;
  description: string;
  url: string | null;
  imageUrl: string | null;
  status: Status;
}

export interface Stats {
  participants: number;
  items: number;
  available: number;
  claimed: number;
  purchased: number;
}

export interface Person {
  id: string;
  name: string | null;
  email: string;
}

export interface AdminItem {
  id: string;
  name: string;
  description: string;
  url: string | null;
  imageUrl: string | null;
  status: Status;
  owner: Person;
  claimedBy: Person | null;
  claimedAt: string | null;
  purchasedBy: Person | null;
  purchasedAt: string | null;
  finalizedAt: string | null;
  createdAt: string;
}

export interface Participant extends Person {
  role: Role;
  registeredAt: string;
  removedAt: string | null;
  itemCount: number;
  claimCount: number;
  purchasedCount: number;
}

export interface AdminOverview extends Stats {
  submittedNone: number;
  submittedOne: number;
  submittedTwo: number;
  waitingOn: Person[];
}

export interface ActivityEvent {
  id: number;
  action: string;
  itemName: string;
  actorEmail: string;
  detail: string | null;
  at: string;
}

export interface ParticipantDetail {
  participant: Participant;
  items: AdminItem[];
  claims: AdminItem[];
  activity: ActivityEvent[];
}

export interface Settings {
  allowedDomains: string[];
}
