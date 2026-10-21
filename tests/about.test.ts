import { expect, test } from "vitest";
import config from "../src-tauri/tauri.conf.json";
import { appInformation } from "../src/platform/ipc";
test("About preview metadata comes from the shipped config", async () => {
  expect(await appInformation()).toEqual({ name: config.productName, version: config.version, copyright: config.bundle.copyright });
});