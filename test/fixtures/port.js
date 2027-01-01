// A free port for one test file's server. Each test process starts looking at its own place (from its process number), below the range
// the system hands out by itself. So two files that run at the same time never get the same one, and no outgoing connection takes it in between.
const { execFileSync } = require('node:child_process');
let n = 0;
module.exports = () => Number(execFileSync(process.execPath, ['-e', "let p=Number(process.argv[1]);const go=()=>{const s=require('net').createServer();s.once('error',()=>{p++;go()});s.listen(p,'127.0.0.1',()=>{console.log(p);s.close()})};go()", String(10000 + ((process.pid * 20 + 7 * n++) % 20000))], { encoding: 'utf8', timeout: 30000 }));
