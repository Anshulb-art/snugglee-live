// Optional native PostgreSQL gate. Supply an isolated local test server explicitly.
// The app's .env and Supabase production URL are never read.
const {spawn} = require('node:child_process');
const fs = require('node:fs'), path = require('node:path');
const connection = process.env.SNUGGLEE_TEST_DATABASE_URL;
if (!connection || !['127.0.0.1','localhost'].includes(new URL(connection).hostname)) {
  console.error('Set SNUGGLEE_TEST_DATABASE_URL to an isolated local PostgreSQL test server with pgcrypto and database/role creation privileges. Do not use production.');
  process.exitCode = 1;
} else {
  const files=fs.readdirSync(path.join(__dirname,'../tests')).filter(f=>f.startsWith('database-')&&f.endsWith('.test.cjs')).map(f=>path.join(__dirname,'../tests',f));
  const child=spawn(process.execPath,['--test','--test-concurrency=1',...files],{stdio:'inherit',env:process.env});
  child.on('error',e=>{console.error(e.message);process.exitCode=1;});
  child.on('exit',code=>{process.exitCode=code??1;});
}
