export const meta = {
  name: "ship-pr",
  description: "Runs after speckit-implement or on manual command: uses feature/<spec-name> for a new spec, otherwise asks for the branch name; verifies npm build/test/lint, commits, pushes, opens an MR to main, watches checks without merging, and writes a short review.",
  phases: ["Prepare", "Branch & code", "Verify", "Commit", "Push & MR", "Checks", "Review"]
};

const FAST = "opencode/deepseek-v4.1-flash-free";
const STRONG = "opencode/big-pickle";

const prepSchema = {
  type: "object",
  properties: {
    ok: { type: "boolean" },
    error: { type: "string" },
    specFound: { type: "boolean" },
    specDir: { type: "string" },
    branchName: { type: "string" },
    currentBranch: { type: "string" },
    targetBranchExists: { type: "boolean" },
    mainExists: { type: "boolean" },
    worktreeDirty: { type: "boolean" },
    remoteName: { type: "string" },
    remoteUrl: { type: "string" },
    hostKind: { type: "string", enum: ["github", "gitlab", "other", "none"] },
    cliAuthenticated: { type: "boolean" },
    tasksDone: { type: "number" },
    tasksOpen: { type: "number" },
    openTasks: { type: "array", items: { type: "string" } },
    featureTitle: { type: "string" },
    suggestedType: { type: "string", enum: ["feat", "fix", "refactor", "chore"] },
    summary: { type: "string" }
  },
  required: ["ok", "error", "specFound", "specDir", "branchName", "currentBranch", "targetBranchExists", "mainExists", "worktreeDirty", "remoteName", "remoteUrl", "hostKind", "cliAuthenticated", "tasksDone", "tasksOpen", "openTasks", "featureTitle", "suggestedType", "summary"]
};

const prepPrompt = [
  "You are the Prepare agent for a post-implement release workflow in the ratatoui-clientapp repository.",
  "Work from the project root (your current working directory; it contains package.json and .specify/).",
  "This phase is READ-ONLY: do not modify files, do not create or switch branches, do not stage or commit, do not push.",
  "",
  "Tasks:",
  "1. Try to find the active spec-kit feature folder. If .specify/feature.json exists, read its feature_directory value (relative to repo root, or absolute) and use it if that folder exists and contains tasks.md. Otherwise look for specs/*/ directories containing tasks.md and pick the one whose tasks.md was modified most recently, e.g. with ls -lt specs/*/tasks.md. If a valid spec folder exists, set specFound=true.",
  "2. If specFound=true: let folderName be the basename of the spec folder and compute branchName as 'feature/' plus folderName with its leading numeric prefix removed: strip one leading run of digits plus the following separator '-' or '_' if present (e.g. 001-meal-calendar -> feature/meal-calendar, 12_calendar -> feature/calendar). If nothing remains, return ok=false. Count checked tasks (lines matching - [x] or - [X]) and unchecked tasks (lines matching - [ ]) in tasks.md; list up to 10 unchecked task descriptions in openTasks; read the first heading of spec.md for featureTitle; read spec.md and plan.md to summarize the feature and implemented areas in 2-4 sentences.",
  "3. If NO valid spec folder exists: set specFound=false, specDir=\"\", branchName=\"\", tasksDone=0, tasksOpen=0, openTasks=[], featureTitle=\"\". Do not fail. Summarize the current worktree/change content if any (git status --short and git diff --stat) and choose suggestedType from feat, fix, refactor, chore based on the changes or latest commits.",
  "4. Inspect git state with: git status --short --branch, git branch --list, git log --oneline -5, git remote -v, git config --get user.name, git config --get user.email. Determine currentBranch, whether branchName exists locally (when specFound), whether local branch main exists, and whether the worktree has staged, unstaged, or untracked changes.",
  "5. Determine the remote: prefer origin, otherwise the first configured remote. Classify hostKind as github, gitlab, other, or none from the remote URL. Check command -v gh and command -v glab. If the matching CLI exists, check auth non-interactively (gh auth status or glab auth status) and report cliAuthenticated. Never print tokens or secrets.",
  "6. Choose suggestedType among feat, fix, refactor, chore for the commit type (feat = new functionality, fix = bug fix, refactor = behaviour-preserving restructuring, chore = maintenance/build/config); when specFound, base it on the spec/plan.",
  "",
  "Never fail just because no spec exists; only fail for fatal git/repo problems. Return JSON matching the schema. Use empty strings for unknown text, [] for no open tasks, false for missing flags, and ok=false with error only when blocked."
].join("\n");

