#Requires -Version 7.0
<#
.SYNOPSIS
    Installs curated, security-audited skills from skills.sh into the
    ESYCOD NextGen repository for AI coding agents.
.DESCRIPTION
    Uses the official `npx skills add` CLI to install verified frontend,
    TanStack, shadcn/ui, Tailwind v4, Spring Boot, PostgreSQL, Playwright,
    and security-hardening skills into the current project workspace.
#>

[CmdletBinding()]
param(
    [string]$RepoRoot = '.',
    [switch]$Yes
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

if (-not (Get-Command npx -ErrorAction SilentlyContinue)) {
    throw "npx not found. Install Node.js LTS via 01-install-dev-prerequisites.ps1 first."
}

$skills = @(
    # Frontend: React 19, Vite, Tailwind v4, shadcn/ui, TanStack
    @{ Repo = 'vercel-labs/agent-skills';              Skill = 'vercel-react-best-practices' }
    @{ Repo = 'vercel-labs/agent-skills';              Skill = 'vercel-composition-patterns' }
    @{ Repo = 'vercel-labs/agent-skills';              Skill = 'web-design-guidelines' }
    @{ Repo = 'shadcn/ui';                             Skill = 'shadcn' }
    @{ Repo = 'wshobson/agents';                       Skill = 'tailwind-design-system' }
    @{ Repo = 'wshobson/agents';                       Skill = 'typescript-advanced-types' }
    @{ Repo = 'deckardger/tanstack-agent-skills';      Skill = 'tanstack-query-best-practices' }
    @{ Repo = 'antfu/skills';                          Skill = 'vite' }

    # Backend: Spring Boot, Java Testing, PostgreSQL
    @{ Repo = 'mindrally/skills';                      Skill = 'spring-boot' }
    @{ Repo = 'pluginagentmarketplace/custom-plugin-java'; Skill = 'java-testing' }
    @{ Repo = 'supabase/agent-skills';                 Skill = 'supabase-postgres-best-practices' }

    # Security, Engineering & E2E Testing
    @{ Repo = 'addyosmani/agent-skills';               Skill = 'security-and-hardening' }
    @{ Repo = 'addyosmani/agent-skills';               Skill = 'api-and-interface-design' }
    @{ Repo = 'addyosmani/agent-skills';               Skill = 'observability-and-instrumentation' }
    @{ Repo = 'patricio0312rev/skills';                Skill = 'auth-security-reviewer' }
    @{ Repo = 'currents-dev/playwright-best-practices-skill'; Skill = 'playwright-best-practices' }
)

Push-Location $RepoRoot
try {
    Write-Host "==> Installing $($skills.Count) curated skills from skills.sh into $(Get-Location)..." -ForegroundColor Cyan
    foreach ($item in $skills) {
        Write-Host "  -> $($item.Repo) :: $($item.Skill)" -ForegroundColor Yellow
        $argsList = @('skills', 'add', $item.Repo, '--skill', $item.Skill)
        if ($Yes) { $argsList += '-y' }
        & npx @argsList
        if ($LASTEXITCODE -ne 0) {
            Write-Warning "Failed to install $($item.Repo) --skill $($item.Skill). Continuing..."
        }
    }
    Write-Host "`n[OK] Skills installation complete. Review .agents/skills/ and commit lockfile to Git." -ForegroundColor Green
}
finally {
    Pop-Location
}
