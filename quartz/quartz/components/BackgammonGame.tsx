import { QuartzComponent, QuartzComponentConstructor } from "./types"
// @ts-ignore
import script from "./scripts/backgammon.inline"

const BackgammonGame: QuartzComponent = () => {
  return null
}

BackgammonGame.afterDOMLoaded = script

export default (() => BackgammonGame) satisfies QuartzComponentConstructor