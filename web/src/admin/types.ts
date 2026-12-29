export type Member = {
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
export type Report = {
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
