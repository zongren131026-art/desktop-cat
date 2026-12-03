const { execFileSync } = require('node:child_process')
const path = require('node:path')

/**
 * electron-builder 在 identity 为 null 时完全跳过签名，arm64 上 bundle 签名不完整会启动失败。
 * 这里在打包后、制作 dmg 前做一次 ad-hoc 签名。
 */
exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'darwin') return

  const appPath = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`)

  try {
    execFileSync('codesign', ['--remove-signature', appPath], { stdio: 'ignore' })
  } catch {
    /* 没有旧签名也没关系 */
  }

  execFileSync('codesign', ['--force', '--deep', '--sign', '-', appPath], { stdio: 'inherit' })
  console.log('  • ad-hoc signed  ' + appPath)
}
