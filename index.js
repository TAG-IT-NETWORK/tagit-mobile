// App entry. Polyfills MUST load before anything that touches viem/wallet libs.
import "./src/onchain/polyfills";
// The third polyfill the email sign-in kit's setup notes ask for (the first
// two are the ones just above). It comes after ours on purpose and only fills
// what is still missing: crypto.getRandomValues, the source of randomness for
// the key made on this phone, stays the one set above.
import "@ethersproject/shims";

import { registerRootComponent } from "expo";
import App from "./App";

registerRootComponent(App);
