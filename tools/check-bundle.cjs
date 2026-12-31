/**
 * 产物自检：微信「预览」的编译不支持可选链（?.）与空值合并（??），
 * 一旦产物里出现就会在真机预览阶段直接报 SyntaxError。
 * 构建后跑一遍，把违规文件与出现次数打出来。
 */
const fs = require('node:fs')
const path = require('node:path')

const DIST = path.join(__dirname, '..', 'dist')
if (!fs.existsSync(DIST)) {
  console.error('未找到 dist/，请先执行 npm run build:weapp')
  process.exit(1)
}

const offenders = []

function scan(dir) {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name)
    if (fs.statSync(full).isDirectory()) {
      scan(full)
      continue
    }
    if (!/\.(js|json|wxml|wxss)$/.test(name)) continue
    const text = fs.readFileSync(full, 'utf8')
    const chain = (text.match(/\?\.\s*[A-Za-z_$([`]/g) || []).length
    const nullish = (text.match(/\?\?/g) || []).length
    if (chain > 0 || nullish > 0) {
      offenders.push(`${path.relative(DIST, full)}：可选链 ${chain} 处，空值合并 ${nullish} 处`)
    }
  }
}

scan(DIST)

if (offenders.length > 0) {
  console.error('产物里存在微信预览不支持的语法，请改写为显式 if：')
  offenders.forEach((line) => console.error('  - ' + line))
  process.exit(1)
}

console.log('产物检查通过：未发现 ?. 与 ??')
