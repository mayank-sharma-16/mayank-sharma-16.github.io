import { PageLayout, SharedLayout } from "./quartz/cfg"
import * as Component from "./quartz/components"
import PageChat from "./quartz/components/PageChat"
import Game2048 from "./quartz/components/Game2048"
import CoachStudio from "./quartz/components/CoachStudio"

import AkariGame from "./quartz/components/AkariGame"
import ArkanoidGame from "./quartz/components/ArkanoidGame"
import AsteroidsGame from "./quartz/components/AsteroidsGame"
import BackgammonGame from "./quartz/components/BackgammonGame"
import BattleshipGame from "./quartz/components/BattleshipGame"
import BlockStackerGame from "./quartz/components/BlockStackerGame"
import CliffWalkingSim from "./quartz/components/CliffWalkingSim"
import BlackjackGame from "./quartz/components/BlackjackGame"

import AcrobotSim from "./quartz/components/AcrobotSim"
import GameOfLifeSim from "./quartz/components/GameOfLifeSim"
import BoidsSim from "./quartz/components/BoidsSim"


import SchellingSegregationSim from "./quartz/components/SchellingSegregationSim"
import { h } from "preact"

// components shared across all pages
export const sharedPageComponents: SharedLayout = {
  head: Component.Head(),
  header: [
    (() => {
      return () => h("span", { class: "header-text" }, "Monthly Unique Visitors: 61.59k")
    })()
  ],
  afterBody: [
    Component.ConditionalRender({
      component: PageChat(),
      condition: (page) =>
        page.fileData.slug !== "index" &&
        !page.fileData.slug?.startsWith("tags/") &&
        !page.fileData.slug?.startsWith("tools/"),
    }),
    Component.ConditionalRender({
      component: CoachStudio(),
      condition: (page) => page.fileData.slug === "tools/studio",
    }),
    Component.ConditionalRender({
      component: Game2048(),
      condition: (page) => page.fileData.slug === "games/2048",
    }),
    Component.ConditionalRender({
      component: Component.GlobalTimeline(),
      condition: (page) => page.fileData.slug === "tools/timeline",
    }),
    Component.ConditionalRender({
      component: AkariGame(),
      condition: (page) => page.fileData.slug === "games/akari",
    }),
    Component.ConditionalRender({
      component: ArkanoidGame(),
      condition: (page) => page.fileData.slug === "games/arkanoid",
    }),
    Component.ConditionalRender({
      component: AsteroidsGame(),
      condition: (page) => page.fileData.slug === "games/asteroids",
    }),
    Component.ConditionalRender({
      component: BackgammonGame(),
      condition: (page) => page.fileData.slug === "games/backgammon",
    }),
    Component.ConditionalRender({
      component: BattleshipGame(),
      condition: (page) => page.fileData.slug === "games/battleship",
    }),
    Component.ConditionalRender({
      component: Component.RssFeedBox(),
      condition: (page) => page.fileData.slug === "index",
    }),
    Component.ConditionalRender({
      component: BlackjackGame(),
      condition: (page) => page.fileData.slug === "tools/blackjack",
    }),
    Component.ConditionalRender({
      component: BlockStackerGame(),
      condition: (page) => page.fileData.slug === "games/block-stacker",
    }),
    Component.ConditionalRender({
      component: AcrobotSim(),
      condition: (page) => page.fileData.slug === "games/acrobot",
    }),
    Component.ConditionalRender({
      component: CliffWalkingSim(),
      condition: (page) => page.fileData.slug === "models/cliffwalking",
    }),
    Component.ConditionalRender({
      component: SchellingSegregationSim(),
      condition: (page) => page.fileData.slug === "models/schelling-segregation",
    }),
    Component.ConditionalRender({
      component: GameOfLifeSim(),
      condition: (page) => page.fileData.slug === "simulations/conways-game-of-life",
    }),
    Component.ConditionalRender({
      component: BoidsSim(),
      condition: (page) => page.fileData.slug === "simulations/boids",
    }),
    
    Component.ConditionalRender({
      component: Component.Graph({
        localGraph: {
          showTags: true,
          depth: -1, // Renders all notes across the entire site immediately
          scale: 1.1,
          repelForce: 0.5,
          centerForce: 0.3,
          linkDistance: 30,
          fontSize: 0.6,
          opacityScale: 1,
        },
        globalGraph: {
          showTags: true,
          repelForce: 0.5,
          centerForce: 0.3,
          linkDistance: 30,
          fontSize: 0.6,
          opacityScale: 1,
          enableRadial: true,
        },
      }),
      condition: (page) => page.fileData.slug === "tools/graph",
    }),
    Component.DesktopOnly(Component.TableOfContents()),
    Component.DesktopOnly(Component.Backlinks()),
    Component.DesktopOnly(Component.Explorer()),
  ],
  footer: Component.Footer({
    links: {
      "Write a Note to Mank": "https://forms.gle/Sqf9tc9CoHCufKJNA",
      "Facebook": "https://www.facebook.com/profile.php?id=61594404141618",
      "Instagram": "https://www.instagram.com/mank.notes/",
      "Quora": "https://www.quora.com/profile/Mayank-Sharma-7963",
      "Threads": "https://www.threads.com/@mank.notes",
      "Reddit": "https://www.reddit.com/user/manknotes/",
      "Tumblr": "https://www.tumblr.com/manknotes",
      "BlueSky": "https://bsky.app/profile/manknotes.bsky.social",
      "Mastodon": "https://mastodon.social/@manknotes",
      "Substack": "https://substack.com/@manknotes",
      "Medium": "https://medium.com/@manknotes",
      "Letterboxd": "https://letterboxd.com/manknotes/"
    },
  }),
}

// components for pages that display a single page (e.g. a single note)
export const defaultContentPageLayout: PageLayout = {
  beforeBody: [
    Component.ConditionalRender({
      component: Component.Breadcrumbs(),
      condition: (page) => page.fileData.slug !== "index",
    }),
    Component.ArticleTitle(),
    Component.ContentMeta(),
    Component.TagList(),
  ],
  left: [
    Component.PageTitle(),
    Component.MobileOnly(Component.Spacer()),
    Component.Flex({
      components: [
        {
          Component: Component.Search(),
          grow: true,
        },
        { Component: Component.Darkmode() },
        { Component: Component.ReaderMode() },
      ],
    }),
    Component.DesktopOnly(Component.TableOfContents()),
    Component.DesktopOnly(Component.Backlinks()),
    Component.DesktopOnly(Component.Explorer()),
  ],
  right: [],

}

// components for pages that display lists of pages (e.g. tags or folders)
export const defaultListPageLayout: PageLayout = {
  beforeBody: [Component.Breadcrumbs(), Component.ArticleTitle(), Component.ContentMeta()],
  left: [
    Component.PageTitle(),
    Component.MobileOnly(Component.Spacer()),
    Component.Flex({
      components: [
        {
          Component: Component.Search(),
          grow: true,
        },
        { Component: Component.Darkmode() },
      ],
    }),
    Component.Explorer(),
  ],
  right: [],
}
