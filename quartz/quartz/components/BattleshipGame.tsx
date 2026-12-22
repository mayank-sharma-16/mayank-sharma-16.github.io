import { QuartzComponent, QuartzComponentConstructor } from "./types"
// @ts-ignore
import script from "./scripts/battleship.inline"

const BattleshipGame: QuartzComponent = () => {
  return null
}

BattleshipGame.afterDOMLoaded = script

export default (() => BattleshipGame) satisfies QuartzComponentConstructor