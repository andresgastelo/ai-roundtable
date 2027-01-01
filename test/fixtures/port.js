// A port nothing else is using, asked from the system: a server left over from a stopped test run can not answer in place of the new one.
const { execFileSync } = require('node:child_process');
module.exports = () => Number(execFileSync(process.execPath, ['-e', "const s=require('net').createServer().listen(0,'127.0.0.1',()=>{console.log(s.address().port);s.close()})"], { encoding: 'utf8', timeout: 30000 }));