const prep = await agent(prepPrompt, {
  id: "prepare",
  label: "Locate spec folder or inspect manual run",
  phase: "Prepare",
  model: FAST,
  schema: prepSchema
});

if (!prep) {
  return { ok: false, stage: "Prepare", message: "Prepare agent failed to return a result." };
}
if (!prep.ok) {
  return { ok: false, stage: "Prepare", message: prep.error || "Prepare failed." };
}

const specFound = !!prep.specFound;
let branchName = prep.branchName || "";

if (!specFound) {
  const answer = await ask(
    "No spec folder (specs/*/tasks.md) was found. Which branch name should I use for this work? Type the branch name in the note (for example " + JSON.stringify(prep.currentBranch || "feature/my-change") + "), or pick the suggestion.",
    { choices: [prep.currentBranch || "feature/my-feature"] }
  );
  const typed = answer && answer.note ? String(answer.note).trim() : "";
  const chosen = answer && answer.choice ? String(answer.choice).trim() : "";
  branchName = typed || chosen;
  const valid = /^[A-Za-z0-9._\/-]+$/.test(branchName) && !/^[-/]/.test(branchName) && !/[-/]$/.test(branchName) && branchName.indexOf("..") === -1 && branchName.indexOf("//") === -1;
  if (!valid) {
    return { ok: false, stage: "Prepare", message: "A valid branch name is required (for example feature/my-change). Stopped before changing anything.", branch: branchName };
  }
  log("Manual run without spec: using user-provided branch " + branchName);
} else {
  if (!branchName) {
    return { ok: false, stage: "Prepare", message: "Spec found but branch name could not be derived.", specDir: prep.specDir };
  }
  log("Spec folder: " + prep.specDir + " -> branch " + branchName + "; remote: " + (prep.remoteName || "none"));
}

const branchSchema = {
  type: "object",
  properties: {
    status: { type: "string", enum: ["ready", "implemented", "needs-attention", "failed"] },
    branchName: { type: "string" },
    tasksCompleted: { type: "array", items: { type: "string" } },
    tasksRemaining: { type: "array", items: { type: "string" } },
    filesChanged: { type: "array", items: { type: "string" } },
    notes: { type: "string" }
  },
  required: ["status", "branchName", "tasksCompleted", "tasksRemaining", "filesChanged", "notes"]
};

