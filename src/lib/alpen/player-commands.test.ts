import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BEDROCK_COMMANDS } from "./content.ts";
import {
  mergeLegacyCommands,
  parseCommandCatalog,
  seedCommandGroups,
  toPlayerCommandCatalog,
} from "./player-commands.ts";

describe("player command catalog", () => {
  it("merges the Java and Bedrock legacy lists without duplicating base commands", () => {
    const groups = mergeLegacyCommands(
      null,
      {
        oldJava: { cmd: "/custom Spieler", text: "Custom Java command" },
      },
      {
        oldBedrock: { cmd: "/custom .Spieler", text: "Custom Bedrock command" },
      },
    );
    const custom = groups.find((group) => group.id === "weitere")?.rows[0];
    assert.equal(custom?.cmd, "/custom Spieler");
    assert.equal(custom?.bedrockCmd, "/custom .Spieler");
    assert.equal(custom?.text, "Custom Bedrock command");
    assert.equal(groups.filter((group) => group.id === "claims").length, 1);
  });

  it("preserves empty groups in a saved catalog so deleted commands stay deleted", () => {
    const emptyGroup = { ...seedCommandGroups()[0], rows: [] };
    const saved = toPlayerCommandCatalog([emptyGroup], "owner");
    assert.deepEqual(parseCommandCatalog(saved), [emptyGroup]);
  });

  it("falls back to the seeded commands for an absent catalog", () => {
    assert.deepEqual(mergeLegacyCommands(null, null, null), seedCommandGroups());
  });

  it("shows Bedrock-specific command syntax and excludes Java-only voice commands", () => {
    const groups = seedCommandGroups();
    const claims = groups.find((group) => group.id === "claims");
    const homes = groups.find((group) => group.id === "homes");
    const voice = groups.find((group) => group.id === "voice");

    assert.equal(
      claims?.rows.find((row) => row.cmd === "/accesstrust Spieler")?.bedrockCmd,
      "/accesstrust .Spieler",
    );
    assert.equal(
      homes?.rows.find((row) => row.cmd === "/sethome Name")?.bedrockCmd,
      "/sethome:sethome Name",
    );
    assert.ok(voice?.rows.every((row) => row.bedrockUnavailable));
    assert.ok(!BEDROCK_COMMANDS.some((row) => row.cmd.startsWith("/voicechat")));
  });

  it("keeps Bedrock corrections when loading a previously saved catalog", () => {
    const groups = seedCommandGroups().map((group) => ({
      ...group,
      rows: group.rows.map((row) => ({
        ...row,
        ...(row.cmd === "/sethome Name" ? { bedrockCmd: "/sethome Name" } : {}),
        ...(row.cmd.startsWith("/voicechat")
          ? { bedrockCmd: row.cmd, bedrockUnavailable: undefined }
          : {}),
      })),
    }));
    const merged = mergeLegacyCommands({ version: 1, groups }, null, null);
    const homes = merged.find((group) => group.id === "homes");
    const voice = merged.find((group) => group.id === "voice");

    assert.equal(
      homes?.rows.find((row) => row.cmd === "/sethome Name")?.bedrockCmd,
      "/sethome:sethome Name",
    );
    assert.ok(voice?.rows.every((row) => row.bedrockUnavailable && !row.bedrockCmd));
  });

  it("merges the Bedrock namespaced home command into Homes instead of duplicating it", () => {
    const groups = mergeLegacyCommands(null, null, {
      oldHome: { cmd: "/sethome:sethome Name", text: "Speichert ein Home." },
    });

    assert.equal(groups.find((group) => group.id === "weitere"), undefined);
    assert.equal(
      groups
        .find((group) => group.id === "homes")
        ?.rows.find((row) => row.cmd === "/sethome Name")?.bedrockCmd,
      "/sethome:sethome Name",
    );
  });
});
