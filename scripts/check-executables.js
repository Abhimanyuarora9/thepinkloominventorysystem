const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

function run(cmd, args = []) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { shell: true });
    let out = '';
    let err = '';
    child.stdout.on('data', d => out += d.toString());
    child.stderr.on('data', d => err += d.toString());
    child.on('error', e => resolve({ ok: false, error: e.message }));
    child.on('close', code => resolve({ ok: code === 0, code, out, err }));
  });
}

async function main() {
  console.log('Node version:', process.version);
  console.log('Platform:', process.platform);
  console.log('PATH:', process.env.PATH);

  const repoRoot = path.resolve(__dirname, '..');
  const local7za = path.join(repoRoot, 'node_modules', '7zip-bin', 'win', 'x64', '7za.exe');
  console.log('\nChecking local 7za at', local7za);
  if (fs.existsSync(local7za)) {
    console.log('Found local 7za, attempting to run:');
    const r = await run(`"${local7za}"`, ['--help']);
    console.log('7za result:', r);
  } else {
    console.log('Local 7za not found. Trying system 7za/7z.');
    const r2 = await run('7z', ['--help']);
    console.log('system 7z result:', r2);
  }

  console.log('\nChecking makensis availability (NSIS)');
  const r3 = await run('makensis', ['-VERSION']);
  console.log('makensis result:', r3);

  console.log('\nAttempting to spawn a simple child process (cmd /c echo test)');
  const r4 = await run('cmd', ['/c', 'echo', 'hello-from-child']);
  console.log('cmd echo result:', r4);

  console.log('\nDone. If any spawn showed error, please run this script from an elevated shell and paste the full output here.');
}

main().catch(e => { console.error('Fatal error:', e); process.exit(1); });
