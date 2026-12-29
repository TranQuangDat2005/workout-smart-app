export type Member = {
  plan_id?: string;
  plan_until?: string;
  id: number;
  email: string;
  is_admin: boolean;
  locked: boolean;
  daily_limit: number | null;
  joined_at: string | null;
  used: number;
};
export type Service = {
  id: string;
  name: string;
  endpoint: string | null;
  enabled: boolean;
  configured: boolean;
  keySource: 'env' | 'stored' | 'none';
  models: string[];
};
export type Report = Business & {
  policy: {
    revision: number;
    per_member: number;
    per_day: number;
    service: string | null;
    model: string | null;
  };
  services: Service[];
  members: Member[];
  hasMore: boolean;
  canStoreKey: boolean;
  stats: { members: number; locked: number };
  history: { day: string; used: number; users: number }[];
};
export type Save = (value: Record<string, unknown>) => Promise<boolean>;
export type Plan = {
  id: string;
  name: string;
  amount: number;
  days: number;
  daily: number | null;
  monthly: number | null;
  rpm: number | null;
  token_cap: number | null;
  output_tokens: number;
  rag: boolean;
  listed: boolean;
  routes: { service: string; model: string }[];
};
export type Article = { id: string; title: string; content: string; enabled: boolean };
export type Mode = 'demo' | 'live' | 'off';
export type Order = {
  code: string;
  label: string;
  state: 'paid' | 'pending' | 'creating' | 'expired' | 'cancelled' | 'failed';
  amount: number;
  mode: Mode | 'grant';
  email?: string;
  checkout?: string;
  deadline: string;
  created_at: string;
  days: number;
};
export type Business = {
  plans: Plan[];
  articles: Article[];
  coach: { brand: string; prompt: string; enabled: boolean };
  payment: { mode: Mode; origin: string; configured: boolean; minutes: number };
  orders: Order[];
  sales: number;
  revenue: string;
};
