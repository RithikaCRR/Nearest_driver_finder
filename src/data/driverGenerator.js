const FIRST_NAMES = [
  'Aarav', 'Vivaan', 'Aditya', 'Rohan', 'Karthik', 'Siddharth', 'Vikram', 'Nikhil',
  'Priya', 'Ananya', 'Divya', 'Sneha', 'Rahul', 'Kiran', 'Suresh', 'Mahesh',
  'Deepak', 'Arjun', 'Varun', 'Pranav',
];

const LAST_INITIALS = ['K', 'R', 'S', 'M', 'P', 'N', 'V', 'B', 'G', 'T'];
const VEHICLE_TYPES = ['bike', 'auto', 'cab'];

function createPrng(initialSeed = 2026) {
  let state = initialSeed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function roundCoord(value) {
  return Math.round(value * 1000) / 1000;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/**
 * Generates simulated Rapido/Uber-style drivers in a 2D city grid [0, bounds]^2.
 * Supports 'uniform' and 'clustered' spatial distributions.
 */
export function generateSimulatedDrivers({
  count = 5000,
  bounds = 100,
  distribution = 'uniform',
  seed = 2026,
} = {}) {
  if (!Number.isInteger(count) || count < 0) {
    throw new Error('count must be a non-negative integer.');
  }
  if (!Number.isFinite(bounds) || bounds <= 0) {
    throw new Error('bounds must be a positive finite number.');
  }
  if (distribution !== 'uniform' && distribution !== 'clustered') {
    throw new Error("distribution must be 'uniform' or 'clustered'.");
  }

  const rand = createPrng(seed);
  const hotspots = [
    { x: bounds * 0.28, y: bounds * 0.35, spread: bounds * 0.06 },
    { x: bounds * 0.65, y: bounds * 0.58, spread: bounds * 0.07 },
    { x: bounds * 0.48, y: bounds * 0.78, spread: bounds * 0.05 },
  ];

  const drivers = new Array(count);
  for (let i = 0; i < count; i += 1) {
    let x;
    let y;

    if (distribution === 'clustered' && rand() < 0.75) {
      const spot = hotspots[i % hotspots.length];
      // Approximate normal offset around hotspot using sum of 2 uniforms
      const dx = (rand() + rand() - 1) * spot.spread;
      const dy = (rand() + rand() - 1) * spot.spread;
      x = clamp(spot.x + dx, 0, bounds);
      y = clamp(spot.y + dy, 0, bounds);
    } else {
      x = rand() * bounds;
      y = rand() * bounds;
    }

    const firstName = FIRST_NAMES[i % FIRST_NAMES.length];
    const lastInitial = LAST_INITIALS[Math.floor(i / FIRST_NAMES.length) % LAST_INITIALS.length];
    const vehicleType = VEHICLE_TYPES[Math.floor(rand() * VEHICLE_TYPES.length)];
    const rating = Math.round((4.1 + rand() * 0.9) * 10) / 10;

    drivers[i] = {
      id: `DRV-${String(i + 1).padStart(5, '0')}`,
      name: `${firstName} ${lastInitial}.`,
      x: roundCoord(x),
      y: roundCoord(y),
      vehicleType,
      rating,
      available: rand() > 0.15,
    };
  }

  return drivers;
}
