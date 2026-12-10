#!/usr/bin/env bash
set -euo pipefail

if [[ $# != 2 ]]; then
  echo "Gebruik: $0 'Titel van de PR' beschrijving.md" >&2
  exit 2
fi
title=$1
body_file=$2
branch=$(git branch --show-current)
if [[ "$branch" != codex/* || -n "$(git status --porcelain)" ]]; then
  echo "Gebruik een schone, gecommitteerde codex/*-branch." >&2
  exit 2
fi

repo=$(gh repo view --json nameWithOwner --jq .nameWithOwner)
head=$(git rev-parse HEAD)
git push -u origin "$branch"
pr_url=$(gh pr list --repo "$repo" --base main --head "$branch" --state open \
  --json url --jq '.[0].url // empty')
if [[ -z "$pr_url" ]]; then
  pr_url=$(gh pr create --repo "$repo" --base main --head "$branch" \
    --title "$title" --body-file "$body_file")
fi
if [[ "$(gh pr view "$pr_url" --json isDraft --jq .isDraft)" == true ]]; then
  gh pr ready "$pr_url"
fi
echo "$pr_url"

guard=$(gh api "repos/$repo/rules/branches/main" --jq '
  any(.[]; .type == "pull_request") and
  any(.[];
    .type == "required_status_checks" and
    .parameters.strict_required_status_checks_policy == true and
    any(.parameters.required_status_checks[]; .context == "Rick OS-controles" and .integration_id == 15368)
  )')
if [[ "$guard" != true ]]; then
  echo "Auto-merge wacht op de verplichte GitHub Actions-controle voor main." >&2
  exit 1
fi

gh pr merge "$pr_url" --auto --squash --match-head-commit "$head"
