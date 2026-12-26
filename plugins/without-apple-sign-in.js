/**
 * Takes the "Sign in with Apple" entitlement back out of the iPhone app.
 *
 * The email sign-in kit needs the expo-apple-authentication package to be
 * installed, and Expo adds that entitlement by itself for any app that has
 * the package. This app offers email sign-in only, and its signing profile
 * does not carry the Sign in with Apple capability, so a build with the
 * entitlement fails at signing.
 *
 * Expo's own step runs first and this one after it: steps registered later
 * run earlier, and the app's plugins are registered before Expo's defaults.
 * `src/account/__tests__/build-config.test.ts` checks the resolved result.
 */
const { withEntitlementsPlist } = require("expo/config-plugins");

const ENTITLEMENT = "com.apple.developer.applesignin";

/** The entitlements without Sign in with Apple. Every other key is kept. */
function strip(entitlements) {
  const { [ENTITLEMENT]: _dropped, ...rest } = entitlements;
  return rest;
}

const withoutAppleSignIn = (config) =>
  withEntitlementsPlist(config, (mod) => {
    mod.modResults = strip(mod.modResults);
    return mod;
  });

module.exports = withoutAppleSignIn;
module.exports.strip = strip;
module.exports.ENTITLEMENT = ENTITLEMENT;
