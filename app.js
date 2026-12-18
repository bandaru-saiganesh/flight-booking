// SkyWay Flight Ticket Booking Application

const CURRENCIES = {
  USD: { symbol: "$", rate: 1 },
  INR: { symbol: "₹", rate: 84 },
  EUR: { symbol: "€", rate: 0.92 },
  GBP: { symbol: "£", rate: 0.79 },
};

const CABIN_MULTIPLIERS = {
  Economy: 1,
  "Premium Economy": 1.45,
  Business: 2.35,
  First: 3.4,
};

const AIRPORTS = [
  { code: "DEL", city: "New Delhi", name: "Indira Gandhi International" },
  { code: "BOM", city: "Mumbai", name: "Chhatrapati Shivaji Maharaj Intl" },
  { code: "BLR", city: "Bengaluru", name: "Kempegowda International" },
  { code: "HYD", city: "Hyderabad", name: "Rajiv Gandhi International" },
  { code: "DXB", city: "Dubai", name: "Dubai International" },
  { code: "SIN", city: "Singapore", name: "Singapore Changi Airport" },
  { code: "LHR", city: "London", name: "London Heathrow" },
  { code: "JFK", city: "New York", name: "John F. Kennedy Intl" },
  { code: "SFO", city: "San Francisco", name: "San Francisco International" },
  { code: "CDG", city: "Paris", name: "Charles de Gaulle" },
  { code: "HND", city: "Tokyo", name: "Haneda Airport" },
  { code: "SYD", city: "Sydney", name: "Kingsford Smith Airport" },
];

const AIRLINES = [
  { code: "SW", name: "SkyWay Air", color: "#0f62fe" },
  { code: "EM", name: "Emirates Connect", color: "#c8102e" },
  { code: "SQ", name: "Pacific Wings", color: "#0d9488" },
  { code: "BA", name: "Atlantic Royal", color: "#1d4ed8" },
  { code: "AI", name: "Horizon Jet", color: "#ea580c" },
  { code: "LH", name: "EuroStar Air", color: "#334155" },
];

const POPULAR_ROUTES = [
  { from: "DEL", to: "DXB", tag: "Most Popular", baseUsd: 260, grad: "linear-gradient(135deg,#0f62fe,#06b6d4)" },
  { from: "BOM", to: "LHR", tag: "Direct Deals", baseUsd: 540, grad: "linear-gradient(135deg,#1e293b,#3b82f6)" },
  { from: "JFK", to: "CDG", tag: "Transatlantic", baseUsd: 490, grad: "linear-gradient(135deg,#7c3aed,#ec4899)" },
  { from: "BLR", to: "SIN", tag: "Weekend Escape", baseUsd: 240, grad: "linear-gradient(135deg,#059669,#10b981)" },
  { from: "SFO", to: "HND", tag: "Pacific Saver", baseUsd: 680, grad: "linear-gradient(135deg,#dc2626,#f97316)" },
  { from: "HYD", to: "DEL", tag: "Domestic Express", baseUsd: 95, grad: "linear-gradient(135deg,#0369a1,#38bdf8)" },
];

const PROMO_CODES = {
  SKY10: 0.10,
  FLY15: 0.15,
  WELCOME5: 0.05,
};

const ADDON_PRICES_USD = {
  baggage: 45,
  insurance: 28,
  priority: 32,
};

const STORAGE_KEY = "skyway_bookings_v1";

// Application State
const state = {
  currency: "USD",
  tripType: "roundtrip",
  cabin: "Economy",
  pax: { adults: 1, children: 0, infants: 0 },
  fromCode: "DEL",
  toCode: "DXB",
  departDate: "",
  returnDate: "",
  outboundResults: [],
  returnResults: [],
  selectingLeg: "outbound", // "outbound" | "return"
  selectedOutbound: null,
  selectedReturn: null,
  sortBy: "best",
  filters: {
    stops: ["0", "1", "2"],
    depTime: ["morning", "afternoon", "evening", "night"],
    maxPriceUsd: 3000,
    airlines: [],
  },
  checkout: {
    step: 1,
    activeSeatLeg: "outbound",
    seatMaps: { outbound: [], return: [] },
    selectedSeats: { outbound: [], return: [] },
    addons: { baggage: false, insurance: false, priority: false },
    promoCode: "",
    promoDiscountRate: 0,
    payMethod: "card",
  },
  bookings: loadBookings(),
};

// Utilities
function loadBookings() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
  } catch {
    return [];
  }
}

function saveBookings() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.bookings));
  updateBookingsBadge();
}

function formatMoney(usdAmount) {
  const { symbol, rate } = CURRENCIES[state.currency];
  const converted = Math.round(usdAmount * rate);
  return `${symbol}${converted.toLocaleString("en-US")}`;
}

function getAirport(code) {
  return AIRPORTS.find((a) => a.code === code) || { code, city: code, name: code };
}