const branchPrompt = specFound ? [
  "You are the Branch & code agent. Work from the project root on the ratatoui-clientapp repository.",
  "Spec folder: " + JSON.stringify(prep.specDir),
  "Target branch: " + JSON.stringify(branchName),
  "Branch when Prepare ran: " + JSON.stringify(prep.currentBranch),
  "Target branch already exists locally: " + String(prep.targetBranchExists),
  "Unchecked tasks reported by Prepare: " + JSON.stringify(prep.openTasks),
  "Feature summary: " + JSON.stringify(prep.summary),
  "",
  "Tasks:",
  "1. Create or switch to the target branch. If already on it, keep it. Else if it exists locally run git checkout <branchName>; otherwise run git checkout -b <branchName>. Do not reset, clean, stash-drop, or discard any uncommitted work; uncommitted implementation changes from speckit-implement must be carried onto the branch intact. If checkout fails, stop and return status=failed with the error in notes.",
  "2. Ensure the implemented code is on this branch. Read tasks.md, plan.md, and spec.md in the spec folder. If tasks.md has unchecked implementation tasks, complete them on this branch following the spec and plan, run focused tests if useful, and mark each completed task [X] in tasks.md. If all tasks are already done, do not rewrite working code; verify expected implementation files exist and note any gaps. Do not revert or alter unrelated existing worktree changes.",
  "3. Do NOT commit, do NOT push, and do NOT create an MR in this phase; checks must pass before committing.",
  "",
  "Return status (ready/implemented when all tasks are done, needs-attention if some tasks remain, failed on git/blocking error), branchName, tasksCompleted, tasksRemaining (only genuinely unfinished tasks), filesChanged (paths differing from HEAD plus new files belonging to the feature), and notes."
].join("\n") : [
  "You are the Branch & code agent. Work from the project root on the ratatoui-clientapp repository.",
  "This is a MANUAL run with no spec folder (no specs/*/tasks.md exists).",
  "Branch to use (chosen by the user): " + JSON.stringify(branchName),
  "Branch when Prepare ran: " + JSON.stringify(prep.currentBranch),
  "",
  "Tasks:",
  "1. Create or switch to the target branch. If already on it, keep it. Else if it exists locally run git checkout <branchName>; otherwise run git checkout -b <branchName>. Do not reset, clean, stash-drop, or discard any uncommitted work; existing worktree changes must be carried onto the branch intact. If checkout fails, stop and return status=failed with the error in notes.",
  "2. Do not invent or implement spec tasks since no spec exists; leave existing worktree changes intact and verify the branch is in place.",
  "3. Do NOT commit, do NOT push, and do NOT create an MR in this phase; checks must pass before committing.",
  "",
  "Return status=ready, branchName, tasksCompleted=[], tasksRemaining=[], filesChanged (paths differing from HEAD plus untracked worktree files), and notes."
].join("\n");

const branch = await agent(branchPrompt, {
  id: "branch-code",
  label: specFound ? "Create branch and ensure implementation" : "Create branch for manual run",
  phase: "Branch & code",
  model: STRONG,
  schema: branchSchema
});

if (!branch) {
  return { ok: false, stage: "Branch & code", message: "Branch & code agent failed to return a result." };
}
if (branch.status === "failed") {
  return { ok: false, stage: "Branch & code", branch: branchName, message: branch.notes || "Branch creation or implementation failed." };
}
if (specFound && branch.tasksRemaining && branch.tasksRemaining.length > 0) {
  return {
    ok: false,
    stage: "Branch & code",
    branch: branch.branchName || branchName,
    message: "Implementation tasks remain unfinished; nothing was committed.",
    remainingTasks: branch.tasksRemaining,
    notes: branch.notes
  };
}

if (branch.branchName) branchName = branch.branchName;

const verifySchema = {
  type: "object",
  properties: {
    ok: { type: "boolean" },
    build: { type: "string", enum: ["pass", "fail", "not-run"] },
    test: { type: "string", enum: ["pass", "fail", "not-run"] },
    lint: { type: "string", enum: ["pass", "fail", "not-run"] },
    failureSummary: { type: "string" },
    details: { type: "string" }
  },
  required: ["ok", "build", "test", "lint", "failureSummary", "details"]
};

const fixSchema = {
  type: "object",
  properties: {
    ok: { type: "boolean" },
    summary: { type: "string" },
    filesChanged: { type: "array", items: { type: "string" } },
    notes: { type: "string" }
  },
  required: ["ok", "summary", "filesChanged", "notes"]
};

let verify = null;
let fixHistory = [];

