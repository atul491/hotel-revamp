import { useEffect, useRef, useState } from "react";
import { X, ExternalLink, Hotel, ChevronLeft } from "lucide-react";
import { useDesign } from "./design";
import { ViewCtx, inr } from "./kit";
import { ListCard } from "./blocks/ListCard";
import { Rooms } from "./blocks/commerce";
import { TopBar, Filters, Toolbar, Notice, CurationHeader, PriceDetails, Bookings, Support, CURATION } from "./blocks/screen";
import HotelPage from "./HotelPage";
import RoomPage from "./RoomPage";
import MapOverlay, { MapCard } from "./MapOverlay";
import { Slot, usePickedUser } from "./user";
import { TRIP_STAYS, CITY_CENTRE } from "./data/ibHotels";

// ─── The IB hotel selection screen, every part switchable from /options ───
export default function Screen({ stay, onOpenHotel, sources = false, fixedSupport = true, onBack, onContinue, banner }) {
  const { picks, vars } = useDesign();
  const { list, ctx, h, openId, setOpenId, filters, setFilters, priceRange, wish, setWish, booking, setBooking, stays, trip, city, setCity } = stay;
  const [expanded, setExpanded] = useState({});
  const [drawer, setDrawer] = useState(false);
  const [jump, setJump] = useState(null);
  // Room open in the drawer: { roomId, rateId } or null (then the drawer shows the hotel).
  const [room, setRoom] = useState(null);
  const [mapOpen, setMapOpen] = useState(false);
  // The filter column scrolls on its own: fit it to the visible height of the list's scroll area.
  const scrollRef = useRef(null);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const fit = () => el.style.setProperty("--filter-h", `${el.clientHeight - 32}px`);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [tierTab, setTierTab] = useState("handpicked");
  const userGrouping = usePickedUser("grouping");
  const S = stay;

  const setF = (f) => {
    if (f.byGuest !== filters.byGuest) setBooking({ ...booking, byGuest: f.byGuest });
    setFilters(f);
  };
  // Switching city: close any open hotel / room and reset the "booked by guest" tick to that city's state.
  const goCity = (i) => {
    setDrawer(false);
    setRoom(null);
    setCity(i);
    setFilters((f) => ({ ...f, byGuest: !!stay.bookings?.[i]?.byGuest, q: "", near: null, nearR: 0, sort: f.sort === "near" ? "best" : f.sort }));
  };
  const openRoom = (x, roomId, rateId, sell = false) => {
    setOpenId(x.id);
    onOpenHotel?.(x.id);
    setRoom({ roomId, rateId, sell });
    setDrawer(true);
  };
  const open = (x, section = null) => {
    setRoom(null);
    setJump(section);
    setOpenId(x.id);
    onOpenHotel?.(x.id);
    if (picks.detail === "inline") setExpanded((e) => ({ ...e, [x.id]: "full" }));
    else setDrawer(true);
  };
  const ctxFor = (x) => ({ ...ctx, sel: ctx.selOf(x), setSel: (s) => ctx.setSelFor(x, s), open: (id) => open(list.find((y) => y.id === id) || x) });
  // Hotel details (drawer): a Select there closes the details and brings the seller back to that hotel in the list.
  // Unselect keeps the details open.
  const detailCtx = (x) => ({
    ...ctxFor(x),
    book: (hh, rateId) => {
      const unselect = ctx.currentId === hh.id && (!rateId || ctx.bookedRateId === rateId);
      ctx.book(hh, rateId);
      if (unselect) return;
      setDrawer(false);
      setRoom(null);
      setTimeout(() => document.querySelector(`[data-hotel-row="${hh.id}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
    },
  });
  const openRoomObj = room ? h.rooms.find((r) => r.id === room.roomId) : null;
  const openedDelta = (() => {
    const { r } = findSel(h, ctx.selOf(h).rateId);
    return (r.pricing.selling_price - ctx.baseNightly) * ctx.nights;
  })();

  const card = (x) => (
    <div key={x.id} data-hotel-row={x.id} style={{ scrollMarginTop: 12 }}>
      <Slot k="listCard" s={{ ...S, h: x }}>
      <ListCard
        h={x}
        v={picks.listCard}
        ctx={ctx}
        active={x.id === openId}
        onOpen={() => open(x)}
        onOpenAt={(sec) => open(x, sec)}
        wished={wish.includes(x.id)}
        onWish={() => setWish(wish.includes(x.id) ? wish.filter((y) => y !== x.id) : [...wish, x.id])}
        expanded={!!expanded[x.id]}
        onToggleRooms={() => { setOpenId(x.id); setExpanded((e) => ({ ...e, [x.id]: e[x.id] ? false : "rooms" })); }}
        onSelect={() => ctx.book(x)}
      />
      </Slot>
      {expanded[x.id] && (
        <div className="bg-white border border-divider border-t-0 px-4 pb-4 -mt-2 pt-4" style={{ borderRadius: "0 0 var(--r) var(--r)" }}>
          {expanded[x.id] === "full" ? (
            <div className="max-w-[760px]"><HotelPage h={x} ctx={ctxFor(x)} jumpTo={x.id === h.id ? jump : null} onOpenRoom={(roomId, rateId) => openRoom(x, roomId, rateId, true)} /></div>
          ) : (
            <>
              <Slot k="rooms" s={{ ...S, h: x, ctx: ctxFor(x) }}><Rooms h={x} ctx={ctxFor(x)} bare onOpenRoom={(roomId, rateId) => openRoom(x, roomId, rateId)} /></Slot>
              <button onClick={() => open(x)} className="mt-3 text-[13px] font-bold flex items-center gap-1" style={{ color: "var(--accent)" }}>
                View full hotel page <ExternalLink size={13} />
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );

  // Grouped by curation, as IB does: Handpicked, Collection, then Other Hotels.
  const tiers = ["handpicked", "collection", "other"].map((t) => [t, list.filter((x) => (x.ib.curation || "other") === t)]).filter(([, l]) => l.length);
  let body;
  if (!list.length) {
    body = (
      <div className="text-center py-12 text-sub text-[14px]">
        Nothing matches those filters.{" "}
        <button className="font-bold underline" style={{ color: "var(--accent)" }} onClick={() => setFilters({ ...filters, type: [], refund: [], roomType: [], curation: [], experience: [], stars: [], min: 0, max: 0, near: null, nearR: 0, sort: filters.sort === "near" ? "best" : filters.sort, q: "" })}>Clear filters</button>
      </div>
    );
  } else if (picks.grouping === "headers") {
    body = tiers.map(([t, l], i) => (
      <div key={t} className={i ? "pt-2 mt-4 border-t-2" : ""} style={{ borderColor: CURATION[t].line }}>
        <CurationHeader curation={t} count={l.length} />
        <div className="space-y-3">{l.map(card)}</div>
      </div>
    ));
  } else if (picks.grouping === "tabs") {
    const cur = tiers.find(([t]) => t === tierTab) || tiers[0];
    body = (
      <>
        <div className="flex gap-1.5 mb-3">
          {tiers.map(([t, l]) => (
            <button key={t} onClick={() => setTierTab(t)} className="px-4 py-1.5 text-[13px] font-bold border"
              style={{ borderRadius: "var(--rp)", background: cur[0] === t ? CURATION[t].circle : "#fff", color: cur[0] === t ? "#fff" : "#535862", borderColor: cur[0] === t ? "transparent" : "#E9EAEB" }}>
              {CURATION[t].label} <span className="opacity-70">{l.length}</span>
            </button>
          ))}
        </div>
        <div className="space-y-3">{cur[1].map(card)}</div>
      </>
    );
  } else body = <div className="space-y-3">{list.map(card)}</div>;

  if (userGrouping) body = <Slot k="grouping" s={S} />;

  const showRail = picks.rail !== "bar" || picks.bookings !== "stepper";
  const toolbarPanel = (
    <div className="p-3 space-y-2.5" style={{ background: "var(--band)", borderRadius: "var(--r)" }}>
      {picks.filters !== "column" && <Slot k="filters" s={S}><Filters v={picks.filters} f={filters} set={setF} range={priceRange} /></Slot>}
      <Slot k="toolbar" s={S}><Toolbar v={picks.toolbar} count={list.length} f={filters} set={setF}  /></Slot>
      <Slot k="notice" s={S}><Notice v={picks.notice} /></Slot>
    </div>
  );

  return (
    <ViewCtx.Provider value={{ mode: "seller", sources }}>
      <div className="relative h-full flex flex-col min-h-0" style={{ ...vars, background: "var(--page)" }}>
        <Slot k="topBar" s={S}><TopBar v={picks.topBar} city={city} setCity={goCity} stays={stays} support={picks.support} onBack={onBack} onContinue={onContinue} />
        {banner}</Slot>
        <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto">
          <div className="flex gap-4 p-4 items-start">
            {picks.filters === "column" && (
              <div data-filter-col className="w-[240px] shrink-0 sticky top-4 hidden md:block space-y-3 overflow-y-auto overscroll-contain pr-1 -mr-1 hr-thin-scroll" style={{ maxHeight: "var(--filter-h, calc(100vh - 160px))" }}>
                <MapCard key={city} city={TRIP_STAYS[city].city} centre={CITY_CENTRE[TRIP_STAYS[city].city] || CITY_CENTRE.Seminyak} hotels={list} onOpen={() => setMapOpen(true)} />
                <Slot k="filters" s={S}><Filters v="column" f={filters} set={setF} range={priceRange} city={TRIP_STAYS[city].city} count={list.length} hotels={stay.cityHotels} /></Slot></div>
            )}
            <div className="flex-1 min-w-0 space-y-3">
              {toolbarPanel}
              {filters.byGuest && (
                <div className="text-[13px] font-semibold px-3 py-2 bg-[#ECFDF3] text-[#027A48]" style={{ borderRadius: "var(--rw)" }}>
                  ✓ {TRIP_STAYS[city].city} is marked as booked by the guest. It is removed from the hotel total.
                </div>
              )}
              {body}
            </div>
            {showRail && (
              <div className="w-[270px] shrink-0 space-y-3 sticky top-4 hidden lg:block">
                {picks.rail !== "bar" && <Slot k="rail" s={S}><PriceDetails v={picks.rail} trip={trip} delta={ctx.currentId && h.id !== ctx.currentId ? openedDelta : null} /></Slot>}
                <Slot k="bookings" s={S}><Bookings v={picks.bookings} stays={stays} city={city} setCity={goCity} /></Slot>
              </div>
            )}
          </div>
        </div>
        {picks.rail === "bar" && <PriceDetails v="bar" trip={trip} />}
        <Slot k="support" s={S}><Support v={picks.support} absolute={!fixedSupport} /></Slot>
        {mapOpen && (
          <MapOverlay city={TRIP_STAYS[city].city} centre={CITY_CENTRE[TRIP_STAYS[city].city] || CITY_CENTRE.Seminyak} hotels={list} cityHotels={stay.cityHotels} ctx={ctx} onClose={() => setMapOpen(false)} onDone={(id) => { setMapOpen(false); setTimeout(() => document.querySelector(`[data-hotel-row="${id}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 150); }} filters={filters} setFilters={setF} priceRange={priceRange} />
        )}

        {drawer && picks.detail !== "inline" && (
          <div className={`absolute inset-0 z-40 bg-black/35 flex ${picks.detail === "modal" ? "items-center justify-center p-6" : "justify-end"}`} onClick={() => setDrawer(false)}>
            <div onClick={(e) => e.stopPropagation()}
              className={`bg-white flex flex-col ${picks.detail === "modal" ? "w-full max-w-[880px] max-h-full rounded-2xl overflow-hidden" : "w-[min(680px,100%)] h-full"}`}>
              <div className="flex items-center gap-2 px-4 py-2.5 border-b border-divider">
                {openRoomObj ? (
                  <>
                    <button onClick={() => setRoom(null)} title="Back to hotel" className="w-8 h-8 -ml-1 rounded-full hover:bg-surface flex items-center justify-center"><ChevronLeft size={18} /></button>
                    <div className="min-w-0">
                      <b className="text-[14px] truncate block">{openRoomObj.name}</b>
                      <span className="text-[12px] text-sub truncate block">{h.name}</span>
                    </div>
                  </>
                ) : (
                  <>
                    <b className="text-[14px] truncate">{h.name}</b>
                    <span className="text-[12px] text-sub">from {inr(h.ib.fromPrice)}/night</span>
                  </>
                )}
                <button onClick={() => setDrawer(false)} className="ml-auto w-8 h-8 rounded-full hover:bg-surface flex items-center justify-center"><X size={17} /></button>
              </div>
              <div className="flex-1 overflow-y-auto">
                {openRoomObj
                  ? <RoomPage h={h} room={openRoomObj} ctx={detailCtx(h)} highlightRateId={room?.rateId} onOpenHotel={() => setRoom(null)} sell={!!room?.sell} />
                  : <HotelPage h={h} ctx={detailCtx(h)} jumpTo={jump} onOpenRoom={(roomId, rateId) => setRoom({ roomId, rateId, sell: true })} />}
              </div>
            </div>
          </div>
        )}
      </div>
    </ViewCtx.Provider>
  );
}

function findSel(h, rateId) {
  for (const room of h.rooms) {
    const r = room.rates.find((x) => x.rate_id === rateId);
    if (r) return { room, r };
  }
  return { room: h.rooms[0], r: h.rooms[0].rates[0] };
}
