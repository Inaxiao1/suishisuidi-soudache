// This command runs locally on the host. No default data path and no HTTP admin route.
import { auditMarket, controlMarket } from '../server/market/admin.js'

const [action, file, ...extra] = process.argv.slice(2)
try {
  if (!file || extra.length || !['audit', 'status', 'pause', 'resume'].includes(action)) {
    throw Error('用法  node market.mjs <audit|status|pause|resume> /path/to/players.sqlite')
  }
  const result = action === 'audit' ? auditMarket(file) : controlMarket(file, action)
  console.log(JSON.stringify(result, null, 2))
  if (result.ok === false) process.exitCode = 1
} catch (error) {
  console.error(error.message)
  process.exitCode = 2
}
