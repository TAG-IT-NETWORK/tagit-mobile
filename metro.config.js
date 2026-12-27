// Extends Expo's default Metro config. .npmrc `node-linker=hoisted` produces a
// flat node_modules, so no pnpm overrides are needed.
//
// The resolver rules below are the ones the email sign-in kit (@privy-io/expo)
// documents for React Native 0.78 or older. Remove them when the app moves to
// a React Native where package exports are on by default.
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

config.resolver.resolveRequest = (context, moduleName, platform) => {
  // Their package exports do not work with Metro: resolve the classic way.
  if (moduleName === "isows" || moduleName.startsWith("zustand")) {
    const ctx = { ...context, unstable_enablePackageExports: false };
    return ctx.resolveRequest(ctx, moduleName, platform);
  }
  // Its exports are wrong for React Native: take the browser build.
  if (moduleName === "jose") {
    const ctx = { ...context, unstable_conditionNames: ["browser"] };
    return ctx.resolveRequest(ctx, moduleName, platform);
  }
  // The kit itself is published with package exports only.
  if (moduleName.startsWith("@privy-io/")) {
    const ctx = { ...context, unstable_enablePackageExports: true };
    return ctx.resolveRequest(ctx, moduleName, platform);
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
