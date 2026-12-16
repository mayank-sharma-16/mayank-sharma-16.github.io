import { QuartzComponent, QuartzComponentConstructor, QuartzComponentProps } from "./types"

export default (() => {
  const GlobalTimeline: QuartzComponent = ({ fileData }: QuartzComponentProps) => {
    if (fileData.slug !== "tools/timeline") return null

    return (
      <div id="global-timeline-container">
        <p className="timeline-status">Loading timeline...</p>
      </div>
    )
  }

  GlobalTimeline.afterDOMLoaded = `
    document.addEventListener("nav", () => {
      const container = document.getElementById("global-timeline-container");
      if (!container) return;

      const jsonPath = new URL("../static/timeline.json", window.location.href).pathname;

      fetch(jsonPath)
        .then((res) => {
          if (!res.ok) throw new Error("Failed to load timeline.json");
          return res.json();
        })
        .then((events) => {
          if (!Array.isArray(events) || events.length === 0) {
            container.innerHTML = "<p>No timeline events found in wiki articles.</p>";
            return;
          }

          const ul = document.createElement("ul");
          ul.className = "global-timeline-list";

          events.forEach((ev) => {
            const li = document.createElement("li");
            li.className = "global-timeline-item";

            const dateEl = document.createElement("strong");
            dateEl.textContent = ev.displayDate + ": ";

            const textEl = document.createElement("span");
            textEl.textContent = ev.synthesizedText + " ";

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

            li.appendChild(dateEl);
            li.appendChild(textEl);
            li.appendChild(sourcesSpan);
            ul.appendChild(li);
          });

          container.innerHTML = "";
          container.appendChild(ul);
        })
        .catch((err) => {
          console.error(err);
          container.innerHTML = "<p>Error loading timeline data.</p>";
        });
    });
  `

  GlobalTimeline.css = `
    .global-timeline-list {
      list-style: none;
      padding-left: 1.25rem;
      border-left: 2px solid var(--lightgray);
      margin-top: 1.5rem;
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
    .timeline-sources {
      font-size: 0.85em;
      color: var(--gray);
    }
  `

  return GlobalTimeline
}) satisfies QuartzComponentConstructor
