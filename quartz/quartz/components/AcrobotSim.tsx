import { QuartzComponent, QuartzComponentConstructor } from "./types"
// @ts-ignore
import script from "./scripts/acrobot.inline"

const AcrobotSim: QuartzComponent = () => {
  return null
}

AcrobotSim.afterDOMLoaded = script

export default (() => AcrobotSim) satisfies QuartzComponentConstructor