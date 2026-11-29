import { readFile } from "node:fs/promises";

/** Read-only file access for data-pack fixtures. */
export async function readTextFileUtf8(absolutePath: string): Promise<string> {
  return readFile(absolutePath, { encoding: "utf8", flag: "r" });
}