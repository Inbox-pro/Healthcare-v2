const { spawn } = require('child_process');
const http = require('http');

const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const args = [
  '--headless=new',
  '--remote-debugging-port=9222',
  '--disable-gpu',
  '--no-first-run',
  '--no-default-browser-check',
  '--user-data-dir=' + require('path').resolve(__dirname, '../scratch/chrome_profile'),
  'about:blank'
];

console.log('Spawning Chrome headless...');
const chrome = spawn(chromePath, args);

chrome.on('error', (err) => console.error('Chrome spawn error:', err));

setTimeout(() => {
  http.get('http://127.0.0.1:9222/json/version', (res) => {
    let data = '';
    res.on('data', chunk => data += chunk);
    res.on('end', () => {
      console.log('CDP Version Response:');
      console.log(data);
      chrome.kill();
      process.exit(0);
    });
  }).on('error', (err) => {
    console.error('HTTP get error:', err.message);
    chrome.kill();
    process.exit(1);
  });
}, 2000);

