import { QuartzComponent, QuartzComponentConstructor } from "./types"
// @ts-ignore
import script from "./scripts/boids.inline"

const BoidsSim: QuartzComponent = () => {
  return null
}

BoidsSim.afterDOMLoaded = script

export default (() => BoidsSim) satisfies QuartzComponentConstructor