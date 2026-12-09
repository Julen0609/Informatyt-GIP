---
name: ini
description: Use to safely reinitialize local SuperPowers skills with sp-* naming, internal reference updates, and UTF-8 without BOM guards.
---

# Superpower Init

Goal: normalize local SuperPowers skills after a refresh, adding the `sp-` prefix without breaking skill parsing.

## Preconditions
- SuperPowers skills are already present locally in the same `skills` root as this skill.
- Expected SuperPowers skill count: **14**.
- This skill (`sp-ini`) must be preserved.

## Shared setup (portable)
Use this block first in every command section. It auto-detects the `skills` root by finding `sp-ini/SKILL.md` from current directory upward.

```powershell
$cursor = (Get-Location).Path
$skillsRoot = $null
while ($true) {
  if (Test-Path (Join-Path $cursor 'sp-ini\SKILL.md')) { $skillsRoot = $cursor; break }
  $parent = Split-Path $cursor -Parent
  if (-not $parent -or $parent -eq $cursor) { break }
  $cursor = $parent
}
if (-not $skillsRoot) { throw 'Could not find skills root containing sp-ini\SKILL.md' }

$selfSkill = 'sp-ini'
$superpowers = @(
  'brainstorming',
  'dispatching-parallel-agents',
  'executing-plans',
  'finishing-a-development-branch',
  'receiving-code-review',
  'requesting-code-review',
  'subagent-driven-development',
  'systematic-debugging',
  'test-driven-development',
  'using-git-worktrees',
  'using-superpowers',
  'verification-before-completion',
  'writing-plans',
  'writing-skills'
)
```

## Step 1 - Remove existing `sp-*` SuperPowers skill directories
Important: delete only `sp-*` directories for the 14 SuperPowers skills, and **never** delete `sp-ini`.

```powershell
# Shared setup first
Get-ChildItem -Directory $skillsRoot |
  Where-Object {
    $_.Name -like 'sp-*' -and
    $_.Name -ne $selfSkill -and
    ($superpowers | ForEach-Object { 'sp-' + $_ }) -contains $_.Name
  } |
  Remove-Item -Recurse -Force

# IMPORTANT: never delete the sp-ini skill
```

## Step 2 - Rename existing local skills (no copy)
The 14 skills are already in this `skills` root. Only rename those directories and update `name:` in each `SKILL.md`.

```powershell
# Shared setup first

# 2.1 Rename each SuperPowers directory to sp-<name> when needed
foreach ($name in $superpowers) {
  $src = Join-Path $skillsRoot $name
  $dst = Join-Path $skillsRoot ('sp-' + $name)
  if ((Test-Path $src) -and -not (Test-Path $dst)) {
    Rename-Item -LiteralPath $src -NewName ('sp-' + $name)
  }
}

# 2.2 Update `name:` in each renamed SKILL.md
foreach ($name in $superpowers) {
  $dir = Join-Path $skillsRoot ('sp-' + $name)
  $skill = Join-Path $dir 'SKILL.md'
  if (Test-Path $skill) {
    $txt = Get-Content -LiteralPath $skill -Raw
    $new = [regex]::Replace($txt, '(?m)^name:\s*.+$', ('name: sp-' + $name), 1)
    if ($new -cne $txt) { Set-Content -LiteralPath $skill -Value $new -Encoding utf8 }
  }
}
```

## Step 3 - Update internal references (docs)
Replacement rules:
- `superpowers:<old>` -> `superpowers:sp-<old>`
- `$<old>` -> `$sp-<old>`
- `<old>` (hyphenated skill names) -> `sp-<old>`

## Guard - Ensure no accidental extra modifications

### Guard A - Ensure all 14 `sp-*` SuperPowers directories exist
```powershell
# Shared setup first
$missing = @()
foreach ($name in $superpowers) {
  if (-not (Test-Path (Join-Path $skillsRoot ('sp-' + $name)))) { $missing += $name }
}
if ($missing.Count -gt 0) { throw "Missing renamed skills: $($missing -join ', ')" }
```

### Guard B - Ensure each target `SKILL.md` has valid frontmatter and `name: sp-*`
```powershell
# Shared setup first
foreach ($name in $superpowers) {
  $f = Join-Path $skillsRoot ('sp-' + $name + '\SKILL.md')
  if (-not (Test-Path $f)) { throw "Missing SKILL.md in sp-$name" }
  $lines = Get-Content -LiteralPath $f -TotalCount 6
  if ($lines[0] -ne '---') { throw "Invalid frontmatter start in $f" }
  if (($lines | Where-Object { $_ -match ('^name:\s*sp-' + [regex]::Escape($name) + '$') } | Measure-Object).Count -eq 0) {
    throw "Invalid name: field in $f"
  }
}
```

### Guard C - Ensure UTF-8 **without BOM** for target `SKILL.md` files (critical)
```powershell
# Shared setup first
$bad = @()
foreach ($name in $superpowers) {
  $f = Join-Path $skillsRoot ('sp-' + $name + '\SKILL.md')
  $b = [System.IO.File]::ReadAllBytes($f)
  $hasBom = ($b.Length -ge 3 -and $b[0] -eq 239 -and $b[1] -eq 187 -and $b[2] -eq 191)
  if ($hasBom) { $bad += $f }
}
if ($bad.Count -gt 0) { throw "BOM detected in:`n$($bad -join "`n")" }
```

### Guard D - Rewrite target `SKILL.md` as UTF-8 without BOM if needed
```powershell
# Shared setup first
$enc = New-Object System.Text.UTF8Encoding($false)
foreach ($name in $superpowers) {
  $f = Join-Path $skillsRoot ('sp-' + $name + '\SKILL.md')
  $t = [System.IO.File]::ReadAllText($f)
  [System.IO.File]::WriteAllText($f, $t, $enc)
}
```

### Guard E - Final check for broken references
Must return 0 matches for:
- `superpowers:<old>` (without `sp-`)
- `$<old>` (without `sp-`)

```powershell
# Shared setup first
$old = ($superpowers -join '|')
$files = Get-ChildItem -Path $skillsRoot -Recurse -File |
  Where-Object {
    $_.FullName -match '\sp-' -and
    $_.Extension -in '.md','.yaml','.yml','.txt','.json','.toml'
  }
$patterns = @(
  'superpowers:(?!sp-)(' + $old + ')\b',
  '\$(' + $old + ')\b'
)
foreach ($p in $patterns) {
  $hits = $files | Select-String -Pattern $p
  if ($hits) { throw "Found outdated refs for pattern: $p" }
}
```

## Definition of done
- All 14 SuperPowers directories are renamed to `sp-*`
- All 14 target `SKILL.md` files use `name: sp-*`
- No broken references remain (`superpowers:old`, `$old`)
- Target `SKILL.md` files are UTF-8 **without BOM**
- `sp-ini` is preserved