# 一键部署到 GitHub Pages
# 用法：
#   powershell -ExecutionPolicy Bypass -File scripts/deploy.ps1 -Repo <user>/<repo> -Token <PAT>
# Token 需要 repo + workflow 权限；若仓库不存在，会在当前账号下创建 public 仓库。

param(
  [Parameter(Mandatory = $true)][string]$Repo,
  [Parameter(Mandatory = $true)][string]$Token,
  [string]$Branch = 'main'
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$git = 'D:\deepseek_work\tools\mingit\cmd\git.exe'
if (-not (Test-Path $git)) {
  $cmd = Get-Command git -ErrorAction SilentlyContinue
  if ($cmd) { $git = $cmd.Source }
}
if (-not $git) { throw '找不到 git（可安装 Git，或把 MinGit 放到 D:\deepseek_work\tools\mingit）' }

$headers = @{
  Authorization          = "Bearer $Token"
  Accept                 = 'application/vnd.github+json'
  'X-GitHub-Api-Version' = '2022-11-28'
  'User-Agent'           = 'finlab-deploy'
}
$api = 'https://api.github.com'

Write-Host '1/5 校验 Token ...'
$me = Invoke-RestMethod -Uri "$api/user" -Headers $headers
$owner = $me.login
Write-Host "    已登录：$owner"

if ($Repo -notmatch '/') { $Repo = "$owner/$Repo" }
$repoName = $Repo.Split('/')[1]

Write-Host "2/5 检查仓库 $Repo ..."
$exists = $true
try {
  Invoke-RestMethod -Uri "$api/repos/$Repo" -Headers $headers | Out-Null
} catch {
  if ($_.Exception.Response.StatusCode.value__ -eq 404) { $exists = $false } else { throw }
}

if (-not $exists) {
  Write-Host "    仓库不存在，创建 public 仓库 $repoName ..."
  $body = @{ name = $repoName; private = $false; auto_init = $false } | ConvertTo-Json
  Invoke-RestMethod -Method Post -Uri "$api/user/repos" -Headers $headers -Body $body -ContentType 'application/json' | Out-Null
} else {
  Write-Host '    仓库已存在'
}

Write-Host "3/5 推送 $Branch ..."
& $git -C $root remote remove origin 2>$null | Out-Null
& $git -C $root remote add origin "https://x-access-token:$Token@github.com/$Repo.git"
& $git -C $root push -u origin $Branch
if ($LASTEXITCODE -ne 0) { throw 'git push 失败（检查 Token 的 repo / workflow 权限）' }
& $git -C $root remote set-url origin "https://github.com/$Repo.git" | Out-Null

Write-Host '4/5 启用 Pages（GitHub Actions 构建）...'
$pagesBody = @{ build_type = 'workflow' } | ConvertTo-Json
try {
  Invoke-RestMethod -Method Post -Uri "$api/repos/$Repo/pages" -Headers $headers -Body $pagesBody -ContentType 'application/json' | Out-Null
} catch {
  Invoke-RestMethod -Method Put -Uri "$api/repos/$Repo/pages" -Headers $headers -Body $pagesBody -ContentType 'application/json' | Out-Null
}

Write-Host '5/5 触发部署工作流 ...'
$dispatch = @{ ref = $Branch } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri "$api/repos/$Repo/actions/workflows/deploy.yml/dispatches" -Headers $headers -Body $dispatch -ContentType 'application/json' | Out-Null

$pages = Invoke-RestMethod -Uri "$api/repos/$Repo/pages" -Headers $headers
Write-Host ''
Write-Host "完成。Pages 地址：$($pages.html_url)"
Write-Host "工作流：https://github.com/$Repo/actions"
Write-Host '首次构建约 1-3 分钟，可在 Actions 页面查看进度。'