for (let attempt = 1; attempt <= 3; attempt++) {
  const verifyPrompt = [
    "You are the Verify agent. Work from the project root on branch " + JSON.stringify(branchName) + " (verification attempt " + String(attempt) + ").",
    "Run the required checks sequentially and capture results. Do NOT edit project files and do NOT commit or push.",
    "Run these commands from the repo root, one after another, recording each exit code:",
    "1) npm run build",
    "2) npm run test   (use CI=true npm run test; if vitest would enter watch mode, use npm run test -- --run so the full suite runs once and exits)",
    "3) npm run lint",
    "Run all three even if an earlier one fails so the report is complete. Capture the failing command output (last ~40 relevant lines) and failing test names in details.",
    "Return ok=true only if all three exit 0. Set build, test, and lint to pass or fail; failureSummary is one short sentence; details holds key failure output."
  ].join("\n");

  verify = await agent(verifyPrompt, {
    id: "verify-" + String(attempt),
    label: "Run build, test, lint (attempt " + String(attempt) + ")",
    phase: "Verify",
    model: FAST,
    schema: verifySchema
  });

  if (!verify) break;
  if (verify.ok) break;
  if (attempt === 3) break;

  log("Local checks failed on attempt " + String(attempt) + " (" + (verify.failureSummary || "see details") + "); running fix agent.");

  const fixPrompt = [
    "You are the Fix agent. Work from the project root on branch " + JSON.stringify(branchName) + ".",
    "The required local checks failed: " + (verify.failureSummary || "see details"),
    "Build: " + verify.build + ", test: " + verify.test + ", lint: " + verify.lint + ".",
    "Failure details:",
    verify.details || "(no details provided)",
    "",
    "Fix the root cause in source, tests, or config so that npm run build, npm run test, and npm run lint all pass. Do not weaken, skip, or delete tests or lint rules to make checks pass. Do not commit or push. A separate Verify phase will rerun all three commands.",
    "Return ok, a short summary of what you fixed, filesChanged, and notes."
  ].join("\n");

  const fix = await agent(fixPrompt, {
    id: "fix-" + String(attempt),
    label: "Fix failing checks (attempt " + String(attempt) + ")",
    phase: "Verify",
    model: STRONG,
    schema: fixSchema
  });

  if (!fix) {
    fixHistory.push("Attempt " + String(attempt) + ": fix agent failed.");
    break;
  }
  fixHistory.push("Attempt " + String(attempt) + ": " + fix.summary);
  if (!fix.ok) break;
}

if (!verify) {
  return {
    ok: false,
    stage: "Verify",
    branch: branchName,
    message: "Verify agent failed to return a result; nothing was committed.",
    fixHistory: fixHistory
  };
}
if (!verify.ok) {
  return {
    ok: false,
    stage: "Verify",
    branch: branchName,
    message: "Required checks did not pass; no commit was created. " + (verify.failureSummary || ""),
    build: verify.build,
    test: verify.test,
    lint: verify.lint,
    details: verify.details,
    fixHistory: fixHistory
  };
}

log("Local checks passed: build, test, lint.");

const commitSchema = {
  type: "object",
  properties: {
    status: { type: "string", enum: ["committed", "already-committed", "failed"] },
    commitMessage: { type: "string" },
    commitHash: { type: "string" },
    stagedFiles: { type: "array", items: { type: "string" } },
    skippedFiles: { type: "array", items: { type: "string" } },
    notes: { type: "string" }
  },
  required: ["status", "commitMessage", "commitHash", "stagedFiles", "skippedFiles", "notes"]
};

