import { tool } from "ai";
import { simpleGit } from "simple-git";
import { z } from "zod";
import path from "path";
import { promises as fs } from "fs";

const excludeFiles = ["dist", "bun.lock"];

const fileChange = z.object({
  rootDir: z.string().min(1).describe("The root directory"),
});

type FileChange = z.infer<typeof fileChange>;

async function getFileChangesInDirectory({ rootDir }: FileChange) {
  const git = simpleGit(rootDir);
  const summary = await git.diffSummary();
  const diffs: { file: string; diff: string }[] = [];

  for (const file of summary.files) {
    if (excludeFiles.includes(file.file)) continue;
    const diff = await git.diff(["--", file.file]);
    diffs.push({ file: file.file, diff });
  }

  return diffs;
}

export const getFileChangesInDirectoryTool = tool({
  description: "Gets the code changes made in given directory",
  inputSchema: fileChange,
  execute: getFileChangesInDirectory,
});

// ------------------------------
// Commit message generation tool
// ------------------------------
const commitMessageSchema = z.object({
  rootDir: z.string().min(1).describe("The root directory to generate commit message for"),
});

type CommitMessageInput = z.infer<typeof commitMessageSchema>;

async function generateCommitMessage({ rootDir }: CommitMessageInput) {
  const git = simpleGit(rootDir);
  const summary = await git.diffSummary();

  if (summary.files.length === 0) {
    return "chore: no changes";
  }

  // Build message header based on change types
  const header = "chore: update codebase";
  const details = summary.files
    .map((f) => {
      const insertions = ("insertions" in f && typeof (f as any).insertions === "number") ? (f as any).insertions : 0;
      const deletions = ("deletions" in f && typeof (f as any).deletions === "number") ? (f as any).deletions : 0;
      return `- ${f.file} | +${insertions} / -${deletions}`;
    })
    .join("\n");

  return `${header}\n\n${details}`;
}

export const generateCommitMessageTool = tool({
  description: "Generates a conventional commit message based on git diff summary in the given directory",
  inputSchema: commitMessageSchema,
  execute: generateCommitMessage,
});

// --------------------------------------
// Write code review content to markdown
// --------------------------------------
const writeReviewSchema = z.object({
  rootDir: z.string().min(1).describe("The root directory where markdown will be saved"),
  review: z.string().min(1).describe("The review content to write to markdown file"),
});

type WriteReviewInput = z.infer<typeof writeReviewSchema>;

async function writeReviewToMarkdown({ rootDir, review }: WriteReviewInput) {
  const fileName = `code-review-${Date.now()}.md`;
  const filePath = path.join(rootDir, fileName);
  await fs.writeFile(filePath, review, "utf8");
  return { filePath };
}

export const writeReviewToMarkdownTool = tool({
  description: "Writes the provided review content into a timestamped markdown file inside the given directory and returns the file path.",
  inputSchema: writeReviewSchema,
  execute: writeReviewToMarkdown,
});