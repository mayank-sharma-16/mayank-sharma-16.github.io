import { QuartzComponent, QuartzComponentConstructor } from "./types"
// @ts-ignore
import script from "./scripts/blackjack.inline"

const BlackjackGame: QuartzComponent = () => {
  return null
}

BlackjackGame.afterDOMLoaded = script

export default (() => BlackjackGame) satisfies QuartzComponentConstructor