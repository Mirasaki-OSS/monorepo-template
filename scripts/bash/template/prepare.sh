#!/usr/bin/env bash
# Main template preparation script
# Orchestrates all template preparation tasks when a repo is created from this template

source "$(dirname "${BASH_SOURCE[0]}")/../lib.sh"

REPO_OWNER="${REPO_OWNER:-${1:-}}"
REPO_NAME="${REPO_NAME:-${2:-}}"
PRESERVE_LIST="${PRESERVE_LIST:-${3:-}}"
PRESERVE_DOCS="${PRESERVE_DOCS:-false}"
if [[ "$PRESERVE_DOCS" != "true" && "$PRESERVE_DOCS" != "false" ]]; then
  fail "PRESERVE_DOCS must be true or false"
fi
export PRESERVE_DOCS

log_section "Preparing repository from template"

# Preserve packages before cleanup
log_info "Preserving packages for template..."
REPO_OWNER="$REPO_OWNER" REPO_NAME="$REPO_NAME" PRESERVE_LIST="$PRESERVE_LIST" "$(dirname "${BASH_SOURCE[0]}")/preserve-packages.sh"

PUBLISHED_VENDOR_REFERENCES=$(node - "$(get_project_root)" <<'NODE'
const { existsSync, readdirSync, readFileSync } = require('node:fs');
const { join } = require('node:path');
const root = process.argv[2];
for (const entry of readdirSync(join(root, 'vendor'), { withFileTypes: true })) {
  if (!entry.isDirectory() || existsSync(join(root, 'packages', entry.name))) continue;
  const manifest = join(root, 'vendor', entry.name, 'package.json');
  if (!existsSync(manifest)) continue;
  const pkg = JSON.parse(readFileSync(manifest, 'utf8'));
  if (pkg.name?.startsWith('@md-oss/')) console.log(pkg.name);
  if (pkg.bin && typeof pkg.bin === 'object') {
    for (const name of Object.keys(pkg.bin)) {
      if (name.startsWith('md-oss-')) console.log(name);
    }
  }
}
NODE
)
export PUBLISHED_VENDOR_REFERENCES

node "$(get_project_root)/scripts/node/configure-template-docs.mjs" "$(get_project_root)" "$PRESERVE_DOCS"
node "$(get_project_root)/scripts/node/configure-template-cms.mjs" "$(get_project_root)"

# Run cleanup to remove template-only files
log_info "Running cleanup task..."
"$(dirname "${BASH_SOURCE[0]}")/cleanup.sh"

# Personalize repository with new owner's namespace
log_info "Personalizing repository..."
REPO_OWNER="$REPO_OWNER" REPO_NAME="$REPO_NAME" "$(dirname "${BASH_SOURCE[0]}")/personalize.sh" "$REPO_OWNER" "$REPO_NAME"

if [[ "$PRESERVE_DOCS" == "true" ]]; then
  log_info "Refreshing preserved documentation..."
  (cd "$(get_project_root)/apps/web" && node scripts/materialize-external-docs.mjs)
fi

# Remove transient node script used during personalization
RESTORE_SCOPE_SCRIPT="$(get_project_root)/scripts/node/restore-nonlocal-scoped-deps.mjs"
if file_exists "$RESTORE_SCOPE_SCRIPT"; then
  log_info "Removing temporary script: $RESTORE_SCOPE_SCRIPT"
  rm -f "$RESTORE_SCOPE_SCRIPT"
fi

# Regenerate lockfile after all manifest changes are finalized.
log_info "Regenerating package lockfile..."
cd "$(get_project_root)" || fail "Failed to change to project root"
node "$(get_project_root)/scripts/bash/template/regenerate-lockfile.mjs"

# Keep old catalog entries until pnpm has refreshed the template lockfile.
node "$(get_project_root)/scripts/bash/template/prune-catalog.mjs" "$(get_project_root)" "$PRESERVE_DOCS"

# Finally, let's remove scripts/bash/template itself
TEMPLATE_SCRIPT_DIR="$(dirname "${BASH_SOURCE[0]}")"
if dir_exists "$TEMPLATE_SCRIPT_DIR"; then
  log_info "Removing template scripts directory: $TEMPLATE_SCRIPT_DIR"
  rm -rf "$TEMPLATE_SCRIPT_DIR"
fi

log_success "Template preparation completed!"

exit 0
