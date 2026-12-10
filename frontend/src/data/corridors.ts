export interface CorridorRoute {
  id: string;
  label: string;
  pickup: string;
  waypoint: string;
  destination: string;
  departure: string;
  durationMin: number;
  distanceKm: number;
  seatsAvailable: number;
  totalScore: number;
  scores: {
    pickup: number;
    dropoff: number;
    overlap: number;
    time: number;
    detour: number;
  };
  overlapPct: number;
  pickupOffsetM: number;
  dropoffOffsetM: number;
  detourMin: number;
  syntheticNote: string;
}

export const SAMPLE_CORRIDORS: CorridorRoute[] = [
  {
    id: "kasur",
    label: "Kasur -> COMSATS Gate",
    pickup: "Kasur Bypass",
    waypoint: "Mustafaabad",
    destination: "COMSATS Lahore Gate",
    departure: "07:30 AM",
    durationMin: 42,
    distanceKm: 38.2,
    seatsAvailable: 2,
    totalScore: 86.4,
    scores: {
      pickup: 91,
      dropoff: 88,
      overlap: 89,
      time: 82,
      detour: 78,
    },
    overlapPct: 89,
    pickupOffsetM: 280,
    dropoffOffsetM: 240,
    detourMin: 3,
    syntheticNote: "Synthetic demo",
  },
  {
    id: "bahria",
    label: "Bahria -> COMSATS Gate",
    pickup: "Bahria Eiffel Sector",
    waypoint: "Canal Ring Road",
    destination: "COMSATS Lahore Gate",
    departure: "08:00 AM",
    durationMin: 26,
    distanceKm: 19.4,
    seatsAvailable: 3,
    totalScore: 81.2,
    scores: {
      pickup: 84,
      dropoff: 88,
      overlap: 76,
      time: 85,
      detour: 72,
    },
    overlapPct: 76,
    pickupOffsetM: 490,
    dropoffOffsetM: 240,
    detourMin: 4,
    syntheticNote: "Synthetic demo",
  },
  {
    id: "modeltown",
    label: "Model Town -> COMSATS",
    pickup: "Model Town Link Rd",
    waypoint: "Thokar Niaz Baig",
    destination: "COMSATS Lahore Gate",
    departure: "08:15 AM",
    durationMin: 22,
    distanceKm: 14.8,
    seatsAvailable: 1,
    totalScore: 79.8,
    scores: {
      pickup: 79,
      dropoff: 86,
      overlap: 82,
      time: 78,
      detour: 74,
    },
    overlapPct: 82,
    pickupOffsetM: 630,
    dropoffOffsetM: 280,
    detourMin: 5,
    syntheticNote: "Synthetic demo",
  },
];

export const SCORE_WEIGHTS = [
  { key: "pickup" as const, label: "Pickup Proximity", weight: "30%", rule: "<= 3 km corridor" },
  { key: "overlap" as const, label: "Route Overlap", weight: "25%", rule: ">= 60% shared path" },
  { key: "time" as const, label: "Departure Window", weight: "20%", rule: "Time offset penalty" },
  { key: "dropoff" as const, label: "Drop-off Proximity", weight: "15%", rule: "<= 2 km campus gate" },
  { key: "detour" as const, label: "Detour Impact", weight: "10%", rule: "Max driver budget" },
];

export const PIPELINE_STAGES = [
  {
    step: "01",
    title: "Publish Real Road Corridor",
    summary:
      "Drivers pick start and destination once; OSRM computes the road polyline so matches follow actual highways instead of static neighborhood tags.",
    spec: "PostGIS / SQL GEOGRAPHY LineString + spatial index",
  },
  {
    step: "02",
    title: "Two-Stage Corridor Matching",
    summary:
      "Stage 1 filters rides inside 3 km pickup and 2 km drop-off radius via STDistance; Stage 2 projects direction and scores 5 compatibility factors.",
    spec: ">= 60% directional overlap verified before ranking",
  },
  {
    step: "03",
    title: "Atomic Seat Lock & Reveal",
    summary:
      "Confirmed ride requests execute inside a serialized SQL Server stored procedure preventing double-booking when students grab the final seat.",
    spec: "Exact pickup revealed only < 24h before departure",
  },
];
