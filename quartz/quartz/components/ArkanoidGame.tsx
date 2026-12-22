import { QuartzComponent, QuartzComponentConstructor } from "./types"
// @ts-ignore
import script from "./scripts/arkanoid.inline"

const ArkanoidGame: QuartzComponent = () => {
  return null
}

ArkanoidGame.afterDOMLoaded = script

export default (() => ArkanoidGame) satisfies QuartzComponentConstructor