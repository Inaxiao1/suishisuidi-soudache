import { auditAssets, backupAssets, verifyBackup, restoreAssets } from '../server/assets/admin.js'
const actions = { audit: auditAssets, backup: backupAssets, verify: verifyBackup, restore: restoreAssets }
const [name, ...args] = process.argv.slice(2)
try {
  if (!Object.hasOwn(actions, name) || args.length !== actions[name].length || args.some((v) => !v.trim()))
    throw Error('用法 node assets.mjs audit|verify <目录> 或 backup|restore <来源目录> <新目录>')
  console.log(JSON.stringify(await actions[name](...args), null, 2))
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
