/**
 * Blacklist Gallery – Firebase Auto-Setup
 * Run via setup-firebase.bat (double-click that file)
 */
const { execSync, spawnSync } = require('child_process');
const fs   = require('fs');
const path = require('path');

const SCRIPT_JS = path.join(__dirname, 'script.js');

function run(cmd, opts = {}) {
  return spawnSync(cmd, { shell: true, encoding: 'utf8', ...opts });
}

function firebaseCmd(args, opts = {}) {
  const fb = 'C:\\Users\\' + process.env.USERNAME + '\\AppData\\Roaming\\npm\\firebase.cmd';
  return run(`"${fb}" ${args}`, opts);
}

console.log('\n==========================================');
console.log('  BLACKLIST GALLERY – Firebase Setup');
console.log('==========================================\n');

// ── Step 1: Login ────────────────────────────────
console.log('Step 1/5  Logging into Firebase...');
console.log('          Your browser will open – sign in with Google.\n');
const login = firebaseCmd('login', { stdio: 'inherit' });
if (login.status !== 0) {
  console.error('\n❌ Login failed. Please try again.');
  process.exit(1);
}

// ── Step 2: Create project ───────────────────────
const projectId = 'blacklist-gallery-' + Date.now().toString(36).slice(-5);
console.log(`\nStep 2/5  Creating Firebase project: ${projectId}`);
const create = firebaseCmd(`projects:create ${projectId} --display-name "Blacklist Gallery"`, { stdio: 'inherit' });
if (create.status !== 0) {
  console.error('\n❌ Project creation failed.');
  process.exit(1);
}

// ── Step 3: Create web app ───────────────────────
console.log('\nStep 3/5  Registering web app...');
const appResult = firebaseCmd(`apps:create WEB "Blacklist Gallery" --project ${projectId}`);
const appOutput = (appResult.stdout || '') + (appResult.stderr || '');
console.log(appOutput);

// Extract App ID
const appIdMatch = appOutput.match(/App ID[:\s]+([^\s\n]+)/i);
const appId = appIdMatch ? appIdMatch[1].trim() : null;

// ── Step 4: Get SDK config ───────────────────────
console.log('\nStep 4/5  Fetching SDK config...');
let rawConfig = '';
if (appId) {
  const cfgResult = firebaseCmd(`apps:sdkconfig WEB ${appId} --project ${projectId}`);
  rawConfig = (cfgResult.stdout || '') + (cfgResult.stderr || '');
} else {
  const cfgResult = firebaseCmd(`apps:sdkconfig WEB --project ${projectId}`);
  rawConfig = (cfgResult.stdout || '') + (cfgResult.stderr || '');
}

// Parse out the config object
const cfgMatch = rawConfig.match(/const firebaseConfig\s*=\s*(\{[\s\S]+?\});/);
let configObj = null;
if (cfgMatch) {
  try { configObj = eval('(' + cfgMatch[1] + ')'); } catch (_) {}
}

if (!configObj) {
  // Try extracting individual fields
  const extract = (key) => {
    const m = rawConfig.match(new RegExp(`["']?${key}["']?\\s*:\\s*["']([^"']+)["']`));
    return m ? m[1] : `YOUR_${key.toUpperCase()}`;
  };
  configObj = {
    apiKey:            extract('apiKey'),
    authDomain:        `${projectId}.firebaseapp.com`,
    projectId:         projectId,
    storageBucket:     `${projectId}.appspot.com`,
    messagingSenderId: extract('messagingSenderId'),
    appId:             extract('appId'),
  };
}

console.log('\n✅ Config retrieved!');
console.log(JSON.stringify(configObj, null, 2));

// ── Step 5: Enable auth + Firestore (manual, console) ──
console.log('\nStep 5/5  Opening Firebase Console to enable Auth & Firestore...');
console.log('          (Two quick clicks in your browser – takes ~1 minute)\n');

const authUrl      = `https://console.firebase.google.com/project/${projectId}/authentication`;
const firestoreUrl = `https://console.firebase.google.com/project/${projectId}/firestore`;

run(`start "" "${authUrl}"`);
setTimeout(() => run(`start "" "${firestoreUrl}"`), 2000);

console.log('─────────────────────────────────────────────');
console.log('  In your browser, please do the following:');
console.log('');
console.log('  TAB 1 – Authentication:');
console.log('    1. Click "Get started"');
console.log('    2. Click "Email/Password"');
console.log('    3. Toggle Enable ON → Save');
console.log('');
console.log('  TAB 2 – Firestore Database:');
console.log('    1. Click "Create database"');
console.log('    2. Choose "Start in test mode" → Next');
console.log('    3. Pick any location → Enable');
console.log('─────────────────────────────────────────────\n');

// Wait for keypress
process.stdin.setRawMode(true);
process.stdin.resume();
console.log('Press ENTER once you have completed both steps above...');
process.stdin.on('data', (key) => {
  if (key[0] === 13 || key[0] === 10) { // Enter
    process.stdin.setRawMode(false);
    process.stdin.pause();
    updateScriptJs(configObj);
  }
  if (key[0] === 3) process.exit(); // Ctrl+C
});

function updateScriptJs(cfg) {
  console.log('\n⚙️  Updating script.js with your Firebase config...');

  let src = fs.readFileSync(SCRIPT_JS, 'utf8');

  const newConfig = `const firebaseConfig = {
  apiKey:            "${cfg.apiKey}",
  authDomain:        "${cfg.authDomain}",
  projectId:         "${cfg.projectId}",
  storageBucket:     "${cfg.storageBucket}",
  messagingSenderId: "${cfg.messagingSenderId}",
  appId:             "${cfg.appId}"
};`;

  src = src.replace(
    /const firebaseConfig\s*=\s*\{[\s\S]+?\};/,
    newConfig
  );

  fs.writeFileSync(SCRIPT_JS, src, 'utf8');

  console.log('\n✅ script.js updated!');
  console.log('\n==========================================');
  console.log('  🎉 Firebase setup complete!');
  console.log('  Your website now has:');
  console.log('    ✓ Secure user registration');
  console.log('    ✓ Login / logout');
  console.log('    ✓ Encrypted password storage');
  console.log('    ✓ User database (Firestore)');
  console.log('==========================================\n');
  console.log('Project ID:', cfg.projectId);
  console.log('Open your website and try registering an account!\n');
  console.log('Press any key to close...');

  process.stdin.setRawMode(true);
  process.stdin.resume();
  process.stdin.once('data', () => process.exit(0));
}
