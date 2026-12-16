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
          </div>
          <span id="timeline-map-status" className="timeline-meta">
            Showing all locations
          </span>
        </div>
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
        </div>

        <div id="timeline-result-count" className="timeline-meta"></div>
        <div id="global-timeline-container">
          <p className="timeline-status">Loading timeline...</p>
        </div>
      </div>
    )
  }

  GlobalTimeline.afterDOMLoaded = `
    function decodeEmbedding(b64) {
      if (!b64) return null;
      const bin = atob(b64);
      const len = bin.length;
      const arr = new Int8Array(len);
      for (let i = 0; i < len; i++) {
        arr[i] = bin.charCodeAt(i);
      }
      return arr;
    }

    function isPointInPolygon(lat, lng, polygonLatLngs) {
      let inside = false;
      for (let i = 0, j = polygonLatLngs.length - 1; i < polygonLatLngs.length; j = i++) {
        const xi = polygonLatLngs[i][0], yi = polygonLatLngs[i][1];
        const xj = polygonLatLngs[j][0], yj = polygonLatLngs[j][1];
        const intersect = ((yi > lng) !== (yj > lng)) &&
          (lat < (xj - xi) * (lng - yi) / ((yj - yi) || 1e-12) + xi);
        if (intersect) inside = !inside;
      }
      return inside;
    }

    function cosineSim(a, b) {
      if (!a || !b || a.length !== b.length) return 0;
      let dot = 0, na = 0, nb = 0;
      for (let i = 0; i < a.length; i++) {
        dot += a[i] * b[i];
        na += a[i] * a[i];
        nb += b[i] * b[i];
      }
      return (na && nb) ? dot / (Math.sqrt(na) * Math.sqrt(nb)) : 0;
    }

    function formatYear(y) {
      return y < 0 ? Math.abs(y) + " BCE" : y + " CE";
    }

    function loadLeaflet() {
      if (window.L) return Promise.resolve(window.L);
      return new Promise((resolve, reject) => {
        const host = ["https://", "unpkg.com"].join("");
        const css = document.createElement("link");
        css.rel = "stylesheet";
        css.href = host + "/leaflet@1.9.4/dist/leaflet.css";
        document.head.appendChild(css);

        const script = document.createElement("script");
        script.src = host + "/leaflet@1.9.4/dist/leaflet.js";
        script.onload = () => resolve(window.L);
        script.onerror = reject;
        document.head.appendChild(script);
      });
    }

    let browserEmbedderPromise = null;
    function getBrowserEmbedder() {
      if (!browserEmbedderPromise) {
        const cdn = ["https://", "cdn.jsdelivr.net/npm/@huggingface/transformers@3.4.0"].join("");
        browserEmbedderPromise = import(/* @vite-ignore */ cdn)
          .then(({ pipeline }) => pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2", { dtype: "q8" }));
      }
      return browserEmbedderPromise;
    }

    document.addEventListener("nav", async () => {
      const container = document.getElementById("global-timeline-container");
      const mapEl = document.getElementById("timeline-map");
      if (!container || !mapEl) return;

      const jsonPath = new URL("../static/timeline.json", window.location.href).pathname;
      const [events, L] = await Promise.all([
        fetch(jsonPath).then((r) => r.json()),
        loadLeaflet(),
      ]);

      if (!Array.isArray(events) || events.length === 0) {
        container.innerHTML = "<p>No timeline events found in wiki articles.</p>";
        return;
      }

      events.forEach((ev) => {
        ev._vec = ev.emb ? decodeEmbedding(ev.emb) : ev.embedding;
      });

      const map = L.map("timeline-map", { worldCopyJump: true }).setView([25, 15], 2);
      const osmTileUrl = ["https://", "tile.openstreetmap.org/{z}/{x}/{y}.png"].join("");
      L.tileLayer(osmTileUrl, {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 18,
      }).addTo(map);
      setTimeout(() => map.invalidateSize(), 100);

      let lassoPolygon = null;
      let lassoCoords = null;
      let isDrawingLasso = false;
      let activeMarkers = [];
      let queryEmbedding = null;

      const minDataYear = Math.min(...events.map((e) => e.year));
      const maxDataYear = Math.max(...events.map((e) => e.year));

      const minYearInput = document.getElementById("timeline-min-year");
      const maxYearInput = document.getElementById("timeline-max-year");
      const yearLabel = document.getElementById("timeline-year-label");
      const searchInput = document.getElementById("timeline-search-input");
      const lassoBtn = document.getElementById("timeline-lasso-btn");
      const clearLassoBtn = document.getElementById("timeline-clear-lasso-btn");
      const mapStatus = document.getElementById("timeline-map-status");
      const resultCount = document.getElementById("timeline-result-count");
      const semanticBadge = document.getElementById("timeline-semantic-badge");

      minYearInput.value = minDataYear;
      maxYearInput.value = maxDataYear;

      let tempPoints = [];
      let tempPolyline = null;

      lassoBtn.addEventListener("click", () => {
        isDrawingLasso = !isDrawingLasso;
        if (isDrawingLasso) {
          lassoBtn.textContent = "Drag on map to draw...";
          lassoBtn.classList.add("active");
          map.dragging.disable();
          mapEl.style.cursor = "crosshair";
        } else {
          lassoBtn.textContent = "Draw Map Lasso";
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
        lassoCoords = tempPoints;
        lassoPolygon = L.polygon(lassoCoords, {
          color: "#e63946",
          fillColor: "#e63946",
          fillOpacity: 0.15,
          weight: 2,
        }).addTo(map);

        tempPoints = [];
        isDrawingLasso = false;
        lassoBtn.textContent = "Redraw Lasso";
        lassoBtn.classList.remove("active");
        clearLassoBtn.disabled = false;
        map.dragging.enable();
        mapEl.style.cursor = "";
        mapStatus.textContent = "Filtered by custom map lasso";
        applyFilters();
      });

      clearLassoBtn.addEventListener("click", () => {
        if (lassoPolygon) map.removeLayer(lassoPolygon);
        lassoPolygon = null;
        lassoCoords = null;
        clearLassoBtn.disabled = true;
        lassoBtn.textContent = "Draw Map Lasso";
        mapStatus.textContent = "Showing all locations";
        applyFilters();
      });

      document.getElementById("timeline-reset-time-btn").addEventListener("click", () => {
        minYearInput.value = minDataYear;
        maxYearInput.value = maxDataYear;
        applyFilters();
      });
      minYearInput.addEventListener("input", applyFilters);
      maxYearInput.addEventListener("input", applyFilters);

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
 function applyFilters() {
        const minY = parseInt(minYearInput.value, 10);
        const maxY = parseInt(maxYearInput.value, 10);
        const rawQuery = searchInput.value.trim().toLowerCase();

        yearLabel.textContent =
          (isNaN(minY) ? formatYear(minDataYear) : formatYear(minY)) +
          " — " +
          (isNaN(maxY) ? formatYear(maxDataYear) : formatYear(maxY));

        const filtered = events
          .map((ev) => {
            if (!isNaN(minY) && ev.year < minY) return null;
            if (!isNaN(maxY) && ev.year > maxY) return null;

            if (lassoCoords) {
              if (ev.lat == null || ev.lng == null) return null;
              if (!isPointInPolygon(ev.lat, ev.lng, lassoCoords)) return null;
            }

            let relevance = 1;
            if (rawQuery) {
              const haystack = (
                ev.synthesizedText +
                " " +
                (ev.location || "") +
                " " +
                ev.descriptions.map((d) => d.sourceTitle + " " + d.text).join(" ")
              ).toLowerCase();

              const keywordHit = haystack.includes(rawQuery);
              const semanticScore = queryEmbedding ? cosineSim(queryEmbedding, ev._vec) : 0;

              if (!keywordHit && semanticScore < 0.35) return null;
              relevance = (keywordHit ? 0.5 : 0) + semanticScore;
            }

            return { ev, relevance };
          })
          .filter(Boolean);

        if (rawQuery && queryEmbedding) {
          filtered.sort((a, b) => b.relevance - a.relevance);
        }

        renderMapMarkers(filtered.map((f) => f.ev));
        renderTimelineList(filtered.map((f) => f.ev));
      }

      function renderMapMarkers(visibleEvents) {
        activeMarkers.forEach((m) => map.removeLayer(m));
        activeMarkers = [];

        visibleEvents.forEach((ev) => {
          if (ev.lat == null || ev.lng == null) return;
          const marker = L.circleMarker([ev.lat, ev.lng], {
            radius: 6,
            fillColor: "#2b6cb0",
            color: "#ffffff",
            weight: 1.5,
            opacity: 1,
            fillOpacity: 0.85,
          }).addTo(map);

          marker.bindPopup(
            \`<strong>\${ev.displayDate}</strong> (\${ev.location})<br/>\${ev.synthesizedText}\`
          );
          activeMarkers.push(marker);
        });
      }

      function renderTimelineList(visibleEvents) {
        resultCount.textContent = \`Showing \${visibleEvents.length} of \${events.length} events\`;

        if (visibleEvents.length === 0) {
          container.innerHTML = "<p>No events match your current map, time, and search filters.</p>";
          return;
        }

        const ul = document.createElement("ul");
        ul.className = "global-timeline-list";

        visibleEvents.forEach((ev) => {
          const li = document.createElement("li");
          li.className = "global-timeline-item";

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

          const sourcesSpan = document.createElement("span");
          sourcesSpan.className = "timeline-sources";
          sourcesSpan.appendChild(document.createTextNode("("));

          ev.descriptions.forEach((d, idx) => {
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
          ul.appendChild(li);
        });

        container.innerHTML = "";
        container.appendChild(ul);
      }

      applyFilters();
    });
  `

  GlobalTimeline.css = `
    #global-timeline-wrapper {
      margin-top: 1rem;
    }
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
      .timeline-filters-bar {
        grid-template-columns: 1fr;
      }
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
    .timeline-range-inputs input {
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
    }
    .timeline-range-inputs input {
      width: 6.5rem;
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
    .timeline-btn:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }
    .timeline-meta {
      font-size: 0.85rem;
      color: var(--gray);
    }
    .global-timeline-list {
      list-style: none;
      padding-left: 1.25rem;
      border-left: 2px solid var(--lightgray);
      margin-top: 1rem;
    }
    .global-timeline-item {
      position: relative;
      margin-bottom: 1rem;
      line-height: 1.5;
    }
    .global-timeline-item::before {
      content: "";
      position: absolute;
      left: -1.55rem;
      top: 0.45rem;
      width: 0.5rem;
      height: 0.5rem;
      border-radius: 50%;
      background-color: var(--secondary);
    }
    .timeline-location {
      font-size: 0.85em;
      font-weight: 500;
      color: var(--secondary);
    }
    .timeline-sources {
      font-size: 0.85em;
      color: var(--gray);
    }
  `

  return GlobalTimeline
}) satisfies QuartzComponentConstructor