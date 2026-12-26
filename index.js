// App entry. Polyfills MUST load before anything that touches viem/wallet libs.
import "./src/onchain/polyfills";
// The sign-in kit's own polyfill comes second on purpose. It only fills what is
// still missing (subtle, randomUUID): crypto.getRandomValues, the source of
// randomness for the key made on this phone, stays the one set just above.
import "@privy-io/expo/polyfills";

import { registerRootComponent } from "expo";
import App from "./App";

registerRootComponent(App);
