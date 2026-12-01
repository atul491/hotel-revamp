import { createContext, useContext, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Ban, Bath, BedDouble, ConciergeBell, Flower2, Footprints, Hammer, Heart, IdCard, Info, Languages, Leaf,
  LogIn, PawPrint, Plug, Shield, Sun, Trees, Umbrella, Users, Utensils, Wallet, Waves, Wifi, Star, Check, X,
  Car, Coffee, GlassWater, Wine, Dumbbell, Clock, Zap, Soup, BedSingle, Sparkles, LogOut, Image as ImageIcon, MapPin, Ruler, ChevronLeft, ChevronRight,
} from "lucide-react";
import { useDesign } from "./design";

export const ICONS = {
  ban: Ban, bath: Bath, bed: BedDouble, concierge: ConciergeBell, flower: Flower2, footprints: Footprints,
  hammer: Hammer, heart: Heart, idcard: IdCard, info: Info, languages: Languages, leaf: Leaf, login: LogIn,
  paw: PawPrint, plug: Plug, shield: Shield, sun: Sun, trees: Trees, umbrella: Umbrella, users: Users,
  utensils: Utensils, wallet: Wallet, waves: Waves, wifi: Wifi,
  car: Car, coffee: Coffee, water: GlassWater, wine: Wine, dumbbell: Dumbbell, clock: Clock, zap: Zap,
  soup: Soup, roomonly: BedSingle, sparkles: Sparkles, logout: LogOut, ruler: Ruler,
};

// ─── Amenities as icons (same icon set and stroke as the detail page) ───
const AMENITY_RULES = [
  [/breakfast \+ dinner|half board|\bhb\b/i, "soup", "Breakfast + Dinner"],
  [/all inclusive/i, "soup", "All inclusive"],
  [/breakfast|\bbb\b/i, "utensils", "Breakfast"],
  [/room only|\bro\b/i, "roomonly", "Room only"],
  [/wifi/i, "wifi", "Free WiFi"],
  [/parking/i, "car", "Parking"],
  [/welcome drink/i, "wine", "Welcome drink"],
  [/coffee|tea/i, "coffee", "Coffee and tea"],
  [/water/i, "water", "Drinking water"],
  [/pool|beach/i, "waves", null],
  [/fitness|gym/i, "dumbbell", "Fitness centre"],
  [/early check-in|express check-in/i, "login", null],
  [/late check-?in/i, "clock", "Late check-in"],
  [/late check-?out/i, "logout", "Late check-out"],
  [/spa/i, "flower", "Spa"],
  [/honeymoon/i, "heart", "Honeymoon set-up"],
  [/rooftop/i, "sun", "Rooftop access"],
];
export function amenityIcon(label) {
  const hit = AMENITY_RULES.find(([re]) => re.test(label));
  return { icon: hit?.[1] || "sparkles", label: hit?.[2] || label };
}

export function AmenityIcons({ items, size = 15, well = true, max, onMore }) {
  const seen = new Set();
  const list = items.map((x) => ({ ...amenityIcon(x), raw: x })).filter((a) => !seen.has(a.raw) && seen.add(a.raw));
  const shown = max && list.length > max + 1 ? list.slice(0, max) : list; // never "+1 more"
  const rest = list.slice(shown.length);
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      {shown.map((a) => (
        <span key={a.raw} title={a.raw} aria-label={a.raw}
          className={`inline-flex items-center justify-center text-sub ${well ? "w-6 h-6 bg-surface" : ""}`}
          style={well ? { borderRadius: "var(--rw)" } : undefined}>
          <Ico name={a.icon} size={size} />
        </span>
      ))}
      {rest.length > 0 && (
        <button type="button" onClick={(e) => { if (onMore) { e.stopPropagation(); onMore(); } }}
          title="See all amenities" className="h-6 px-1.5 inline-flex items-center text-[11px] font-semibold text-sub bg-surface whitespace-nowrap hover:text-[#E31B53] hover:bg-[#FFF1F3] transition-colors"
          style={{ borderRadius: "var(--rw)" }}>
          +{rest.length} more
        </button>
      )}
    </span>
  );
}

