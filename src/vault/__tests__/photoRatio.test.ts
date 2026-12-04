import { photoBoxRatio, PHOTO_RATIO_MAX, PHOTO_RATIO_MIN } from "../photoRatio";

describe("photoBoxRatio", () => {
  it("is square until the photo's size is known", () => {
    expect(photoBoxRatio(undefined, undefined)).toBe(1);
    expect(photoBoxRatio(0, 400)).toBe(1);
    expect(photoBoxRatio(400, 0)).toBe(1);
    expect(photoBoxRatio(Number.NaN, 400)).toBe(1);
  });

  it("follows the photo's own shape", () => {
    expect(photoBoxRatio(1000, 1000)).toBe(1);
    expect(photoBoxRatio(1200, 1000)).toBeCloseTo(1.2);
    expect(photoBoxRatio(900, 1000)).toBeCloseTo(0.9);
  });

  it("stays within 4:5 and 3:2 for extreme photos", () => {
    expect(photoBoxRatio(2000, 800)).toBe(PHOTO_RATIO_MAX);
    expect(photoBoxRatio(500, 1500)).toBe(PHOTO_RATIO_MIN);
  });
});
