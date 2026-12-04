// Self-contained, zero-dependency verification gate for the public LayQ shell repository.
// Imports only Node built-ins so it runs standalone in CI and in any exported staging directory.
// Checks:
//   1. Exact file whitelist (no missing files, no extra files, no symlinks, no non-regular files).
//   2. Cross-manifest SemVer synchronization, shared identity fields, and marketplace paths.
//   3. Remote-only .mcp.json endpoint (top-level mcpServers only; no local code, commands, headers, or secrets).
//   4. SKILL.md byte budget (<= 13500 B), frontmatter metadata.version, origin, and DOM audit SHA-256 anchor.
//   5. Cross-file origin consistency across manifest homepage, .mcp.json url, and SKILL.md LayQ origin.
//   6. Independent second-pass zero-leakage scan (no chromatic palette hexes, --ds-* tokens,
//      registry manifests, component/spec source markers, secrets, or internal paths).
//
// Usage:
//   node scripts/verify-public-shell.mjs [--root <dir>]
import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const MAX_SKILL_BYTES = 13500

export const ALLOWED_FILES = [
  '.agents/plugins/marketplace.json',
  '.claude-plugin/marketplace.json',
  '.claude-plugin/plugin.json',
  '.codex-plugin/plugin.json',
  '.factory-plugin/plugin.json',
  '.github/workflows/ci.yml',
  '.mcp.json',
  '.qoder-plugin/plugin.json',
  'LICENSE',
  'README.md',
  'scripts/verify-public-shell.mjs',
  'skills/layq/SKILL.md',
]

const ALLOWED_SET = new Set(ALLOWED_FILES)
const ALLOWED_DIRS = new Set(
  ALLOWED_FILES.flatMap((file) => {
    const dirs = []
    let current = dirname(file)
    while (current && current !== '.') {
      dirs.push(current)
      current = dirname(current)
    }
    return dirs
  }),
)

const MANIFEST_PATHS = {
  Claude: '.claude-plugin/plugin.json',
  Codex: '.codex-plugin/plugin.json',
  Factory: '.factory-plugin/plugin.json',
  Qoder: '.qoder-plugin/plugin.json',
}

const SHARED_MANIFEST_FIELDS = ['name', 'description', 'version', 'author', 'homepage', 'repository', 'license', 'keywords']
const SEMVER_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/

const skillByteLength = (text) => Buffer.byteLength(String(text).replace(/\r\n/g, '\n'), 'utf8')

function isChromaticHex(hex) {
  const digits = hex.length === 3 ? hex.split('').map((ch) => ch + ch).join('') : hex
  const r = parseInt(digits.slice(0, 2), 16)
  const g = parseInt(digits.slice(2, 4), 16)
  const b = parseInt(digits.slice(4, 6), 16)
  return Math.max(r, g, b) - Math.min(r, g, b) >= 16
}

function walkTree(rootDir, currentDir = rootDir, state = { files: [], extraDirs: [], symlinks: [], nonRegularFiles: [] }) {
  const entries = readdirSync(currentDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))
  for (const entry of entries) {
    const full = join(currentDir, entry.name)
    const rel = relative(rootDir, full).replaceAll('\\', '/')
    if (rel === '.git') continue
    const stat = lstatSync(full)
    if (stat.isSymbolicLink()) {
      state.symlinks.push(rel)
      continue
    }
    if (stat.isDirectory()) {
      if (!ALLOWED_DIRS.has(rel)) state.extraDirs.push(rel)
      walkTree(rootDir, full, state)
    } else if (stat.isFile()) {
      state.files.push(rel)
    } else {
      state.nonRegularFiles.push(rel)
    }
  }
  return state
}