export function Ico({ name, size = 16, ...rest }) {
  const C = ICONS[name] || Info;
  return <C size={size} strokeWidth={1.8} {...rest} />;
}

export const inr = (n) => `₹${Math.round(Math.abs(n)).toLocaleString("en-IN")}`;

export function Stars({ n, size = 13, color = "#FBBC05" }) {
  return (
    <span className="inline-flex items-center gap-[1px]">
      {Array.from({ length: n }).map((_, i) => (
        <Star key={i} size={size} fill={color} color={color} strokeWidth={0} />
      ))}
    </span>
  );
}

export function BookingB({ size = 16 }) {
  return (
    <span
      className="inline-flex items-center justify-center font-bold text-white"
      style={{ width: size, height: size, borderRadius: 3, background: "#003580", fontSize: size * 0.62 }}
    >
      B
    </span>
  );
}

const SRC = {
  sundays: { bg: "#FFE6ED", fg: "#C00840", t: "30S" },
  booking: { bg: "#003580", fg: "#fff", t: "B" },
  google: { bg: "#F4F7FE", fg: "#4285F4", t: "G" },
  tripadvisor: { bg: "#EDFBF5", fg: "#00AA6C", t: "TA" },
};
export function SourceLogo({ s, size = 18 }) {
  if (s === "sundays") return <img src={`${import.meta.env.BASE_URL}logo.png`} alt="30 Sundays" style={{ width: size, height: size, borderRadius: 4, objectFit: "contain" }} />;
  const c = SRC[s] || SRC.google;
  return (
    <span className="inline-flex items-center justify-center font-bold" style={{ width: size, height: size, borderRadius: 4, background: c.bg, color: c.fg, fontSize: size * 0.5 }}>
      {c.t}
    </span>
  );
}

export const SOURCE_NAME = { sundays: "30 Sundays", booking: "Booking.com", google: "Google", tripadvisor: "Tripadvisor" };

export function scoreColor(s) {
  return s >= 9 ? "#027A48" : s >= 8 ? "#0E9384" : "#B54708";
}

export function H2({ children, sub }) {
  return (
    <div className="mb-3">
      <h2 style={{ fontFamily: "var(--head-font)", fontSize: 18, fontWeight: 700, letterSpacing: -0.2 }}>{children}</h2>
      {sub && <p className="text-[12.5px] text-sub mt-0.5">{sub}</p>}
    </div>
  );
}

export function Card({ children, className = "", style = {} }) {
  return (
    <div className={`bg-white border border-divider ${className}`} style={{ borderRadius: "var(--r)", boxShadow: "var(--shadow)", ...style }}>
      {children}
    </div>
  );
}

export function Pill({ children, active, onClick, className = "" }) {
  return (
    <button
      onClick={onClick}
      className={`px-3 py-1.5 text-[12.5px] font-semibold border whitespace-nowrap ${className}`}
      style={{
        borderRadius: "var(--rp)",
        borderColor: active ? "var(--accent)" : "#E9EAEB",
        background: active ? "var(--accent-soft)" : "#fff",
        color: active ? "var(--accent-ink)" : "#535862",
      }}
    >
      {children}
    </button>
  );
}

export function Btn({ children, outline, className = "", onClick }) {
  return (
    <button
      onClick={onClick}
      className={`px-4 py-2.5 text-[14px] font-bold ${className}`}
      style={{
        borderRadius: "var(--rw)",
        background: outline ? "#fff" : "var(--accent)",
        color: outline ? "var(--accent)" : "#fff",
        border: "1.5px solid var(--accent)",
      }}
    >
      {children}
    </button>
  );
}

export function GoodBad({ good }) {
  return good ? <Check size={15} color="#1E7F4B" strokeWidth={2.6} /> : <X size={15} color="#B45309" strokeWidth={2.6} />;
}

// ─── Who is looking ───
// "seller" shows IB-only data (supplier, cost, margin...). "customer" never does.
export const ViewCtx = createContext({ mode: "customer", sources: false });
export const useView = () => useContext(ViewCtx);

