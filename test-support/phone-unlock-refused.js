/**
 * Stand-in for the phone-unlock module (expo-local-authentication) in tests.
 * The real one is native code and cannot load here (jest.config.js maps the
 * package name to this file).
 *
 * It refuses by default: a test that does not say what the phone answers gets
 * "no unlock", so no test can reach an email-account signature by accident.
 * Tests of the unlock itself replace it with `jest.mock`.
 */
module.exports = {
  authenticateAsync: async () => ({ success: false, error: "not_available", warning: "test stand-in: no unlock" }),
};
