/**
 * Makes what people download: a .deb and a .tar.gz on Linux, and an installer on Windows. Each holds
 * the app as a few files and the Node this script runs on. Usage: npm run package, output in release/
 */
import { execFileSync } from 'node:child_process'
import { chmodSync, copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { build, type Plugin } from 'vite'

const root = resolve(import.meta.dirname, '..')
const from = (...path: string[]) => join(root, ...path)
const { version } = JSON.parse(readFileSync(from('package.json'), 'utf8')) as { version: string }
const windows = process.platform === 'win32'
const release = from('release')
const out = join(release, 'underpine')
rmSync(release, { recursive: true, force: true })
mkdirSync(join(out, 'app'), { recursive: true })

/** The folders of all packages that end up in the app, whose licences have to come along. */
const used = new Set<string>()
const collect: Plugin = {
  name: 'collect-packages',
  generateBundle() {
    for (const id of this.getModuleIds()) {
      const folder = /^\0?(.*[\\/]node_modules[\\/](?:@[^\\/]+[\\/])?[^\\/]+)[\\/]/.exec(id)?.[1]
      if (folder && existsSync(join(folder, 'package.json'))) used.add(folder)
    }
  },
}

await build({ root, logLevel: 'warn', plugins: [collect], build: { outDir: join(out, 'app/dist'), emptyOutDir: true } })
await build({
  configFile: false, root, logLevel: 'warn', plugins: [collect], publicDir: false,
  ssr: { noExternal: true },
  build: {
    ssr: true, target: 'node24', outDir: join(out, 'app/server'), emptyOutDir: true,
    rolldownOptions: {
      input: Object.fromEntries(['index', 'mcp', 'pdfContents'].map(name => [name, from('server', `${name}.ts`)])),
      output: { format: 'es', entryFileNames: '[name].js', chunkFileNames: '[name]-[hash].js' },
    },
  },
})
writeFileSync(join(out, 'app/package.json'), '{ "type": "module" }\n')
writeFileSync(join(out, 'app/version'), version + '\n')
cpSync(from('templates'), join(out, 'app/templates'), { recursive: true })

const licenceIn = (folder: string) => readdirSync(folder).find(name => /^(licen[cs]e|copying)/i.test(name) && statSync(join(folder, name)).isFile())
const nodeFolder = windows ? dirname(process.execPath) : resolve(dirname(process.execPath), '..')
const nodeLicence = licenceIn(nodeFolder)
if (!nodeLicence) throw new Error('The licence of Node was not found next to it. Use Node from nodejs.org.')
const notices = [...used].sort().map(folder => {
  const about = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')) as { name: string; version: string; license?: string }
  const file = licenceIn(folder)
  return `${about.name} ${about.version}, ${about.license ?? 'see below'}\n\n${file ? readFileSync(join(folder, file), 'utf8').trim() : ''}`
})
writeFileSync(join(out, 'THIRD-PARTY-LICENSES.txt'), ['Underpine includes the following software.', ...notices, `Node.js ${process.version}\n\n${readFileSync(join(nodeFolder, nodeLicence), 'utf8').trim()}`].join(`\n\n${'='.repeat(80)}\n\n`) + '\n')
copyFileSync(from('LICENSE'), join(out, 'LICENSE'))

if (windows) {
  // Marked as a program with windows of its own, so that Windows does not open a terminal for it.
  const node = readFileSync(process.execPath)
  const header = node.readUInt32LE(0x3c)
  const kind = header + 0x5c
  if (node.toString('latin1', header, header + 4) !== 'PE\0\0' || node.readUInt16LE(kind) !== 3) throw new Error('node.exe does not look as expected.')
  node.writeUInt16LE(2, kind)
  writeFileSync(join(out, 'Underpine.exe'), node)
  copyFileSync(from('packaging/underpine.ico'), join(out, 'underpine.ico'))
  const inno = join(process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)', 'Inno Setup 6', 'ISCC.exe')
  execFileSync(inno, ['/Qp', `/DVersion=${version}`, `/DSource=${out}`, `/DOutput=${release}`, from('packaging/underpine.iss')], { stdio: 'inherit' })
} else {
  copyFileSync(process.execPath, join(out, 'node'))
  copyFileSync(from('packaging/underpine'), join(out, 'underpine'))
  for (const name of ['node', 'underpine']) chmodSync(join(out, name), 0o755)
  const kind = { x64: 'amd64', arm64: 'arm64' }[process.arch as string]
  if (!kind) throw new Error(`No package is made for ${process.arch}.`)

  const deb = join(release, 'deb')
  const put = (source: string, path: string, mode = 0o644) => {
    mkdirSync(dirname(join(deb, path)), { recursive: true })
    copyFileSync(source, join(deb, path))
    chmodSync(join(deb, path), mode)
  }
  cpSync(out, join(deb, 'usr/lib/underpine'), { recursive: true })
  put(from('packaging/underpine.desktop'), 'usr/share/applications/underpine.desktop')
  put(from('public/icon.svg'), 'usr/share/icons/hicolor/scalable/apps/underpine.svg')
  put(from('packaging/underpine.png'), 'usr/share/icons/hicolor/256x256/apps/underpine.png')
  put(from('LICENSE'), 'usr/share/doc/underpine/copyright')
  put(from('packaging/apparmor'), 'usr/share/underpine/apparmor')
  for (const name of ['postinst', 'postrm']) put(from('packaging', name), `DEBIAN/${name}`, 0o755)
  mkdirSync(join(deb, 'usr/bin'))
  execFileSync('ln', ['-s', '../lib/underpine/underpine', join(deb, 'usr/bin/underpine')])
  const size = execFileSync('du', ['-sk', '--exclude=DEBIAN', deb], { encoding: 'utf8' }).split('\t')[0]
  writeFileSync(join(deb, 'DEBIAN/control'), readFileSync(from('packaging/control'), 'utf8').replace('$VERSION', version).replace('$ARCH', kind).replace('$SIZE', size))
  execFileSync('chmod', ['-R', 'u=rwX,go=rX', deb])
  execFileSync('dpkg-deb', ['--build', '--root-owner-group', '-Zxz', deb, join(release, `underpine_${version}_${kind}.deb`)], { stdio: 'inherit' })
  rmSync(deb, { recursive: true })
  execFileSync('tar', ['-C', release, '--owner=0', '--group=0', '-cJf', join(release, `underpine-${version}-linux-${process.arch}.tar.xz`), 'underpine'], { env: { ...process.env, XZ_OPT: '-T0' } })
}
for (const name of readdirSync(release)) {
  const file = statSync(join(release, name))
  if (file.isFile()) console.log(`release/${name}  ${(file.size / 1e6).toFixed(0)} MB`)
}