export function SellerNote({ items }) {
  const { mode } = useView();
  const { picks } = useDesign();
  if (mode !== "seller" || !items?.length) return null;
  if (picks.seller === "panel") return null; // gathered in SellerPanel instead
  if (picks.seller === "hover")
    return (
      <div className="flex flex-wrap gap-1 mt-2">
        {items.map(([k, v]) => (
          <span key={k} title={`${k}: ${v}`} className="text-[10.5px] px-1.5 py-0.5 rounded bg-[#F2F4F7] text-[#475467] cursor-help">
            {k}
          </span>
        ))}
      </div>
    );
  return (
    <div className="mt-2 border border-dashed border-[#98A2B3] bg-[#F9FAFB] rounded-md px-2.5 py-1.5 text-[11.5px] text-[#475467] flex flex-wrap gap-x-3 gap-y-0.5">
      <span className="font-bold text-[#344054]">Seller</span>
      {items.map(([k, v]) => (
        <span key={k}>
          {k}: <b className="text-[#101828]">{v}</b>
        </span>
      ))}
    </div>
  );
}

const SRC_STYLE = {
  ib: { bg: "#E6F7F5", fg: "#00857A", t: "IB" },
  app: { bg: "#FFE6ED", fg: "#C00840", t: "App" },
  both: { bg: "#EEF4FF", fg: "#3538CD", t: "IB + App" },
};
export function DataSource({ s }) {
  const { sources } = useView();
  if (!sources) return null;
  const c = SRC_STYLE[s];
  return (
    <span className="ml-2 align-middle text-[10px] font-bold px-1.5 py-0.5 rounded" style={{ background: c.bg, color: c.fg }}>
      {c.t}
    </span>
  );
}

// ─── The only badge next to a hotel's name: shown when 30 Sundays has a contract ───
export function ContractedBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-md px-1.5 py-[2px] text-[10px] font-bold tracking-wide align-middle whitespace-nowrap"
      style={{ background: "#E6F7F5", color: "#00857A", border: "1px solid #B7E6E0" }} title="30 Sundays has a contract with this hotel">
      © CONTRACTED
    </span>
  );
}

// ─── Show Images | Show on Map, at the right of the name line on the detail page ───
export function DetailLinks({ onImages, mapUrl }) {
  const cls = "text-[14px] font-medium flex items-center gap-1.5 hover:underline whitespace-nowrap";
  return (
    <div className="flex items-center flex-wrap gap-x-3 gap-y-1 min-w-0" style={{ color: "#E31B53" }}>
      <button type="button" onClick={onImages} className={cls}><ImageIcon size={15} /> Show Images</button>
      {mapUrl && (
        <>
          <span className="text-[#414651]">|</span>
          {/* Opens Google Maps in a new tab, as the live IB does. */}
          <a href={mapUrl} target="_blank" rel="noopener noreferrer" className={cls} onClick={(e) => e.stopPropagation()}>
            <MapPin size={15} /> Show on Map
          </a>
        </>
      )}
    </div>
  );
}


