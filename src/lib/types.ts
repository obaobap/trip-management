export type SpotStatus = 'want' | 'visited';

export type Category = 'sight' | 'food' | 'onsen' | 'nature' | 'stay' | 'activity' | 'other';

export interface Rating {
  stars: number; // 1〜5
  comment: string;
}

export interface Spot {
  id: string;
  name: string;
  country: string; // ISO 3166-1 alpha-2（例: JP）
  pref: string | null; // 都道府県コード '01'〜'47'（日本以外は null）
  category: Category;
  status: SpotStatus;
  note: string;
  visitedAt: string | null; // YYYY-MM-DD
  wants: Record<string, boolean>; // メンバーID → 行きたい♡
  ratings: Record<string, Rating>; // メンバーID → 評価
  createdBy: string;
  createdAt: number;
  updatedAt: number;
}

export interface Photo {
  id: string;
  spotId: string;
  uid: string;
  thumb: string; // 小さいサムネイル（data URL）
  createdAt: number;
}

export interface Member {
  id: string;
  name: string;
  photoURL?: string | null;
  color: string;
}

export interface Book {
  id: string;
  name: string;
  memberIds: string[];
}

export type Transport = 'walk' | 'train' | 'bus' | 'car' | 'plane' | 'ship' | 'bike' | 'other';
export type PlanItemKind = 'spot' | 'custom' | 'stay' | 'move' | 'food';

/** プラン内の1つの予定。day=null は「候補箱」 */
export interface PlanItem {
  id: string;
  day: number | null; // 0 = 1日目
  order: number;
  kind: PlanItemKind;
  spotId: string | null;
  title: string;
  time: string; // 'HH:MM' または ''（未定）
  note: string;
  booking: string; // 便名・予約番号など
  transport: Transport | ''; // 次の予定への移動手段
  minutes: number | null; // 次の予定への所要時間（分）
  by: string; // 追加した人
}

export interface CheckItem {
  id: string;
  text: string;
  owner: string | null; // null = ふたりで1つ
  done: boolean;
}

export interface Expense {
  id: string;
  title: string;
  amount: number;
  paidBy: string;
}

export interface Plan {
  id: string;
  title: string;
  emoji: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;
  regions: string[]; // 'JP-26' や 'TW'
  memo: string;
  items: PlanItem[];
  checklist: CheckItem[];
  expenses: Expense[];
  recorded: boolean; // 旅の記録に反映済み
  createdBy: string;
  createdAt: number;
  updatedBy: string;
  updatedAt: number;
}

export type PlanInput = Omit<Plan, 'id' | 'createdBy' | 'createdAt' | 'updatedBy' | 'updatedAt'>;

export type SpotInput = Omit<Spot, 'id' | 'createdAt' | 'updatedAt' | 'createdBy'> & { id?: string };

/** データの保存先（Firebase または デモ用のブラウザ内保存）を切り替えるための共通インターフェース */
export interface Backend {
  mode: 'firebase' | 'demo';
  me: Member;
  subscribeBook(cb: (b: Book) => void): () => void;
  subscribeMembers(cb: (m: Member[]) => void): () => void;
  subscribeSpots(cb: (s: Spot[]) => void): () => void;
  subscribePhotos(cb: (p: Photo[]) => void): () => void;
  saveSpot(input: SpotInput): Promise<string>;
  patchSpot(id: string, patch: Partial<Spot>): Promise<void>;
  deleteSpot(id: string): Promise<void>;
  addPhoto(spotId: string, full: string, thumb: string): Promise<void>;
  deletePhoto(id: string): Promise<void>;
  getPhotoData(id: string): Promise<string | null>;
  subscribePlans(cb: (p: Plan[]) => void): () => void;
  createPlan(input: PlanInput): Promise<string>;
  /** 最新のプランを受け取って変更を返す関数でも更新できる（2人の同時編集で上書きしないため） */
  patchPlan(id: string, patch: Partial<Plan> | ((current: Plan) => Partial<Plan>)): Promise<void>;
  deletePlan(id: string): Promise<void>;
  renameBook(name: string): Promise<void>;
  createInvite(): Promise<string>;
  signOut(): Promise<void>;
}
