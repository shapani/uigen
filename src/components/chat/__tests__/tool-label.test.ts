import { test, expect } from "vitest";
import { getToolLabel } from "../tool-label";

// str_replace_editor — each command with a path
test("getToolLabel: str_replace_editor create", () => {
  expect(getToolLabel("str_replace_editor", { command: "create", path: "/App.jsx" })).toBe("Creating App.jsx");
});

test("getToolLabel: str_replace_editor str_replace", () => {
  expect(getToolLabel("str_replace_editor", { command: "str_replace", path: "/src/Button.jsx" })).toBe("Editing Button.jsx");
});

test("getToolLabel: str_replace_editor view", () => {
  expect(getToolLabel("str_replace_editor", { command: "view", path: "/App.jsx" })).toBe("Reading App.jsx");
});

test("getToolLabel: str_replace_editor insert", () => {
  expect(getToolLabel("str_replace_editor", { command: "insert", path: "/App.jsx" })).toBe("Updating App.jsx");
});

test("getToolLabel: str_replace_editor undo_edit", () => {
  expect(getToolLabel("str_replace_editor", { command: "undo_edit", path: "/App.jsx" })).toBe("Reverting App.jsx");
});

// str_replace_editor — no path falls back to "file"
test("getToolLabel: str_replace_editor create without path", () => {
  expect(getToolLabel("str_replace_editor", { command: "create" })).toBe("Creating file");
});

test("getToolLabel: str_replace_editor create with empty path", () => {
  expect(getToolLabel("str_replace_editor", { command: "create", path: "" })).toBe("Creating file");
});

// str_replace_editor — no command falls back to prettified name
test("getToolLabel: str_replace_editor with no command", () => {
  expect(getToolLabel("str_replace_editor", {})).toBe("Str Replace Editor");
});

test("getToolLabel: str_replace_editor with unknown command", () => {
  expect(getToolLabel("str_replace_editor", { command: "something_else", path: "/App.jsx" })).toBe("Str Replace Editor");
});

// file_manager commands
test("getToolLabel: file_manager rename", () => {
  expect(getToolLabel("file_manager", { command: "rename", path: "/old.ts" })).toBe("Renaming old.ts");
});

test("getToolLabel: file_manager delete", () => {
  expect(getToolLabel("file_manager", { command: "delete", path: "/src/utils.ts" })).toBe("Deleting utils.ts");
});

test("getToolLabel: file_manager with no command", () => {
  expect(getToolLabel("file_manager", {})).toBe("File Manager");
});

// Unknown tool — prettify fallback
test("getToolLabel: unknown snake_case tool", () => {
  expect(getToolLabel("unknown_tool", {})).toBe("Unknown Tool");
});

test("getToolLabel: unknown kebab-case tool", () => {
  expect(getToolLabel("my-custom-tool", {})).toBe("My Custom Tool");
});

test("getToolLabel: single word tool", () => {
  expect(getToolLabel("calculator", {})).toBe("Calculator");
});

// Path edge cases
test("getToolLabel: deeply nested path uses only basename", () => {
  expect(getToolLabel("str_replace_editor", { command: "create", path: "/a/b/c/Component.tsx" })).toBe("Creating Component.tsx");
});

test("getToolLabel: path with trailing slash", () => {
  expect(getToolLabel("str_replace_editor", { command: "view", path: "/App.jsx/" })).toBe("Reading App.jsx");
});
