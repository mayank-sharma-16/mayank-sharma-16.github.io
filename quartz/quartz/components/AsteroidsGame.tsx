import { QuartzComponent, QuartzComponentConstructor } from "./types"
// @ts-ignore
import script from "./scripts/asteroids.inline"

const AsteroidsGame: QuartzComponent = () => {
  return null
}

AsteroidsGame.afterDOMLoaded = script

export default (() => AsteroidsGame) satisfies QuartzComponentConstructor