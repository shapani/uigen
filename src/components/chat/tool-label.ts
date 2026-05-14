
function extractBasename(filePath: unknown): string {
  if (typeof filePath !== "string" || filePath.trim() === "") return "file";
  const parts = filePath.replace(/\/+$/, "").split("/");
  return parts[parts.length - 1] || "file";
}

function prettifyToolName(toolName: string): string {
  return toolName
    .split(/[_-]+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export function getToolLabel(
  toolName: string,
  args: Record<string, unknown>
): string {
  const command = args.command;
  const basename = extractBasename(args.path);

  if (toolName === "str_replace_editor" && typeof command === "string") {
    switch (command) {
      case "create":      return `Creating ${basename}`;
      case "str_replace": return `Editing ${basename}`;
      case "view":        return `Reading ${basename}`;
      case "insert":      return `Updating ${basename}`;
      case "undo_edit":   return `Reverting ${basename}`;
    }
  }

  if (toolName === "file_manager" && typeof command === "string") {
    switch (command) {
      case "rename": return `Renaming ${basename}`;
      case "delete": return `Deleting ${basename}`;
    }
  }

  return prettifyToolName(toolName);
}