const commitPrompt = [
  "You are the Commit agent on branch " + JSON.stringify(branchName) + ". All required local checks passed: npm run build, npm run test, npm run lint.",
  specFound
    ? "Spec folder: " + JSON.stringify(prep.specDir) + ". Feature: " + JSON.stringify(prep.featureTitle) + ". Suggested type: " + JSON.stringify(prep.suggestedType) + "."
    : "This was a manual run with no spec folder. Suggested type based on current changes: " + JSON.stringify(prep.suggestedType) + ".",
  "",
  "Tasks:",
  "1. Inspect git status --short, git diff --stat, and untracked files. Stage and commit the work in ONE commit. If a spec folder exists, include source, tests, config, and feature docs under the spec folder that belong to this feature (e.g. updated tasks.md). Exclude unrelated WIP and local/tooling noise: .specify/, .opencode/, .idea/, dist/, node_modules/, coverage/, logs, temp files, and changes unrelated to the current work. If unrelated pre-existing changes are clearly separate, leave them uncommitted and list them in skippedFiles. Use explicit git add -- <paths>; verify with git diff --cached --name-only and git diff --cached --stat before committing.",
  "2. If there are no uncommitted feature changes and the branch already has commits ahead of main, do not create an empty commit: return status=already-committed with that newest commit message and hash.",
  "3. Commit message MUST match <type>/<subject>, where <type> is one of feat, fix, refactor, chore and <subject> is a short imperative description of what change was done, at most 72 characters (excluding the type prefix), with no trailing period. Choose the type that actually matches the changes: feat for new functionality, fix for bug fixes, refactor for behaviour-preserving restructuring, chore for maintenance/build/config. Example shapes: feat/add-meal-calendar, fix/fix-cell-alignment, refactor/extract-calendar-cell, chore/update-eslint-config.",
  "4. Commit with git commit -m with the exact message. Never use --no-verify. Do not push and do not merge.",
  "5. Return status, commitMessage, commitHash (git rev-parse HEAD), stagedFiles (committed paths), skippedFiles (notable changes intentionally left uncommitted), and notes."
].join("\n");

let commit = await agent(commitPrompt, {
  id: "commit",
  label: "Stage and commit changes",
  phase: "Commit",
  model: STRONG,
  schema: commitSchema
});

if (!commit) {
  return { ok: false, stage: "Commit", branch: branchName, message: "Commit agent failed to return a result." };
}
if (commit.status === "failed") {
  return { ok: false, stage: "Commit", branch: branchName, message: commit.notes || "Commit failed." };
}

const validType = function (t) {
  return t === "feat" || t === "fix" || t === "refactor" || t === "chore";
};

if (commit.status === "committed") {
  const parts = (commit.commitMessage || "").split("/");
  const commitType = parts.shift();
  const subject = parts.join("/");
  const messageValid = validType(commitType) && subject.length > 0 && subject.length <= 72;

  if (!messageValid) {
    const msgFixSchema = {
      type: "object",
      properties: {
        status: { type: "string", enum: ["fixed", "failed"] },
        commitMessage: { type: "string" },
        commitHash: { type: "string" },
        notes: { type: "string" }
      },
      required: ["status", "commitMessage", "commitHash", "notes"]
    };
    const msgFixPrompt = [
      "The current HEAD commit on branch " + JSON.stringify(branchName) + " has an invalid message: " + JSON.stringify(commit.commitMessage),
      "Required format: <type>/<subject> where type is feat, fix, refactor, or chore, and subject is a short imperative description of what was changed, at most 72 characters, no trailing period.",
      "Amend only the commit message with git commit --amend -m using a valid message that reflects the staged changes (see git show --stat HEAD). Do not change file contents. Do not push.",
      "Return status=fixed with the new commitMessage (git log -1 --pretty=%s) and commitHash (git rev-parse --short HEAD), or status=failed with notes."
    ].join("\n");
    const msgFix = await agent(msgFixPrompt, {
      id: "commit-message-fix",
      label: "Correct commit message format",
      phase: "Commit",
      model: STRONG,
      schema: msgFixSchema
    });
    if (msgFix && msgFix.status === "fixed" && msgFix.commitMessage) {
      commit.commitMessage = msgFix.commitMessage;
      if (msgFix.commitHash) commit.commitHash = msgFix.commitHash;
    }
  }

  const checkParts = (commit.commitMessage || "").split("/");
  const checkType = checkParts.shift();
  const checkSubject = checkParts.join("/");
  if (!validType(checkType) || checkSubject.length === 0 || checkSubject.length > 72) {
    return {
      ok: false,
      stage: "Commit",
      branch: branchName,
      message: "Commit message does not match <type>/<subject> with the allowed type and a subject of at most 72 characters; not pushing.",
      commitMessage: commit.commitMessage,
      commitHash: commit.commitHash
    };
  }
}

log("Commit ready: " + commit.commitMessage + " (" + commit.commitHash + ")");

