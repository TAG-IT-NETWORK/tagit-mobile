import { askForBrandPage, type AfterSaleDeps, type BrandPage, type RawTap } from "./api";
import { BRAND_PAGE_COPY, problemText } from "./copy";

/**
 * One press of a brand button: ask the server, then open the address it gave.
 * Returns the sentence to show under the button, or null when there is none.
 * Someone who has left the screen meanwhile is not taken to a site they are no
 * longer waiting for. Never throws.
 */
export async function pressBrandPage(
  tap: RawTap,
  page: BrandPage,
  deps: AfterSaleDeps,
  screen: { stillHere: () => boolean; openInBrowser: (url: string) => Promise<unknown> },
): Promise<string | null> {
  try {
    const answer = await askForBrandPage(tap, page, deps);
    if (!screen.stillHere()) return null;
    if (answer.kind !== "go") return problemText(answer.kind);
    await screen.openInBrowser(answer.url);
    return null;
  } catch {
    return BRAND_PAGE_COPY.later;
  }
}
