#!/usr/bin/env bash
set -e

ISSUE_ID="$1"

if [ -z "$ISSUE_ID" ]; then
  echo "❌ Error: Please specify a GitHub Issue ID."
  echo "Usage: npm run agent:finish <issue_id>"
  exit 1
fi

if ! command -v gh &> /dev/null; then
  echo "❌ Error: GitHub CLI ('gh') is required."
  exit 1
fi

BRANCH_NAME="feat/issue-${ISSUE_ID}"

echo "🔍 Running Quality Gate checks (typecheck, lint, test, pilot)..."
npm run typecheck
npm run lint
npm run test
npm run pilot

echo "✅ All Quality Gate checks passed!"

# Stage pending changes while excluding tooling/cache artifacts
EXCLUDE_PATHSPECS=(
  ':(top,exclude).vite'
  ':(top,exclude).agents'
  ':(top,exclude).claude'
  ':(top,exclude)firestore-debug.log'
  ':(top,exclude).worktrees'
)

if [ -n "$(git status --porcelain -- . "${EXCLUDE_PATHSPECS[@]}")" ]; then
  echo "💾 Staging pending changes (excluding tooling/cache artifacts)..."
  git add -- . "${EXCLUDE_PATHSPECS[@]}"
fi

# Abort if any forbidden tooling/cache artifacts were already staged in the index
FORBIDDEN_STAGED="$(git diff --cached --name-only | grep -E '(^|/)(\.vite|\.agents|\.claude|\.worktrees)(/|$)|(^|/)firestore-debug\.log$' || true)"
if [ -n "$FORBIDDEN_STAGED" ]; then
  echo "❌ Error: Refusing to commit forbidden tooling/cache artifacts:"
  echo "$FORBIDDEN_STAGED"
  echo "   Unstage them first with: git reset HEAD -- <path>"
  exit 1
fi

if ! git diff --cached --quiet; then
  echo "💾 Committing staged changes..."
  git commit -m "feat: complete tasks for issue #${ISSUE_ID}"
fi

echo "🚀 Pushing branch ${BRANCH_NAME} to remote..."
git push origin "$BRANCH_NAME" --set-upstream || git push origin "$BRANCH_NAME"

echo "📝 Creating GitHub Pull Request..."
gh pr create --title "feat: resolve issue #${ISSUE_ID}" --body "Resolves #${ISSUE_ID}. Ready for human review." || true

echo "🏷️ Updating GitHub Issue #${ISSUE_ID} label to status:human-review..."
gh issue edit "$ISSUE_ID" --add-label "status:human-review" --remove-label "agent:in-progress" || true

echo ""
echo "🎉 Issue #${ISSUE_ID} completed and submitted for Human Review!"
echo "🧹 After the PR is merged, clean up the local worktree from the main repo:"
echo "   git worktree remove .worktrees/issue-${ISSUE_ID} && git worktree prune"
