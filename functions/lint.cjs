const { ESLint } = require('eslint')
async function lint() {
  const eslint = new ESLint()
  const results = await eslint.lintFiles(['src/**/*.ts'])
  console.log((await eslint.loadFormatter('stylish')).format(results))
  if(results.some(r=>r.errorCount)) process.exitCode=1
}
lint().catch(error=>{console.error(error);process.exitCode=1})
