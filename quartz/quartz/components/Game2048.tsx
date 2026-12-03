import { QuartzComponent, QuartzComponentConstructor } from "./types"
// @ts-ignore
import script from "./scripts/game2048.inline"

const Game2048: QuartzComponent = () => {
  return null
}

Game2048.afterDOMLoaded = script

export default (() => Game2048) satisfies QuartzComponentConstructor