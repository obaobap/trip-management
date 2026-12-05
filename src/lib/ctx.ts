import { createContext, useContext } from 'react';
import type { Backend, Book, Member, Photo, Plan, Spot } from './types';
import type { RegionStat } from './stats';

export interface Prefill {
  country?: string;
  pref?: string | null;
}

export interface Celebration {
  regionKey: string;
  label: string;
  date: string | null;
  ink: string;
  thumb: string | null;
  completedRegion?: string; // 地方を制覇したとき
}

export interface AppCtx {
  backend: Backend;
  me: Member;
  members: Member[];
  memberById: (id: string) => Member | undefined;
  book: Book | null;
  spots: Spot[];
  photos: Photo[];
  plans: Plan[];
  regions: Map<string, RegionStat>;
  openSpot: (id: string) => void;
  openNew: (prefill?: Prefill) => void;
  openEdit: (id: string) => void;
  openRegion: (key: string) => void;
  openPlan: (id: string) => void;
  openPlanForm: (id?: string) => void;
  toast: (msg: string) => void;
}

export const Ctx = createContext<AppCtx | null>(null);

export function useApp(): AppCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('AppCtx missing');
  return c;
}