// ─── Photo viewer: a clicked photo opens big, on the same screen, with arrows, categories and thumbnails ───
// photos: [{ url, category? }] or plain URLs (Trailix photos have no caption). Rendered into <body> so it sits above any panel or map.
export function PhotoViewer({ photos, start = 0, title, onClose }) {
  const list = photos.map((p) => (typeof p === "string" ? { url: p } : p));
  const cats = [...new Set(list.map((p) => p.category).filter(Boolean))];
  const [cat, setCat] = useState("All");
  const shown = cat === "All" ? list : list.filter((p) => p.category === cat);
  const [i, setI] = useState(Math.min(start, list.length - 1));
  const at = Math.min(i, shown.length - 1);
  const p = shown[at] || list[0];
  const go = (d) => setI((at + d + shown.length) % shown.length);
  const strip = useRef(null);
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") { e.stopImmediatePropagation(); e.stopPropagation(); onClose(); } // only the viewer closes
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });
  useEffect(() => { strip.current?.querySelector(`[data-i="${at}"]`)?.scrollIntoView({ block: "nearest", inline: "center" }); }, [at, cat]);
  return createPortal(
    <div data-modal="photos" className="fixed inset-0 z-[200] bg-black/90 flex flex-col text-white" onClick={onClose} style={{ fontFamily: "Figtree, Inter, system-ui, sans-serif" }}>
      <div className="flex items-center gap-3 px-5 py-3 shrink-0" onClick={(e) => e.stopPropagation()}>
        {title && <b className="text-[15px] truncate">{title}</b>}
        <span className="text-[13px] text-white/70 shrink-0">{at + 1} / {shown.length}</span>
        {cats.length > 1 && (
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar mx-2">
            {["All", ...cats].map((c) => (
              <button key={c} onClick={() => { setCat(c); setI(0); }} className="px-3 py-1 text-[12.5px] font-semibold rounded-full whitespace-nowrap border"
                style={cat === c ? { background: "#fff", color: "#181D27", borderColor: "#fff" } : { borderColor: "rgba(255,255,255,.35)", color: "#fff" }}>
                {c} {c === "All" ? list.length : list.filter((x) => x.category === c).length}
              </button>
            ))}
          </div>
        )}
        <button onClick={onClose} aria-label="Close photos" className="ml-auto w-9 h-9 rounded-full hover:bg-white/15 flex items-center justify-center shrink-0"><X size={20} /></button>
      </div>
      <div className="flex-1 min-h-0 relative flex items-center justify-center px-16" onClick={(e) => e.stopPropagation()}>
        <img src={p.url} alt="" className="max-w-full max-h-full object-contain rounded-lg select-none" />
        {p.category && <div className="absolute bottom-3 left-1/2 -translate-x-1/2 text-[12.5px] bg-black/60 px-3 py-1 rounded-full">{p.category}</div>}
        {shown.length > 1 && (
          <>
            <button onClick={() => go(-1)} aria-label="Previous photo" className="absolute left-4 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/90 text-[#181D27] hover:bg-white flex items-center justify-center"><ChevronLeft size={22} /></button>
            <button onClick={() => go(1)} aria-label="Next photo" className="absolute right-4 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/90 text-[#181D27] hover:bg-white flex items-center justify-center"><ChevronRight size={22} /></button>
          </>
        )}
      </div>
      {shown.length > 1 && (
        <div ref={strip} className="shrink-0 flex gap-2 px-5 py-3 overflow-x-auto no-scrollbar justify-start" onClick={(e) => e.stopPropagation()}>
          {shown.map((x, k) => (
            <button key={k} data-i={k} onClick={() => setI(k)} className="shrink-0 w-[84px] h-[60px] rounded-md overflow-hidden" style={{ outline: k === at ? "2px solid #fff" : "none", opacity: k === at ? 1 : 0.6 }}>
              <img src={x.url} alt="" className="w-full h-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>,
    document.body,
  );
}


// ─── Photos grouped the way Trailix stores them ───
// A Trailix photo has no category or caption; it only belongs to the hotel, one of its rooms,
// or a dining outlet. So the groups are: Hotel, each room by name, and Dining.
const bare = (u) => (u || "").split("?")[0];
export function galleryPhotos(h) {
  const roomOf = new Map();
  (h.rooms || []).forEach((r) => (r.images || []).forEach((u) => { if (!roomOf.has(bare(u))) roomOf.set(bare(u), r.name); }));
  const seen = new Set();
  const out = [];
  (h.photos || []).forEach((p) => {
    const k = bare(p.url);
    if (seen.has(k)) return;
    seen.add(k);
    out.push({ url: p.url, category: roomOf.get(k) || (p.category === "Dining" ? "Dining" : "Hotel") });
  });
  (h.rooms || []).forEach((r) => (r.images || []).forEach((u) => {
    if (seen.has(bare(u))) return;
    seen.add(bare(u));
    out.push({ url: u, category: r.name });
  }));
  // Hotel first, then each room in its own order, then Dining.
  const rank = (c) => (c === "Hotel" ? -1 : c === "Dining" ? 1e3 : (h.rooms || []).findIndex((r) => r.name === c));
  return out.map((p, i) => [p, i]).sort((a, b) => rank(a[0].category) - rank(b[0].category) || a[1] - b[1]).map(([p]) => p);
}
export const galleryIndex = (list, url) => Math.max(0, list.findIndex((p) => bare(p.url) === bare(url)));