function formatDuration(mins) {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${m.toString().padStart(2, "0")}m`;
}

function addDays(dateStr, days) {
  const d = new Date(dateStr + "T00:00:00");
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function timeBucket(hour) {
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 18) return "afternoon";
  if (hour >= 18) return "evening";
  return "night";
}

function generateFlights(fromCode, toCode, dateStr, cabin) {
  const seedBase = hashSeed(`${fromCode}-${toCode}-${dateStr}`);
  const cabinMult = CABIN_MULTIPLIERS[cabin] || 1;
  const isDomestic = ["DEL", "BOM", "BLR", "HYD"].includes(fromCode) && ["DEL", "BOM", "BLR", "HYD"].includes(toCode);
  const baseDistancePrice = isDomestic ? 85 : 320 + (seedBase % 340);
  const baseDuration = isDomestic ? 115 + (seedBase % 45) : 260 + (seedBase % 360);

  const flights = [];
  for (let i = 0; i < 8; i++) {
    const airline = AIRLINES[(seedBase + i * 3) % AIRLINES.length];
    const depHour = (5 + ((seedBase + i * 7) % 18)) % 24;
    const depMin = ((seedBase + i * 15) % 4) * 15;
    const stops = i % 4 === 0 ? 0 : i % 3 === 0 ? 2 : 1;
    const durationMins = baseDuration + stops * (65 + ((seedBase + i) % 55)) + (i % 3) * 15;

    const totalDepMins = depHour * 60 + depMin;
    const totalArrMins = totalDepMins + durationMins;
    const arrHour = Math.floor(totalArrMins / 60) % 24;
    const arrMin = totalArrMins % 60;
    const dayShift = Math.floor(totalArrMins / 1440);

    const stopDiscount = stops === 0 ? 1.12 : stops === 1 ? 0.94 : 0.84;
    const priceUsd = Math.round((baseDistancePrice + ((seedBase + i * 29) % 110)) * stopDiscount * cabinMult);

    flights.push({
      id: `${fromCode}${toCode}-${dateStr}-${i}`,
      airline,
      flightNumber: `${airline.code}-${100 + ((seedBase + i * 47) % 890)}`,
      fromCode,
      toCode,
      date: dateStr,
      depTime: `${String(depHour).padStart(2, "0")}:${String(depMin).padStart(2, "0")}`,
      arrTime: `${String(arrHour).padStart(2, "0")}:${String(arrMin).padStart(2, "0")}`,
      dayShift,
      depHour,
      durationMins,
      stops,
      baggage: cabin === "Economy" ? "15 kg checked + 7 kg cabin" : "30 kg checked + 10 kg cabin",
      seatsLeft: 2 + ((seedBase + i) % 9),
      priceUsd,
    });
  }
  return flights;
}

// DOM Elements & Initialization
function init() {
  const today = new Date();
  const depDefault = new Date(today.getTime() + 7 * 86400000).toISOString().slice(0, 10);
  const retDefault = new Date(today.getTime() + 12 * 86400000).toISOString().slice(0, 10);

  state.departDate = depDefault;
  state.returnDate = retDefault;

  const departInput = document.getElementById("departDate");
  const returnInput = document.getElementById("returnDate");
  const minDate = today.toISOString().slice(0, 10);
  departInput.min = minDate;
  returnInput.min = minDate;
  departInput.value = depDefault;
  returnInput.value = retDefault;

  setAirportInput("from", "DEL");
  setAirportInput("to", "DXB");

  bindNavigation();
  bindSearchControls();
  bindFiltersAndSort();
  bindCheckoutEvents();
  renderPopularAndDeals();
  updateBookingsBadge();
  renderBookings();
}

function setAirportInput(which, code) {
  const ap = getAirport(code);
  const input = document.getElementById(which === "from" ? "fromInput" : "toInput");
  const sub = document.getElementById(which === "from" ? "fromSub" : "toSub");
  input.value = `${ap.city} (${ap.code})`;
  sub.textContent = ap.name;
  if (which === "from") state.fromCode = ap.code;
  else state.toCode = ap.code;
}

function switchView(viewName) {
  document.querySelectorAll(".view-section").forEach((el) => el.classList.remove("active"));
  document.getElementById(`view-${viewName}`).classList.add("active");

  document.querySelectorAll(".nav-link").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.view === viewName);
  });

  if (viewName === "bookings") {
    renderBookings();
  }
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function bindNavigation() {
  document.querySelectorAll(".nav-link").forEach((btn) => {
    btn.addEventListener("click", () => switchView(btn.dataset.view));
  });

  document.getElementById("brandHome").addEventListener("click", (e) => {
    e.preventDefault();
    switchView("search");
  });

  document.getElementById("currencySelect").addEventListener("change", (e) => {
    state.currency = e.target.value;
    renderPopularAndDeals();
    if (!document.getElementById("resultsSection").hidden) {
      renderResults();
    }
    if (document.getElementById("view-checkout").classList.contains("active")) {
      renderFareSidebar();
      renderSeatMap();
    }
  });
}

function bindSearchControls() {
  // Trip type buttons
  document.querySelectorAll(".trip-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".trip-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.tripType = btn.dataset.trip;
      const retBox = document.getElementById("returnDateBox");
      const retInput = document.getElementById("returnDate");
      const isOneWay = state.tripType === "oneway";
      retBox.classList.toggle("disabled", isOneWay);
      retInput.disabled = isOneWay;
    });
  });

  // Cabin select
  document.getElementById("cabinSelect").addEventListener("change", (e) => {
    state.cabin = e.target.value;
  });

  // Passenger popover
  const trigger = document.getElementById("passengerTrigger");
  const popover = document.getElementById("passengerPopover");

  trigger.addEventListener("click", (e) => {
    e.stopPropagation();
    const isHidden = popover.hidden;
    popover.hidden = !isHidden;
    trigger.setAttribute("aria-expanded", String(isHidden));
  });

  document.getElementById("closePaxPopover").addEventListener("click", () => {
    popover.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
  });

  document.addEventListener("click", (e) => {
    if (!document.getElementById("passengerPicker").contains(e.target)) {
      popover.hidden = true;
      trigger.setAttribute("aria-expanded", "false");
    }
  });

  popover.querySelectorAll("[data-pax]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const type = btn.dataset.pax;
      const delta = Number(btn.dataset.delta);
      const next = state.pax[type] + delta;

      if (type === "adults" && (next < 1 || next > 9)) return;
      if (type === "children" && (next < 0 || next > 6)) return;
      if (type === "infants" && (next < 0 || next > state.pax.adults)) return;

      state.pax[type] = next;
      if (state.pax.infants > state.pax.adults) {
        state.pax.infants = state.pax.adults;
      }
      updatePaxSummary();
    });
  });

  // Swap airports
  document.getElementById("swapAirportsBtn").addEventListener("click", () => {
    const prevFrom = state.fromCode;
    const prevTo = state.toCode;
    setAirportInput("from", prevTo);
    setAirportInput("to", prevFrom);
  });

  // Autocomplete for From & To
  setupAirportAutocomplete("fromInput", "fromList", "from");
  setupAirportAutocomplete("toInput", "toList", "to");

  // Date sync
  document.getElementById("departDate").addEventListener("change", (e) => {
    state.departDate = e.target.value;
    const retInput = document.getElementById("returnDate");
    retInput.min = e.target.value;
    if (retInput.value && retInput.value < e.target.value) {
      retInput.value = addDays(e.target.value, 3);
      state.returnDate = retInput.value;
    }
  });

  document.getElementById("returnDate").addEventListener("change", (e) => {
    state.returnDate = e.target.value;
  });

  // Submit search
  document.getElementById("flightSearchForm").addEventListener("submit", (e) => {
    e.preventDefault();
    runFlightSearch();
  });

  document.getElementById("changeOutboundBtn").addEventListener("click", () => {
    state.selectingLeg = "outbound";
    state.selectedOutbound = null;
    document.getElementById("roundTripBanner").hidden = true;
    renderResults();
  });
}

function updatePaxSummary() {
  document.getElementById("paxAdultsCount").textContent = state.pax.adults;
  document.getElementById("paxChildrenCount").textContent = state.pax.children;
  document.getElementById("paxInfantsCount").textContent = state.pax.infants;

  const parts = [`${state.pax.adults} Adult${state.pax.adults > 1 ? "s" : ""}`];
  if (state.pax.children > 0) parts.push(`${state.pax.children} Child${state.pax.children > 1 ? "ren" : ""}`);
  if (state.pax.infants > 0) parts.push(`${state.pax.infants} Infant${state.pax.infants > 1 ? "s" : ""}`);
  document.getElementById("passengerSummary").textContent = parts.join(", ");
}

function setupAirportAutocomplete(inputId, listId, which) {
  const input = document.getElementById(inputId);
  const list = document.getElementById(listId);

  function showMatches(query) {
    const q = query.trim().toLowerCase();
    const matches = AIRPORTS.filter(
      (a) =>
        !q ||
        a.code.toLowerCase().includes(q) ||
        a.city.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q)
    );

    list.innerHTML = matches
      .map(
        (a) => `
      <li data-code="${a.code}">
        <div>
          <span class="ac-city">${a.city}</span>
          <span class="ac-airport">${a.name}</span>
        </div>
        <span class="ac-code">${a.code}</span>
      </li>`
      )
      .join("");
    list.hidden = matches.length === 0;
  }

  input.addEventListener("focus", () => {
    input.select();
    showMatches("");
  });

  input.addEventListener("input", () => {
    showMatches(input.value);
    const typed = input.value.trim().toUpperCase();
    const exact = AIRPORTS.find((a) => a.code === typed || `${a.city} (${a.code})`.toUpperCase() === typed);
    if (exact) {
      if (which === "from") state.fromCode = exact.code;
      else state.toCode = exact.code;
    }
  });

  list.addEventListener("click", (e) => {
    const li = e.target.closest("li[data-code]");
    if (!li) return;
    setAirportInput(which, li.dataset.code);
    list.hidden = true;
  });

  document.addEventListener("click", (e) => {
    if (!input.parentElement.contains(e.target)) {
      list.hidden = true;
    }
  });
}

function runFlightSearch() {
  const errEl = document.getElementById("searchError");
  errEl.hidden = true;

  if (!state.fromCode || !state.toCode) {
    errEl.textContent = "Please choose valid departure and arrival airports.";
    errEl.hidden = false;
    return;
  }

  if (state.fromCode === state.toCode) {
    errEl.textContent = "Departure and destination airports cannot be the same.";
    errEl.hidden = false;
    return;
  }

  if (!state.departDate) {
    errEl.textContent = "Please select a departure date.";
    errEl.hidden = false;
    return;
  }

  if (state.tripType === "roundtrip" && (!state.returnDate || state.returnDate < state.departDate)) {
    errEl.textContent = "Return date must be on or after the departure date.";
    errEl.hidden = false;
    return;
  }

  state.selectingLeg = "outbound";
  state.selectedOutbound = null;
  state.selectedReturn = null;
  document.getElementById("roundTripBanner").hidden = true;

  state.outboundResults = generateFlights(state.fromCode, state.toCode, state.departDate, state.cabin);
  state.returnResults =
    state.tripType === "roundtrip"
      ? generateFlights(state.toCode, state.fromCode, state.returnDate, state.cabin)
      : [];

  populateAirlineFilterOptions();
  document.getElementById("resultsSection").hidden = false;
  renderResults();
  document.getElementById("resultsSection").scrollIntoView({ behavior: "smooth", block: "start" });
}

function populateAirlineFilterOptions() {
  const allFlights = [...state.outboundResults, ...state.returnResults];
  const uniqueAirlines = [...new Set(allFlights.map((f) => f.airline.name))];
  state.filters.airlines = [...uniqueAirlines];

  const container = document.getElementById("airlineFilters");
  container.innerHTML = uniqueAirlines
    .map(
      (name) =>
        `<label class="check-label"><input type="checkbox" name="airline" value="${name}" checked> ${name}</label>`
    )
    .join("");

  container.querySelectorAll('input[name="airline"]').forEach((cb) => {
    cb.addEventListener("change", () => {
      state.filters.airlines = Array.from(container.querySelectorAll('input[name="airline"]:checked')).map(
        (el) => el.value
      );
      renderResults();
    });
  });

  const maxFound = Math.max(...allFlights.map((f) => f.priceUsd), 1000);
  const slider = document.getElementById("maxPriceRange");
  const ceiling = Math.ceil(maxFound / 50) * 50;
  slider.max = ceiling;
  slider.value = ceiling;
  state.filters.maxPriceUsd = ceiling;
  document.getElementById("maxPriceValue").textContent = formatMoney(ceiling);
}

function bindFiltersAndSort() {
  document.querySelectorAll(".sort-pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      document.querySelectorAll(".sort-pill").forEach((p) => p.classList.remove("active"));
      pill.classList.add("active");
      state.sortBy = pill.dataset.sort;
      renderResults();
    });
  });

  document.querySelectorAll('input[name="stops"]').forEach((cb) => {
    cb.addEventListener("change", () => {
      state.filters.stops = Array.from(document.querySelectorAll('input[name="stops"]:checked')).map((el) => el.value);
      renderResults();
    });
  });

  document.querySelectorAll('input[name="depTime"]').forEach((cb) => {
    cb.addEventListener("change", () => {
      state.filters.depTime = Array.from(document.querySelectorAll('input[name="depTime"]:checked')).map(
        (el) => el.value
      );
      renderResults();
    });
  });

  const slider = document.getElementById("maxPriceRange");
  slider.addEventListener("input", () => {
    state.filters.maxPriceUsd = Number(slider.value);
    document.getElementById("maxPriceValue").textContent = formatMoney(state.filters.maxPriceUsd);
    renderResults();
  });

  document.getElementById("resetFiltersBtn").addEventListener("click", () => {
    document.querySelectorAll('.filters-panel input[type="checkbox"]').forEach((cb) => (cb.checked = true));
    state.filters.stops = ["0", "1", "2"];
    state.filters.depTime = ["morning", "afternoon", "evening", "night"];
    state.filters.airlines = Array.from(document.querySelectorAll('input[name="airline"]')).map((el) => el.value);
    slider.value = slider.max;
    state.filters.maxPriceUsd = Number(slider.max);
    document.getElementById("maxPriceValue").textContent = formatMoney(state.filters.maxPriceUsd);
    renderResults();
  });
}

function renderResults() {
  const isReturnLeg = state.tripType === "roundtrip" && state.selectingLeg === "return";
  const sourceFlights = isReturnLeg ? state.returnResults : state.outboundResults;
  const fromAp = getAirport(isReturnLeg ? state.toCode : state.fromCode);
  const toAp = getAirport(isReturnLeg ? state.fromCode : state.toCode);
  const dateStr = isReturnLeg ? state.returnDate : state.departDate;

  document.getElementById("resultsTitle").textContent = isReturnLeg
    ? `Select Return Flight: ${fromAp.city} (${fromAp.code}) → ${toAp.city} (${toAp.code})`
    : `Outbound Flights: ${fromAp.city} (${fromAp.code}) → ${toAp.city} (${toAp.code})`;

  const totalTrav = state.pax.adults + state.pax.children + state.pax.infants;
  document.getElementById("resultsSubtitle").textContent =
    `${dateStr} · ${state.cabin} · ${totalTrav} Traveler${totalTrav > 1 ? "s" : ""}`;

  document.getElementById("maxPriceValue").textContent = formatMoney(state.filters.maxPriceUsd);

  let filtered = sourceFlights.filter((f) => {
    const stopOk = state.filters.stops.includes(String(f.stops));
    const timeOk = state.filters.depTime.includes(timeBucket(f.depHour));
    const priceOk = f.priceUsd <= state.filters.maxPriceUsd;
    const airlineOk = state.filters.airlines.includes(f.airline.name);
    return stopOk && timeOk && priceOk && airlineOk;
  });

  filtered.sort((a, b) => {
    if (state.sortBy === "price") return a.priceUsd - b.priceUsd;
    if (state.sortBy === "duration") return a.durationMins - b.durationMins;
    if (state.sortBy === "departure") return a.depTime.localeCompare(b.depTime);
    return a.priceUsd * 0.7 + a.durationMins * 0.5 - (b.priceUsd * 0.7 + b.durationMins * 0.5);
  });

  const listEl = document.getElementById("flightsList");
  if (filtered.length === 0) {
    listEl.innerHTML = `
      <div class="empty-state">
        <h3>No flights match your current filters</h3>
        <p>Try expanding your price ceiling, departure times, or stop preferences.</p>
      </div>`;
    return;
  }

  listEl.innerHTML = filtered
    .map((f) => {
      const stopLabel = f.stops === 0 ? "Non-stop" : `${f.stops} Stop${f.stops > 1 ? "s" : ""}`;
      const seatsTag = f.seatsLeft <= 4 ? `<span class="meta-tag low-seats">Only ${f.seatsLeft} left</span>` : "";
      const btnLabel =
        state.tripType === "roundtrip" && state.selectingLeg === "outbound" ? "Select Outbound" : "Book Flight";

      return `
      <article class="flight-card">
        <div class="airline-info">
          <div class="airline-badge" style="background:${f.airline.color}">${f.airline.code}</div>
          <div>
            <strong>${f.airline.name}</strong>
            <small>${f.flightNumber} · ${state.cabin}</small>
          </div>
        </div>

        <div>
          <div class="route-timeline">
            <div class="time-point">
              <strong>${f.depTime}</strong>
              <span>${f.fromCode}</span>
            </div>
            <div class="duration-line">
              <div class="dur-text">${formatDuration(f.durationMins)}</div>
              <div class="line-track"></div>
              <div class="stops-text ${f.stops > 0 ? "has-stops" : ""}">${stopLabel}</div>
            </div>
            <div class="time-point right">
              <strong>${f.arrTime}${f.dayShift ? `<sup title="Next day">+${f.dayShift}</sup>` : ""}</strong>
              <span>${f.toCode}</span>
            </div>
          </div>
          <div class="flight-meta-tags">
            <span class="meta-tag">${f.baggage}</span>
            ${seatsTag}
          </div>
        </div>

        <div class="price-col">
          <div>
            <div class="price-main">${formatMoney(f.priceUsd)}</div>
            <span class="price-sub">per adult</span>
          </div>
          <button type="button" class="btn-primary select-flight-btn" data-flight-id="${f.id}">${btnLabel}</button>
        </div>
      </article>`;
    })
    .join("");

  listEl.querySelectorAll(".select-flight-btn").forEach((btn) => {
    btn.addEventListener("click", () => handleSelectFlight(btn.dataset.flightId));
  });
}

function handleSelectFlight(flightId) {
  if (state.tripType === "roundtrip" && state.selectingLeg === "outbound") {
    state.selectedOutbound = state.outboundResults.find((f) => f.id === flightId);
    state.selectingLeg = "return";
    const banner = document.getElementById("roundTripBanner");
    banner.hidden = false;
    document.getElementById("selectedOutboundSummary").textContent =
      `${state.selectedOutbound.fromCode} → ${state.selectedOutbound.toCode} (${state.selectedOutbound.depTime} – ${state.selectedOutbound.arrTime}) · ${state.selectedOutbound.airline.name}`;
    renderResults();
    document.getElementById("resultsSection").scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }

  if (state.tripType === "roundtrip") {
    state.selectedReturn = state.returnResults.find((f) => f.id === flightId);
  } else {
    state.selectedOutbound = state.outboundResults.find((f) => f.id === flightId);
    state.selectedReturn = null;
  }

  startCheckout();
}

// Popular & Deals
function renderPopularAndDeals() {
  const buildCard = (r) => {
    const from = getAirport(r.from);
    const to = getAirport(r.to);
    return `
      <article class="deal-card">
        <div class="deal-banner" style="background:${r.grad}">
          <span class="deal-route-pill">${r.tag}</span>
          <div>
            <h3>${from.city} → ${to.city}</h3>
            <small>${from.code} to ${to.code}</small>
          </div>
        </div>
        <div class="deal-body">
          <div>
            <small>Fares starting from</small>
            <span class="deal-price">${formatMoney(r.baseUsd)}</span>
          </div>
          <button type="button" class="btn-primary quick-route-btn" data-from="${r.from}" data-to="${r.to}">Search</button>
        </div>
      </article>`;
  };

  document.getElementById("popularRoutesGrid").innerHTML = POPULAR_ROUTES.map(buildCard).join("");
  document.getElementById("allDealsGrid").innerHTML = POPULAR_ROUTES.map(buildCard).join("");

  document.querySelectorAll(".quick-route-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      setAirportInput("from", btn.dataset.from);
      setAirportInput("to", btn.dataset.to);
      switchView("search");
      runFlightSearch();
    });
  });
}

// Checkout & Seat Selection
function buildSeatMapForFlight(flightId) {
  const seed = hashSeed(flightId);
  const cols = ["A", "B", "C", "D", "E", "F"];
  const seats = [];
  for (let row = 1; row <= 12; row++) {
    for (const col of cols) {
      const code = `${row}${col}`;
      const isExtra = row === 1 || row === 6;
      const occupied = (hashSeed(flightId + code) + seed) % 5 === 0;
      seats.push({
        code,
        row,
        col,
        isExtra,
        feeUsd: isExtra ? 24 : 0,
        occupied,
      });
    }
  }
  return seats;
}

function getSeatedTravelerCount() {
  return state.pax.adults + state.pax.children;
}

function startCheckout() {
  state.checkout = {
    step: 1,
    activeSeatLeg: "outbound",
    seatMaps: {
      outbound: buildSeatMapForFlight(state.selectedOutbound.id),
      return: state.selectedReturn ? buildSeatMapForFlight(state.selectedReturn.id) : [],
    },
    selectedSeats: { outbound: [], return: [] },
    addons: { baggage: false, insurance: false, priority: false },
    promoCode: "",
    promoDiscountRate: 0,
    payMethod: "card",
  };

  // Reset addon checkboxes & promo
  document.getElementById("addonBaggage").checked = false;
  document.getElementById("addonInsurance").checked = false;
  document.getElementById("addonPriority").checked = false;
  document.getElementById("promoInput").value = "";
  document.getElementById("promoFeedback").hidden = true;

  renderSeatLegTabs();
  renderSeatMap();
  buildPassengerForms();
  renderFareSidebar();
  setCheckoutStep(1);
  switchView("checkout");
}

function setCheckoutStep(step) {
  state.checkout.step = step;
  document.getElementById("checkoutStep1").hidden = step !== 1;
  document.getElementById("checkoutStep2").hidden = step !== 2;
  document.getElementById("checkoutStep3").hidden = step !== 3;
  document.getElementById("checkoutConfirmation").hidden = step !== 4;

  document.querySelectorAll(".c-step").forEach((el) => {
    const n = Number(el.dataset.cstep);
    el.classList.toggle("active", n === step);
    el.classList.toggle("done", n < step || step === 4);
  });
}

function renderSeatLegTabs() {
  const container = document.getElementById("seatLegTabs");
  if (!state.selectedReturn) {
    container.innerHTML = "";
    return;
  }
  container.innerHTML = `
    <button type="button" class="leg-tab ${state.checkout.activeSeatLeg === "outbound" ? "active" : ""}" data-leg="outbound">
      Outbound (${state.selectedOutbound.fromCode}→${state.selectedOutbound.toCode})
    </button>
    <button type="button" class="leg-tab ${state.checkout.activeSeatLeg === "return" ? "active" : ""}" data-leg="return">
      Return (${state.selectedReturn.fromCode}→${state.selectedReturn.toCode})
    </button>`;

  container.querySelectorAll(".leg-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      state.checkout.activeSeatLeg = tab.dataset.leg;
      renderSeatLegTabs();
      renderSeatMap();
    });
  });
}

function renderSeatMap() {
  const leg = state.checkout.activeSeatLeg;
  const needed = getSeatedTravelerCount();
  const selected = state.checkout.selectedSeats[leg];
  const seats = state.checkout.seatMaps[leg];

  document.getElementById("seatInstructionText").textContent =
    `Choose ${needed} seat${needed > 1 ? "s" : ""} for ${leg} flight (${selected.length}/${needed} selected).`;

  const grid = document.getElementById("seatMapGrid");
  let html = "";

  for (let r = 1; r <= 12; r++) {
    const rowSeats = seats.filter((s) => s.row === r);
    const left = rowSeats.slice(0, 3);
    const right = rowSeats.slice(3, 6);

    const renderBtn = (s) => {
      const isSelected = selected.includes(s.code);
      const cls = ["seat-btn"];
      if (s.occupied) cls.push("occupied");
      else if (isSelected) cls.push("selected");
      else if (s.isExtra) cls.push("extra");
      const title = s.occupied
        ? `${s.code} Occupied`
        : s.isExtra
        ? `${s.code} Extra Legroom (+${formatMoney(s.feeUsd)})`
        : `${s.code} Standard (Free)`;
      return `<button type="button" class="${cls.join(" ")}" data-seat="${s.code}" title="${title}" ${s.occupied ? "disabled" : ""}>${s.code}</button>`;
    };

    html += `
      <div class="seat-row">
        ${left.map(renderBtn).join("")}
        <span class="row-num">${r}</span>
        ${right.map(renderBtn).join("")}
      </div>`;
  }

  grid.innerHTML = html;

  grid.querySelectorAll(".seat-btn:not(:disabled)").forEach((btn) => {
    btn.addEventListener("click", () => {
      const code = btn.dataset.seat;
      const idx = selected.indexOf(code);
      if (idx > -1) {
        selected.splice(idx, 1);
      } else {
        if (selected.length >= needed) {
          selected.shift();
        }
        selected.push(code);
      }
      renderSeatMap();
      renderFareSidebar();
    });
  });
}

function autoAssignSeats(leg) {
  const needed = getSeatedTravelerCount();
  const selected = state.checkout.selectedSeats[leg];
  const available = state.checkout.seatMaps[leg].filter((s) => !s.occupied && !s.isExtra);
  while (selected.length < needed && available.length > 0) {
    const candidate = available.find((s) => !selected.includes(s.code));
    if (!candidate) break;
    selected.push(candidate.code);
  }
}

function buildPassengerForms() {
  const container = document.getElementById("passengerFormsContainer");
  const blocks = [];
  let idx = 1;

  for (let i = 0; i < state.pax.adults; i++) {
    blocks.push({ index: idx++, label: `Adult ${i + 1}` });
  }
  for (let i = 0; i < state.pax.children; i++) {
    blocks.push({ index: idx++, label: `Child ${i + 1}` });
  }
  for (let i = 0; i < state.pax.infants; i++) {
    blocks.push({ index: idx++, label: `Infant ${i + 1} (Lap)` });
  }

  container.innerHTML = blocks
    .map(
      (b) => `
    <div class="pax-form-block">
      <h4>Traveler ${b.index} — ${b.label}</h4>
      <div class="form-grid-3">
        <div class="input-group">
          <label>Title</label>
          <select name="title-${b.index}">
            <option value="Mr">Mr</option>
            <option value="Ms">Ms</option>
            <option value="Mrs">Mrs</option>
            <option value="Mx">Mx</option>
          </select>
        </div>
        <div class="input-group">
          <label>First Name *</label>
          <input type="text" name="first-${b.index}" placeholder="First name" required>
        </div>
        <div class="input-group">
          <label>Last Name *</label>
          <input type="text" name="last-${b.index}" placeholder="Last name" required>
        </div>
      </div>
    </div>`
    )
    .join("");
}

function calculateFareUsd() {
  const outPrice = state.selectedOutbound ? state.selectedOutbound.priceUsd : 0;
  const retPrice = state.selectedReturn ? state.selectedReturn.priceUsd : 0;
  const perAdultFare = outPrice + retPrice;

  const adultsCost = state.pax.adults * perAdultFare;
  const childrenCost = state.pax.children * Math.round(perAdultFare * 0.75);
  const infantsCost = state.pax.infants * Math.round(perAdultFare * 0.15);
  const baseFare = adultsCost + childrenCost + infantsCost;

  const taxes = Math.round(baseFare * 0.14);

  const calcSeatFees = (leg) => {
    return state.checkout.selectedSeats[leg].reduce((sum, code) => {
      const seat = state.checkout.seatMaps[leg].find((s) => s.code === code);
      return sum + (seat ? seat.feeUsd : 0);
    }, 0);
  };
  const seatFees = calcSeatFees("outbound") + calcSeatFees("return");

  const travelerCount = getSeatedTravelerCount();
  let addonsCost = 0;
  if (state.checkout.addons.baggage) addonsCost += ADDON_PRICES_USD.baggage * travelerCount;
  if (state.checkout.addons.insurance) addonsCost += ADDON_PRICES_USD.insurance * travelerCount;
  if (state.checkout.addons.priority) addonsCost += ADDON_PRICES_USD.priority * travelerCount;

  const subtotal = baseFare + taxes + seatFees + addonsCost;
  const discount = Math.round(subtotal * state.checkout.promoDiscountRate);
  const total = Math.max(0, subtotal - discount);

  return { baseFare, taxes, seatFees, addonsCost, discount, total };
}

function renderFareSidebar() {
  const legs = [state.selectedOutbound];
  if (state.selectedReturn) legs.push(state.selectedReturn);

  document.getElementById("sidebarFlightsSummary").innerHTML = legs
    .map(
      (f, idx) => `
      <div class="sidebar-leg">
        <strong>${idx === 0 ? "Outbound" : "Return"}: ${f.fromCode} → ${f.toCode}</strong>
        <div>${f.date} · ${f.depTime}–${f.arrTime}</div>
        <small>${f.airline.name} (${f.flightNumber}) · ${state.cabin}</small>
      </div>`
    )
    .join("");

  // Update addon labels with current currency
  const count = getSeatedTravelerCount();
  document.querySelector('[data-addon="baggage"]').textContent = `+${formatMoney(ADDON_PRICES_USD.baggage * count)}`;
  document.querySelector('[data-addon="insurance"]').textContent = `+${formatMoney(ADDON_PRICES_USD.insurance * count)}`;
  document.querySelector('[data-addon="priority"]').textContent = `+${formatMoney(ADDON_PRICES_USD.priority * count)}`;

  const fare = calculateFareUsd();
  const lines = [
    `<div class="fare-line"><span>Base Fare</span><span>${formatMoney(fare.baseFare)}</span></div>`,
    `<div class="fare-line"><span>Taxes &amp; Airport Fees</span><span>${formatMoney(fare.taxes)}</span></div>`,
  ];
  if (fare.seatFees > 0) {
    lines.push(`<div class="fare-line"><span>Seat Upgrades</span><span>${formatMoney(fare.seatFees)}</span></div>`);
  }
  if (fare.addonsCost > 0) {
    lines.push(`<div class="fare-line"><span>Trip Extras</span><span>${formatMoney(fare.addonsCost)}</span></div>`);
  }
  if (fare.discount > 0) {
    lines.push(`<div class="fare-line discount"><span>Promo (${state.checkout.promoCode})</span><span>-${formatMoney(fare.discount)}</span></div>`);
  }

  document.getElementById("fareBreakdownLines").innerHTML = lines.join("");
  document.getElementById("fareTotalAmount").textContent = formatMoney(fare.total);
}

function bindCheckoutEvents() {
  document.getElementById("backToResultsBtn").addEventListener("click", () => {
    switchView("search");
  });

  document.getElementById("skipSeatsBtn").addEventListener("click", () => {
    autoAssignSeats("outbound");
    if (state.selectedReturn) autoAssignSeats("return");
    renderSeatMap();
    renderFareSidebar();
    setCheckoutStep(2);
  });

  document.getElementById("toPassengerStepBtn").addEventListener("click", () => {
    autoAssignSeats("outbound");
    if (state.selectedReturn) autoAssignSeats("return");
    renderFareSidebar();
    setCheckoutStep(2);
  });

  document.getElementById("backToSeatsBtn").addEventListener("click", () => setCheckoutStep(1));
  document.getElementById("backToPaxBtn").addEventListener("click", () => setCheckoutStep(2));

  // Addons live toggle
  [
    ["addonBaggage", "baggage"],
    ["addonInsurance", "insurance"],
    ["addonPriority", "priority"],
  ].forEach(([id, key]) => {
    document.getElementById(id).addEventListener("change", (e) => {
      state.checkout.addons[key] = e.target.checked;
      renderFareSidebar();
    });
  });

  // Promo code
  document.getElementById("applyPromoBtn").addEventListener("click", () => {
    const code = document.getElementById("promoInput").value.trim().toUpperCase();
    const fb = document.getElementById("promoFeedback");
    fb.hidden = false;
    if (PROMO_CODES[code]) {
      state.checkout.promoCode = code;
      state.checkout.promoDiscountRate = PROMO_CODES[code];
      fb.textContent = `Code ${code} applied (${Math.round(PROMO_CODES[code] * 100)}% off)!`;
      fb.className = "promo-feedback ok";
    } else {
      state.checkout.promoCode = "";
      state.checkout.promoDiscountRate = 0;
      fb.textContent = "Invalid promo code. Try SKY10 or FLY15.";
      fb.className = "promo-feedback err";
    }
    renderFareSidebar();
  });

  // Passenger form submit -> step 3
  document.getElementById("checkoutStep2").addEventListener("submit", (e) => {
    e.preventDefault();
    setCheckoutStep(3);
  });

  // Payment tabs
  document.querySelectorAll(".pay-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".pay-tab").forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");
      const method = tab.dataset.pay;
      state.checkout.payMethod = method;

      document.getElementById("payPanelCard").hidden = method !== "card";
      document.getElementById("payPanelUpi").hidden = method !== "upi";
      document.getElementById("payPanelNetbanking").hidden = method !== "netbanking";

      document.querySelectorAll("#payPanelCard input").forEach((inp) => (inp.required = method === "card"));
      document.getElementById("upiId").required = method === "upi";
    });
  });

  // Format card number nicely
  document.getElementById("cardNumber").addEventListener("input", (e) => {
    const digits = e.target.value.replace(/\D/g, "").slice(0, 16);
    e.target.value = digits.replace(/(.{4})/g, "$1 ").trim();
  });

  // Payment submit -> confirm booking
  document.getElementById("checkoutStep3").addEventListener("submit", (e) => {
    e.preventDefault();
    completeBooking();
  });

  document.getElementById("goToBookingsBtn").addEventListener("click", () => {
    switchView("bookings");
  });
}

function collectTravelers() {
  const forms = document.querySelectorAll("#passengerFormsContainer .pax-form-block");
  return Array.from(forms).map((block, i) => {
    const idx = i + 1;
    const title = block.querySelector(`[name="title-${idx}"]`).value;
    const first = block.querySelector(`[name="first-${idx}"]`).value.trim();
    const last = block.querySelector(`[name="last-${idx}"]`).value.trim();
    return `${title} ${first} ${last}`.trim();
  });
}

function generatePnr() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let pnr = "SW";
  for (let i = 0; i < 4; i++) {
    pnr += chars[Math.floor(Math.random() * chars.length)];
  }
  return pnr;
}

function completeBooking() {
  const fare = calculateFareUsd();
  const booking = {
    pnr: generatePnr(),
    createdAt: new Date().toISOString(),
    cabin: state.cabin,
    currency: state.currency,
    totalUsd: fare.total,
    displayTotal: formatMoney(fare.total),
    contactEmail: document.getElementById("contactEmail").value.trim(),
    contactPhone: document.getElementById("contactPhone").value.trim(),
    travelers: collectTravelers(),
    outbound: state.selectedOutbound,
    returnFlight: state.selectedReturn,
    seats: {
      outbound: [...state.checkout.selectedSeats.outbound],
      return: [...state.checkout.selectedSeats.return],
    },
  };

  state.bookings.unshift(booking);
  saveBookings();

  document.getElementById("confirmedPnr").textContent = booking.pnr;
  document.getElementById("confirmedTicketCard").innerHTML = renderTicketMarkup(booking);
  setCheckoutStep(4);
}

function renderTicketMarkup(b) {
  const legs = [
    { label: "Outbound", f: b.outbound, seats: b.seats.outbound },
    ...(b.returnFlight ? [{ label: "Return", f: b.returnFlight, seats: b.seats.return }] : []),
  ];

  return `
    <div class="ticket-card">
      <div class="ticket-top">
        <div>
          <strong>PNR: ${b.pnr}</strong> · <span>${b.cabin}</span>
        </div>
        <div>Paid: <strong>${b.displayTotal}</strong></div>
      </div>
      <div class="ticket-body">
        ${legs
          .map(
            (leg) => `
          <div class="ticket-leg-row">
            <div>
              <small>${leg.label} · ${leg.f.date}</small>
              <strong>${leg.f.fromCode} (${leg.f.depTime}) → ${leg.f.toCode} (${leg.f.arrTime})</strong>
              <div style="font-size:0.84rem;color:#64748b">${leg.f.airline.name} · ${leg.f.flightNumber}</div>
            </div>
            <div>
              <small>Assigned Seats</small>
              <strong>${leg.seats.length ? leg.seats.join(", ") : "Standard"}</strong>
            </div>
          </div>`
          )
          .join("")}
        <div class="ticket-meta-grid">
          <div>
            <small>Passengers</small>
            <strong>${b.travelers.join(", ")}</strong>
          </div>
          <div>
            <small>E-Ticket Sent To</small>
            <strong>${b.contactEmail}</strong>
          </div>
          <div>
            <small>Status</small>
            <strong style="color:#16a34a">Confirmed · Boarding Pass Ready</strong>
          </div>
        </div>
      </div>
    </div>`;
}

function updateBookingsBadge() {
  const badge = document.getElementById("bookingsCountBadge");
  badge.textContent = state.bookings.length;
  badge.hidden = state.bookings.length === 0;
}

function renderBookings() {
  const container = document.getElementById("bookingsContainer");
  if (state.bookings.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <h3>No flight bookings yet</h3>
        <p>Search for a route and complete a reservation to see your e-tickets here.</p>
        <button type="button" class="btn-primary" id="emptyBookNowBtn">Book Your First Flight</button>
      </div>`;
    document.getElementById("emptyBookNowBtn").addEventListener("click", () => switchView("search"));
    return;
  }

  container.innerHTML = state.bookings
    .map(
      (b) => `
      <div>
        ${renderTicketMarkup(b)}
        <div class="booking-actions">
          <button type="button" class="btn-secondary" onclick="window.print()">Print Ticket</button>
          <button type="button" class="btn-danger-outline cancel-booking-btn" data-pnr="${b.pnr}">Cancel Booking</button>
        </div>
      </div>`
    )
    .join("");

  container.querySelectorAll(".cancel-booking-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.bookings = state.bookings.filter((b) => b.pnr !== btn.dataset.pnr);
      saveBookings();
      renderBookings();
    });
  });
}

document.addEventListener("DOMContentLoaded", init);
