import { execFileSync } from 'node:child_process'
const git = (...args: string[]) =>
  execFileSync('git', args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 })
const names = git('log', '--all', '--name-only', '--format=').split('\n').filter(Boolean)
const issues = new Set(
  names.filter((n) =>
    /(^|\/)(private\/|\.env(?!\.example$)|.*\.(pem|pfx|key|csv|zip)$|intents\.json|catalogue\.json)/i.test(
      n,
    ),
  ),
)
const pattern =
  /(?:postgres(?:ql)?:\/\/[^\s:]+:[^\s@]+@|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY|(?:sk-|ghp_|github_pat_|AIza)[a-zA-Z0-9_-]{24,}|AKIA[A-Z0-9]{16}|(?:OPENROUTER_API_KEY|VERCEL_OIDC_TOKEN|MODEL_API_KEY|DATABASE_URL|OPENAI_API_KEY|SUPABASE_SERVICE_ROLE_KEY)\s*=\s*[^\s'"$]{10,})/
for (const line of git('log', '--all', '-p', '--format=%H', '--no-ext-diff').split('\n')) {
  if (
    pattern.test(
      line
        .replace(/\.replace\(\/(?:DATABASE_URL|process\\\.env\\\.DATABASE_URL)[^,]+\/g, ''\)/g,'')
        .replace(/DATABASE_URL=postgresql:\/\/postgres:(?=['"])/g, '')
        .replace(/process\.env\.DATABASE_URL = process\.env\.DATABASE_URL!\.replace/g, ''),
    )
  )
    issues.add('credential-shaped text in history')
}
console.log(git('rev-list', '--all', '--count').trim(), 'commits scanned. Findings:', [...issues])
if (issues.size) process.exitCode = 1