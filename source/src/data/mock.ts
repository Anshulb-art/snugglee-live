import { GameDefinition, Gift, Profile, Room, Seat } from '../types/domain';

export const owner: Profile = {
  id: 'owner-001',
  publicId: 1000,
  displayName: 'Snugglee Owner',
  username: '@owner',
  role: 'owner',
  level: 99,
  vipTier: 12,
  bio: 'Building the coziest voice community.',
  followers: 24518,
  following: 91,
  isVerified: true,
  isProtected: true,
  unlimitedCoins: true,
};


export const superAdmin: Profile = {
  id: 'super-admin-001',
  publicId: 1001,
  displayName: 'Snugglee Super Admin',
  username: '@superadmin',
  role: 'super_admin',
  level: 80,
  vipTier: 10,
  bio: 'Platform operations and global moderation.',
  followers: 15200,
  following: 40,
  isVerified: true,
  isProtected: true,
  unlimitedCoins: false,
};

export const people: Profile[] = [
  owner,
  superAdmin,
  { id: 'u1', publicId: 100000, displayName: 'Maya', username: '@mayalive', role: 'host', level: 42, vipTier: 6, followers: 12500, following: 320, isVerified: true },
  { id: 'u2', publicId: 100001, displayName: 'Arjun', username: '@arjunx', role: 'user', level: 31, vipTier: 3, followers: 8200, following: 441 },
  { id: 'u3', publicId: 100002, displayName: 'Lina', username: '@lina', role: 'user', level: 27, vipTier: 2, followers: 5400, following: 219 },
  { id: 'u4', publicId: 100003, displayName: 'Zayn', username: '@zayn', role: 'room_mod', level: 38, vipTier: 5, followers: 9800, following: 188 },
  { id: 'u5', publicId: 100004, displayName: 'Noor', username: '@noor', role: 'user', level: 18, vipTier: 1, followers: 2800, following: 195 },
];

export const rooms: Room[] = [
  { id: 'r1', title: 'Late Night Chill', topic: 'Music, stories & zero judgement', host: people[1], listenerCount: 387, activeSpeakers: 6, featured: true, language: 'English', tags: ['Chill', 'Music'], gradient: ['#544B63', '#735968'] },
  { id: 'r2', title: 'Desi Vibes', topic: 'Bollywood, banter and new friends', host: people[2], listenerCount: 251, activeSpeakers: 8, language: 'Hindi', tags: ['India', 'Fun'], gradient: ['#6F543E', '#735258'] },
  { id: 'r3', title: 'Meet New People', topic: 'Open mic, games and introductions', host: people[3], listenerCount: 194, activeSpeakers: 5, language: 'English', tags: ['Social', 'Games'], gradient: ['#48646A', '#5D536F'] },
  { id: 'r4', title: 'Berlin After Work', topic: 'People in Germany hanging out', host: people[4], listenerCount: 118, activeSpeakers: 4, language: 'English', tags: ['Germany'], gradient: ['#41536C', '#47666A'] },
];

export const seats: Seat[] = Array.from({ length: 8 }, (_, index) => ({
  index,
  user: index < 5 ? people[(index + 1) % people.length] : undefined,
  speaking: index === 0 || index === 2,
  muted: index === 3,
}));

export const gifts: Gift[] = [
  { id: 'g1', name: 'Velvet Rose', emoji: '🌹', price: 9, rarity: 'common' },
  { id: 'g2', name: 'Amour', emoji: '💖', price: 49, rarity: 'rare' },
  { id: 'g3', name: 'Sovereign', emoji: '👑', price: 199, rarity: 'epic' },
  { id: 'g4', name: 'Velvet GT', emoji: '🏎️', price: 699, rarity: 'legendary' },
  { id: 'g5', name: 'Astral', emoji: '🌌', price: 1299, rarity: 'legendary' },
  { id: 'g6', name: 'Royal Estate', emoji: '🏰', price: 2499, rarity: 'legendary' },
];

export const games: GameDefinition[] = [
  { id: 'truth', name: 'Truth or Dare', subtitle: 'Spin, pick, laugh.', emoji: '🎡', players: '2–12', status: 'live' },
  { id: 'quiz', name: 'Quick Quiz', subtitle: 'Fastest answer wins.', emoji: '⚡', players: '2–10', status: 'live' },
  { id: 'draw', name: 'Draw & Guess', subtitle: 'Sketch it. Guess it.', emoji: '🎨', players: '3–8', status: 'beta' },
  { id: 'mafia', name: 'Night Mafia', subtitle: 'Find the hidden team.', emoji: '🌙', players: '6–12', status: 'coming_soon' },
];
