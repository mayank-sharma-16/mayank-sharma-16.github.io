import { QuartzComponent, QuartzComponentConstructor } from "./types"
// @ts-ignore
import script from "./scripts/block-stacker.inline"

const BlockStackerGame: QuartzComponent = () => {
  return null
}

BlockStackerGame.afterDOMLoaded = script

export default (() => BlockStackerGame) satisfies QuartzComponentConstructor