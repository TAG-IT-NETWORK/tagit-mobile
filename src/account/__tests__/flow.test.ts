import { ACCOUNT_COPY } from "../copy";
import { SIGN_IN_START, changeEmail, requestCode, submitCode, type SignInDeps, type SignInState } from "../flow";

function deps(over: Partial<SignInDeps> = {}) {
  let clock = 1_000_000;
  const d = {
    sendCode: jest.fn(async (_email: string) => {}),
    loginWithCode: jest.fn(async (_email: string, _code: string) => true),
    now: () => clock,
    ...over,
  };
  return { d, tick: (ms: number) => (clock += ms) };
}

describe("asking for a code", () => {
  it("sends nothing for text that is not an email", async () => {
    const { d } = deps();
    const next = await requestCode(SIGN_IN_START, "not an email", d);
    expect(d.sendCode).not.toHaveBeenCalled();
    expect(next).toEqual({ ...SIGN_IN_START, error: ACCOUNT_COPY.error.badEmail });
  });

  it("asks the provider for the email, trimmed and in lower case, and moves to the code step", async () => {
    const { d } = deps();
    const next = await requestCode(SIGN_IN_START, "  Shopper@Example.com ", d);
    expect(d.sendCode).toHaveBeenCalledTimes(1);
    expect(d.sendCode).toHaveBeenCalledWith("shopper@example.com");
    expect(next).toEqual({ phase: "code", email: "shopper@example.com", sentAt: 1_000_000, error: null });
  });

  it("stays on the email step, signed out, when the code could not be sent", async () => {
    const { d } = deps({ sendCode: jest.fn(async () => Promise.reject(new Error("offline"))) });
    const next = await requestCode(SIGN_IN_START, "shopper@example.com", d);
    expect(next.phase).toBe("email");
    expect(next.sentAt).toBeNull();
    expect(next.error).toBe(ACCOUNT_COPY.error.couldNotSend);
  });

  it("allows one request per 30 seconds, for any email", async () => {
    const { d, tick } = deps();
    const first = await requestCode(SIGN_IN_START, "shopper@example.com", d);

    tick(10_000);
    const tooSoon = await requestCode(first, "shopper@example.com", d);
    expect(d.sendCode).toHaveBeenCalledTimes(1);
    expect(tooSoon.phase).toBe("code");
    expect(tooSoon.error).toBe(ACCOUNT_COPY.signIn.resendWait(20));

    // Going back to the email step does not reset the wait.
    const other = await requestCode(changeEmail(tooSoon), "someone.else@example.com", d);
    expect(d.sendCode).toHaveBeenCalledTimes(1);
    expect(other.phase).toBe("email");

    tick(20_000);
    const again = await requestCode(first, "shopper@example.com", d);
    expect(d.sendCode).toHaveBeenCalledTimes(2);
    expect(again.error).toBeNull();
  });
});

describe("signing in with the code", () => {
  const onCodeStep: SignInState = { phase: "code", email: "shopper@example.com", sentAt: 1_000_000, error: null };

  it("does not ask the provider about text that is not a 6-digit code", async () => {
    const { d } = deps();
    for (const bad of ["", "12345", "abcdef", "1234567"]) {
      const next = await submitCode(onCodeStep, bad, d);
      expect(next).toEqual({ ...onCodeStep, error: ACCOUNT_COPY.error.badCode });
    }
    expect(d.loginWithCode).not.toHaveBeenCalled();
  });

  it("a wrong code fails: the person stays signed out, on the code step", async () => {
    const refused = deps({ loginWithCode: jest.fn(async () => false) });
    expect(await submitCode(onCodeStep, "000000", refused.d)).toEqual({
      ...onCodeStep,
      error: ACCOUNT_COPY.error.wrongCode,
    });

    const threw = deps({ loginWithCode: jest.fn(async () => Promise.reject(new Error("invalid code"))) });
    expect(await submitCode(onCodeStep, "000000", threw.d)).toEqual({
      ...onCodeStep,
      error: ACCOUNT_COPY.error.wrongCode,
    });
  });

  it("the right code signs in, with the email the code was sent to", async () => {
    const { d } = deps();
    const next = await submitCode(onCodeStep, " 123456 ", d);
    expect(d.loginWithCode).toHaveBeenCalledWith("shopper@example.com", "123456");
    expect(next).toEqual({ ...onCodeStep, phase: "done", error: null });
  });

  it("goes back to the email step when there is no email to check a code for", async () => {
    const { d } = deps();
    const next = await submitCode(SIGN_IN_START, "123456", d);
    expect(d.loginWithCode).not.toHaveBeenCalled();
    expect(next.phase).toBe("email");
  });
});