const pushSchema = {
  type: "object",
  properties: {
    status: { type: "string", enum: ["created", "existing", "pushed-no-mr", "blocked", "failed"] },
    platform: { type: "string" },
    remoteName: { type: "string" },
    pushed: { type: "boolean" },
    mrUrl: { type: "string" },
    mrIid: { type: "string" },
    message: { type: "string" }
  },
  required: ["status", "platform", "remoteName", "pushed", "mrUrl", "mrIid", "message"]
};

const pushPrompt = [
  "You are the Push & MR agent. Branch: " + JSON.stringify(branchName) + ". Commit: " + JSON.stringify(commit.commitHash) + " " + JSON.stringify(commit.commitMessage) + ".",
  "Never merge, approve, enable auto-merge, or close any MR/PR.",
  "Remote detected by Prepare: name=" + JSON.stringify(prep.remoteName) + ", url=" + JSON.stringify(prep.remoteUrl) + ", hostKind=" + JSON.stringify(prep.hostKind) + ", cliAuthenticated=" + String(prep.cliAuthenticated) + ". Re-check with git remote -v; if no remote exists, return status=blocked with a clear message that a git remote must be configured before pushing and creating the MR.",
  "1. Push the branch non-interactively without force: GIT_TERMINAL_PROMPT=0 git push -u <remote> <branchName>. If push fails, return status=failed with the error in message.",
  "2. Identify the hosting platform from the remote URL host: github (use gh) or gitlab (use glab). Ensure the CLI is installed and authenticated (gh auth status / glab auth status). If not, return status=pushed-no-mr with clear manual next steps.",
  "3. Target branch is main. First check for an existing open MR/PR for this source branch (GitHub: gh pr list --head <branch> --base main --json number,url,state; GitLab: glab mr list --source-branch <branch> --target-branch main or equivalent; check --help if flags differ). If one exists, return status=existing with its URL and iid.",
  "4. Otherwise create the MR/PR non-interactively against main. GitHub: gh pr create --base main --head <branch> --title <title> --body <description>. GitLab: glab mr create --source-branch <branch> --target-branch main --title <title> --description <description> --yes (check glab mr create --help for non-interactive flags). Title: concise title derived from the commit message and feature title (or branch name in a manual run). Description: short markdown summary of the changes, spec folder if any, and local checks passed (npm run build, npm run test, npm run lint).",
  "5. Return status=created, platform, remoteName, pushed, mrUrl, mrIid, message. If the platform is neither GitHub nor GitLab, still push and return pushed-no-mr with explanation. Never print tokens."
].join("\n");

let push = await agent(pushPrompt, {
  id: "push-mr",
  label: "Push branch and open MR to main",
  phase: "Push & MR",
  model: STRONG,
  schema: pushSchema
});

if (!push) {
  push = { status: "failed", platform: "unknown", remoteName: prep.remoteName || "", pushed: false, mrUrl: "", mrIid: "", message: "Push & MR agent failed to return a result." };
}

log("Push/MR result: " + push.status + (push.mrUrl ? " " + push.mrUrl : " " + push.message));

const checksSchema = {
  type: "object",
  properties: {
    status: { type: "string", enum: ["passed", "failed", "pending", "no-checks", "unavailable", "skipped"] },
    total: { type: "number" },
    passed: { type: "number" },
    failed: { type: "number" },
    pending: { type: "number" },
    details: { type: "string" },
    url: { type: "string" }
  },
  required: ["status", "total", "passed", "failed", "pending", "details", "url"]
};

