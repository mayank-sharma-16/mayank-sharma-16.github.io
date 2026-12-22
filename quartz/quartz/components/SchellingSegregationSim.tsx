import { QuartzComponent, QuartzComponentConstructor } from "./types"
// @ts-ignore
import script from "./scripts/schelling-segregation.inline"

const SchellingSegregationSim: QuartzComponent = () => {
  return null
}

SchellingSegregationSim.afterDOMLoaded = script

export default (() => SchellingSegregationSim) satisfies QuartzComponentConstructor