function readJson(rootDir, rel, errors) {
  const full = join(rootDir, rel)
  if (!existsSync(full)) {
    errors.push(`missing required file: ${rel}`)
    return null
  }
  if (!lstatSync(full).isFile()) {
    errors.push(`${rel} must be a regular file`)
    return null
  }
  try {
    const data = JSON.parse(readFileSync(full, 'utf8'))
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      errors.push(`${rel} must contain a JSON object`)
      return null
    }
    return data
  } catch (error) {
    errors.push(`${rel} is not valid JSON: ${error.message}`)
    return null
  }
}

function parseFrontmatter(content) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(content)
  if (!match) return null
  const text = match[1]
  const name = /^name:\s*(.+)$/m.exec(text)?.[1]?.trim().replace(/^["']|["']$/g, '') ?? null
  const description = /^description:\s*(.+)$/m.exec(text)?.[1]?.trim().replace(/^["']|["']$/g, '') ?? null
  const license = /^license:\s*(.+)$/m.exec(text)?.[1]?.trim().replace(/^["']|["']$/g, '') ?? null
  const metadataBlock = /^metadata:\s*\r?\n((?:[ \t]+.*\r?\n?)*)/m.exec(text)?.[1] ?? ''
  const metadataVersion = /^[ \t]+version:\s*["']?([^"'\r\n]+)["']?/m.exec(metadataBlock)?.[1]?.trim() ?? null
  return { name, description, license, metadataVersion }
}

function verifyManifests(rootDir, errors) {
  const manifests = {}
  for (const [label, rel] of Object.entries(MANIFEST_PATHS)) {
    const parsed = readJson(rootDir, rel, errors)
    if (parsed) manifests[label] = parsed
  }
  if (Object.keys(manifests).length !== Object.keys(MANIFEST_PATHS).length) return { version: null, homepageOrigin: null }

  const versions = Object.entries(manifests).map(([label, data]) => [label, data.version])
  for (const [label, version] of versions) {
    if (typeof version !== 'string' || !SEMVER_RE.test(version)) {
      errors.push(`${label} manifest version must be strict MAJOR.MINOR.PATCH semver; got ${JSON.stringify(version)}`)
    }
  }
  const firstVersion = versions[0][1]
  for (const [label, version] of versions.slice(1)) {
    if (version !== firstVersion) {
      errors.push(`manifest version mismatch: Claude=${JSON.stringify(firstVersion)} vs ${label}=${JSON.stringify(version)}`)
    }
  }

  const base = manifests.Claude
  if (base.name !== 'layq') errors.push(`Claude manifest name must be "layq"; got ${JSON.stringify(base.name)}`)
  if (base.license !== 'MIT') errors.push(`Claude manifest license must be "MIT"; got ${JSON.stringify(base.license)}`)
  if (typeof base.description !== 'string' || base.description.length < 20 || base.description.length > 500) {
    errors.push(`manifest description must be 20..500 characters; got ${typeof base.description === 'string' ? base.description.length : typeof base.description}`)
  }

  let homepageOrigin = null
  if (typeof base.homepage !== 'string' || !base.homepage.startsWith('https://')) {
    errors.push(`manifest homepage must be an https:// URL; got ${JSON.stringify(base.homepage)}`)
  } else {
    try {
      homepageOrigin = new URL(base.homepage).origin
    } catch {
      errors.push(`manifest homepage is not a valid URL: ${JSON.stringify(base.homepage)}`)
    }
  }

  for (const [label, data] of Object.entries(manifests)) {
    for (const field of SHARED_MANIFEST_FIELDS) {
      if (JSON.stringify(data[field]) !== JSON.stringify(base[field])) {
        errors.push(`${label} manifest field "${field}" does not match Claude manifest`)
      }
    }
  }

  for (const label of ['Codex', 'Qoder']) {
    if (manifests[label].skills !== './skills/') {
      errors.push(`${label} manifest "skills" must be "./skills/"; got ${JSON.stringify(manifests[label].skills)}`)
    }
    if ('commands' in manifests[label]) {
      errors.push(`${label} manifest must not reference "commands" because commands/ is outside the public whitelist`)
    }
  }

  const brandColor = manifests.Codex?.interface?.brandColor
  if (typeof brandColor === 'string') {
    const match = /^#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/.exec(brandColor)
    if (!match || isChromaticHex(match[1])) {
      errors.push(`Codex interface.brandColor must be neutral grey; got ${JSON.stringify(brandColor)}`)
    }
  }

  const claudeMarketplace = readJson(rootDir, '.claude-plugin/marketplace.json', errors)
  if (claudeMarketplace) {
    if (claudeMarketplace.name !== 'layq') errors.push(`.claude-plugin/marketplace.json name must be "layq"`)
    if (claudeMarketplace.metadata?.description !== base.description) {
      errors.push(`.claude-plugin/marketplace.json metadata.description must match plugin description`)
    }
    if (!Array.isArray(claudeMarketplace.plugins) || claudeMarketplace.plugins.length !== 1 || claudeMarketplace.plugins[0]?.name !== 'layq' || claudeMarketplace.plugins[0]?.source !== './') {
      errors.push(`.claude-plugin/marketplace.json plugins must contain exactly one { name: "layq", source: "./" } entry`)
    }
  }

  const agentsMarketplace = readJson(rootDir, '.agents/plugins/marketplace.json', errors)
  if (agentsMarketplace) {
    if (agentsMarketplace.name !== 'layq') errors.push(`.agents/plugins/marketplace.json name must be "layq"`)
    const entry = Array.isArray(agentsMarketplace.plugins) && agentsMarketplace.plugins.length === 1 ? agentsMarketplace.plugins[0] : null
    if (!entry || entry.name !== 'layq' || entry.source?.source !== 'local' || entry.source?.path !== './') {
      errors.push(`.agents/plugins/marketplace.json plugins must contain exactly one local "./" entry named "layq"`)
    }
  }

  return { version: firstVersion, homepageOrigin }
}

function verifyMcpConfig(rootDir, errors) {
  const mcp = readJson(rootDir, '.mcp.json', errors)
  if (!mcp) return null
  for (const key of Object.keys(mcp)) {
    if (key !== 'mcpServers') errors.push(`.mcp.json contains forbidden top-level field "${key}"`)
  }
  const servers = mcp.mcpServers
  if (!servers || typeof servers !== 'object' || Array.isArray(servers)) {
    errors.push(`.mcp.json must define an mcpServers object`)
    return null
  }
  const names = Object.keys(servers)
  if (names.length !== 1 || names[0] !== 'layq') {
    errors.push(`.mcp.json mcpServers must contain only "layq"; got ${JSON.stringify(names)}`)
    return null
  }
  const layq = servers.layq
  if (!layq || typeof layq !== 'object' || Array.isArray(layq)) {
    errors.push(`.mcp.json mcpServers.layq must be an object`)
    return null
  }
  const allowedKeys = new Set(['type', 'url'])
  for (const key of Object.keys(layq)) {
    if (!allowedKeys.has(key)) errors.push(`.mcp.json mcpServers.layq contains forbidden field "${key}"`)
  }
  if (layq.type !== 'http') errors.push(`.mcp.json mcpServers.layq.type must be "http"`)
  if (typeof layq.url !== 'string' || !/^https:\/\/[^/]+\/mcp$/.test(layq.url)) {
    errors.push(`.mcp.json mcpServers.layq.url must be an https://<host>/mcp endpoint; got ${JSON.stringify(layq.url)}`)
    return null
  }
  try {
    return new URL(layq.url).origin
  } catch {
    errors.push(`.mcp.json mcpServers.layq.url is not a valid URL: ${JSON.stringify(layq.url)}`)
    return null
  }
}

function verifySkillFile(rootDir, manifestVersion, errors) {
  const rel = 'skills/layq/SKILL.md'
  const full = join(rootDir, rel)
  if (!existsSync(full)) {
    errors.push(`missing ${rel}`)
    return null
  }
  if (!lstatSync(full).isFile()) {
    errors.push(`${rel} must be a regular file`)
    return null
  }
  const text = readFileSync(full, 'utf8')
  const bytes = skillByteLength(text)
  if (bytes > MAX_SKILL_BYTES) {
    errors.push(`${rel} exceeds MAX_SKILL_BYTES (${bytes} > ${MAX_SKILL_BYTES})`)
  }
  const fm = parseFrontmatter(text)
  if (!fm) {
    errors.push(`${rel} missing YAML frontmatter`)
  } else {
    if (fm.name !== 'layq') errors.push(`${rel} frontmatter name must be "layq"; got ${JSON.stringify(fm.name)}`)
    if (!fm.description || fm.description.length < 40) errors.push(`${rel} frontmatter description is missing or too short`)
    if (fm.license !== 'MIT') errors.push(`${rel} frontmatter license must be "MIT"; got ${JSON.stringify(fm.license)}`)
    if (typeof manifestVersion === 'string') {
      const expectedMinor = manifestVersion.split('.').slice(0, 2).join('.')
      if (fm.metadataVersion !== expectedMinor) {
        errors.push(`${rel} frontmatter metadata.version ${JSON.stringify(fm.metadataVersion)} must match manifest MAJOR.MINOR ${JSON.stringify(expectedMinor)}`)
      }
    }
  }
  const originMatch = /^LayQ origin:\s*(https:\/\/[^\s]+)$/m.exec(text)
  let skillOrigin = null
  if (!originMatch) {
    errors.push(`${rel} must declare a concrete https:// LayQ origin`)
  } else {
    try {
      skillOrigin = new URL(originMatch[1]).origin
    } catch {
      errors.push(`${rel} has invalid LayQ origin URL: ${JSON.stringify(originMatch[1])}`)
    }
  }
  if (!/^LayQ skill version:\s*[0-9a-f]{12}$/m.test(text)) {
    errors.push(`${rel} must declare a 12-hex LayQ skill version`)
  }
  if (!/dom-audit\.[0-9a-f]{12}\.js/.test(text) || !/`[0-9a-f]{64}`/.test(text)) {
    errors.push(`${rel} must carry the pinned dom-audit.<ver>.js path and 64-hex sha256 anchor`)
  }
  return skillOrigin
}

function scanForLeaks(rootDir, files, errors) {
  const forbiddenPatterns = [
    ['design token declaration', /--ds-[a-z0-9-]+\s*:\s*[#0-9a-z(]/i],
    ['registry manifest', /"files"\s*:\s*\[\s*\{\s*"path"/],
    ['generated spec header', /^# (?:Design|Interaction|Motion|Tech) spec:/m],
    ['agent key token', /\blq[akr]_[A-Za-z0-9_-]{8,}/],
    ['bearer secret', /\bAuthorization\s*:\s*Bearer\s+(?!<key>)[A-Za-z0-9._-]{8,}/i],
    ['environment secret assignment', /\b(?:DATABASE_URL|TEST_DATABASE_URL|SESSION_SECRET|[A-Z0-9_]*_SECRET|[A-Z0-9_]*_API_KEY|[A-Z0-9_]*_WEBHOOK_KEY)\s*=/],
    ['internal repository path', /(?:^|[\s"'`(])(?:dist-paid|src\/blueprint|src\/rules\/entries|src\/ui|src\/blocks\/library)\//m],
    ['machine-local user path', /(?:\/Users\/|\/home\/|[A-Z]:\\Users\\)[A-Za-z0-9._-]+/],
  ]
  const nonScriptCodePatterns = [
    ['React component source', /\bfrom\s+['"]react['"]|\bimport\s+React\b/],
    ['ESM component export', /^\s*export\s+(?:default\s+)?function\s+[A-Z]/m],
    ['ESM code module', /^\s*(?:import|export)\s+(?:\{[^}]+\}|[A-Za-z_$][\w$]*)\s+from\s+['"][^'"]+['"]/m],
  ]

  for (const rel of files) {
    const text = readFileSync(join(rootDir, rel), 'utf8')
    const isScript = rel === 'scripts/verify-public-shell.mjs'

    for (const match of text.matchAll(/(?:^|[^&0-9a-zA-Z_])#([0-9a-fA-F]{6})(?![0-9a-fA-F])/g)) {
      if (isChromaticHex(match[1])) {
        errors.push(`${rel}: contains chromatic hex colour #${match[1].toLowerCase()}`)
      }
    }
    for (const match of text.matchAll(/[:\s"'`(,]#([0-9a-fA-F]{3})(?![0-9a-fA-F])/g)) {
      if (isChromaticHex(match[1])) {
        errors.push(`${rel}: contains short chromatic hex colour #${match[1].toLowerCase()}`)
      }
    }

    for (const [label, pattern] of forbiddenPatterns) {
      if (pattern.test(text)) errors.push(`${rel}: contains ${label}`)
    }

    if (!isScript) {
      for (const [label, pattern] of nonScriptCodePatterns) {
        if (pattern.test(text)) errors.push(`${rel}: contains ${label}`)
      }
    }
  }
}

export function verifyPublicShell(rootDir) {
  const resolvedRoot = resolve(rootDir)
  const errors = []
  const { files, extraDirs, symlinks, nonRegularFiles } = walkTree(resolvedRoot)

  for (const link of symlinks) errors.push(`symlinks are not allowed in public shell: ${link}`)
  for (const item of nonRegularFiles) errors.push(`non-regular file is not allowed in public shell: ${item}`)
  for (const dir of extraDirs) errors.push(`unexpected directory outside whitelist: ${dir}`)

  const extraFiles = files.filter((file) => !ALLOWED_SET.has(file))
  const missingFiles = ALLOWED_FILES.filter((file) => !files.includes(file))
  for (const file of extraFiles) errors.push(`file outside whitelist: ${file}`)
  for (const file of missingFiles) errors.push(`missing whitelisted file: ${file}`)

  const { version: manifestVersion, homepageOrigin } = verifyManifests(resolvedRoot, errors)
  const mcpOrigin = verifyMcpConfig(resolvedRoot, errors)
  const skillOrigin = verifySkillFile(resolvedRoot, manifestVersion, errors)

  if (homepageOrigin && mcpOrigin && mcpOrigin !== homepageOrigin) {
    errors.push(`origin mismatch: .mcp.json (${mcpOrigin}) !== manifest homepage (${homepageOrigin})`)
  }
  if (homepageOrigin && skillOrigin && skillOrigin !== homepageOrigin) {
    errors.push(`origin mismatch: skills/layq/SKILL.md (${skillOrigin}) !== manifest homepage (${homepageOrigin})`)
  }

  scanForLeaks(resolvedRoot, files, errors)

  return { ok: errors.length === 0, errors, files, version: manifestVersion }
}

const isEntry =
  process.argv[1] &&
  existsSync(process.argv[1]) &&
  realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url))
if (isEntry) {
  const args = process.argv.slice(2)
  let rootArg = resolve(dirname(fileURLToPath(import.meta.url)), '..')
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--root') {
      const next = args[i + 1]
      if (!next || next.startsWith('--')) {
        console.error('Missing value for --root')
        process.exit(2)
      }
      rootArg = resolve(next)
      i++
    } else {
      console.error(`Unknown argument: ${args[i]}`)
      process.exit(2)
    }
  }
  const result = verifyPublicShell(rootArg)
  if (!result.ok) {
    console.error('FAIL public shell verification:')
    for (const err of result.errors) console.error('  - ' + err)
    process.exit(1)
  }
  console.log(`OK public shell (${result.files.length} whitelisted files, version ${result.version})`)
}
