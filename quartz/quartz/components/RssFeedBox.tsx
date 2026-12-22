import { QuartzComponent, QuartzComponentConstructor, QuartzComponentProps } from "./types"

export default (() => {
  const RssFeedBox: QuartzComponent = ({ fileData }: QuartzComponentProps) => {
    if (fileData.slug !== "index") return null

    return (
      <section id="rss-aggregator-section" className="rss-aggregator">
        <div className="rss-aggregator-header">
          <h2>Aggregated Feeds</h2>
          <span id="rss-feed-meta" className="rss-meta"></span>
        </div>
        <div className="rss-controls">
          <input
            type="search"
            id="rss-search-input"
            placeholder="Search aggregated RSS entries..."
          />
          <select id="rss-source-filter" aria-label="Filter by feed source">
            <option value="">All feeds</option>
          </select>
        </div>
        <div id="rss-feed-list">
          <p className="rss-meta">Loading feeds...</p>
        </div>
      </section>
    )
  }

  RssFeedBox.afterDOMLoaded = `
    document.addEventListener("nav", async () => {
      const listEl = document.getElementById("rss-feed-list");
      const searchEl = document.getElementById("rss-search-input");
      const sourceEl = document.getElementById("rss-source-filter");
      const metaEl = document.getElementById("rss-feed-meta");
      if (!listEl || !searchEl || !sourceEl || !metaEl) return;

      let data;
      try {
        const res = await fetch("./static/rss-feed.json");
        if (!res.ok) throw new Error("Feed JSON unavailable");
        data = await res.json();
      } catch {
        listEl.innerHTML = "<p class='rss-meta'>No aggregated feed items yet.</p>";
        return;
      }

      const feeds = Array.isArray(data.feeds) ? data.feeds : [];
      const items = Array.isArray(data.items) ? data.items : [];

      sourceEl.innerHTML = '<option value="">All feeds</option>';
      feeds.forEach((f) => {
        const opt = document.createElement("option");
        opt.value = f.feedUrl;
        opt.textContent = f.title;
        sourceEl.appendChild(opt);
      });

      function render() {
        const q = searchEl.value.trim().toLowerCase();
        const selectedFeed = sourceEl.value;
        const filtered = items.filter((item) => {
          if (selectedFeed && item.feedUrl !== selectedFeed) return false;
          if (!q) return true;
          const hay = (item.title + " " + item.summary + " " + item.feedTitle).toLowerCase();
          return hay.includes(q);
        });

        metaEl.textContent = feeds.length + " feeds · " + filtered.length + " items";
        listEl.innerHTML = "";

        if (filtered.length === 0) {
          listEl.innerHTML = "<p class='rss-meta'>No matching feed items.</p>";
          return;
        }

        const ul = document.createElement("ul");
        ul.className = "rss-item-list";

        filtered.slice(0, 30).forEach((item) => {
          const li = document.createElement("li");
          li.className = "rss-item";

          const a = document.createElement("a");
          a.href = item.link;
          a.target = "_blank";
          a.rel = "noopener noreferrer";
          a.className = "external rss-item-title";
          a.textContent = item.title;
          li.appendChild(a);

          const sub = document.createElement("div");
          sub.className = "rss-item-meta";
          sub.textContent = item.feedTitle + (item.pubDate ? " · " + item.pubDate : "");
          li.appendChild(sub);

          if (item.summary) {
            const p = document.createElement("p");
            p.className = "rss-item-summary";
            p.textContent = item.summary;
            li.appendChild(p);
          }

          ul.appendChild(li);
        });

        listEl.appendChild(ul);
      }

      searchEl.addEventListener("input", render);
      sourceEl.addEventListener("change", render);
      render();
    });
  `

  RssFeedBox.css = `
    .rss-aggregator {
      margin-top: 2rem;
      padding-top: 1.25rem;
      border-top: 1px solid var(--lightgray);
    }
    .rss-aggregator-header {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 0.75rem;
      flex-wrap: wrap;
    }
    .rss-controls {
      display: flex;
      gap: 0.5rem;
      margin: 0.75rem 0 1rem;
      flex-wrap: wrap;
    }
    #rss-search-input,
    #rss-source-filter {
      padding: 0.4rem 0.65rem;
      border: 1px solid var(--lightgray);
      border-radius: 6px;
      background: var(--light);
      color: var(--dark);
      font-size: 0.9rem;
    }
    #rss-search-input {
      flex: 1 1 220px;
    }
    .rss-item-list {
      list-style: none;
      padding-left: 0;
      margin: 0;
    }
    .rss-item {
      padding: 0.65rem 0;
      border-bottom: 1px solid var(--lightgray);
    }
    .rss-item-title {
      font-weight: 600;
    }
    .rss-item-meta,
    .rss-meta {
      font-size: 0.82rem;
      color: var(--gray);
    }
    .rss-item-summary {
      margin: 0.25rem 0 0;
      font-size: 0.9rem;
      line-height: 1.45;
    }
  `

  return RssFeedBox
}) satisfies QuartzComponentConstructor
