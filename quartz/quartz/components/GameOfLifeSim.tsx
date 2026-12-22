import { QuartzComponent, QuartzComponentConstructor } from "./types"
// @ts-ignore
import script from "./scripts/game-of-life.inline"

const GameOfLifeSim: QuartzComponent = () => {
  return null
}

GameOfLifeSim.afterDOMLoaded = script

export default (() => GameOfLifeSim) satisfies QuartzComponentConstructor