let checks = null;
if ((push.status === "created" || push.status === "existing") && push.mrUrl) {
  const checksPrompt = [
    "You are the Checks agent. MR/PR: " + push.mrUrl + " (platform " + push.platform + ", iid " + push.mrIid + "), source branch " + JSON.stringify(branchName) + ", target branch main.",
    "Run and observe ALL CI checks configured for this MR/PR. Do not merge, approve, modify code, or dismiss checks. Pushing the branch should have triggered the pipeline. If checks are still pending, wait with bounded polling (sleep about 15-20 seconds between polls, up to roughly 8-10 minutes total) until every check completes or the wait times out. Use non-interactive CLI commands and check --help if flags differ.",
    "GitHub: gh pr checks <number-or-branch> or gh pr view <number-or-branch> --json statusCheckRollup,state,mergedAt,url. GitLab: glab ci status --branch <branch> or glab api with projects/:id/pipelines?ref=<branch> and pipeline jobs; glab mr view may help. Get the project path from git remote -v.",
    "If the repository has no CI configuration/checks, return status=no-checks. If CLI/auth is unavailable, return unavailable. If checks fail, include failing check names and brief failure details/URLs in details. If still running at timeout, return pending with counts.",
    "Return status, counts total/passed/failed/pending, details, and pipeline/checks URL if available."
  ].join("\n");

  checks = await agent(checksPrompt, {
    id: "checks",
    label: "Wait for and report all MR checks",
    phase: "Checks",
    model: FAST,
    schema: checksSchema
  });
}

if (!checks) {
  checks = {
    status: (push.status === "created" || push.status === "existing") ? "unavailable" : "skipped",
    total: 0,
    passed: 0,
    failed: 0,
    pending: 0,
    details: (push.status === "created" || push.status === "existing") ? "Checks agent failed to return a result." : "No MR/PR available: " + (push.message || push.status),
    url: ""
  };
}

log("Checks status: " + checks.status + " (" + String(checks.passed) + "/" + String(checks.total) + " passed)");

const reviewSchema = {
  type: "object",
  properties: {
    review: { type: "string" },
    risks: { type: "array", items: { type: "string" } }
  },
  required: ["review", "risks"]
};

const reviewPrompt = [
  "You are the Review agent. Do not modify files, branches, commits, or the MR/PR, and never merge. Produce a short review of what was done.",
  "Context: " + (specFound ? "spec folder " + JSON.stringify(prep.specDir) : "manual run with no spec folder") + ", branch " + JSON.stringify(branchName) + ", commit " + JSON.stringify(commit.commitHash) + " (" + JSON.stringify(commit.commitMessage) + "), MR/PR status " + JSON.stringify(push.status) + " url " + JSON.stringify(push.mrUrl || "none") + ", local checks: build " + verify.build + ", test " + verify.test + ", lint " + verify.lint + ", CI checks status " + checks.status + " (" + String(checks.passed) + "/" + String(checks.total) + " passed).",
  "Inspect git log --oneline main..HEAD (or origin/main..HEAD if local main is missing), git diff --stat main...HEAD or origin/main...HEAD, key changed files, and spec.md/plan.md/tasks.md when a spec exists. Stay factual; if the MR or CI checks are unavailable or blocked, say so and include the reason.",
  "Write a concise markdown review (roughly 150-250 words, short sections or bullets) covering: what was implemented, main files/areas changed, verification (npm run build, npm run test, npm run lint and CI check status), branch/commit/MR status and link, and any risks, caveats, or follow-ups. State explicitly that the MR was NOT merged automatically.",
  "Return the review markdown in review and key risks/caveats in risks."
].join("\n");

const review = await agent(reviewPrompt, {
  id: "review",
  label: "Write short review of the work",
  phase: "Review",
  model: STRONG,
  schema: reviewSchema
});

const reviewText = review && review.review ? review.review : "Review agent did not return a review.";

return {
  ok: true,
  runMode: specFound ? "spec" : "manual",
  branch: branchName,
  commit: commit.commitMessage + " (" + commit.commitHash + ")",
  mrStatus: push.status,
  mrUrl: push.mrUrl || null,
  mrMessage: push.message,
  localChecks: { build: verify.build, test: verify.test, lint: verify.lint },
  ciChecks: { status: checks.status, passed: checks.passed, failed: checks.failed, pending: checks.pending, total: checks.total, details: checks.details },
  review: reviewText,
  risks: review && review.risks ? review.risks : []
};
