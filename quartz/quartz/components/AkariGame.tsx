import { QuartzComponent, QuartzComponentConstructor } from "./types"
// @ts-ignore
import script from "./scripts/akari.inline"

const AkariGame: QuartzComponent = () => {
  return null
}

AkariGame.afterDOMLoaded = script

export default (() => AkariGame) satisfies QuartzComponentConstructor