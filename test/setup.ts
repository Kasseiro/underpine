import { mkdtempSync, realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// Every test file gets its own folders, so tests never touch real projects or settings.
const home = realpathSync.native(mkdtempSync(join(tmpdir(), 'underpine-test-')))
process.env.UNDERPINE_PROJECTS = join(home, 'projects')
process.env.UNDERPINE_CONFIG = join(home, 'config')
process.env.UNDERPINE_CACHE = join(home, 'cache')
process.env.UNDERPINE_TEST_HOME = home
