#!/usr/bin/env bash
# Template cleanup script
# Removes files listed in .github/.template-ignore
# This script is reusable and can be called from GitHub Actions or locally

source "$(dirname "${BASH_SOURCE[0]}")/../lib.sh"

PROJECT_ROOT=$(get_project_root)
TEMPLATE_IGNORE_FILE="$PROJECT_ROOT/.github/.template-ignore"

# Verify required file exists
require_file "$TEMPLATE_IGNORE_FILE"

log_section "Cleaning up template files"

# Read the .template-ignore entries line by line
removed_count=0
docs_section=false
while IFS= read -r line || [[ -n "$line" ]]; do
  if [[ "$line" == "# BEGIN OPTIONAL DOCUMENTATION" ]]; then
    docs_section=true
    continue
  fi
  if [[ "$line" == "# END OPTIONAL DOCUMENTATION" ]]; then
    docs_section=false
    continue
  fi
  [[ "$docs_section" == "true" && "${PRESERVE_DOCS:-false}" == "true" ]] && continue
  # Skip empty lines and comments
  [[ -z "$line" || "$line" =~ ^[[:space:]]*# ]] && continue
  
  # Trim whitespace
  pattern=$(trim "$line")
  
  # Expand pattern and remove matching files/directories
  if ! is_empty "$pattern"; then
    # Normalize trailing slash so `vendor/` matches the `vendor` path.
    normalized_pattern="${pattern%/}"

    # Resolve glob-compatible path matches from project root.
    while IFS= read -r -d '' item; do
      if path_exists "$item"; then
        log_success "Removing: $item"
        rm -rf "$item"
        removed_count=$((removed_count + 1))
      fi
    done < <(find "$PROJECT_ROOT" -mindepth 1 -path "$PROJECT_ROOT/$normalized_pattern" -print0 2>/dev/null || true)
  fi
done < "$TEMPLATE_IGNORE_FILE"

# Remove the .template-ignore file itself if it still exists
if path_exists "$TEMPLATE_IGNORE_FILE"; then
  log_success "Removing: .github/.template-ignore"
  rm -f "$TEMPLATE_IGNORE_FILE"
  removed_count=$((removed_count + 1))
fi

# Summary of removals
if [[ $removed_count -gt 0 ]]; then
  log_success "Successfully removed $removed_count item(s)"
else
  log_warning "No files matched for removal"
fi

# Remove @changesets/cli from workspace root dependencies
if grep -q '"@changesets/cli"' "$PROJECT_ROOT/package.json"; then
  log_section "Removing @changesets/cli from workspace root dependencies"
  node - "$PROJECT_ROOT/package.json" <<'NODE'
const fs = require('node:fs');
const path = process.argv[2];
const pkg = JSON.parse(fs.readFileSync(path, 'utf8'));
for (const field of ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']) {
  if (pkg[field]) delete pkg[field]['@changesets/cli'];
}
fs.writeFileSync(path, `${JSON.stringify(pkg, null, '\t')}\n`);
NODE
  log_success "@changesets/cli removed from workspace root dependencies"
else
  log_info "@changesets/cli not found in workspace root dependencies"
fi

# Remove publish:ci and publish:dryrun scripts from workspace root package.json
if grep -q '"publish:ci"' "$PROJECT_ROOT/package.json" || grep -q '"publish:dryrun"' "$PROJECT_ROOT/package.json"; then
  log_section "Removing publish scripts from workspace root package.json"
  npx -y json -I -f "$PROJECT_ROOT/package.json" -e 'delete this.scripts["publish:ci"]; delete this.scripts["publish:dryrun"];'
  log_success "Publish scripts removed from workspace root package.json"
else
  log_info "No publish scripts found in workspace root package.json"
fi

# Drop the template test runner when no root-level tests remain.
if ! find "$PROJECT_ROOT/tests" -maxdepth 1 -name '*.test.mjs' -type f -print -quit 2>/dev/null | grep -q .; then
  node - "$PROJECT_ROOT/package.json" <<'NODE'
const fs = require('node:fs');
const path = process.argv[2];
const pkg = JSON.parse(fs.readFileSync(path, 'utf8'));
const testScript = pkg.scripts?.test;
const templateRunners = [
  'tsx --test tests/*.test.mjs',
  'tsx --test tests/prepare-template-workflow.test.mjs tests/workspace-packages.test.mjs',
];
const commands = testScript?.split(/\s*(?:&&|;)\s*/) ?? [];
if (
  (commands.length === 2 || commands.length === 3) &&
  commands.filter((command) => templateRunners.includes(command)).length === 1 &&
  commands.filter((command) => command === 'turbo run test').length === 1 &&
  commands.every((command) => [...templateRunners, 'turbo run test', 'exit'].includes(command))
) {
  pkg.scripts.test = 'turbo run test';
  fs.writeFileSync(path, `${JSON.stringify(pkg, null, '\t')}\n`);
} else if (templateRunners.some((runner) => testScript?.includes(runner))) {
  console.warn('Root test runner was not removed: unrecognized test script. Update package.json manually.');
}
NODE
fi

# Remove `- vendor/*` from `pnpm-workspace.yaml`
PNPM_WORKSPACE_FILE="$PROJECT_ROOT/pnpm-workspace.yaml"
if file_exists "$PNPM_WORKSPACE_FILE"; then
  if grep -q 'vendor/\*' "$PNPM_WORKSPACE_FILE"; then
    log_section "Removing 'vendor/*' from pnpm-workspace.yaml"
    sed -i.bak '/^[[:space:]]*-[[:space:]]*vendor\/\*/d' "$PNPM_WORKSPACE_FILE"
    rm -f "$PNPM_WORKSPACE_FILE.bak"
    log_success "'vendor/*' removed from pnpm-workspace.yaml"
  else
    log_info "'vendor/*' not found in pnpm-workspace.yaml"
  fi
else
  log_warning "pnpm-workspace.yaml not found, skipping update"
fi

# Remove `vendor/*` from `/package.json#workspaces`
PACKAGE_JSON_FILE="$PROJECT_ROOT/package.json"
if file_exists "$PACKAGE_JSON_FILE"; then
  log_section "Removing 'vendor/*' from package.json workspaces"
  npx -y json -I -f "$PACKAGE_JSON_FILE" -e '
    if (Array.isArray(this.workspaces)) {
      this.workspaces = this.workspaces.filter((item) => item !== "vendor/*");
    } else if (this.workspaces && Array.isArray(this.workspaces.packages)) {
      this.workspaces.packages = this.workspaces.packages.filter((item) => item !== "vendor/*");
    }
  '
  log_success "package.json workspaces normalized (if present)"
else
  log_warning "package.json not found, skipping workspaces update"
fi

# Remove lines that have `vendor/` from `README.md`
README_FILE="$PROJECT_ROOT/README.md"
if file_exists "$README_FILE"; then
  if grep -q 'vendor/' "$README_FILE"; then
    log_section "Removing lines with 'vendor/' from README.md"
    sed -i.bak '/vendor\//d' "$README_FILE"
    rm -f "$README_FILE.bak"
    log_success "Lines with 'vendor/' removed from README.md"
  else
    log_info "'vendor/' not found in README.md"
  fi
else
  log_warning "README.md not found, skipping update"
fi

# Remove the template-only workflow instruction NOTE block from README.md
if file_exists "$README_FILE"; then
  PREPARE_NOTE_LINE='> Open `Actions` -> `Prepare Template` -> `Run workflow`, then choose the apps, packages, and vendor libraries you want to preserve as local workspaces (packages). Anything not preserved will fall back to its current published package version when possible.'
  PREPARE_DOCS_LINE='Select `preserve-docs` to retain the documentation site and its source metadata; this also preserves the web app and its dependencies. Selecting `apps-web` without `preserve-docs` retains the web app without the documentation integration. The `preserve-extra` input accepts workspaces that do not fit in the checkbox list.'
  PREPARE_VENDOR_LINE='Local `packages/` dependencies are included automatically. Vendor dependencies use their published npm versions unless individually selected or `include-vendor-deps` is enabled to include them locally.'

  if grep -Fq "$PREPARE_NOTE_LINE" "$README_FILE"; then
    log_section "Removing template workflow NOTE block from README.md"
    awk -v note_line="$PREPARE_NOTE_LINE" -v docs_line="$PREPARE_DOCS_LINE" -v vendor_line="$PREPARE_VENDOR_LINE" '
      {
        if ($0 == docs_line || $0 == vendor_line) {
          next
        }
        if ($0 == "> [!NOTE]") {
          note_header = $0
          if ((getline next_line) > 0) {
            if (next_line == note_line) {
              next
            }
            print note_header
            print next_line
            next
          }
          print note_header
          next
        }

        if ($0 == note_line) {
          next
        }

        print
      }
    ' "$README_FILE" > "$README_FILE.tmp" && mv "$README_FILE.tmp" "$README_FILE"
    log_success "Template workflow NOTE block removed from README.md"
  else
    log_info "Template workflow NOTE block not found in README.md"
  fi
fi

exit 0
