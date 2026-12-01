// ─── Room type, from the fields Trailix keeps per room ───
//
// Trailix HotelRoom: bedConfigs / bedAvailability (beds), maxOccupancy (sleeps), sizeSqm (size),
// viewOfTheRoom (view), hasBalcony / hasBathtub / hasPrivatePool (feature flags; in this prototype
// they come through the room's amenity list). Trailix has no room class (Standard / Deluxe /
// Suite) for regular hotels, so none is guessed from the name.
// Meal plan and refundability are rate facts from IB, not room type.

const am = (room) => (room.amenities || []).join(" | ");

export function bedLabel(room) {
  const b = room.beds || "";
  if (/king/i.test(b)) return "King bed";
  if (/queen/i.test(b)) return "Queen bed";
  if (/twin/i.test(b)) return "Twin beds";
  if (/double/i.test(b)) return "Double bed";
  if (/single/i.test(b)) return "Single bed";
  return null;
}

// Tags for one room, in reading order: bed, sleeps, size, view, features.
export function roomTypeTags(room) {
  const t = [];
  const bed = bedLabel(room);
  if (bed) t.push(bed);
  if (room.sleeps) t.push(`Sleeps ${room.sleeps}`);
  if (room.size >= 40) t.push("40 m²+");
  if (room.view) t.push(room.view.replace(/^./, (c) => c.toUpperCase()));
  if (/private pool|plunge pool/i.test(am(room))) t.push("Private pool");
  if (/balcony|terrace/i.test(am(room))) t.push("Balcony");
  if (/bathtub|soaking tub/i.test(am(room))) t.push("Bathtub");
  return t;
}

// The Room Type filter (left column and map). A hotel matches when one of its rooms has every pick.
export const ROOM_TYPE_OPTS = [
  { id: "bigbed", label: "Double / King bed", test: (r) => /king|queen|double/i.test(r.beds || "") },
  { id: "twin", label: "Twin beds", test: (r) => /twin/i.test(r.beds || "") },
  { id: "sleeps3", label: "Sleeps 3 or more", test: (r) => (r.sleeps || 0) >= 3 },
  { id: "large", label: "Large room (40 m²+)", test: (r) => (r.size || 0) >= 40 },
  { id: "sea", label: "Sea / ocean view", test: (r) => /sea|ocean|beach/i.test(r.view || "") },
  { id: "pool", label: "Private pool", test: (r) => /private pool|plunge pool/i.test(am(r)) },
  { id: "balcony", label: "Balcony", test: (r) => /balcony|terrace/i.test(am(r)) },
  { id: "bathtub", label: "Bathtub", test: (r) => /bathtub|soaking tub/i.test(am(r)) },
];
const OPT = Object.fromEntries(ROOM_TYPE_OPTS.map((o) => [o.id, o]));
export const roomMatches = (room, ids = []) => ids.every((id) => OPT[id]?.test(room));
export const hotelHasRoom = (h, ids = []) => !ids.length || h.rooms.some((r) => roomMatches(r, ids));
export const roomTypeLabel = (id) => OPT[id]?.label || id;
