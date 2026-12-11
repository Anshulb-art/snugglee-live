import type { ImageSourcePropType } from 'react-native';
import type { Trail, VehicleArt } from './vehicleEntranceMotion';

export const VEHICLE_ART: Record<VehicleArt, ImageSourcePropType> = {
  'motor-trike': require('../../assets/entrances/classic/motor-trike.png'),
  'gilded-hypercar': require('../../assets/entrances/classic/gilded-hypercar.png'),
  'flight-front': require('../../assets/entrances/classic/flight-front.png'),
  'flight-side': require('../../assets/entrances/classic/flight-side.png'),
  'flight-rear': require('../../assets/entrances/classic/flight-rear.png'),
  'flight-formation': require('../../assets/entrances/classic/flight-formation.png'),
  'red-sports-car': require('../../assets/entrances/classic/red-sports-car.png'),
  'rosso-wings': require('../../assets/entrances/classic/rosso-wings.png'),
  'obsidian-supercar': require('../../assets/entrances/classic/obsidian-supercar.png'),
  'pearl-roadster': require('../../assets/entrances/classic/pearl-roadster.png'),
  'gold-convertible': require('../../assets/entrances/classic/gold-convertible.png'),
  'midnight-motorcycle': require('../../assets/entrances/classic/midnight-motorcycle.png'),
  'street-motorcycle': require('../../assets/entrances/motion/street-motorcycle.png'),
};

export const TRAIL_ART: Record<Trail, ImageSourcePropType> = {
  fire: require('../../assets/entrances/motion/trail-fire.png'),
  ion: require('../../assets/entrances/motion/trail-ion.png'),
  gold: require('../../assets/entrances/motion/trail-gold.png'),
  vapor: require('../../assets/entrances/motion/trail-vapor.png'),
};

// Pixel coordinates on the common 720×360 camera plate.
export type RotorTexture = readonly [ImageSourcePropType, number, number, number, number, number];
export const ROTOR_ART: Partial<Record<VehicleArt, readonly RotorTexture[]>> = {
  'flight-front': [
    [require('../../assets/entrances/motion/flight-front-rotor-0.png'), 171, 232, 13, 61, -5],
  ],
  'flight-side': [
    [require('../../assets/entrances/motion/flight-side-rotor-0.png'), 331, 249, 33, 59, -4],
    [require('../../assets/entrances/motion/flight-side-rotor-1.png'), 650, 227, 25, 50, 4],
  ],
  'flight-rear': [
    [require('../../assets/entrances/motion/flight-rear-rotor-0.png'), 476, 253, 19, 58, 12],
  ],
  'gilded-hypercar': [
    [require('../../assets/entrances/motion/gilded-hypercar-rotor-0.png'), 400, 248, 33, 63, 7],
    [require('../../assets/entrances/motion/gilded-hypercar-rotor-1.png'), 669, 214, 16, 47, 8],
  ],
  'gold-convertible': [
    [require('../../assets/entrances/motion/gold-convertible-rotor-0.png'), 360, 253, 33, 62, 7],
    [require('../../assets/entrances/motion/gold-convertible-rotor-1.png'), 662, 212, 18, 48, 8],
  ],
  'motor-trike': [
    [require('../../assets/entrances/motion/motor-trike-rotor-0.png'), 602, 230, 23, 48, 6],
  ],
  'obsidian-supercar': [
    [require('../../assets/entrances/motion/obsidian-supercar-rotor-0.png'), 350, 256, 31, 55, -4],
    [require('../../assets/entrances/motion/obsidian-supercar-rotor-1.png'), 60, 220, 23, 51, -3],
  ],
  'pearl-roadster': [
    [require('../../assets/entrances/motion/pearl-roadster-rotor-0.png'), 375, 257, 31, 49, 1],
    [require('../../assets/entrances/motion/pearl-roadster-rotor-1.png'), 103, 229, 20, 41, -6],
  ],
  'red-sports-car': [
    [require('../../assets/entrances/motion/red-sports-car-rotor-0.png'), 365, 253, 34, 57, -5],
    [require('../../assets/entrances/motion/red-sports-car-rotor-1.png'), 61, 218, 21, 49, -4],
  ],
  'rosso-wings': [
    [require('../../assets/entrances/motion/rosso-wings-rotor-0.png'), 333, 278, 24, 43, -2],
    [require('../../assets/entrances/motion/rosso-wings-rotor-1.png'), 139, 255, 14, 35, -4],
  ],
  'midnight-motorcycle': [
    [require('../../assets/entrances/motion/midnight-motorcycle-rotor-0.png'), 182, 234, 33, 46, 6],
  ],
  'street-motorcycle': [
    [require('../../assets/entrances/motion/street-motorcycle-rotor-0.png'), 523, 228, 33, 44, -6],
  ],
};

export const ROSSO_ART = {
  closed: require('../../assets/entrances/motion/rosso-closed.png') as ImageSourcePropType,
  cabin: require('../../assets/entrances/motion/rosso-cabin.png') as ImageSourcePropType,
  doors: [
    { name: 'far', source: require('../../assets/entrances/motion/rosso-door-far.png') as ImageSourcePropType,
      box: [415, 33, 116, 174], hinge: [510, 197], down: -46 },
    { name: 'near', source: require('../../assets/entrances/motion/rosso-door-near.png') as ImageSourcePropType,
      box: [175, 11, 149, 213], hinge: [303, 201], down: -65 },
  ],
} as const;
