import { QuartzComponent, QuartzComponentConstructor } from "./types"
// @ts-ignore
import script from "./scripts/cliffwalking.inline"

const CliffWalkingSim: QuartzComponent = () => {
  return null
}

CliffWalkingSim.afterDOMLoaded = script

export default (() => CliffWalkingSim) satisfies QuartzComponentConstructor