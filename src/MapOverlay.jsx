import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { X, ChevronDown, ChevronLeft, Check, MapPin, CalendarDays, Search } from "lucide-react";
import { inr } from "./kit";
import { PLACES, KINDS, nearest, fmtKm, findPlace, placeName, span, tripText, trip } from "./data/places";
import { PlacePicker, clearNear } from "./blocks/NearPlace";
import { PriceRange, CURATION_OPTS, EXPERIENCE_OPTS } from "./blocks/screen";
import HotelPage from "./HotelPage";
import RoomPage from "./RoomPage";

// ─── Hotels on a map (Booking.com / MakeMyTrip style) ───
//
// Two modes:
//  • Overview: every hotel as a price pin, every place around the city, and the
//    hotel list on the left.
//  • A hotel picked (from the list or its pin, or the one already selected for this
//    city when the map opens): the list stays, the hotel's detail page opens beside
//    it, the map shows only that hotel, and every place becomes a pill with its
//    road distance and time from the hotel.
// Tiles come from OpenStreetMap, so no API key is needed.

const NAVY = "#181e4c";
const PINK = "#fd014f";
const ORDER = ["airport", "meeting", "transit", "food", "activity"];

const GLYPH = {
  airport: '<path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"/>',
  transit: '<path d="M4 16c0 .88.39 1.67 1 2.22V20a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1v-1h8v1a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1v-1.78c.61-.55 1-1.34 1-2.22V6c0-3.5-3.58-4-8-4s-8 .5-8 4v10zm3.5 1a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm9 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm1.5-6H6V6h12v5z"/>',
  meeting: '<path d="M12 2a7 7 0 0 0-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 0 0-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z"/>',
  activity: '<path d="M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.2 5.9 20.6l1.4-6.8L2.2 9.1l6.9-.8z"/>',
  food: '<path d="M11 2v8a3 3 0 0 1-2 2.8V22H7v-9.2A3 3 0 0 1 5 10V2h2v7h1V2h1v7h1V2h1zm6 0c1.7 0 3 1.8 3 4v6h-2v10h-2V2h1z"/>',
};
const glyph = (kind, size = 14, fill = "#fff") => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="${fill}">${GLYPH[kind]}</svg>`;
function placeIcon(kind) {
  return L.divIcon({
    className: "",
    iconSize: [26, 26],
    iconAnchor: [13, 13],
    popupAnchor: [0, -12],
    html: `<div class="hr-poi" style="background:${KINDS[kind].colour}">${glyph(kind)}</div>`,
  });
}
function pin(label, cls) {
  return L.divIcon({ className: "", iconSize: null, iconAnchor: [0, 0], html: `<div class="hr-pin ${cls}">${label}</div>` });
}
const lowest = (h) => h.rooms.flatMap((r) => r.rates).sort((a, b) => a.pricing.selling_price - b.pricing.selling_price)[0];
const placeKey = (p) => `${p.kind}|${p.name}`;
// Hover card for a place: name, kind, a one-line "what it is / famous for", and the distance when measured from a hotel.
function tipHtml(p, d) {
  const k = KINDS[p.kind];
  return `<div class="hr-tipcard"><b>${p.name.replace(/^Meeting point · /, "")}</b>`
    + `<span class="hr-tipkind" style="color:${k.colour}">${k.label.replace(/s$/, "")}${p.trailix ? " · Trailix activity" : ""}</span>`
    + (p.about ? `<span class="hr-tipabout">${p.about}</span>` : "")
    + (d && d.km != null ? `<span class="hr-tipdist">${tripText(d)} · ${fmtKm(d.km)} from the hotel${d.via ? ` (fast boat from ${d.via})` : ""}${d.road ? "" : " · straight line"}</span>` : "")
    + `</div>`;
}

// Side panels as a share of the map width: list 20%, details 25% (45% together), the rest is map.
const LIST_W = "20%";
const DETAIL_W = "25%";
const TYPE_OPTS = ["Private", "SIC"];
const SHORT = { airport: "Airport", transit: "Metro / bus stand", meeting: "Meeting", activity: "Activities", food: "Food" };
const toggle = (arr, x) => (arr.includes(x) ? arr.filter((y) => y !== x) : [...arr, x]);

export default function MapOverlay({ city, centre, hotels, cityHotels = hotels, ctx, onClose, onDone, filters, setFilters, priceRange }) {
  const box = useRef(null);
  const mapRef = useRef(null);
  const pinLayer = useRef(null);
  const lineLayer = useRef(null);
  const placeLayers = useRef({});
  const placeMarkers = useRef([]);
  const listRef = useRef(null);
  const barRef = useRef(null);
  const [barH, setBarH] = useState(52); // bottom bar height: it can wrap onto two lines on smaller screens
  useEffect(() => {
    const el = barRef.current;
    if (!el) return;
    const fit = () => setBarH(el.offsetHeight);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const detailRef = useRef(null);
  const [show, setShow] = useState(Object.fromEntries(Object.keys(KINDS).map((k) => [k, true])));
  // Open focused on the hotel already selected for this city, if it is in the list.
  const [focusId, setFocusId] = useState(() => (hotels.some((h) => h.id === ctx.currentId && h.coords) ? ctx.currentId : null));
  const [picked, setPicked] = useState(null); // place pill clicked on the map
  const [room, setRoom] = useState(null); // room open in the detail panel: { roomId, rateId }
  const focus = hotels.find((h) => h.id === focusId && h.coords) || null;
  // "Near a place" (overview only): any landmark, activity, food place or stop, plus a radius (0 = any distance).
  // Shared with the list's filters: the list already arrives filtered, sorted and with each hotel's distance.
  const anchor = findPlace(city, filters?.near);
  const radius = filters?.nearR || 0;
  // Hotel search on the map: by name, within this city's hotels; the list and the pins both follow it.
  const [q, setQ] = useState("");
  useEffect(() => setQ(""), [city]);
  const nearList = useMemo(() => {
    const term = q.trim().toLowerCase();
    const hs = hotels.filter((h) => h.coords && (!term || h.name.toLowerCase().includes(term)));
    return anchor ? [...hs].sort((a, b) => (a.near?.km ?? 1e9) - (b.near?.km ?? 1e9)) : hs;
  }, [hotels, anchor, q]);

  // A filter that hides the focused hotel drops back to the overview.
  useEffect(() => { if (focusId && !focus) setFocusId(null); }, [focusId, focus]);
  useEffect(() => { setPicked(null); setRoom(null); }, [focusId]);

  // Every place around the focused hotel, nearest first, per kind.
  const around = useMemo(() => {
    if (!focus) return {};
    return Object.fromEntries(ORDER.map((k) => [k, nearest(city, k, focus.coords, 99)]));
  }, [focus, city]);

  // ─── Map, tiles, city centre, place layers: once per city ───
  useEffect(() => {
    const map = L.map(box.current, { zoomControl: false, attributionControl: true }).setView([centre.lat, centre.lng], 14);
    L.control.zoom({ position: "topright" }).addTo(map);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map);
    L.marker([centre.lat, centre.lng], {
      icon: L.divIcon({ className: "", iconSize: null, iconAnchor: [0, 0], html: `<div class="hr-centre"><svg viewBox="0 0 24 24" width="28" height="28"><path d="M12 2a7 7 0 0 0-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 0 0-7-7z" fill="#D70143" stroke="#fff" stroke-width="1.5"/><circle cx="12" cy="9" r="2.6" fill="#fff"/></svg><b>${city} centre</b></div>` }),
      interactive: false,
      zIndexOffset: -100,
    }).addTo(map);
    placeLayers.current = {};
    placeMarkers.current = [];
    Object.keys(KINDS).forEach((kind) => {
      const g = L.layerGroup();
      (PLACES[city] || []).filter((p) => p.kind === kind).forEach((p) => {
        const mk = L.marker([p.lat, p.lng], { icon: placeIcon(kind), zIndexOffset: -50 });
        placeMarkers.current.push({ mk, p });
        mk.bindTooltip(tipHtml(p), { direction: "top", offset: [0, -12], className: "hr-tip" })
          .bindPopup(`<div class="hr-poi-pop"><b>${p.name}</b><span style="color:${KINDS[kind].colour}">${KINDS[kind].label}</span></div>`, { closeButton: false })
          .addTo(g);
      });
      placeLayers.current[kind] = g;
      g.addTo(map);
    });
    lineLayer.current = L.layerGroup().addTo(map);
    pinLayer.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    setTimeout(() => map.invalidateSize(), 50);
    return () => { map.remove(); mapRef.current = null; };
  }, [city, centre]);

  // Hover cards on the city's places: once a hotel is picked, they also say how far it is from that hotel.
  useEffect(() => {
    placeMarkers.current.forEach(({ mk, p }) => mk.setTooltipContent(tipHtml(p, focus ? trip(focus.coords, p) : null)));
  }, [focus, city]);

  // Legend toggles; once a hotel is picked the places are drawn as pills instead.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    Object.entries(placeLayers.current).forEach(([kind, g]) => {
      if (show[kind] && !focus) { if (!map.hasLayer(g)) g.addTo(map); } else if (map.hasLayer(g)) map.removeLayer(g);
    });
  }, [show, city, focus]);

  // ─── Hotel price pins: the focused one stands out, the rest fade ───
  useEffect(() => {
    const layer = pinLayer.current;
    if (!layer) return;
    layer.clearLayers();
    (focusId ? hotels : nearList).forEach((h) => {
      if (!h.coords) return;
      if (focusId && h.id !== focusId) return; // at hotel level, other hotels and their prices go
      const total = lowest(h).pricing.selling_price * ctx.nights;
      const isFocus = h.id === focusId;
      const cls = isFocus ? "hr-pin-focus" : focusId ? "hr-pin-dim" : h.id === ctx.currentId ? "hr-pin-sel" : "";
      const icon = isFocus
        ? L.divIcon({ className: "", iconSize: null, iconAnchor: [0, 0], html: `<div class="hr-hotel"><span class="hr-hotel-ico"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 4v16"/><path d="M2 8h18a2 2 0 0 1 2 2v10"/><path d="M2 17h20"/><path d="M6 8v9"/></svg></span><span class="hr-hotel-txt"><small>Your hotel</small><b>${h.name}</b></span></div>` })
        : pin(isFocus ? `★ ${h.name}` : h.near && !focusId ? `${inr(total)}<span class="hr-pin-km">${fmtKm(h.near.km)}</span>` : inr(total), cls);
      L.marker([h.coords.lat, h.coords.lng], { icon, zIndexOffset: isFocus ? 2000 : h.id === ctx.currentId ? 1000 : 0 })
        .on("click", () => setFocusId(h.id))
        .addTo(layer);
    });
  }, [hotels, nearList, focusId, ctx.nights, ctx.currentId, city]);

  // ─── Lines from the focused hotel, and where the camera goes ───
  useEffect(() => {
    const map = mapRef.current, layer = lineLayer.current;
    if (!map || !layer) return;
    layer.clearLayers();
    // Keep pins clear of the panels: measure where the last open panel ends.
    const edge = (el) => (el ? el.offsetLeft + el.offsetWidth + 24 : 0);
    const padL = Math.max(edge(listRef.current), focus ? edge(detailRef.current) : 0) || 372;
    if (!focus) {
      let pts = [[centre.lat, centre.lng], ...hotels.filter((h) => h.coords).map((h) => [h.coords.lat, h.coords.lng])];
      if (anchor) {
        const a = [anchor.lat, anchor.lng], c = KINDS[anchor.kind].colour;
        if (radius) L.circle(a, { radius, color: c, weight: 1.5, fillColor: c, fillOpacity: 0.08, dashArray: "4 4", interactive: false }).addTo(layer);
        L.marker(a, { zIndexOffset: 1500, icon: L.divIcon({ className: "", iconSize: null, iconAnchor: [0, 0], html: `<div class="hr-anchor" style="background:${c}">${glyph(anchor.kind, 13)}<span>${anchor.name.replace(/^Meeting point · /, "")}</span></div>` }) }).addTo(layer);
        nearList.forEach((h) => L.polyline([a, [h.coords.lat, h.coords.lng]], { color: c, weight: 1.5, opacity: 0.6, dashArray: "3 5", interactive: false }).addTo(layer));
        pts = [a, ...nearList.map((h) => [h.coords.lat, h.coords.lng])];
        if (radius) { const b = L.latLng(a).toBounds(radius * 2); pts.push([b.getNorth(), b.getEast()], [b.getSouth(), b.getWest()]); }
      }
      // Wait a tick so the map knows its real size before framing.
      const t = setTimeout(() => { map.invalidateSize(); if (pts.length > 1) map.fitBounds(pts, { paddingTopLeft: [padL, 40], paddingBottomRight: [200, 90], maxZoom: 15 }); }, 80);
      return () => clearTimeout(t);
    }
    const from = [focus.coords.lat, focus.coords.lng];
    // Meeting points keep their label, so "Sampalan Harbour" the bus stand and the meeting point never look alike.
    const nameOf = (p) => (p.kind === "meeting" ? p.name : p.name.replace(/^Meeting point · /, ""));
    // ─── Map screen: one pill per place (icon, name, distance · time), no lines ───
    // Pills that would overlap a nearer one shrink to just their icon (hover still tells all);
    // this is recomputed whenever the map zooms or moves.
    function drawPills(list, target) {
      const order = [...list].sort((a, b) => (target && placeKey(b) === placeKey(target)) - (target && placeKey(a) === placeKey(target)) || a.km - b.km);
      const ms = order.map((p) => {
        const on = !!target && placeKey(p) === placeKey(target);
        const m = L.marker([p.lat, p.lng], {
          zIndexOffset: on ? 1500 : 800 - Math.round(p.km * 10),
          icon: L.divIcon({ className: "", iconSize: null, iconAnchor: [0, 0], html: `<div class="hr-pill${on ? " hr-pill-on" : ""}" style="--c:${KINDS[p.kind].colour}"><i>${glyph(p.kind, 15)}</i><span><b>${nameOf(p)}</b><em>${fmtKm(p.km)} · ${span(p)}</em></span></div>` }),
        }).bindTooltip(tipHtml(p, p), { direction: "top", offset: [0, -16], className: "hr-tip" })
          .on("click", () => setPicked(on ? null : placeKey(p))).addTo(layer);
        return m;
      });
      const layout = () => {
        const placed = [];
        ms.forEach((m) => {
          const el = m.getElement()?.firstElementChild;
          if (!el) return;
          el.classList.remove("hr-pill-mini");
          const r = el.getBoundingClientRect();
          const hit = placed.some((q) => !(r.right < q.left || r.left > q.right || r.bottom < q.top || r.top > q.bottom));
          if (hit) { el.classList.add("hr-pill-mini"); placed.push(el.getBoundingClientRect()); } else placed.push(r);
        });
      };
      map.on("zoomend moveend", layout);
      setTimeout(layout, 150);
      cleanups.push(() => map.off("zoomend moveend", layout));
    }
    const cleanups = [];

    // Every place of each kind that is switched on in the bottom bar.
    const drawn = ORDER.flatMap((k) => around[k] || []).filter((p) => show[p.kind]);
    const target = picked ? Object.values(around).flat().find((p) => placeKey(p) === picked) : null;
    drawPills(drawn, target);
    // Frame everything drawn except the airport (it is far); a picked row frames just that pair.
    const near = drawn.filter((p) => p.kind !== "airport");
    const pts = [from, ...(target ? [[target.lat, target.lng]] : near.map((p) => [p.lat, p.lng]))];
    const tm = setTimeout(() => { map.invalidateSize(); map.fitBounds(pts, { paddingTopLeft: [padL, 60], paddingBottomRight: [200, 100], maxZoom: target ? 15 : 16 }); }, 80);
    return () => { clearTimeout(tm); cleanups.forEach((f) => f()); };
  }, [focus, around, picked, hotels, centre, show, anchor, radius, nearList]);

  useEffect(() => {
    const onKey = (e) => { if (e.key !== "Escape" || document.querySelector("[data-modal]")) return; if (focusId) setFocusId(null); else onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, focusId]);

  const shown = hotels.filter((h) => h.coords);
  const roomObj = focus && room ? focus.rooms.find((r) => r.id === room.roomId) : null;
  // The hotel page reads its own room choice from ctx, the same way the list's drawer does.
  // Select inside the hotel details closes them and returns to the map's hotel list; Unselect stays.
  const focusCtx = focus ? {
    ...ctx, sel: ctx.selOf(focus), setSel: (x) => ctx.setSelFor(focus, x), open: (id) => setFocusId(id),
    book: (hh, rateId) => {
      const unselect = ctx.currentId === hh.id && (!rateId || ctx.bookedRateId === rateId);
      ctx.book(hh, rateId);
      if (!unselect) setFocusId(null);
    },
  } : ctx;

  return (
    <div className="fixed inset-0 z-[70] bg-black/50 flex items-center justify-center" onClick={onClose}>
      <div className="bg-white rounded-2xl overflow-hidden flex flex-col shadow-2xl" style={{ width: "99vw", height: "99vh" }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3 px-4 py-2.5 border-b border-divider shrink-0">
          <b className="text-[15px]">{city} on the map</b>
          {/* The stay these hotels are priced for */}
          <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-head bg-[#F2F4F7] rounded-full px-2.5 py-1 whitespace-nowrap">
            <CalendarDays size={13} className="text-sub" /> {ctx.from} – {ctx.to} · {ctx.nights} night{ctx.nights === 1 ? "" : "s"} · {ctx.rooms || 1} room{(ctx.rooms || 1) === 1 ? "" : "s"} · {ctx.adults || 2} adults
          </span>
          <span className="text-[13px] text-sub">
            {focus ? <>Details and everything around <b className="text-head">{focus.name}</b></> : <>{shown.length} hotels · pick a hotel to see what's around it</>}
          </span>
          {/* Done: only once a hotel is selected for this city (filters alone do not count) */}
          {(() => {
            const chosen = hotels.concat(cityHotels).find((h) => h.id === ctx.currentId);
            return (
              <button onClick={chosen ? () => onDone?.(chosen.id) : undefined} disabled={!chosen}
                title={chosen ? `Done: ${chosen.name} for ${ctx.from} – ${ctx.to}` : "Select a hotel first"}
                className={`ml-auto h-9 px-5 rounded-full text-[13.5px] font-bold transition-colors ${chosen ? "text-white hover:opacity-90" : "bg-[#F2F4F7] text-[#98A2B3] cursor-not-allowed"}`}
                style={chosen ? { background: "var(--accent, #E31B53)" } : undefined}>
                Done{chosen ? ` · ${chosen.name}` : ""}
              </button>
            );
          })()}
          <button onClick={onClose} className="w-9 h-9 rounded-full hover:bg-surface flex items-center justify-center" title="Close map"><X size={18} /></button>
        </div>
        <div className="flex-1 min-h-0 relative">
          <div ref={box} className="absolute inset-0" />

          {/* Left: the hotel list, always there */}
          <div ref={listRef} className="absolute left-3 top-3 z-[500] bg-white border border-divider rounded-xl shadow-lg flex flex-col overflow-hidden" style={{ bottom: barH + 12, width: LIST_W, minWidth: 220, fontFamily: "Figtree, Inter, system-ui, sans-serif" }}>
            <HotelList hotels={nearList} ctx={ctx} onPick={(id) => setFocusId(id === focusId ? null : id)} activeId={focusId} city={city} anchor={anchor} f={filters} set={setFilters} q={q} setQ={setQ} />
          </div>

          {/* Beside it: the picked hotel's detail page (and a room's page, opened from its rooms) */}
          {focus && (
            <div className="absolute top-3 z-[500] bg-white border border-divider rounded-xl shadow-lg flex flex-col overflow-hidden" ref={detailRef} style={{ bottom: barH + 12, left: `max(calc(${LIST_W} + 20px), 240px)`, width: DETAIL_W, minWidth: 300 }}>
              <div className="flex items-center gap-2 px-3 py-2 border-b border-divider shrink-0">
                {roomObj ? (
                  <>
                    <button onClick={() => setRoom(null)} title="Back to hotel" className="w-8 h-8 -ml-1 rounded-full hover:bg-surface flex items-center justify-center"><ChevronLeft size={18} /></button>
                    <div className="min-w-0">
                      <b className="text-[14px] truncate block">{roomObj.name}</b>
                      <span className="text-[12px] text-sub truncate block">{focus.name}</span>
                    </div>
                  </>
                ) : (
                  <>
                    <b className="text-[14px] truncate">{focus.name}</b>
                    <span className="text-[12px] text-sub whitespace-nowrap">from {inr(focus.ib.fromPrice)}/night</span>
                  </>
                )}
                <button onClick={() => setFocusId(null)} title="Close hotel details" className="ml-auto w-8 h-8 rounded-full hover:bg-surface flex items-center justify-center shrink-0"><X size={17} /></button>
              </div>
              <div className="flex-1 overflow-y-auto">
                {roomObj
                  ? <RoomPage h={focus} room={roomObj} ctx={focusCtx} highlightRateId={room.rateId} onOpenHotel={() => setRoom(null)} sell />
                  : <HotelPage key={focus.id} h={focus} ctx={focusCtx} noSeller onOpenRoom={(roomId, rateId) => setRoom({ roomId, rateId })} />}
              </div>
            </div>
          )}

          {filters && <FilterBar barRef={barRef} f={filters} set={setFilters} range={priceRange} count={focus ? shown.length : nearList.length} show={show} setShow={setShow} cityHotels={cityHotels} cityName={city} />}
        </div>
      </div>
      <style>{`
        .hr-pin { transform: translate(-50%, -100%); background: ${NAVY}; color: #fff; font: 600 13px/1 Figtree, Inter, system-ui, sans-serif; padding: 7px 10px; border-radius: 8px; white-space: nowrap; box-shadow: 0 2px 8px rgba(15,23,42,.35); position: relative; cursor: pointer; transition: opacity .15s; }
        .hr-pin::after { content: ""; position: absolute; left: 50%; bottom: -6px; transform: translateX(-50%); border: 6px solid transparent; border-top-color: ${NAVY}; border-bottom: 0; }
        .hr-pin:hover { background: ${PINK}; opacity: 1; } .hr-pin:hover::after { border-top-color: ${PINK}; }
        .hr-pin-sel { background: ${PINK}; outline: 2px solid #fff; } .hr-pin-sel::after { border-top-color: ${PINK}; }
        .hr-pin-dim { opacity: .45; font-size: 12px; padding: 5px 8px; }
        .hr-pin-focus { background: rgba(253,1,79,.72); font-size: 11.5px; font-weight: 700; padding: 4px 8px; border-radius: 6px; outline: 1.5px solid rgba(255,255,255,.9); box-shadow: 0 2px 8px rgba(253,1,79,.3); backdrop-filter: blur(1px); } .hr-pin-focus::after { border-top-color: rgba(253,1,79,.72); }
        .hr-pin-km { margin-left: 6px; padding-left: 6px; border-left: 1px solid rgba(255,255,255,.35); font-weight: 500; font-size: 11.5px; opacity: .9; }
        .hr-anchor { transform: translate(-13px, -13px); display: inline-flex; align-items: center; gap: 5px; color: #fff; font: 700 12px/1 Figtree, Inter, system-ui, sans-serif; padding: 6px 10px 6px 7px; border-radius: 999px; border: 2px solid #fff; box-shadow: 0 2px 8px rgba(15,23,42,.35); white-space: nowrap; }
        .z-\\[70\\] .leaflet-bottom { bottom: ${barH}px; }
        .hr-hotel { transform: translate(-22px, -22px); display: flex; align-items: center; gap: 8px; padding: 4px 14px 4px 4px; background: ${NAVY}; border-radius: 999px; border: 2.5px solid #fff; box-shadow: 0 0 0 4px rgba(24,30,76,.18), 0 4px 12px rgba(24,30,76,.45); white-space: nowrap; font-family: Figtree, Inter, system-ui, sans-serif; }
        .hr-hotel-ico { width: 34px; height: 34px; border-radius: 50%; background: #FDB022; display: flex; align-items: center; justify-content: center; }
        .hr-hotel-ico svg { stroke: ${NAVY}; }
        .hr-hotel-txt { display: flex; flex-direction: column; line-height: 1.15; color: #fff; }
        .hr-hotel-txt small { font-size: 9.5px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: #FDB022; }
        .hr-hotel-txt b { font-size: 13.5px; font-weight: 700; }
        .hr-pill { transform: translate(-17px, -50%); display: flex; align-items: center; gap: 8px; padding: 3px 12px 3px 3px; background: #fff; border-radius: 999px; box-shadow: 0 2px 10px rgba(15,23,42,.18); white-space: nowrap; cursor: pointer; font-family: Figtree, Inter, system-ui, sans-serif; border: 1.5px solid transparent; transition: box-shadow .15s; }
        .hr-pill i { width: 30px; height: 30px; flex: none; border-radius: 50%; background: var(--c); display: flex; align-items: center; justify-content: center; }
        .hr-pill span { display: flex; flex-direction: column; line-height: 1.2; }
        .hr-pill b { font-size: 12.5px; font-weight: 700; color: #181D27; max-width: 170px; overflow: hidden; text-overflow: ellipsis; }
        .hr-pill em { font-style: normal; font-size: 11px; color: #667085; }
        .hr-pill:hover { box-shadow: 0 4px 14px rgba(15,23,42,.28); z-index: 1; }
        .hr-pill-on { border-color: var(--c); box-shadow: 0 0 0 3px color-mix(in srgb, var(--c) 25%, transparent), 0 4px 14px rgba(15,23,42,.25); }
        .hr-pill-mini { padding: 3px; gap: 0; }
        .hr-pill-mini span { display: none; }
        .hr-pill-mini i { width: 24px; height: 24px; }
        .hr-tipcard { display: flex; flex-direction: column; gap: 2px; width: 230px; white-space: normal; }
        .hr-tipkind { font-size: 10.5px; font-weight: 700; text-transform: uppercase; letter-spacing: .03em; }
        .hr-tipabout { color: #475467; font-size: 12px; line-height: 1.35; }
        .hr-tipdist { color: #181e4c; font-weight: 700; font-size: 11.5px; margin-top: 1px; }
        .hr-tip { font: 12px/1.35 Figtree, Inter, system-ui, sans-serif; padding: 5px 8px; border-radius: 8px; }
        .hr-centre { transform: translate(-14px, -28px); display: flex; flex-direction: column; align-items: center; gap: 2px; font: 700 12px/1 Figtree, Inter, system-ui, sans-serif; color: #D70143; white-space: nowrap; filter: drop-shadow(0 2px 3px rgba(15,23,42,.35)); }
        .hr-centre b { background: rgba(255,255,255,.95); padding: 3px 8px; border-radius: 999px; }
        .leaflet-popup-content-wrapper { border-radius: 10px; padding: 0; overflow: hidden; } .leaflet-popup-content { margin: 0; }
        .hr-poi { width: 26px; height: 26px; border-radius: 50%; border: 2px solid #fff; box-shadow: 0 1px 4px rgba(15,23,42,.35); display: flex; align-items: center; justify-content: center; cursor: pointer; }
        .hr-poi-pop { font: 12.5px/1.3 Figtree, Inter, system-ui, sans-serif; padding: 8px 10px; display: flex; flex-direction: column; gap: 2px; } .hr-poi-pop span { font-size: 11px; font-weight: 600; }
      `}</style>
    </div>
  );
}

// ─── Overview panel: the hotels on the map ───

const PAGE = 4; // hotels per page in the map list; See More loads the next ones

function HotelList({ hotels, ctx, onPick, activeId, city, anchor, f, set, q, setQ }) {
  const name = (p) => placeName(p);
  const [limit, setLimit] = useState(PAGE);
  useEffect(() => setLimit(PAGE), [q, city, hotels.length]);
  const shownHotels = hotels.slice(0, limit);
  return (
    <>
      <div className="px-3 py-2.5 border-b border-divider shrink-0">
        <div className="text-[14px] font-bold">Hotels on the map</div>
        <div className="text-[12px] text-sub">Pick one to open its details beside the list and see what's around it</div>
        {/* Search the hotels in this city by name */}
        <div className="mt-2.5 relative">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: "#E31B53" }} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search hotels..." aria-label="Search hotels"
            className="w-full h-10 rounded-lg border border-divider pl-9 pr-8 text-[13px] outline-none focus:border-[#98A2B3]" />
          {q && <button onClick={() => setQ("")} aria-label="Clear search" className="absolute right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-[#D0D5DD] text-white flex items-center justify-center"><X size={11} strokeWidth={3} /></button>}
        </div>
        <div className="mt-2 flex items-center gap-2 flex-wrap">
          <span className="text-[12.5px] text-sub">{hotels.length} hotel{hotels.length === 1 ? "" : "s"}</span>
          {q && (
            <span className="inline-flex items-center gap-1 text-[12px] font-medium border border-divider bg-[#F9FAFB] rounded px-2 py-0.5">
              Search: {q} <button onClick={() => setQ("")} aria-label="Remove search"><X size={12} /></button>
            </span>
          )}
          {(q || f?.near) && (
            <button onClick={() => { setQ(""); if (f?.near) set(clearNear(f)); }} className="ml-auto h-7 px-3 rounded-full border text-[12px] font-bold" style={{ borderColor: "#E31B53", color: "#E31B53" }}>Clear All</button>
          )}
        </div>
      </div>
      <div className="flex-1 overflow-y-auto">
        {hotels.length === 0 && <div className="p-4 text-[13px] text-sub">{q ? <>No hotel called "{q}" here.</> : anchor ? <>No hotels this close to {name(anchor)}. Try a bigger distance.</> : "No hotels match these filters."}</div>}
        {shownHotels.map((h) => {
          const r = lowest(h);
          const sel = h.id === ctx.currentId;
          const near = nearest(h.city, "meeting", h.coords, 1)[0];
          return (
            <button key={h.id} onClick={() => onPick(h.id)} className={`w-full flex gap-2 px-2.5 py-2 border-b border-divider text-left transition-colors group ${h.id === activeId ? "bg-[#EEF0F7]" : "hover:bg-[#F9FAFB]"}`}
              style={h.id === activeId ? { boxShadow: `inset 3px 0 0 ${NAVY}` } : undefined}>
              <img src={h.photos[0].url} alt="" className="w-[60px] h-[60px] rounded-md object-cover shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-[13.5px] font-bold truncate group-hover:text-[#E31B53]">{h.name}</span>
                  {sel && <span className="text-[10px] font-bold text-white bg-[#E31B53] rounded px-1 shrink-0">SELECTED</span>}
                </div>
                <div className="text-[11.5px] text-sub flex items-center gap-1">
                  <span className="text-[#FDB022]">{"★".repeat(h.stars)}</span>
                  <span className="text-white bg-[#003580] rounded px-1 font-bold">{h.ratings.booking.score.toFixed(1)}</span>
                  <span className="truncate">{h.neighbourhood}</span>
                </div>
                {h.near ? (
                  <div className="text-[11.5px] font-semibold truncate" style={{ color: KINDS[h.near.place.kind].colour }}>{tripText(h.near)} · {fmtKm(h.near.km)} to {name(h.near.place)}</div>
                ) : near && <div className="text-[11.5px] text-sub truncate">📍 {fmtKm(near.km)} · {tripText(near)} to meeting point</div>}
                <div className="text-[13px] font-extrabold" style={{ color: NAVY }}>{inr(r.pricing.selling_price * ctx.nights)} <span className="text-[11px] font-medium text-sub">({ctx.nights} nights)</span></div>
              </div>
            </button>
          );
        })}
        {hotels.length > limit && (
          <div className="p-2.5">
            <button onClick={() => setLimit((n) => n + PAGE)} className="w-full h-9 rounded-full border border-divider text-[13px] font-bold text-sub hover:bg-[#F9FAFB]">See More</button>
          </div>
        )}
      </div>
    </>
  );
}

// ─── Filters along the bottom of the map: same state as the list's left column ───
function FilterBar({ barRef, f, set, range, count, show, setShow, cityHotels = [], cityName }) {
  const max = f.max || range[1];
  const min = Math.max(range[0], Math.min(f.min || range[0], max));
  const active = f.type.length + f.refund.length + (f.curation?.length || 0) + (f.experience?.length || 0) + f.stars.length + (f.min ? 1 : 0) + (f.max ? 1 : 0) + (f.near ? 1 : 0);
  return (
    <div ref={barRef} className="absolute left-0 right-0 bottom-0 z-[500] flex items-center gap-2 flex-wrap bg-white border-t border-divider px-3 py-2 shadow-[0_-2px_8px_rgba(15,23,42,.08)]" style={{ fontFamily: "Figtree, Inter, system-ui, sans-serif" }}>
      <Dropdown label="Hotel Type" options={TYPE_OPTS} value={f.type} onToggle={(x) => set({ ...f, type: toggle(f.type, x) })} />
      <Dropdown label="Curation" options={CURATION_OPTS.map(([id]) => id)} render={(id) => CURATION_OPTS.find(([k]) => k === id)[1]} value={f.curation || []} onToggle={(x) => set({ ...f, curation: toggle(f.curation || [], x) })} />
      <Dropdown label="Experience" options={EXPERIENCE_OPTS.map(([id]) => id)} render={(id) => EXPERIENCE_OPTS.find(([k]) => k === id)[1]} value={f.experience || []} onToggle={(x) => set({ ...f, experience: toggle(f.experience || [], x) })} />
      <Dropdown label="Near a place" badge={findPlace(cityName, f.near) ? placeName(findPlace(cityName, f.near)) : ""} value={[]} wide>
        <div className="p-1.5 w-[300px]"><PlacePicker city={cityName} f={f} set={set} count={count} accent={NAVY} up /></div>
      </Dropdown>
      <Dropdown label="Cancellation" options={["Refundable", "Non Refundable"]} value={f.refund} onToggle={(x) => set({ ...f, refund: toggle(f.refund, x) })} />
      <Dropdown label="Star Rating" options={[5, 4, 3]} render={(n) => <span>{n} Star <span className="text-[#FDB022]">{"★".repeat(n)}</span></span>} value={f.stars} onToggle={(x) => set({ ...f, stars: toggle(f.stars, x) })} />
      <div className="flex items-center gap-2 pl-2 border-l border-divider">
        <span className="text-[12.5px] font-semibold text-head whitespace-nowrap" title="Per night">Price</span>
        <span className="text-[12.5px] text-sub whitespace-nowrap">{inr(min)} – {inr(max)}</span>
        <PriceRange floor={range[0]} ceil={range[1]} lo={min} hi={max} onChange={(lo, hi) => set({ ...f, min: lo <= range[0] ? 0 : lo, max: hi >= range[1] ? 0 : hi })} className="w-[140px]" />
      </div>
      {/* What's drawn on the map: each kind toggles on / off */}
      {show && (
        <div className="flex items-center gap-1 pl-2 border-l border-divider">
          <span className="text-[11px] font-bold uppercase tracking-wide text-sub mr-0.5">Show</span>
          {Object.entries(KINDS).map(([kind, k]) => (
            <button key={kind} onClick={() => setShow((x) => ({ ...x, [kind]: !x[kind] }))} title={`${show[kind] ? "Hide" : "Show"} ${k.label.toLowerCase()}`}
              className="flex items-center gap-1 h-7 px-2 rounded-full border text-[12px] font-semibold whitespace-nowrap transition-colors"
              style={{ borderColor: show[kind] ? k.colour : "#E9EAEB", background: show[kind] ? `${k.colour}14` : "#fff", color: show[kind] ? "#181D27" : "#98A2B3" }}>
              <span className="w-2.5 h-2.5 rounded-full" style={{ background: show[kind] ? k.colour : "#D0D5DD" }} /> {SHORT[kind]}
            </button>
          ))}
        </div>
      )}
      <span className="ml-auto text-[12.5px] text-sub whitespace-nowrap">{count} hotel{count === 1 ? "" : "s"}</span>
      {active > 0 && (
        <button onClick={() => set(clearNear({ ...f, type: [], refund: [], roomType: [], curation: [], experience: [], stars: [], min: 0, max: 0 }))} className="text-[12.5px] font-semibold whitespace-nowrap" style={{ color: "var(--accent)" }}>Clear</button>
      )}
    </div>
  );
}

function Dropdown({ label, options = [], value = [], onToggle, render, children, badge, wide }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);
  const n = badge ? 1 : value.length;
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen(!open)} className="h-8 px-3 inline-flex items-center gap-1.5 text-[12.5px] font-semibold border bg-white whitespace-nowrap"
        style={{ borderRadius: "var(--rp)", borderColor: n ? "var(--accent)" : "#D5D7DA", color: n ? "var(--accent-ink)" : "#181D27", background: n ? "var(--accent-soft)" : "#fff" }}>
        {label}{badge ? <span className="text-[11px] font-semibold" style={{ color: "var(--accent-ink)" }}>{badge}</span> : n > 0 && <span className="text-[11px] text-white rounded-full px-1.5" style={{ background: "var(--accent)" }}>{n}</span>}<ChevronDown size={13} className={open ? "rotate-180" : ""} />
      </button>
      {open && (
        <div className={`absolute bottom-full mb-1.5 left-0 ${wide ? "min-w-[300px]" : "min-w-[180px]"} bg-white border border-divider rounded-lg shadow-xl p-1.5 z-10`}>
          {children}
          {options.map((o) => {
            const on = value.includes(o);
            return (
              <button key={o} onClick={() => onToggle(o)} className="w-full flex items-center gap-2 px-2 py-1.5 text-[13px] rounded hover:bg-surface text-left">
                <span className="w-4 h-4 border rounded flex items-center justify-center shrink-0" style={{ borderColor: on ? "var(--accent)" : "#D5D7DA", background: on ? "var(--accent)" : "#fff" }}>{on && <Check size={11} color="#fff" strokeWidth={3} />}</span>
                {render ? render(o) : o}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Small map at the top of the filter column (MakeMyTrip / Booking.com style) ───
// A still preview of the city with every hotel as a dot; clicking anywhere opens the full map.
export function MapCard({ city, centre, hotels, onOpen }) {
  const box = useRef(null);
  useEffect(() => {
    const map = L.map(box.current, { zoomControl: false, attributionControl: false, dragging: false, scrollWheelZoom: false, doubleClickZoom: false, boxZoom: false, keyboard: false, touchZoom: false })
      .setView([centre.lat, centre.lng], 13);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19 }).addTo(map);
    const pts = hotels.filter((h) => h.coords).map((h) => [h.coords.lat, h.coords.lng]);
    pts.forEach((p) => L.circleMarker(p, { radius: 5, color: "#fff", weight: 1.5, fillColor: NAVY, fillOpacity: 1, interactive: false }).addTo(map));
    const t = setTimeout(() => { map.invalidateSize(); if (pts.length > 1) map.fitBounds(pts, { padding: [18, 18], maxZoom: 14, animate: false }); }, 60);
    return () => { clearTimeout(t); map.remove(); };
  }, [city, centre, hotels]);
  return (
    <button onClick={onOpen} title={`See ${city} hotels on a map`} className="group relative block w-full h-[132px] rounded-xl overflow-hidden border border-divider bg-white text-left">
      <div ref={box} className="absolute inset-0 pointer-events-none" />
      <div className="absolute inset-0 bg-white/10 group-hover:bg-transparent transition-colors" />
      <span className="absolute left-1/2 -translate-x-1/2 bottom-3 z-[500] inline-flex items-center gap-1.5 h-8 px-3.5 bg-white border-[1.5px] text-[13px] font-semibold whitespace-nowrap shadow-sm transition-colors group-hover:bg-[#F5F5F5]"
        style={{ borderRadius: "var(--rp)", borderColor: "#181D27", color: "#181D27" }}>
        <MapPin size={14} color="#E31B53" /> Show on map
      </span>
    </button>
  );
}
