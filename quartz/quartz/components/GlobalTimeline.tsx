import { QuartzComponent, QuartzComponentConstructor, QuartzComponentProps } from "./types"

export default (() => {
  const GlobalTimeline: QuartzComponent = ({ fileData }: QuartzComponentProps) => {
    if (fileData.slug !== "tools/timeline") return null

    return (
      <div id="global-timeline-wrapper">
        <div className="timeline-map-header">
          <div className="timeline-map-controls">
            <button type="button" id="timeline-lasso-btn" className="timeline-btn">
              Draw Map Lasso
            </button>
            <button
              type="button"
              id="timeline-clear-lasso-btn"
              className="timeline-btn secondary"
              disabled
            >
              Clear Lasso
            </button>
            <button type="button" id="timeline-toggle-custom-btn" className="timeline-btn secondary">
              + Add Event
            </button>
            <button type="button" id="timeline-sort-btn" className="timeline-btn secondary">
              Order: Newest First
            </button>
          </div>
          <span id="timeline-map-status" className="timeline-meta">
            Showing all locations
          </span>
        </div>

        <form id="timeline-custom-event-form" className="timeline-custom-form hidden">
          <div className="timeline-custom-grid">
            <input type="number" id="custom-ev-year" placeholder="Year (e.g. -44 or 1989)" required />
            <input type="text" id="custom-ev-date" placeholder="Display date (e.g. 44 BCE)" />
            <input type="text" id="custom-ev-location" placeholder="Location (optional)" />
            <input type="number" step="any" id="custom-ev-lat" placeholder="Lat (optional)" />
            <input type="number" step="any" id="custom-ev-lng" placeholder="Lng (optional)" />
            <button type="button" id="custom-ev-pick-map-btn" className="timeline-btn secondary">
              Pick on Map
            </button>
          </div>
          <textarea
            id="custom-ev-text"
            rows={2}
            placeholder="Describe your custom event..."
            required
          />
          <div className="timeline-custom-actions">
            <button type="submit" className="timeline-btn">
              Save Custom Event
            </button>
            <button type="button" id="custom-ev-cancel-btn" className="timeline-btn secondary">
              Cancel
            </button>
          </div>
        </form>

        <div id="timeline-map"></div>

        <div className="timeline-filters-bar">
          <div className="timeline-filter-group">
            <label htmlFor="timeline-search-input">
              Search{" "}
              <span id="timeline-semantic-badge" className="semantic-badge">
                Keyword + Semantic
              </span>
            </label>
            <input
              type="text"
              id="timeline-search-input"
              placeholder="Search keywords or concepts (e.g., 'overthrow of kings')..."
            />
          </div>

          <div className="timeline-filter-group timeline-time-group">
            <label>
              Time Period: <strong id="timeline-year-label">All Years</strong>
            </label>
            <div className="timeline-range-inputs">
              <input type="number" id="timeline-min-year" placeholder="Min year" />
              <span>to</span>
              <input type="number" id="timeline-max-year" placeholder="Max year" />
              <button type="button" id="timeline-reset-time-btn" className="timeline-btn secondary">
                Reset
              </button>
            </div>
          </div>

          <div className="timeline-filter-group">
            <label htmlFor="timeline-source-filter">Event Source</label>
            <select id="timeline-source-filter" className="timeline-select">
              <option value="all">All Events</option>
              <option value="custom">Custom Events Only</option>
              <option value="wiki">Wiki Events Only</option>
            </select>
          </div>

          <div className="timeline-filter-group">
            <label htmlFor="timeline-color-filter">Marker Color Code</label>
            <select id="timeline-color-filter" className="timeline-select">
              <option value="all">All Colors</option>
              <option value="default">Default (Blue)</option>
              <option value="crimson">Crimson</option>
              <option value="emerald">Emerald</option>
              <option value="amber">Amber</option>
              <option value="purple">Purple</option>
              <option value="teal">Teal</option>
            </select>
          </div>
        </div>

        <div className="timeline-saved-bar">
          <div className="timeline-saved-controls">
            <input type="text" id="timeline-save-name" placeholder="Saved search name..." />
            <button type="button" id="timeline-save-search-btn" className="timeline-btn">
              Save Search
            </button>
            <select id="timeline-saved-select" className="timeline-select">
              <option value="">Load saved search...</option>
            </select>
            <button type="button" id="timeline-load-search-btn" className="timeline-btn secondary">
              Load
            </button>
            <button type="button" id="timeline-delete-search-btn" className="timeline-btn secondary">
              Delete
            </button>
            <button type="button" id="timeline-export-searches-btn" className="timeline-btn secondary">
              Export JSON
            </button>
          </div>
          <div id="timeline-search-metrics" className="timeline-meta"></div>
        </div>

        <div id="timeline-result-count" className="timeline-meta"></div>
        <div id="global-timeline-container">
          <p className="timeline-status">Loading timeline...</p>
        </div>
      </div>
    )
  }

  GlobalTimeline.css = `
#global-timeline-wrapper { margin-top: 1rem; }
.hidden { display: none; }
.timeline-map-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.5rem;
  flex-wrap: wrap;
  gap: 0.5rem;
}
.timeline-map-controls {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
#timeline-map {
  width: 100%;
  height: 360px;
  border-radius: 8px;
  border: 1px solid var(--lightgray);
  margin-bottom: 1rem;
  z-index: 1;
}
.timeline-filters-bar {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1rem;
  padding: 0.85rem;
  background: var(--light);
  border: 1px solid var(--lightgray);
  border-radius: 8px;
  margin-bottom: 0.75rem;
}
@media (max-width: 700px) {
  .timeline-filters-bar { grid-template-columns: 1fr; }
}
.timeline-filter-group {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}
.timeline-filter-group label {
  font-size: 0.85rem;
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: 0.4rem;
}
.semantic-badge {
  font-size: 0.7rem;
  font-weight: 500;
  padding: 0.1rem 0.4rem;
  border-radius: 4px;
  background: var(--highlight);
  color: var(--secondary);
}
#timeline-search-input,
.timeline-range-inputs input,
.timeline-custom-form input,
.timeline-custom-form textarea,
#timeline-save-name {
  padding: 0.4rem 0.6rem;
  border: 1px solid var(--lightgray);
  border-radius: 6px;
  background: var(--light);
  color: var(--dark);
  font-size: 0.9rem;
}
.timeline-range-inputs {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  flex-wrap: wrap;
}
.timeline-range-inputs input { width: 6.5rem; }
.timeline-select {
  padding: 0.35rem 0.55rem;
  border: 1px solid var(--lightgray);
  border-radius: 6px;
  background: var(--light);
  color: var(--dark);
  font-size: 0.85rem;
}
.timeline-custom-form {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 0.75rem;
  margin-bottom: 0.75rem;
  border: 1px solid var(--lightgray);
  border-radius: 8px;
  background: var(--light);
}
.timeline-custom-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
  gap: 0.4rem;
}
.timeline-custom-actions,
.timeline-saved-controls {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  align-items: center;
}
.timeline-saved-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-bottom: 0.65rem;
}
.timeline-btn {
  padding: 0.35rem 0.75rem;
  border-radius: 6px;
  border: 1px solid var(--secondary);
  background: var(--secondary);
  color: var(--light);
  font-size: 0.85rem;
  cursor: pointer;
}
.timeline-btn.secondary {
  background: transparent;
  color: var(--dark);
  border-color: var(--lightgray);
}
.timeline-btn.active {
  background: #e63946;
  border-color: #e63946;
  color: #fff;
}
.timeline-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.timeline-meta { font-size: 0.85rem; color: var(--gray); }
.global-timeline-list {
  list-style: none;
  padding-left: 1.5rem;
  border-left: 2px solid var(--lightgray);
  margin-top: 1rem;
}
.global-timeline-item {
  position: relative;
  margin-bottom: 1rem;
  line-height: 1.5;
}
.global-timeline-item::before { display: none; }
.timeline-color-btn {
  position: absolute;
  left: -1.92rem;
  top: 0.36rem;
  width: 0.85rem;
  height: 0.85rem;
  padding: 0;
  border-radius: 50%;
  border: 2px solid var(--light);
  box-shadow: 0 0 0 1px var(--gray);
  cursor: pointer;
}
.timeline-custom-badge {
  font-size: 0.72rem;
  padding: 0.08rem 0.4rem;
  border-radius: 4px;
  background: var(--highlight);
  color: var(--secondary);
  margin-left: 0.25rem;
}
.timeline-location {
  font-size: 0.85em;
  font-weight: 500;
  color: var(--secondary);
}
.timeline-sources { font-size: 0.85em; color: var(--gray); }
.timeline-cluster-icon { background: transparent; border: none; }
.timeline-cluster-badge {
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  color: #fff;
  font-weight: 700;
  font-size: 0.82rem;
  border: 2px solid #ffffff;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.28);
}
`

  GlobalTimeline.afterDOMLoaded = `
const STORAGE_KEYS = {
  colors: "quartz.timeline.colors.v1",
  customEvents: "quartz.timeline.customEvents.v1",
  savedSearches: "quartz.timeline.savedSearches.v1",
  configs: "quartz.timeline.configs.v1",
};

const COLOR_CYCLE = [
  { id: "default", label: "Default", hex: "#2b6cb0" },
  { id: "crimson", label: "Crimson", hex: "#e63946" },
  { id: "emerald", label: "Emerald", hex: "#2a9d8f" },
  { id: "amber", label: "Amber", hex: "#e9a825" },
  { id: "purple", label: "Purple", hex: "#7b2cbf" },
  { id: "teal", label: "Teal", hex: "#008080" },
];

function getColorSpec(colorId) {
  return COLOR_CYCLE.find((c) => c.id === colorId) || COLOR_CYCLE[0];
}

function readJsonStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJsonStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

function makeEventId(ev, idx) {
  if (ev._isCustom && ev.id) return ev.id;
  const firstSrc = ev.descriptions?.[0]?.sourceSlug || "";
  return "wiki:" + ev.year + ":" + firstSrc + ":" + idx;
}

function decodeEmbedding(b64) {
  if (!b64) return null;
  const bin = atob(b64);
  const len = bin.length;
  const arr = new Int8Array(len);
  for (let i = 0; i < len; i++) arr[i] = bin.charCodeAt(i);
  return arr;
}

function isPointInPolygon(lat, lng, polygonLatLngs) {
  let inside = false;
  for (let i = 0, j = polygonLatLngs.length - 1; i < polygonLatLngs.length; j = i++) {
    const xi = polygonLatLngs[i][0], yi = polygonLatLngs[i][1];
    const xj = polygonLatLngs[j][0], yj = polygonLatLngs[j][1];
    const intersect =
      yi > lng !== yj > lng &&
      lat < ((xj - xi) * (lng - yi)) / (yj - yi || 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function polygonApproxAreaDeg2(coords) {
  if (!Array.isArray(coords) || coords.length < 3) return 0;
  let area = 0;
  for (let i = 0, j = coords.length - 1; i < coords.length; j = i++) {
    area += coords[j][0] * coords[i][1] - coords[i][0] * coords[j][1];
  }
  return Math.abs(area) / 2;
}

function cosineSim(a, b) {
  if (!a || !b || a.length !== b.length) return 0;
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na && nb ? dot / (Math.sqrt(na) * Math.sqrt(nb)) : 0;
}

function formatYear(y) {
  return y < 0 ? Math.abs(y) + " BCE" : y + " CE";
}

let leafletPromise = null;
function loadLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (leafletPromise) return leafletPromise;

  leafletPromise = new Promise((resolve, reject) => {
    const host = ["https://", "unpkg.com"].join("");
    if (!document.querySelector('link[data-leaflet-css="1"]')) {
      const css = document.createElement("link");
      css.rel = "stylesheet";
      css.dataset.leafletCss = "1";
      css.href = host + "/leaflet@1.9.4/dist/leaflet.css";
      document.head.appendChild(css);
    }

    const existing = document.querySelector('script[data-leaflet-js="1"]');
    if (existing) {
      existing.addEventListener("load", () => resolve(window.L), { once: true });
      existing.addEventListener("error", reject, { once: true });
      return;
    }

    const script = document.createElement("script");
    script.src = host + "/leaflet@1.9.4/dist/leaflet.js";
    script.dataset.leafletJs = "1";
    script.onload = () => resolve(window.L);
    script.onerror = reject;
    document.head.appendChild(script);
  });

  return leafletPromise;
}

let browserEmbedderPromise = null;
function getBrowserEmbedder() {
  if (!browserEmbedderPromise) {
    const cdn = ["https://", "cdn.jsdelivr.net/npm/@huggingface/transformers@3.4.0"].join("");
    browserEmbedderPromise = import(/* @vite-ignore */ cdn).then(({ pipeline }) =>
      pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2", { dtype: "q8" })
    );
  }
  return browserEmbedderPromise;
}

document.addEventListener("nav", async () => {
  const container = document.getElementById("global-timeline-container");
  const mapEl = document.getElementById("timeline-map");
  if (!container || !mapEl) return;

  if (mapEl._leaflet_id) {
    mapEl._leaflet_id = null;
    mapEl.innerHTML = "";
  }

  let wikiEvents = [];
  let L;
  try {
    const jsonPath = new URL("../static/timeline.json", window.location.href).pathname;
    const [res, leaflet] = await Promise.all([fetch(jsonPath), loadLeaflet()]);
    if (!res.ok) throw new Error("HTTP " + res.status);
    wikiEvents = await res.json();
    L = leaflet;
  } catch (err) {
    container.innerHTML = "<p>Failed to load timeline data or map library.</p>";
    console.error("GlobalTimeline init error:", err);
    return;
  }

  if (!Array.isArray(wikiEvents)) {
    container.innerHTML = "<p>No timeline events found in wiki articles.</p>";
    return;
  }

  let customEvents = readJsonStorage(STORAGE_KEYS.customEvents, []);
  let colorMap = readJsonStorage(STORAGE_KEYS.colors, {});
  let savedConfigs = readJsonStorage(STORAGE_KEYS.configs, {
    sortDesc: true,
    clusterGridPx: 54,
  });

  function buildAllEvents() {
    const normalizedWiki = wikiEvents.map((ev, idx) => {
      const copy = { ...ev, _isCustom: false };
      copy._id = makeEventId(copy, idx);
      copy._vec = ev.emb ? decodeEmbedding(ev.emb) : ev.embedding;
      return copy;
    });

    const normalizedCustom = customEvents.map((ev) => ({
      ...ev,
      _isCustom: true,
      _id: ev.id,
      descriptions: ev.descriptions || [
        { sourceTitle: "Custom Event", sourceSlug: "", text: ev.synthesizedText },
      ],
      _vec: null,
    }));

    return [...normalizedCustom, ...normalizedWiki];
  }

  let events = buildAllEvents();

  const map = L.map("timeline-map", { worldCopyJump: true }).setView([25, 15], 2);
  const osmTileUrl = ["https://", "tile.openstreetmap.org/{z}/{x}/{y}.png"].join("");
  L.tileLayer(osmTileUrl, {
    attribution: "© OpenStreetMap contributors",
    maxZoom: 18,
  }).addTo(map);
  requestAnimationFrame(() => map.invalidateSize());
  setTimeout(() => map.invalidateSize(), 250);

  let lassoPolygon = null;
  let lassoCoords = null;
  let isDrawingLasso = false;
  let isPickingMapCoord = false;
  let clusterLayerGroup = L.layerGroup().addTo(map);
  let queryEmbedding = null;
  let sortDesc = savedConfigs.sortDesc !== false;

  const yearsPool = events.map((e) => e.year).filter((y) => typeof y === "number" && !isNaN(y));
  const minDataYear = yearsPool.length ? Math.min(...yearsPool) : -3000;
  const maxDataYear = yearsPool.length ? Math.max(...yearsPool) : 2026;

  const minYearInput = document.getElementById("timeline-min-year");
  const maxYearInput = document.getElementById("timeline-max-year");
  const yearLabel = document.getElementById("timeline-year-label");
  const searchInput = document.getElementById("timeline-search-input");
  const sourceFilterEl = document.getElementById("timeline-source-filter");
  const colorFilterEl = document.getElementById("timeline-color-filter");
  const lassoBtn = document.getElementById("timeline-lasso-btn");
  const clearLassoBtn = document.getElementById("timeline-clear-lasso-btn");
  const mapStatus = document.getElementById("timeline-map-status");
  const resultCount = document.getElementById("timeline-result-count");
  const metricsEl = document.getElementById("timeline-search-metrics");
  const semanticBadge = document.getElementById("timeline-semantic-badge");
  const sortBtn = document.getElementById("timeline-sort-btn");

  const toggleCustomBtn = document.getElementById("timeline-toggle-custom-btn");
  const customForm = document.getElementById("timeline-custom-event-form");
  const pickMapBtn = document.getElementById("custom-ev-pick-map-btn");
  const cancelCustomBtn = document.getElementById("custom-ev-cancel-btn");

  const saveNameInput = document.getElementById("timeline-save-name");
  const saveSearchBtn = document.getElementById("timeline-save-search-btn");
  const savedSelect = document.getElementById("timeline-saved-select");
  const loadSearchBtn = document.getElementById("timeline-load-search-btn");
  const deleteSearchBtn = document.getElementById("timeline-delete-search-btn");
  const exportSearchesBtn = document.getElementById("timeline-export-searches-btn");

  minYearInput.value = minDataYear;
  maxYearInput.value = maxDataYear;

  function syncSortButton() {
    sortBtn.textContent = sortDesc ? "Order: Newest First" : "Order: Oldest First";
  }
  syncSortButton();

  sortBtn.addEventListener("click", () => {
    sortDesc = !sortDesc;
    savedConfigs.sortDesc = sortDesc;
    writeJsonStorage(STORAGE_KEYS.configs, savedConfigs);
    syncSortButton();
    applyFilters();
  });

  toggleCustomBtn.addEventListener("click", () => {
    customForm.classList.toggle("hidden");
  });
  cancelCustomBtn.addEventListener("click", () => {
    customForm.classList.add("hidden");
    isPickingMapCoord = false;
    pickMapBtn.classList.remove("active");
    mapEl.style.cursor = "";
  });
  pickMapBtn.addEventListener("click", () => {
    isPickingMapCoord = !isPickingMapCoord;
    pickMapBtn.classList.toggle("active", isPickingMapCoord);
    mapEl.style.cursor = isPickingMapCoord ? "pointer" : "";
  });

  map.on("click", (e) => {
    if (!isPickingMapCoord) return;
    document.getElementById("custom-ev-lat").value = e.latlng.lat.toFixed(4);
    document.getElementById("custom-ev-lng").value = e.latlng.lng.toFixed(4);
    isPickingMapCoord = false;
    pickMapBtn.classList.remove("active");
    mapEl.style.cursor = "";
  });

  customForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const year = parseInt(document.getElementById("custom-ev-year").value, 10);
    const text = document.getElementById("custom-ev-text").value.trim();
    if (isNaN(year) || !text) return;

    const displayDate = document.getElementById("custom-ev-date").value.trim() || formatYear(year);
    const location = document.getElementById("custom-ev-location").value.trim() || "Custom Location";
    const latRaw = parseFloat(document.getElementById("custom-ev-lat").value);
    const lngRaw = parseFloat(document.getElementById("custom-ev-lng").value);

    const newEvent = {
      id: "custom:" + Date.now() + ":" + Math.random().toString(36).slice(2, 7),
      year,
      displayDate,
      location,
      lat: !isNaN(latRaw) ? latRaw : null,
      lng: !isNaN(lngRaw) ? lngRaw : null,
      synthesizedText: text,
      descriptions: [{ sourceTitle: "Custom Event", sourceSlug: "", text }],
      createdAt: new Date().toISOString(),
    };

    customEvents.unshift(newEvent);
    writeJsonStorage(STORAGE_KEYS.customEvents, customEvents);
    colorMap[newEvent.id] = "emerald";
    writeJsonStorage(STORAGE_KEYS.colors, colorMap);

    events = buildAllEvents();
    customForm.reset();
    customForm.classList.add("hidden");
    applyFilters();
  });

  let tempPoints = [];
  let tempPolyline = null;

  function applyLassoCoords(coords) {
    if (lassoPolygon) map.removeLayer(lassoPolygon);
    lassoCoords = coords && coords.length >= 3 ? coords : null;
    if (lassoCoords) {
      lassoPolygon = L.polygon(lassoCoords, {
        color: "#e63946",
        fillColor: "#e63946",
        fillOpacity: 0.15,
        weight: 2,
      }).addTo(map);
      clearLassoBtn.disabled = false;
      lassoBtn.textContent = "Redraw Lasso";
      mapStatus.textContent = "Filtered by custom map lasso";
    } else {
      lassoPolygon = null;
      clearLassoBtn.disabled = true;
      lassoBtn.textContent = "Draw Map Lasso";
      mapStatus.textContent = "Showing all locations";
    }
  }

  lassoBtn.addEventListener("click", () => {
    isDrawingLasso = !isDrawingLasso;
    if (isDrawingLasso) {
      lassoBtn.textContent = "Drag on map to draw...";
      lassoBtn.classList.add("active");
      map.dragging.disable();
      mapEl.style.cursor = "crosshair";
    } else {
      lassoBtn.textContent = lassoCoords ? "Redraw Lasso" : "Draw Map Lasso";
      lassoBtn.classList.remove("active");
      map.dragging.enable();
      mapEl.style.cursor = "";
    }
  });

  map.on("mousedown", (e) => {
    if (!isDrawingLasso) return;
    tempPoints = [[e.latlng.lat, e.latlng.lng]];
    if (tempPolyline) map.removeLayer(tempPolyline);
    if (lassoPolygon) map.removeLayer(lassoPolygon);
    tempPolyline = L.polyline(tempPoints, { color: "#e63946", weight: 2, dashArray: "4,4" }).addTo(map);
  });

  map.on("mousemove", (e) => {
    if (!isDrawingLasso || tempPoints.length === 0) return;
    tempPoints.push([e.latlng.lat, e.latlng.lng]);
    tempPolyline.setLatLngs(tempPoints);
  });

  map.on("mouseup", () => {
    if (!isDrawingLasso || tempPoints.length < 3) return;
    if (tempPolyline) map.removeLayer(tempPolyline);
    isDrawingLasso = false;
    lassoBtn.classList.remove("active");
    map.dragging.enable();
    mapEl.style.cursor = "";
    applyLassoCoords(tempPoints);
    tempPoints = [];
    applyFilters();
  });

  clearLassoBtn.addEventListener("click", () => {
    applyLassoCoords(null);
    applyFilters();
  });

  document.getElementById("timeline-reset-time-btn").addEventListener("click", () => {
    minYearInput.value = minDataYear;
    maxYearInput.value = maxDataYear;
    applyFilters();
  });

  minYearInput.addEventListener("input", applyFilters);
  maxYearInput.addEventListener("input", applyFilters);
  sourceFilterEl.addEventListener("change", applyFilters);
  colorFilterEl.addEventListener("change", applyFilters);
  map.on("zoomend moveend", () => {
    renderClusteredMarkers(lastFilteredEvents);
  });

  let searchTimer = null;
  searchInput.addEventListener("input", () => {
    clearTimeout(searchTimer);
    const q = searchInput.value.trim();
    if (!q) {
      queryEmbedding = null;
      applyFilters();
      return;
    }
    applyFilters();
    searchTimer = setTimeout(async () => {
      try {
        semanticBadge.textContent = "Encoding query...";
        const embedder = await getBrowserEmbedder();
        const out = await embedder(q, { pooling: "mean", normalize: true });
        queryEmbedding = Array.from(out.data);
        semanticBadge.textContent = "Keyword + Semantic";
        applyFilters();
      } catch {
        semanticBadge.textContent = "Keyword only";
      }
    }, 250);
  });

  let lastFilteredEvents = [];
  let lastMetrics = null;

  function computeMetrics(visibleEvents, minY, maxY, rawQuery, durationMs) {
    const colorBreakdown = {};
    COLOR_CYCLE.forEach((c) => (colorBreakdown[c.id] = 0));
    let customCount = 0;
    let wikiCount = 0;
    let minFound = Infinity;
    let maxFound = -Infinity;

    visibleEvents.forEach((ev) => {
      const cid = colorMap[ev._id] || "default";
      colorBreakdown[cid] = (colorBreakdown[cid] || 0) + 1;
      if (ev._isCustom) customCount++;
      else wikiCount++;
      if (typeof ev.year === "number") {
        if (ev.year < minFound) minFound = ev.year;
        if (ev.year > maxFound) maxFound = ev.year;
      }
    });

    return {
      resultCount: visibleEvents.length,
      totalEvents: events.length,
      customCount,
      wikiCount,
      yearRange: {
        requestedMin: isNaN(minY) ? minDataYear : minY,
        requestedMax: isNaN(maxY) ? maxDataYear : maxY,
        observedMin: minFound === Infinity ? null : minFound,
        observedMax: maxFound === -Infinity ? null : maxFound,
      },
      colorBreakdown,
      hasLasso: Boolean(lassoCoords),
      lassoApproxAreaDeg2: polygonApproxAreaDeg2(lassoCoords),
      semanticActive: Boolean(rawQuery && queryEmbedding),
      searchDurationMs: Math.round(durationMs * 100) / 100,
    };
  }

  function applyFilters() {
    const t0 = performance.now();
    const minY = parseInt(minYearInput.value, 10);
    const maxY = parseInt(maxYearInput.value, 10);
    const rawQuery = searchInput.value.trim().toLowerCase();
    const sourceMode = sourceFilterEl.value;
    const colorMode = colorFilterEl.value;

    yearLabel.textContent =
      (isNaN(minY) ? formatYear(minDataYear) : formatYear(minY)) +
      " — " +
      (isNaN(maxY) ? formatYear(maxDataYear) : formatYear(maxY));

    const filtered = events
      .map((ev) => {
        if (sourceMode === "custom" && !ev._isCustom) return null;
        if (sourceMode === "wiki" && ev._isCustom) return null;

        const evColor = colorMap[ev._id] || "default";
        if (colorMode !== "all" && evColor !== colorMode) return null;

        if (!isNaN(minY) && ev.year < minY) return null;
        if (!isNaN(maxY) && ev.year > maxY) return null;

        if (lassoCoords) {
          if (ev.lat == null || ev.lng == null) return null;
          if (!isPointInPolygon(ev.lat, ev.lng, lassoCoords)) return null;
        }

        let relevance = 1;
        if (rawQuery) {
          const haystack = (
            (ev.synthesizedText || "") +
            " " +
            (ev.location || "") +
            " " +
            (ev.descriptions || []).map((d) => (d.sourceTitle || "") + " " + (d.text || "")).join(" ")
          ).toLowerCase();

          const keywordHit = haystack.includes(rawQuery);
          const semanticScore = queryEmbedding && ev._vec ? cosineSim(queryEmbedding, ev._vec) : 0;

          if (!keywordHit && semanticScore < 0.35) return null;
          relevance = (keywordHit ? 0.5 : 0) + semanticScore;
        }

        return { ev, relevance };
      })
      .filter(Boolean);

    filtered.sort((a, b) => {
      if (rawQuery && queryEmbedding && Math.abs(b.relevance - a.relevance) > 0.05) {
        return b.relevance - a.relevance;
      }
      return sortDesc ? b.ev.year - a.ev.year : a.ev.year - b.ev.year;
    });

    lastFilteredEvents = filtered.map((f) => f.ev);
    const durationMs = performance.now() - t0;
    lastMetrics = computeMetrics(lastFilteredEvents, minY, maxY, rawQuery, durationMs);

    metricsEl.textContent =
      "Metrics: " +
      lastMetrics.customCount + " custom · " +
      lastMetrics.wikiCount + " wiki · " +
      lastMetrics.searchDurationMs + " ms" +
      (lastMetrics.hasLasso ? " · lasso active" : "");

    renderClusteredMarkers(lastFilteredEvents);
    renderTimelineList(lastFilteredEvents);
  }

  function renderClusteredMarkers(visibleEvents) {
    clusterLayerGroup.clearLayers();
    const gridPx = savedConfigs.clusterGridPx || 54;
    const buckets = new Map();

    visibleEvents.forEach((ev) => {
      if (ev.lat == null || ev.lng == null) return;
      const pt = map.latLngToLayerPoint([ev.lat, ev.lng]);
      const gx = Math.floor(pt.x / gridPx);
      const gy = Math.floor(pt.y / gridPx);
      const key = gx + ":" + gy;
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(ev);
    });

    buckets.forEach((group) => {
      if (group.length === 1) {
        const ev = group[0];
        const colorSpec = getColorSpec(colorMap[ev._id] || "default");
        const marker = L.circleMarker([ev.lat, ev.lng], {
          radius: 7,
          fillColor: colorSpec.hex,
          color: "#ffffff",
          weight: 1.5,
          opacity: 1,
          fillOpacity: 0.9,
        });
        marker.bindPopup(
          "<strong>" + ev.displayDate + "</strong> (" + (ev.location || "Unknown") + ")<br/>" + ev.synthesizedText
        );
        marker.addTo(clusterLayerGroup);
      } else {
        const avgLat = group.reduce((s, e) => s + e.lat, 0) / group.length;
        const avgLng = group.reduce((s, e) => s + e.lng, 0) / group.length;

        const counts = {};
        group.forEach((e) => {
          const cid = colorMap[e._id] || "default";
          counts[cid] = (counts[cid] || 0) + 1;
        });
        const topColorId = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
        const topHex = getColorSpec(topColorId).hex;

        const size = Math.min(48, 28 + Math.round(Math.log2(group.length) * 6));
        const icon = L.divIcon({
          className: "timeline-cluster-icon",
          html:
            '<div class="timeline-cluster-badge" style="background:' +
            topHex +
            ";width:" +
            size +
            "px;height:" +
            size +
            'px;">' +
            group.length +
            "</div>",
          iconSize: [size, size],
        });

        const clusterMarker = L.marker([avgLat, avgLng], { icon });
        clusterMarker.on("click", () => {
          const bounds = L.latLngBounds(group.map((e) => [e.lat, e.lng]));
          map.fitBounds(bounds.pad(0.25));
        });
        clusterMarker.bindTooltip(group.length + " events (click to zoom)");
        clusterMarker.addTo(clusterLayerGroup);
      }
    });
  }

  function renderTimelineList(visibleEvents) {
    resultCount.textContent =
      "Showing " + visibleEvents.length + " of " + events.length + " events";

    if (visibleEvents.length === 0) {
      container.innerHTML = "<p>No events match your current map, time, and search filters.</p>";
      return;
    }

    const ul = document.createElement("ul");
    ul.className = "global-timeline-list";

    visibleEvents.forEach((ev) => {
      const li = document.createElement("li");
      li.className = "global-timeline-item";

      const colorId = colorMap[ev._id] || "default";
      const colorSpec = getColorSpec(colorId);

      const dotBtn = document.createElement("button");
      dotBtn.type = "button";
      dotBtn.className = "timeline-color-btn";
      dotBtn.style.backgroundColor = colorSpec.hex;
      dotBtn.title = "Marker color: " + colorSpec.label + " (click to cycle)";
      dotBtn.setAttribute("aria-label", "Cycle marker color, current: " + colorSpec.label);
      dotBtn.addEventListener("click", () => {
        const curIdx = COLOR_CYCLE.findIndex((c) => c.id === (colorMap[ev._id] || "default"));
        const next = COLOR_CYCLE[(curIdx + 1) % COLOR_CYCLE.length];
        colorMap[ev._id] = next.id;
        writeJsonStorage(STORAGE_KEYS.colors, colorMap);
        applyFilters();
      });
      li.appendChild(dotBtn);

      const dateEl = document.createElement("strong");
      dateEl.textContent = ev.displayDate;
      li.appendChild(dateEl);

      if (ev.location) {
        const locEl = document.createElement("span");
        locEl.className = "timeline-location";
        locEl.textContent = " · " + ev.location;
        li.appendChild(locEl);
      }

      li.appendChild(document.createTextNode(": "));

      const textEl = document.createElement("span");
      textEl.textContent = ev.synthesizedText + " ";
      li.appendChild(textEl);

      if (ev._isCustom) {
        const badge = document.createElement("span");
        badge.className = "timeline-custom-badge";
        badge.textContent = "custom";
        li.appendChild(badge);
      } else {
        const sourcesSpan = document.createElement("span");
        sourcesSpan.className = "timeline-sources";
        sourcesSpan.appendChild(document.createTextNode("("));
        (ev.descriptions || []).forEach((d, idx) => {
          const a = document.createElement("a");
          a.href = "../" + d.sourceSlug;
          a.className = "internal";
          a.textContent = d.sourceTitle;
          sourcesSpan.appendChild(a);
          if (idx < ev.descriptions.length - 1) {
            sourcesSpan.appendChild(document.createTextNode(", "));
          }
        });
        sourcesSpan.appendChild(document.createTextNode(")"));
        li.appendChild(sourcesSpan);
      }

      ul.appendChild(li);
    });

    container.innerHTML = "";
    container.appendChild(ul);
  }

  function getSavedSearches() {
    return readJsonStorage(STORAGE_KEYS.savedSearches, []);
  }

  function refreshSavedSelect() {
    const list = getSavedSearches();
    savedSelect.innerHTML = '<option value="">Load saved search...</option>';
    list.forEach((item) => {
      const opt = document.createElement("option");
      opt.value = item.id;
      opt.textContent = item.name + " (" + (item.metrics?.resultCount ?? 0) + " results)";
      savedSelect.appendChild(opt);
    });
  }

  saveSearchBtn.addEventListener("click", () => {
    const name = saveNameInput.value.trim() || "Search " + new Date().toLocaleString();
    const record = {
      id: "search:" + Date.now(),
      schemaVersion: 1,
      name,
      savedAt: new Date().toISOString(),
      query: {
        keywords: searchInput.value.trim(),
        concepts: searchInput.value.trim(),
        semanticEnabled: Boolean(queryEmbedding),
      },
      timePeriod: {
        minYear: parseInt(minYearInput.value, 10),
        maxYear: parseInt(maxYearInput.value, 10),
      },
      lasso: {
        coords: lassoCoords ? lassoCoords.map(([a, b]) => [a, b]) : null,
      },
      customMarkers: {
        filterMode: sourceFilterEl.value,
        eventsSnapshot: customEvents,
      },
      configs: {
        sortDesc,
        colorFilter: colorFilterEl.value,
        clusterGridPx: savedConfigs.clusterGridPx || 54,
        colorAssignments: { ...colorMap },
      },
      metrics: lastMetrics || {},
      extensions: {},
    };

    const list = getSavedSearches();
    list.unshift(record);
    writeJsonStorage(STORAGE_KEYS.savedSearches, list);
    saveNameInput.value = "";
    refreshSavedSelect();
    savedSelect.value = record.id;
  });

  loadSearchBtn.addEventListener("click", () => {
    const id = savedSelect.value;
    if (!id) return;
    const record = getSavedSearches().find((s) => s.id === id);
    if (!record) return;

    searchInput.value = record.query?.keywords || "";
    minYearInput.value = record.timePeriod?.minYear ?? minDataYear;
    maxYearInput.value = record.timePeriod?.maxYear ?? maxDataYear;
    sourceFilterEl.value = record.customMarkers?.filterMode || "all";
    colorFilterEl.value = record.configs?.colorFilter || "all";
    sortDesc = record.configs?.sortDesc !== false;
    syncSortButton();

    if (record.configs?.colorAssignments) {
      colorMap = { ...colorMap, ...record.configs.colorAssignments };
      writeJsonStorage(STORAGE_KEYS.colors, colorMap);
    }

    applyLassoCoords(record.lasso?.coords || null);
    queryEmbedding = null;
    applyFilters();

    if (searchInput.value.trim()) {
      searchInput.dispatchEvent(new Event("input"));
    }
  });

  deleteSearchBtn.addEventListener("click", () => {
    const id = savedSelect.value;
    if (!id) return;
    const next = getSavedSearches().filter((s) => s.id !== id);
    writeJsonStorage(STORAGE_KEYS.savedSearches, next);
    refreshSavedSelect();
  });

  exportSearchesBtn.addEventListener("click", () => {
    const payload = {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      savedSearches: getSavedSearches(),
      customEvents,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "timeline-saved-searches.json";
    a.click();
    URL.revokeObjectURL(url);
  });

  refreshSavedSelect();
  applyFilters();
});
`

  return GlobalTimeline
}) satisfies QuartzComponentConstructor