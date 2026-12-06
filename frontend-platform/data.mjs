const seating = (price, unavailableFloor = [], unavailableBalcony = []) => [
  {
    id: "floor",
    label: "Floor A",
    price: price + 50,
    rows: ["A", "B", "C"].map((row) => Array.from({ length: 8 }, (_, index) => row + (index + 1))),
    unavailable: unavailableFloor,
  },
  {
    id: "balcony",
    label: "Balcony B",
    price,
    rows: ["D", "E"].map((row) => Array.from({ length: 8 }, (_, index) => row + (index + 1))),
    unavailable: unavailableBalcony,
  },
];

const catalog = [
  {
    id: "neon-after-hours", name: "Neon After Hours", artist: "Mira Vale",
    date: "2027-02-13", time: "8:30 PM", venue: "Zepp Kuala Lumpur", location: "Kuala Lumpur",
    genre: "Electronic", price: 129, image: "/assets/neon.webp", featured: true, popular: true,
    description: "Mira Vale brings her late-night electronic set to Kuala Lumpur, with a full-room light show and extended live arrangements.",
    sections: seating(129, ["A3", "A4", "B7", "C6"], ["D7", "D8"]),
  },
  {
    id: "velvet-static", name: "Velvet Static", artist: "The Glass Hours",
    date: "2027-02-20", time: "8:00 PM", venue: "JioSpace", location: "Petaling Jaya",
    genre: "Indie", price: 98, image: "/assets/velvet.webp", featured: true,
    description: "The Glass Hours take their guitar-led second record on the road for an intimate room full of new songs and crowd favourites.",
    sections: seating(98, ["A1", "B2"], ["D4", "E6"]),
  },
  {
    id: "echoes-in-orbit", name: "Echoes in Orbit", artist: "Nova Lin",
    date: "2027-03-06", time: "8:30 PM", venue: "Axiata Arena", location: "Kuala Lumpur",
    genre: "Pop", price: 159, image: "/assets/orbit.webp", featured: true, popular: true,
    description: "Nova Lin brings an arena-ready pop show with a live band, full choreography, and a set built around the Orbit EP.",
    sections: seating(159, ["A1", "A2", "B1", "B2", "C7"], ["D1", "D2", "E4"]),
  },
  {
    id: "midnight-current", name: "Midnight Current", artist: "Jules Meridian",
    date: "2027-03-13", time: "9:00 PM", venue: "The Grounds", location: "Penang",
    genre: "R&B", price: 109, image: "/assets/current.webp", popular: true,
    description: "Jules Meridian brings a late set of R&B and neo-soul with a three-piece band and stripped-back vocal arrangements.",
    sections: seating(109, ["A1", "A8", "B5", "C4"], ["D4", "D5"]),
  },
  {
    id: "aurelia-sessions", name: "Aurelia Sessions", artist: "The Aurelia Quartet",
    date: "2027-04-03", time: "7:30 PM", venue: "Pentas 2", location: "Kuala Lumpur",
    genre: "Jazz", price: 89, image: "/assets/aurelia.webp",
    description: "An evening of original modern jazz with the Aurelia Quartet, featuring a warm acoustic set in an intimate theatre.",
    sections: seating(89, ["A4", "A5"], ["D2"]),
  },
];

export const concerts = catalog.map((concert) => ({
  ...concert,
  available: concert.sections.reduce((sum, section) => (
    sum + section.rows.flat().length - section.unavailable.length
  ), 0),
}));

export const drinks = [
  { id: "citrus-static", name: "Citrus Static", category: "Mocktails", description: "Lime, mint, and sparkling soda.", price: 15, image: "/assets/citrus.webp" },
  { id: "violet-hour", name: "Violet Hour", category: "Mocktails", description: "Hibiscus, wild berry, and a squeeze of lemon.", price: 18, image: "/assets/violet.webp" },
  { id: "night-shift", name: "Night Shift Cold Brew", category: "Coffee", description: "Double-shot cold brew over ice.", price: 14, image: "/assets/coffee.webp" },
  { id: "loaded-nachos", name: "Loaded Nachos", category: "Food", description: "Corn chips, nacho cheese, salsa, and jalapeños.", price: 22, image: "/assets/nachos.webp" },
];

export const defaultListings = [
  {
    id: "resale-neon-a3", concertId: "neon-after-hours", event: "Neon After Hours", venue: "Zepp Kuala Lumpur",
    date: "2027-02-13", seat: "Floor A · Row A · Seat 3", seatKey: "floor:A3",
    price: 159, image: "/assets/neon.webp", owner: "demo",
  },
  {
    id: "resale-orbit-e4", concertId: "echoes-in-orbit", event: "Echoes in Orbit", venue: "Axiata Arena",
    date: "2027-03-06", seat: "Balcony B · Row E · Seat 4", seatKey: "balcony:E4",
    price: 150, image: "/assets/orbit.webp", owner: "demo",
  },
];
