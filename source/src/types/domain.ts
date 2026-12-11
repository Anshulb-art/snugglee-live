export type UserRole = 'user' | 'host' | 'room_mod' | 'platform_mod' | 'admin' | 'super_admin' | 'owner';

export type Profile = {
  id: string;
  publicId: number;
  displayName: string;
  username: string;
  avatar?: string;
  role: UserRole;
  level: number;
  vipTier: number;
  bio?: string;
  followers: number;
  following: number;
  isVerified?: boolean;
  isProtected?: boolean;
  unlimitedCoins?: boolean;
};

export type Room = {
  id: string;
  title: string;
  topic: string;
  host: Profile;
  listenerCount: number;
  activeSpeakers: number;
  locked?: boolean;
  featured?: boolean;
  language?: string;
  tags?: string[];
  gradient: [string, string];
};

export type Seat = {
  index: number;
  user?: Profile;
  muted?: boolean;
  speaking?: boolean;
  locked?: boolean;
};

export type Gift = {
  id: string;
  name: string;
  emoji: string;
  price: number;
  rarity: 'common' | 'rare' | 'epic' | 'legendary';
};

export type GameDefinition = {
  id: string;
  name: string;
  subtitle: string;
  emoji: string;
  players: string;
  status: 'live' | 'beta' | 'coming_soon';
};
