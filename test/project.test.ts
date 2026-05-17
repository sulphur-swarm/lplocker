/**
 * Project setup tests.
 * These tests verify the Foundry project configuration is correct.
 * Actual Solidity contract tests are in *.t.sol files run via `forge test`.
 */
import { expect, test, describe } from "bun:test";
import { existsSync } from "fs";
import { join } from "path";

const ROOT = join(import.meta.dir, "..");

describe("Foundry project setup", () => {
  test("foundry.toml exists", () => {
    expect(existsSync(join(ROOT, "foundry.toml"))).toBe(true);
  });

  test("src/ directory exists", () => {
    expect(existsSync(join(ROOT, "src"))).toBe(true);
  });

  test("test/ directory exists", () => {
    expect(existsSync(join(ROOT, "test"))).toBe(true);
  });

  test("script/ directory exists", () => {
    expect(existsSync(join(ROOT, "script"))).toBe(true);
  });

  test("OpenZeppelin contracts installed", () => {
    expect(
      existsSync(join(ROOT, "lib/openzeppelin-contracts/contracts/token/ERC20/IERC20.sol"))
    ).toBe(true);
  });

  test("forge-std installed", () => {
    expect(existsSync(join(ROOT, "lib/forge-std/src/Test.sol"))).toBe(true);
  });

  test("out/ directory exists (forge build ran)", () => {
    expect(existsSync(join(ROOT, "out"))).toBe(true);
  });
});
